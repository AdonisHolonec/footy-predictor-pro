/**
 * Push digest — run at the end of every daytime warm-predict cron (3x/day), and once in the
 * morning for the day's own matches: their predictions are made before anyone is awake.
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

import { PUSH_LEVEL } from "./pushLevel.js";
import { calendarDateKeyEuropeBucharest, hourEuropeBucharest, shiftCalendarDate, todayCalendarEuropeBucharest } from "../fixtureCalendarDateKey.js";
import { SAFE_CONFIDENCE, passesMinDisplayOdds } from "../predictionDisplayGate.js";
import { defaultSendNotification, sendToSubscriptions } from "./pushSender.js";
import { SUBSCRIPTION_PAGE_SIZE, groupBy, read, readAllSubscriptions, readInChunks } from "./pushRecipients.js";

export const DIGEST_MAX_ITEMS = 5;
const LOOKBACK_HOURS = 6;
const LOG_LOOKBACK_HOURS = 72;
const MAX_PREDICTIONS = 500;
const BODY_MATCHES = 3;
const MORNING_FIRST_HOUR = 10;
const MORNING_LAST_HOUR = 12;
const MORNING_CLAIM_TTL_SEC = 86_400;
const MORNING_BUDGET_MS = 60_000;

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

const kickoffTime = new Intl.DateTimeFormat("ro-RO", { timeZone: "Europe/Bucharest", hour: "2-digit", minute: "2-digit" });
const kickoffDay = new Intl.DateTimeFormat("ro-RO", { timeZone: "Europe/Bucharest", day: "numeric", month: "long" });

/** "Azi 20:45": the matches announced can be today's or those of the days ahead. */
function kickoffLabel(kickoffAt, now) {
  const kickoff = new Date(kickoffAt);
  const today = calendarDateKeyEuropeBucharest(new Date(now).toISOString());
  const date = calendarDateKeyEuropeBucharest(kickoff.toISOString());
  const day = ["Azi", "Mâine", "Poimâine"].find((_, ahead) => shiftCalendarDate(today, ahead) === date);
  return `${day ?? kickoffDay.format(kickoff)} ${kickoffTime.format(kickoff)}`;
}

export function buildDigestPayload(picks, now) {
  const n = picks.length;
  const title = n === 1 ? "⚽ Un meci cu încredere ridicată" : `⚽ ${n} meciuri cu încredere ridicată`;
  const matches = [...picks]
    .sort((a, b) => Date.parse(a.kickoff_at) - Date.parse(b.kickoff_at))
    .slice(0, BODY_MATCHES)
    .map((p) => `${kickoffLabel(p.kickoff_at, now)}, ${p.home_team} – ${p.away_team}`);
  const rest = n - matches.length;
  const body = [...matches, ...(rest > 0 ? [`și încă ${rest}`] : [])].join("\n");
  return { title, body, url: "/", tag: "daily-picks", level: PUSH_LEVEL.INFO };
}

export async function dispatchPushDigests({
  supabase,
  vapid,
  now = Date.now(),
  sendNotification = defaultSendNotification,
  deadlineAt = Infinity,
  onlyDay = null,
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

  const upcoming = await read(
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
  const predictions = onlyDay ? upcoming.filter((row) => calendarDateKeyEuropeBucharest(row.kickoff_at) === onlyDay) : upcoming;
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
      payload: buildDigestPayload(picks, now),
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
  const { getVapidConfig, getSupabaseAdmin, sendNotification, now, deadlineAt, onlyDay } = deps;
  try {
    const vapid = getVapidConfig();
    if (!vapid) return { skipped: true, reason: "push_not_configured" };
    const supabase = getSupabaseAdmin();
    if (!supabase) return { skipped: true, reason: "supabase_not_configured" };
    const result = await dispatchPushDigests({ supabase, vapid, now, sendNotification, deadlineAt, onlyDay });
    return { ok: true, ...result };
  } catch (error) {
    console.warn("[push.digest_failed]", error?.message || "unknown_error");
    return { ok: false, error: error?.message || "push_digest_failed" };
  }
}

/**
 * The morning digest, from the hourly daytime slot: today's strong matches, once, from 10:00
 * Bucharest time. The morning run itself stays silent, because it ends before seven.
 * Matches told here are in the dispatch log, so the later digests carry only new ones.
 */
export async function runMorningDigestSafely({ kv, now = Date.now(), ...deps }) {
  const hour = hourEuropeBucharest(now);
  if (hour < MORNING_FIRST_HOUR || hour > MORNING_LAST_HOUR) return { skipped: true, reason: "not_the_hour" };
  try {
    const today = todayCalendarEuropeBucharest(new Date(now));
    const claim = `footy_push_morning_digest:${today}`;
    if (!(await kv.set(claim, 1, { nx: true, ex: MORNING_CLAIM_TTL_SEC }))) return { skipped: true, reason: "already_sent" };
    const result = await runPushDigestSafely({ ...deps, now, onlyDay: today, deadlineAt: Date.now() + MORNING_BUDGET_MS });
    // Nothing left: the predictions may be late, so the next hour looks again.
    if (!result.notified) await kv.del(claim);
    return result;
  } catch (error) {
    console.warn("[push.morning_digest_failed]", error?.message || "unknown_error");
    return { ok: false, error: error?.message || "push_morning_digest_failed" };
  }
}
