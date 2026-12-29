/**
 * The morning after a very good day: "yesterday, 86.4% of the predictions won".
 *
 * The figure is the one Statistics shows for a day (computeLastNDaysAccuracy): every
 * checked market of every match, full wins out of full results. It covers all leagues,
 * and the text says so, because a user's own Statistics page covers only theirs.
 *
 * Runs in the hourly daytime slot and speaks once, from 10:00 Bucharest time. If the
 * results of the evening are late it tries again until noon, then lets the day go.
 */

import { PUSH_LEVEL } from "./pushLevel.js";
import { aggregateCardMarketStats } from "../cardMarketSettlement.js";
import { calendarDateKeyEuropeBucharest } from "../fixtureCalendarDateKey.js";
import { passesMinDisplayOdds } from "../predictionDisplayGate.js";
import { AGGREGATE_STATS_SELECT, rehydrateAggregateRow } from "../predictionsHistory.js";
import { roCount } from "../publicPages/publicPageText.js";
import { TERMINAL_NON_FINAL_STATUSES } from "../unsettledVerdict.js";
import { read } from "./pushRecipients.js";
import { broadcastPush } from "./pushTicketEvents.js";

/** Told only above this share of won predictions, in percent. */
export const DAY_RECORD_MIN_RATE = 82;
/** About five matches: below it, one lucky match would make a "great day". */
export const DAY_RECORD_MIN_SETTLED = 20;
const FIRST_HOUR = 10;
const LAST_HOUR = 12;
/** A share computed before the evening's results is not the day's share. */
const MAX_OPEN_SHARE = 0.1;
const DAY_MS = 86_400_000;
const CLAIM_TTL_SEC = 3 * 86_400;
const MAX_ROWS = 1000;
const SEND_BUDGET_MS = 60_000;

const CLOSED = new Set(["FT", "AET", "PEN", ...TERMINAL_NON_FINAL_STATUSES]);
const TIME_ZONE = "Europe/Bucharest";
const hourInBucharest = (now) =>
  Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: TIME_ZONE }).format(new Date(now)));

/** The day's record, or null while too many of its matches are still open. */
export function dayRecord(rows, day) {
  const ofDay = rows.filter(
    (row) => calendarDateKeyEuropeBucharest(row.kickoff_at) === day && passesMinDisplayOdds({ recommended: { odd: row.recommended_odd } })
  );
  const open = ofDay.filter((row) => !CLOSED.has(String(row.match_status || "").toUpperCase())).length;
  if (open > ofDay.length * MAX_OPEN_SHARE) return null;
  const { wins, settled, winRate } = aggregateCardMarketStats(ofDay.map(rehydrateAggregateRow));
  return { day, wins, settled, winRate };
}

/** The won predictions only; the full count is one tap away, in Statistics. */
export function buildDayRecordPayload({ day, wins, winRate }) {
  const date = new Intl.DateTimeFormat("ro-RO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(`${day}T12:00:00Z`)
  );
  return {
    // Rounded down: 82.96 must not read as a rounder number than the day earned.
    title: `🔥 ${(Math.floor(winRate * 10) / 10).toFixed(1)}% reușită ieri`,
    body: `✅ ${roCount(wins, "predicție câștigată", "predicții câștigate")} în toate ligile\nAm ales inspirat ${date}. Vezi-le în Statistici.`,
    url: "/workspace/performance",
    tag: "day-record",
    level: PUSH_LEVEL.TOP
  };
}

/** Cron entry point. Never throws. */
export async function runDayRecordSafely({ kv, getVapidConfig, getSupabaseAdmin, sendNotification, now = Date.now() }) {
  try {
    const hour = hourInBucharest(now);
    if (hour < FIRST_HOUR || hour > LAST_HOUR) return { skipped: true, reason: "not_the_hour" };
    const vapid = getVapidConfig();
    if (!vapid) return { skipped: true, reason: "push_not_configured" };
    const supabase = getSupabaseAdmin();
    if (!supabase) return { skipped: true, reason: "supabase_not_configured" };

    const day = calendarDateKeyEuropeBucharest(new Date(now - DAY_MS).toISOString());
    const rows = await read(
      supabase
        .from("predictions_history")
        .select(`${AGGREGATE_STATS_SELECT}, kickoff_at, recommended_odd`)
        .gte("kickoff_at", new Date(now - 2 * DAY_MS).toISOString())
        .lte("kickoff_at", new Date(now).toISOString())
        .limit(MAX_ROWS),
      "predictions_history"
    );
    const record = dayRecord(rows, day);
    if (!record) return { ok: true, day, waiting: true };
    if (record.settled < DAY_RECORD_MIN_SETTLED || !(record.winRate > DAY_RECORD_MIN_RATE)) return { ok: true, day, told: false };

    // Claimed before sending: two overlapping runs must not both speak.
    const claim = `footy_push_day_record:${day}`;
    if (!(await kv.set(claim, 1, { nx: true, ex: CLAIM_TTL_SEC }))) return { ok: true, day, told: false };
    const delivery = await broadcastPush({
      supabase,
      vapid,
      payload: buildDayRecordPayload(record),
      sendNotification,
      deadlineAt: Date.now() + SEND_BUDGET_MS
    });
    // Nobody heard it: leave it for the next hour.
    if (!delivery.devices && delivery.failed) await kv.del(claim);
    return { ok: true, day, told: delivery.devices > 0, ...delivery };
  } catch (error) {
    console.warn("[push.day_record_failed]", error?.message || "unknown_error");
    return { ok: false, error: error?.message || "push_day_record_failed" };
  }
}
