/**
 * "We got it right": a finished match where our recommendation AND its three-pick bet builder
 * came out. Told once by push to every subscribed user, and shown on Today for a day.
 *
 * Two occasions:
 *  - during the day, a standout: fair odds and almost every other pick of the match right too;
 *  - every morning, the best of yesterday: of all the matches where both came out, the one
 *    with the highest odds, and how many more there were.
 *
 * What counts is what the app itself shows: the legs come from the same specialBet.js the
 * match screen renders, graded on the official totals. The text states the odds of the
 * recommendation only. A bet builder's multiplied odds are not a price anyone was offered:
 * picks of one match depend on each other (both teams scoring already means over 1.5).
 *
 * Runs hourly in the daytime. One match at a time and SUCCESS_GAP between two, so a good
 * Saturday is a couple of messages and not twenty.
 */

import { HYDRATION_SELECT, rehydrateHydrationRow } from "../hydrationPayloadColumn.js";
import { calendarDateKeyEuropeBucharest, hourEuropeBucharest, shiftCalendarDate, todayCalendarEuropeBucharest } from "../fixtureCalendarDateKey.js";
import { isSettledOutcome } from "../matchTicket/cardMarketOutcome.js";
import { recommendedOdd } from "../matchTicket/marketPicks.js";
import { listSpecialBetCandidates, pickSpecialBetLegs } from "../matchTicket/specialBet.js";
import { pickSayer, pickWords } from "../pickWords.js";
import { mapDbRowToHistoryEntry } from "../predictionsHistory.js";
import { roCount } from "../publicPages/publicPageText.js";
import { PUSH_LEVEL } from "./pushLevel.js";
import { read } from "./pushRecipients.js";
import { broadcastPush } from "./pushTicketEvents.js";

/** A standout: below this the pick was too likely to interrupt the day for. */
export const SUCCESS_MIN_ODD = 1.5;
const SUCCESS_LEGS = 3;
/** A standout: "almost everything", at most this many of the match's picks may have missed. */
const SUCCESS_MAX_MISSES = 1;
/** A standout this recent: last night's match is still news in the morning. */
const LOOKBACK_MS = 24 * 3_600_000;
/** Reaches the start of yesterday from any hour of the morning. */
const READ_MS = 37 * 3_600_000;
/** The best of yesterday leaves in the first slot of these that has the results. */
const MORNING_FIRST_HOUR = 9;
const MORNING_LAST_HOUR = 12;
const SUCCESS_GAP_SEC = 6 * 3600;
/** Outlives the lookback, so a match can never be announced twice. */
const CLAIM_TTL_SEC = 3 * 86_400;
const SHOWN_TTL_SEC = 86_400;
const MAX_ROWS = 200;
/** One hour's slot also runs the plan notices: leave them their time. */
const SEND_BUDGET_MS = 60_000;

const SHOWN_KEY = "footy_match_success:shown";
const GAP_KEY = "footy_match_success:gap";
const morningKey = (day) => `footy_match_success:morning:${day}`;
const claimKey = (id) => `footy_match_success:told:${id}`;

const NO_LABELS = { main: "", goals: "", corners: "", shots: "", ht: "", gg: "", cards: "", result: "" };

/**
 * What came out at a match where the recommendation and the bet builder both did, or null.
 * @param {object} entry a finished match in the app's own shape (mapDbRowToHistoryEntry)
 * @returns {{ success: object, standout: boolean } | null}
 */
export function matchHit(entry) {
  if (entry?.validation !== "win" || entry.recommendedMarketValid === false) return null;
  const odd = recommendedOdd(entry);
  if (odd == null) return null;

  const candidates = listSpecialBetCandidates(entry, NO_LABELS, entry.cardMarketValidations, entry.marketResults);
  const legs = pickSpecialBetLegs(candidates, SUCCESS_LEGS);
  if (legs.length < SUCCESS_LEGS || !legs.every((leg) => leg.outcome === "win")) return null;

  const settled = candidates.filter((c) => isSettledOutcome(c.outcome));
  const won = settled.filter((c) => c.outcome === "win").length;
  const standout = odd >= SUCCESS_MIN_ODD && settled.length - won <= SUCCESS_MAX_MISSES;

  const { pick, family, period, scope, bookLine, line } = entry.recommended;
  const success = {
    fixtureId: Number(entry.id),
    teams: { home: entry.teams.home, away: entry.teams.away },
    score: { home: entry.score.home, away: entry.score.away },
    recommended: { pick, family, period, scope, bookLine, line },
    odd,
    legs: legs.length,
    won
  };
  return { success, standout };
}

/** What a locked phone still shows of a title on one line. */
const TITLE_ROOM = 42;

/**
 * The title is the only part a phone draws in bold, so it carries what came out and at
 * what odds; each other fact has a line of its own.
 */
