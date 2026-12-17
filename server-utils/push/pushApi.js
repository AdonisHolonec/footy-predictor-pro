/**
 * Web Push subscriptions — /api/alerts?view=push (migration 075). Mounted on
 * alerts.js like presence and product events: api/ is at the function budget.
 *
 *   GET                      -> { configured, publicKey }   (anyone; the key is public)
 *   POST  { subscription }   -> store it for the session's user
 *   DELETE { endpoint }      -> remove the caller's own subscription
 *   POST  ?action=test       -> send a test notification to the caller's devices
 *
 * The endpoint is a URL the server will POST to later, so it is the security
 * boundary here: only https URLs on the known push services are accepted
 * (an open host list would let anyone aim the server at an arbitrary host).
 * The user is always the one the session proves, never one named in the body.
 */

import { getRequester } from "../authAdmin.js";
import { checkUserRateLimit } from "../anonymousRateLimit.js";
import { getSupabaseAdmin } from "../supabaseAdmin.js";
import { defaultSendNotification, sendToSubscriptions } from "./pushSender.js";
import { getVapidConfig } from "./vapidConfig.js";

export const MAX_SUBSCRIPTIONS_PER_USER = 10;
const MAX_ENDPOINT_LENGTH = 1024;
const SUBSCRIBE_MAX_PER_HOUR = 30;
const TEST_MAX_PER_HOUR = 5;

/** Exact hosts, and suffixes that must follow a dot. */
const PUSH_HOSTS = new Set(["fcm.googleapis.com", "web.push.apple.com"]);
const PUSH_HOST_SUFFIXES = [".push.services.mozilla.com", ".notify.windows.com", ".push.apple.com"];

const BASE64URL = /^[A-Za-z0-9_-]+={0,2}$/;
/** Plain LDH hostnames only (IDN arrives as xn--). */
const LDH_HOST = /^[a-z0-9.-]+$/;
const P256_POINT_BYTES = 65;
const AUTH_SECRET_BYTES = 16;

function isPushHost(hostname) {
  const host = hostname.toLowerCase();
  return PUSH_HOSTS.has(host) || PUSH_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix) && host.length > suffix.length);
}

function decodedBytes(value, maxChars) {
  if (typeof value !== "string" || value.length > maxChars || !BASE64URL.test(value)) return null;
  return Buffer.from(value.replace(/=+$/, ""), "base64url");
}

function isP256Point(value) {
  const bytes = decodedBytes(value, 200);
  return Boolean(bytes) && bytes.length === P256_POINT_BYTES && bytes[0] === 0x04;
}

function isAuthSecret(value) {
  const bytes = decodedBytes(value, 64);
  return Boolean(bytes) && bytes.length === AUTH_SECRET_BYTES;
}

export function parseSubscription(input) {
  const endpoint = input?.endpoint;
  if (typeof endpoint !== "string" || endpoint.length > MAX_ENDPOINT_LENGTH) return { ok: false };
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    return { ok: false };
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return { ok: false };
  // web-push re-parses the stored string with legacy url.parse(), which cuts a
  // host at ; ` { and friends where WHATWG does not ("evil.com;.push.apple.com").
  // Accept only a plain LDH host in canonical form, so both parsers see one host.
  if (!LDH_HOST.test(url.hostname) || url.href !== endpoint) return { ok: false };
  if (!isPushHost(url.hostname)) return { ok: false };
  const p256dh = input?.keys?.p256dh;
  const auth = input?.keys?.auth;
  // An uncompressed P-256 point and a 16-byte auth secret, or every send would throw.
  if (!isP256Point(p256dh) || !isAuthSecret(auth)) return { ok: false };
  return { ok: true, value: { endpoint: url.href, p256dh, auth } };
}

const defaultDeps = {
  getRequester,
  getSupabaseAdmin,
  checkUserRateLimit,
  getVapidConfig: () => getVapidConfig(),
  sendNotification: defaultSendNotification
};

function parseJsonBody(raw) {
  if (raw == null || raw === "") return {};
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(String(raw));
  } catch {
    return null;
  }
}

async function requireUser(req, res, deps) {
  const requester = await deps.getRequester(req);
  if (!requester?.ok) {
    res.status(requester?.status === 403 ? 403 : 401).json({ ok: false, error: "Autentificare necesară" });
    return null;
  }
  return String(requester.user.id);
}

async function withinLimit(deps, userId, namespace, maxPerHour) {
  try {
    const verdict = await deps.checkUserRateLimit(userId, { namespace, maxPerHour });
    return verdict?.ok !== false;
  } catch {
    return false;
  }
}

