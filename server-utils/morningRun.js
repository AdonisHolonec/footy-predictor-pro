/**
 * The morning run: the predictions of today and the next two days, for the main leagues and
 * the ones people chose for themselves.
 *
 * One request covers one day, so each day has a function's whole time to itself. A day is
 * predicted in batches of whole leagues; when the time runs out, the leagues left over are
 * the ones that already have predictions, and they keep them.
 */

import { cronLeagueIds } from "./cronLeagueIds.js";
import { forecastWindowDays } from "./forecastWindow.js";
import { logWarn } from "./observability/logger.js";
import { calendarDateKeyEuropeBucharest, shiftCalendarDate, todayCalendarEuropeBucharest } from "./fixtureCalendarDateKey.js";

/** Today, tomorrow and the day after: the widest window any plan can open. */
export const MORNING_DAYS = forecastWindowDays("ultra");
/** What an admin starts by hand is told apart from the cron in the log. */
export const MORNING_SOURCE = { cron: "morning_run", admin: "admin_run" };

/** Someone can pick every league there is; past this many, the least chosen wait for a person to ask. */
const MAX_LEAGUES = 40;
const BATCH_MATCHES = 25;
/** A batch started later than this could outlive the function (300s). */
const LAST_BATCH_START_MS = 150_000;

/** The main leagues, then the others by how many people chose them. */
export async function morningLeagueIds(supabase) {
  const main = cronLeagueIds();
  try {
    const { data, error } = await supabase.from("profiles").select("favorite_leagues, is_blocked").limit(1000);
    if (error) throw new Error(error.message);
    const chosenBy = new Map();
    for (const { favorite_leagues, is_blocked } of data) {
      if (is_blocked) continue;
      for (const id of new Set((favorite_leagues ?? []).map(Number))) {
        if (Number.isInteger(id) && id > 0) chosenBy.set(id, (chosenBy.get(id) ?? 0) + 1);
      }
    }
    const chosen = [...chosenBy].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([id]) => id);
    return [...new Set([...main, ...chosen])].slice(0, Math.max(main.length, MAX_LEAGUES));
  } catch (error) {
    // The main leagues do not wait for the rest.
    logWarn("morning_run.leagues_failed", { error: error?.message });
    return main;
  }
}

/** `?day=` as 0, 1 or 2; null when it is anything else. */
export function parseMorningDay(raw) {
  const day = Number(raw ?? 0);
  return Number.isInteger(day) && day >= 0 && day < MORNING_DAYS ? day : null;
}

/**
 * Whole leagues, grouped so no batch goes past BATCH_MATCHES unless one league does alone.
 * Leagues nobody has predicted yet come first; without matches they are left out.
 * @param {Array<{leagueId: number, fixtures: number}>} leagues
 * @param {Set<number>} covered leagues that already have predictions for the day
 */
export function planBatches(leagues, covered = new Set(), size = BATCH_MATCHES) {
  const withMatches = leagues.filter((l) => l.fixtures > 0);
  const ordered = [...withMatches.filter((l) => !covered.has(l.leagueId)), ...withMatches.filter((l) => covered.has(l.leagueId))];
  const batches = [];
  let room = 0;
  for (const { leagueId, fixtures } of ordered) {
    if (!batches.length || fixtures > room) {
      batches.push([]);
      room = size;
    }
    batches.at(-1).push(leagueId);
    room -= fixtures;
  }
  return batches;
}

/** Only decides the order, so an unreadable table costs nothing but the order. */
async function readCoveredLeagues(supabase, date) {
  try {
    const { data } = await supabase
      .from("predictions_history")
      .select("league_id")
      .gte("kickoff_at", `${date}T00:00:00Z`)
      .lte("kickoff_at", `${date}T23:59:59Z`)
      .limit(1000);
    return new Set((data ?? []).map((row) => Number(row.league_id)));
  } catch {
    return new Set();
  }
}

/**
 * Predicts one day, batch after batch.
 * @param {(leagueIds: number[]) => Promise<{ok: boolean, status: number, body: any}>} predict
 */
export async function predictDay({ date, warmed, supabase, predict, startedAtMs, now = Date.now }) {
  const batches = planBatches(warmed, await readCoveredLeagues(supabase, date));
  const result = { ok: true, status: 200, body: [], leaguesLeft: 0 };
  for (const [index, leagueIds] of batches.entries()) {
    if (index > 0 && now() - startedAtMs > LAST_BATCH_START_MS) {
      result.leaguesLeft = batches.slice(index).flat().length;
      break;
    }
    const answer = await predict(leagueIds);
    if (answer.ok && Array.isArray(answer.body)) result.body.push(...answer.body);
    // One batch failing takes nothing away from the others, but the run is not a success.
    else Object.assign(result, { ok: false, status: answer.status, error: answer.body?.error ?? null });
  }
  return result;
}

/** What is ready for each day, and when it was last worked on. For the admin panel; counts only. */
export async function readPredictionsReady(supabase, now = Date.now()) {
  const today = todayCalendarEuropeBucharest(new Date(now));
  const dates = Array.from({ length: MORNING_DAYS }, (_, day) => shiftCalendarDate(today, day));
  const [leagueIds, rows, runs] = await Promise.all([
    morningLeagueIds(supabase),
    supabase
      .from("predictions_history")
      .select("kickoff_at")
      // Wider than the three Bucharest days on both sides; the exact day is decided below.
      .gte("kickoff_at", `${shiftCalendarDate(today, -1)}T00:00:00Z`)
      .lte("kickoff_at", `${shiftCalendarDate(today, MORNING_DAYS)}T00:00:00Z`)
      .limit(1000),
    supabase
      .from("history_sync_log")
      .select("ran_at")
      .in("source", Object.values(MORNING_SOURCE))
      .eq("ok", true)
      .order("ran_at", { ascending: false })
      .limit(1)
  ]);
  if (rows.error || runs.error) throw new Error((rows.error || runs.error).message);
  const matches = new Map(dates.map((date) => [date, 0]));
  for (const { kickoff_at } of rows.data) {
    const date = calendarDateKeyEuropeBucharest(kickoff_at);
    if (matches.has(date)) matches.set(date, matches.get(date) + 1);
  }
  return {
    leagues: leagueIds.length,
    days: dates.map((date) => ({ date, matches: matches.get(date) })),
    lastRunAt: runs.data[0]?.ran_at ?? null
  };
}
