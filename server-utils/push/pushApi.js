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

function isPushHost(hostname) {
  const host = hostname.toLowerCase();
  return PUSH_HOSTS.has(host) || PUSH_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix) && host.length > suffix.length);
}

function isKey(value, min, max) {
  return typeof value === "string" && value.length >= min && value.length <= max && BASE64URL.test(value);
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
  if (!isPushHost(url.hostname)) return { ok: false };
  const p256dh = input?.keys?.p256dh;
  const auth = input?.keys?.auth;
  // P-256 public key: 65 bytes -> 87 base64url chars; auth secret: 16 bytes -> 22.
  if (!isKey(p256dh, 80, 200) || !isKey(auth, 16, 64)) return { ok: false };
  return { ok: true, value: { endpoint, p256dh, auth } };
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