async function subscribe(req, res, deps, userId, body) {
  const vapid = deps.getVapidConfig();
  if (!vapid) return res.status(503).json({ ok: false, error: "Notificările push nu sunt configurate" });
  const parsed = parseSubscription(body?.subscription);
  if (!parsed.ok) return res.status(400).json({ ok: false, error: "Abonament push invalid" });
  if (!(await withinLimit(deps, userId, "push-subscribe", SUBSCRIBE_MAX_PER_HOUR))) {
    return res.status(429).json({ ok: false, error: "Prea multe cereri. Încearcă mai târziu." });
  }

  const supabase = deps.getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ ok: false, error: "Clientul Supabase nu este disponibil" });

  const { endpoint, p256dh, auth } = parsed.value;

  // An endpoint is a secret capability URL; still, whoever re-registers one under
  // another account must present the same keys (a shared browser does), or a
  // leaked endpoint could be re-keyed and its owner's notifications silenced.
  const { data: existing, error: ownerError } = await supabase
    .from("push_subscriptions")
    .select("user_id, p256dh, auth")
    .eq("endpoint", endpoint);
  if (ownerError) throw new Error(ownerError.message || "read_failed");
  const holder = (existing || [])[0];
  if (holder && String(holder.user_id) !== userId && (holder.p256dh !== p256dh || holder.auth !== auth)) {
    return res.status(409).json({ ok: false, error: "Abonamentul aparține altui dispozitiv" });
  }

  const { data: others, error: readError } = await supabase
    .from("push_subscriptions")
    .select("endpoint, created_at")
    .eq("user_id", userId)
    .neq("endpoint", endpoint)
    .order("created_at", { ascending: true });
  if (readError) throw new Error(readError.message || "read_failed");

  // Keep the newest devices: drop the oldest so this one fits under the cap.
  const excess = (others || []).length - (MAX_SUBSCRIPTIONS_PER_USER - 1);
  if (excess > 0) {
    const stale = others.slice(0, excess).map((r) => r.endpoint);
    const { error } = await supabase.from("push_subscriptions").delete().eq("user_id", userId).in("endpoint", stale);
    if (error) throw new Error(error.message || "trim_failed");
  }

  const { error } = await supabase
    .from("push_subscriptions")
    .upsert({ user_id: userId, endpoint, p256dh, auth, failure_count: 0 }, { onConflict: "endpoint" });
  if (error) throw new Error(error.message || "upsert_failed");
  return res.status(200).json({ ok: true });
}

async function unsubscribe(res, deps, userId, body) {
  const endpoint = typeof body?.endpoint === "string" ? body.endpoint.slice(0, MAX_ENDPOINT_LENGTH) : "";
  if (!endpoint) return res.status(400).json({ ok: false, error: "Lipsește endpoint-ul" });
  const supabase = deps.getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ ok: false, error: "Clientul Supabase nu este disponibil" });
  const { error } = await supabase.from("push_subscriptions").delete().eq("user_id", userId).eq("endpoint", endpoint);
  if (error) throw new Error(error.message || "delete_failed");
  return res.status(200).json({ ok: true });
}

async function sendTest(res, deps, userId) {
  const vapid = deps.getVapidConfig();
  if (!vapid) return res.status(503).json({ ok: false, error: "Notificările push nu sunt configurate" });
  if (!(await withinLimit(deps, userId, "push-test", TEST_MAX_PER_HOUR))) {
    return res.status(429).json({ ok: false, error: "Prea multe notificări de test. Încearcă mai târziu." });
  }
  const supabase = deps.getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ ok: false, error: "Clientul Supabase nu este disponibil" });
  const { data, error } = await supabase
    .from("push_subscriptions")
    .select("endpoint, p256dh, auth, failure_count")
    .eq("user_id", userId);
  if (error) throw new Error(error.message || "read_failed");
  const result = await sendToSubscriptions({
    supabase,
    subscriptions: data || [],
    payload: {
      title: "Footy Predictor",
      body: "Notificările push funcționează pe acest dispozitiv.",
      url: "/",
      tag: "push-test"
    },
    vapid,
    sendNotification: deps.sendNotification
  });
  return res.status(200).json({ ok: true, ...result });
}

export async function handlePushApi(req, res, deps = defaultDeps) {
  res.setHeader?.("Cache-Control", "no-store");
  const method = String(req.method || "").toUpperCase();

  if (method === "GET") {
    const vapid = deps.getVapidConfig();
    return res.status(200).json({ ok: true, configured: Boolean(vapid), publicKey: vapid ? vapid.publicKey : null });
  }
  if (method !== "POST" && method !== "DELETE") {
    return res.status(405).json({ ok: false, error: "Metodă nepermisă" });
  }

  const body = parseJsonBody(req.body);
  if (body === null) return res.status(400).json({ ok: false, error: "Corp invalid" });

  try {
    const userId = await requireUser(req, res, deps);
    if (!userId) return res;
    if (method === "DELETE") return await unsubscribe(res, deps, userId, body);
    if (String(req.query?.action || "") === "test") return await sendTest(res, deps, userId);
    return await subscribe(req, res, deps, userId, body);
  } catch (error) {
    console.warn("[push.api_failed]", error?.message || "unknown_error");
    return res.status(500).json({ ok: false, error: "Operațiunea push a eșuat" });
  }
}