export function buildMatchSuccessPayload(s, { othersYesterday = null } = {}) {
  const pick = pickWords(s.recommended, s.teams, pickSayer("ro"));
  const odd = `cota ${s.odd.toFixed(2)}`;
  const title = `✅ ${pick}, ${odd}`;
  const match = `${s.teams.home} – ${s.teams.away} ${s.score.home}–${s.score.away}`;
  const betBuilder = `🎟️ Betbuilder din ${s.legs} selecții, câștigător`;
  const morning = othersYesterday != null;
  return {
    // A long pick would push the odds off the line: then they go first.
    title: title.length <= TITLE_ROOM ? title : `✅ C${odd.slice(1)}: ${pick}`,
    body: (morning
      ? [
          `Am ales inspirat ieri: ${match}`,
          betBuilder,
          ...(othersYesterday > 0 ? [`🔥 Încă ${roCount(othersYesterday, "meci", "meciuri")} cu aceeași reușită`] : [])
        ]
      : [`Am ales inspirat: ${match}`, `🎯 ${roCount(s.won, "predicție reușită", "predicții reușite")} la acest meci`, betBuilder]
    ).join("\n"),
    url: `/workspace/today?match=${s.fixtureId}`,
    tag: "match-success",
    level: PUSH_LEVEL.WIN
  };
}

/** Every recent match where both came out, highest odds first. */
async function recentHits(supabase, now) {
  const rows = await read(
    supabase
      .from("predictions_history")
      .select(HYDRATION_SELECT)
      .gte("kickoff_at", new Date(now - READ_MS).toISOString())
      .lte("kickoff_at", new Date(now).toISOString())
      .in("match_status", ["FT", "AET", "PEN"])
      .eq("validation", "win")
      .limit(MAX_ROWS),
    "predictions_history"
  );
  return rows
    .map(rehydrateHydrationRow)
    .filter(Boolean)
    .map((row) => ({ kickoffAt: row.kickoff_at, ...matchHit(mapDbRowToHistoryEntry(row)) }))
    .filter((hit) => hit.success)
    .sort((a, b) => b.success.odd - a.success.odd || a.success.fixtureId - b.success.fixtureId);
}

/** Cron entry point: in the morning the best of yesterday, otherwise the best standout not told yet. Never throws. */
export async function runMatchSuccessSafely({ kv, getVapidConfig, getSupabaseAdmin, sendNotification, now = Date.now() }) {
  // The caller has claimed the match: two overlapping runs must not both speak.
  const tell = async (supabase, success, options) => {
    // The app shows it even when nobody is subscribed, or push is down.
    await kv.set(SHOWN_KEY, success, { ex: SHOWN_TTL_SEC });
    const vapid = getVapidConfig();
    const delivery = vapid
      ? await broadcastPush({
          supabase,
          vapid,
          payload: buildMatchSuccessPayload(success, options),
          sendNotification,
          deadlineAt: Date.now() + SEND_BUDGET_MS
        })
      : { skipped: true, reason: "push_not_configured" };
    return { ok: true, fixtureId: success.fixtureId, ...delivery };
  };
  const claim = (key, ttl) => kv.set(key, 1, { nx: true, ex: ttl });

  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) return { skipped: true, reason: "supabase_not_configured" };
    const hits = await recentHits(supabase, now);

    const hour = hourEuropeBucharest(now);
    if (hour >= MORNING_FIRST_HOUR && hour <= MORNING_LAST_HOUR) {
      const yesterday = shiftCalendarDate(todayCalendarEuropeBucharest(new Date(now)), -1);
      const ofYesterday = hits.filter((hit) => calendarDateKeyEuropeBucharest(hit.kickoffAt) === yesterday);
      if (ofYesterday.length && (await claim(morningKey(yesterday), CLAIM_TTL_SEC))) {
        for (const { success } of ofYesterday) {
          // One announced last night as a standout is known; the next best is the news.
          if (!(await claim(claimKey(success.fixtureId), CLAIM_TTL_SEC))) continue;
          await kv.set(GAP_KEY, 1, { ex: SUCCESS_GAP_SEC });
          return { morning: true, ...(await tell(supabase, success, { othersYesterday: ofYesterday.length - 1 })) };
        }
      }
    }

    for (const { success, standout, kickoffAt } of hits) {
      if (!standout || Date.parse(kickoffAt) < now - LOOKBACK_MS) continue;
      if (!(await claim(claimKey(success.fixtureId), CLAIM_TTL_SEC))) continue;
      if (!(await claim(GAP_KEY, SUCCESS_GAP_SEC))) {
        await kv.del(claimKey(success.fixtureId));
        return { ok: true, waiting: true };
      }
      return await tell(supabase, success);
    }
    return { ok: true, fixtureId: null };
  } catch (error) {
    console.warn("[push.match_success_failed]", error?.message || "unknown_error");
    return { ok: false, error: error?.message || "push_match_success_failed" };
  }
}

/** The match Today shows, or null. A decoration of the history response: never fails it. */
export async function readShownMatchSuccess(kv) {
  try {
    return (await kv.get(SHOWN_KEY)) || null;
  } catch {
    return null;
  }
}
