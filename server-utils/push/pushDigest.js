/**
 * Daily push digest — run at the end of every warm-predict cron (3x/day).
 *
 * Each subscribed user gets AT MOST one notification per run, sent to all of
 * their devices, listing the strong upcoming picks (the same ≥70 "safe" bar and
 * display-odds floor the email alerts use) that no earlier push announced.
 *
 * Reads only promoted predictions_history columns — never raw_payload, whose
 * bulk reads have timed out and exhausted the database before.
 * The text names the matches only: no pick and no probability, so a lock-screen
 * preview shows nothing a subscription tier would hide inside the app.
 */

import { passesMinDisplayOdds } from "../predictionDisplayGate.js";
import { defaultSendNotification, sendToSubscriptions } from "./pushSender.js";

export const DIGEST_MAX_ITEMS = 5;
const SAFE_CONFIDENCE = 70;
const LOOKBACK_HOURS = 6;
const LOG_LOOKBACK_HOURS = 72;
const MAX_PREDICTIONS = 500;
const BODY_MATCHES = 3;
/** PostgREST caps a response at its max-rows: page explicitly so nobody is dropped. */
const SUBSCRIPTION_PAGE_SIZE = 1000;
/** ~37 chars per uuid: 100 ids keep an in() filter well under URL limits. */
const IN_CHUNK = 100;

export function selectDigestPicks({ favoriteLeagues, rows, alreadySent, now }) {
  const leagues = new Set((favoriteLeagues || []).map(Number));
  return (rows || [])
    .filter((r) => leagues.size === 0 || leagues.has(Number(r.league_id)))
    .filter((r) => Number(r.recommended_confidence) >= SAFE_CONFIDENCE)
    .filter((r) => {
      const kickoff = Date.parse(r.kickoff_at);
      return Number.isFinite(kickoff) && kickoff > now;
    })
    .filter((r) => passesMinDisplayOdds({ recommended: { odd: r.recommended_odd ?? undefined } }))
    .filter((r) => !alreadySent.has(Number(r.fixture_id)))
    .slice()
    .sort((a, b) => Number(b.recommended_confidence) - Number(a.recommended_confidence))
    .slice(0, DIGEST_MAX_ITEMS);
}

export function buildDigestPayload(picks) {
  const n = picks.length;
  const title = n === 1 ? "1 meci cu încredere ridicată" : `${n} meciuri cu încredere ridicată`;
  const names = picks.slice(0, BODY_MATCHES).map((p) => `${p.home_team} – ${p.away_team}`);
  const rest = n - names.length;
  const body = rest > 0 ? `${names.join(", ")} și încă ${rest}` : names.join(", ");
  return { title, body, url: "/", tag: "daily-picks" };
}

function groupBy(rows, key) {
  const map = new Map();
  for (const r of rows || []) {
    const k = String(r[key]);
    map.set(k, [...(map.get(k) || []), r]);
  }
  return map;
}

async function read(promise, what) {
  const { data, error } = await promise;
  if (error) throw new Error(`${what}: ${error.message || "read_failed"}`);
  return data || [];
}

