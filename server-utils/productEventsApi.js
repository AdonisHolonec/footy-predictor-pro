/**
 * Product events — first-party measurement of what people do in the app
 * (variant A, migration 073). Mounted on /api/alerts?view=events, like presence,
 * because api/ sits at the twelve-function budget.
 *
 * Privacy and abuse posture, deliberately the same as presence:
 *  - The table is service-role only; nothing in the browser can read it.
 *  - Identity is resolved here from the session, never taken from the body.
 *    Anonymous visitors are keyed by a hash of their client session token
 *    (`visitorKeyFor`), never the token itself and never the IP.
 *  - Only allow-listed events and allow-listed props with validated values are
 *    stored, so the table can never become a sink for arbitrary client data.
 *  - Every write is rate-limited: signed-in callers per account, anonymous
 *    visitors per IP (existing hourly limiters). Unlike presence, each request
 *    inserts new rows, so an unlimited signed-in loop would flood the table.
 *  - The answer is 204 whatever happens to the write: measurement must never be
 *    able to break, slow down or probe the page.
 *  - The one read, GET scope=admin, is admin-only (assertAdmin first) and returns
 *    counts computed in SQL (migration 074), never rows or visitor keys.
 */

import { assertAdmin, getRequester } from "./authAdmin.js";
import { checkAnonymousRateLimit, checkUserRateLimit } from "./anonymousRateLimit.js";
import { getSupabaseAdmin } from "./supabaseAdmin.js";
import { VISITOR_HEADER, visitorKeyFor } from "./presenceApi.js";

const EVENTS_TABLE = "product_events";

/** One client flush carries at most this many events; the rest are dropped. */
export const MAX_EVENTS_PER_REQUEST = 20;

/** Same retention as daily_access (071). */
export const PRODUCT_EVENTS_RETENTION_DAYS = 90;

const CLEANUP_MAX_ROWS = 1000;
const CLEANUP_SAMPLE_RATE = 0.02;
const RATE_NAMESPACE = "product-events";
/**
 * Hourly flushes. The tracker batches a burst into one flush, so an active hour
 * is a few dozen flushes; each flush is at most MAX_EVENTS_PER_REQUEST rows.
 * Anonymous is per IP (shared by NAT, cheap to rotate), so it is kept tighter.
 */
const USER_MAX_FLUSHES_PER_HOUR = 120;
const ANON_MAX_FLUSHES_PER_HOUR = 60;

const isPositiveInt = (v) => Number.isSafeInteger(v) && v > 0;
const isSmallCount = (v) => Number.isSafeInteger(v) && v >= 0 && v <= 1000;
const isToken = (v) => typeof v === "string" && /^[a-z0-9_-]{1,64}$/.test(v);

/** Validator per allowed prop name. */
const PROP_VALIDATORS = {
  fixtureId: isPositiveInt,
  count: isSmallCount,
  legs: isSmallCount,
  source: isToken,
  plan: isToken,
  channel: isToken,
  variant: isToken
};

/** The allow-list: event name -> the props it may carry. */
export const PRODUCT_EVENTS = Object.freeze({
  match_open: ["fixtureId", "source"],
  predict_run: ["count"],
  value_engine_view: ["fixtureId"],
  watchlist_add: ["fixtureId"],
  watchlist_remove: ["fixtureId"],
  ticket_build: ["legs", "variant"],
  pricing_view: ["source", "plan"],
  upgrade_click: ["plan", "source"],
  referral_share: ["channel"]
});

/**
 * The admin funnels (migration 074). Defined here, next to the allow-list, so a
 * step can never name an event the endpoint refuses to record. Strict: a step
 * counts only visitors who also did every earlier step in the window.
 */
export const FUNNELS = Object.freeze([
  Object.freeze({ id: "discovery", steps: Object.freeze(["match_open", "value_engine_view", "watchlist_add"]) }),
  Object.freeze({ id: "monetization", steps: Object.freeze(["pricing_view", "upgrade_click"]) })
]);

/** Windows the admin may pick; anything else falls back to the default. */
const SUMMARY_DAYS = Object.freeze([7, 30, 90]);
const SUMMARY_DEFAULT_DAYS = 30;

function sanitizeProps(allowed, props) {
  const source = props && typeof props === "object" && !Array.isArray(props) ? props : {};
  const out = {};
  for (const key of allowed) {
    const value = source[key];
    if (value !== undefined && PROP_VALIDATORS[key](value)) out[key] = value;
  }
  return out;
}

/** Keeps known events with validated props only, capped per request. */
export function sanitizeEvents(events) {
  if (!Array.isArray(events)) return [];
  const out = [];
  for (const item of events) {
    if (out.length >= MAX_EVENTS_PER_REQUEST) break;
    if (!item || typeof item !== "object") continue;
    const allowed = Object.prototype.hasOwnProperty.call(PRODUCT_EVENTS, item.event)
      ? PRODUCT_EVENTS[item.event]
      : null;
    if (!allowed) continue;
    out.push({ event: item.event, props: sanitizeProps(allowed, item.props) });
  }
  return out;
}

function parseBody(body) {
  if (typeof body !== "string") return { ok: true, value: body ?? {} };
  try {
    return { ok: true, value: JSON.parse(body) };
  } catch {
    return { ok: false };
  }
}

const defaultDeps = {
  assertAdmin,
  getRequester,
  getSupabaseAdmin,
  checkAnonymousRateLimit,
  checkUserRateLimit,
  shouldSweep: () => Math.random() < CLEANUP_SAMPLE_RATE
};

async function mayRecord(req, userId, deps) {
  try {
    const verdict = userId
      ? await deps.checkUserRateLimit(userId, { namespace: RATE_NAMESPACE, maxPerHour: USER_MAX_FLUSHES_PER_HOUR })
      : await deps.checkAnonymousRateLimit(req, { namespace: RATE_NAMESPACE, maxPerHour: ANON_MAX_FLUSHES_PER_HOUR });
    if (verdict?.ok === false) {
      // No identifiers in the log line: the count of these is the abuse signal.
      console.warn("[product_events.rate_limited]", userId ? "user" : "anonymous");
      return false;
    }
    return true;
  } catch {
    // A failing limiter is not a reason to fail or to drop the request silently
    // in a way that differs from success; it is simply not counted as abuse.
    return true;
  }
}

async function sweep(supabase) {
  try {
    const { error } = await supabase.rpc("cleanup_product_events", {
      p_retention_days: PRODUCT_EVENTS_RETENTION_DAYS,
      p_max_rows: CLEANUP_MAX_ROWS
    });
    if (error) console.warn("[product_events.cleanup_failed]", error.message || "rpc_error");
  } catch (error) {
    console.warn("[product_events.cleanup_failed]", error?.message || "cleanup_error");
  }
}

function summaryDays(raw) {
  const n = Number(raw);
  return SUMMARY_DAYS.includes(n) ? n : SUMMARY_DEFAULT_DAYS;
}

async function rpcRows(supabase, name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message || `${name}_failed`);
  return Array.isArray(data) ? data : [];
}

/**
 * GET ?view=events&scope=admin — counts only, never rows (migration 074).
 * assertAdmin runs before anything is read.
 */
async function handleSummary(req, res, deps) {
  // Every answer from this read, refusals included, is private to the caller.
  res.setHeader?.("Cache-Control", "no-store");
  const admin = await deps.assertAdmin(req);
  if (!admin.ok) {
    const status = admin.status || 403;
    // A server-side failure inside the admin check can carry a database detail:
    // answer it with a fixed sentence; only 4xx refusals keep their own words.
    const error = status >= 500 ? "Verificarea accesului a eșuat" : admin.error || "Neautorizat";
    return res.status(status).json({ ok: false, error });
  }
  const supabase = deps.getSupabaseAdmin();
  if (!supabase) return res.status(500).json({ ok: false, error: "Clientul Supabase nu este disponibil" });

  const days = summaryDays(req.query?.days);
  try {
    const [totalRows, ...funnelRows] = await Promise.all([
      rpcRows(supabase, "product_events_totals", { p_days: days }),
      ...FUNNELS.map((f) => rpcRows(supabase, "product_events_funnel", { p_steps: [...f.steps], p_days: days }))
    ]);
    const byEvent = new Map(totalRows.map((r) => [r.event, r]));
    const totals = Object.keys(PRODUCT_EVENTS).map((event) => {
      const r = byEvent.get(event);
      return {
        event,
        events: Number(r?.events ?? 0),
        visitors: Number(r?.visitors ?? 0),
        signedInVisitors: Number(r?.signed_in_visitors ?? 0)
      };
    });
    const funnels = FUNNELS.map((f, i) => {
      const byStep = new Map(funnelRows[i].map((r) => [Number(r.step), Number(r.visitors ?? 0)]));
      return { id: f.id, steps: f.steps.map((event, k) => ({ event, visitors: byStep.get(k + 1) ?? 0 })) };
    });
    return res.status(200).json({ ok: true, days, totals, funnels });
  } catch (error) {
    console.warn("[product_events.summary_failed]", error?.message || "unknown_error");
    return res.status(500).json({ ok: false, error: "Nu am putut citi rezumatul evenimentelor" });
  }
}

export async function handleProductEventsApi(req, res, deps = defaultDeps) {
  const method = String(req.method || "").toUpperCase();
  if (method === "GET" && String(req.query?.scope || "") === "admin") {
    return handleSummary(req, res, deps);
  }
  if (method !== "POST") {
    return res.status(405).json({ ok: false, error: "Metodă nepermisă" });
  }

  const parsed = parseBody(req.body);
  if (!parsed.ok) return res.status(400).json({ ok: false, error: "Corp invalid" });

  const events = sanitizeEvents(parsed.value?.events);
  if (events.length === 0) return res.status(204).end();

  try {
    const requester = await deps.getRequester(req);
    const userId = requester?.ok ? String(requester.user.id) : null;
    const visitorKey = visitorKeyFor({ userId, visitorToken: req.headers?.[VISITOR_HEADER] });
    if (!visitorKey) return res.status(204).end();
    if (!(await mayRecord(req, userId, deps))) return res.status(204).end();

    const supabase = deps.getSupabaseAdmin();
    if (!supabase) return res.status(204).end();

    const rows = events.map(({ event, props }) => ({ event, user_id: userId, visitor_key: visitorKey, props }));
    const { error } = await supabase.from(EVENTS_TABLE).insert(rows);
    if (error) console.warn("[product_events.insert_failed]", error.message || "insert_error");

    if (deps.shouldSweep()) await sweep(supabase);
  } catch (error) {
    console.warn("[product_events.failed]", error?.message || "unknown_error");
  }
  return res.status(204).end();
}