function chunks(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

async function readInChunks(ids, buildQuery, what) {
  const parts = [];
  for (const part of chunks(ids, IN_CHUNK)) parts.push(...(await read(buildQuery(part), what)));
  return parts;
}

async function readAllSubscriptions(supabase, pageSize) {
  const rows = [];
  for (let from = 0; ; from += pageSize) {
    const page = await read(
      supabase
        .from("push_subscriptions")
        .select("id, user_id, endpoint, p256dh, auth, failure_count")
        .order("id", { ascending: true })
        .range(from, from + pageSize - 1),
      "push_subscriptions"
    );
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

export async function dispatchPushDigests({
  supabase,
  vapid,
  now = Date.now(),
  sendNotification = defaultSendNotification,
  deadlineAt = Infinity,
  subscriptionPageSize = SUBSCRIPTION_PAGE_SIZE
}) {
  const result = { users: 0, notified: 0, devices: 0, removed: 0, failed: 0 };

  const subs = await readAllSubscriptions(supabase, subscriptionPageSize);
  if (!subs.length) return result;
  const subsByUser = groupBy(subs, "user_id");
  const userIds = [...subsByUser.keys()];

  const profiles = await readInChunks(
    userIds,
    (ids) => supabase.from("profiles").select("user_id, favorite_leagues, notify_safe, is_blocked").in("user_id", ids),
    "profiles"
  );
  const eligible = profiles.filter((p) => p.is_blocked !== true && p.notify_safe !== false);
  if (!eligible.length) return result;

  const predictions = await read(
    supabase
      .from("predictions_history")
      .select("fixture_id, league_id, home_team, away_team, kickoff_at, recommended_confidence, recommended_odd")
      .gte("saved_at", new Date(now - LOOKBACK_HOURS * 3600e3).toISOString())
      .gt("kickoff_at", new Date(now).toISOString())
      .gte("recommended_confidence", SAFE_CONFIDENCE)
      .order("recommended_confidence", { ascending: false })
      .limit(MAX_PREDICTIONS),
    "predictions_history"
  );
  if (!predictions.length) return result;

  const logs = await readInChunks(
    eligible.map((p) => p.user_id),
    (ids) =>
      supabase
        .from("notification_dispatch_log")
        .select("user_id, fixture_id")
        .eq("channel", "push")
        .in("user_id", ids)
        .gte("created_at", new Date(now - LOG_LOOKBACK_HOURS * 3600e3).toISOString()),
    "notification_dispatch_log"
  );
  const sentByUser = groupBy(logs, "user_id");

  for (const profile of eligible) {
    // Never outlive the cron: users not reached now are picked up by the next run.
    if (Date.now() >= deadlineAt) {
      result.truncated = true;
      break;
    }
    const userId = String(profile.user_id);
    result.users += 1;
    const alreadySent = new Set((sentByUser.get(userId) || []).map((r) => Number(r.fixture_id)));
    const picks = selectDigestPicks({ favoriteLeagues: profile.favorite_leagues, rows: predictions, alreadySent, now });
    if (!picks.length) continue;

    const delivery = await sendToSubscriptions({
      supabase,
      subscriptions: subsByUser.get(userId) || [],
      payload: buildDigestPayload(picks),
      vapid,
      sendNotification
    });
    result.devices += delivery.sent;
    result.removed += delivery.removed;
    result.failed += delivery.failed;
    if (delivery.sent > 0) result.notified += 1;

    const status = delivery.sent > 0 ? "sent" : "error";
    const { error } = await supabase.from("notification_dispatch_log").upsert(
      picks.map((p) => ({
        user_id: userId,
        fixture_id: Number(p.fixture_id),
        notification_type: "safe",
        channel: "push",
        status,
        detail: status === "error" ? `devices_failed:${delivery.failed} removed:${delivery.removed}` : null
      })),
      { onConflict: "user_id,fixture_id,notification_type,channel" }
    );
    if (error) console.warn("[push.digest_log_failed]", error.message || "db_error");
  }
  return result;
}

/**
 * Cron entry point: never throws, so a push failure can never turn a good
 * warm-predict run into a failed one. Returns a summary for the cron response.
 */
export async function runPushDigestSafely(deps = {}) {
  const { getVapidConfig, getSupabaseAdmin, sendNotification, now, deadlineAt } = deps;
  try {
    const vapid = getVapidConfig();
    if (!vapid) return { skipped: true, reason: "push_not_configured" };
    const supabase = getSupabaseAdmin();
    if (!supabase) return { skipped: true, reason: "supabase_not_configured" };
    const result = await dispatchPushDigests({ supabase, vapid, now, sendNotification, deadlineAt });
    return { ok: true, ...result };
  } catch (error) {
    console.warn("[push.digest_failed]", error?.message || "unknown_error");
    return { ok: false, error: error?.message || "push_digest_failed" };
  }
}
