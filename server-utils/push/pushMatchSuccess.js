/**
 * "We got it right": a finished match where our recommendation AND its three-pick ticket
 * came out. Told once by push to every subscribed user, and shown on Today for a day.
 *
 * What counts is what the app itself shows: the legs come from the same specialBet.js the
 * match screen renders, graded on the official totals. The text states the odds of the
 * recommendation only. A ticket's multiplied odds are not a price anyone was offered:
 * picks of one match depend on each other (both teams scoring already means over 1.5).
 *
 * Runs hourly in the daytime. One match at a time and SUCCESS_GAP between two, so a good
 * Saturday is a couple of messages and not twenty.
 */

import { HYDRATION_SELECT, rehydrateHydrationRow } from "../hydrationPayloadColumn.js";
import { isSettledOutcome } from "../matchTicket/cardMarketOutcome.js";
import { recommendedOdd } from "../matchTicket/marketPicks.js";
import { listSpecialBetCandidates, pickSpecialBetLegs } from "../matchTicket/specialBet.js";
import { pickSayer, pickWords } from "../pickWords.js";
import { mapDbRowToHistoryEntry } from "../predictionsHistory.js";
import { roCount } from "../publicPages/publicPageText.js";
import { PUSH_LEVEL } from "./pushLevel.js";
import { read } from "./pushRecipients.js";
import { broadcastPush } from "./pushTicketEvents.js";

/** Below this the pick was too likely to be worth a message. */
export const SUCCESS_MIN_ODD = 1.5;
const SUCCESS_LEGS = 3;
/** "Almost everything": at most this many of the match's picks may have missed. */
const SUCCESS_MAX_MISSES = 1;
/** Kickoffs this recent: last night's match is still news in the morning. */
const LOOKBACK_MS = 24 * 3_600_000;
const SUCCESS_GAP_SEC = 6 * 3600;
/** Outlives the lookback, so a match can never be announced twice. */
const CLAIM_TTL_SEC = 3 * 86_400;
const SHOWN_TTL_SEC = 86_400;
const MAX_ROWS = 200;
/** One hour's slot also runs the plan notices: leave them their time. */
const SEND_BUDGET_MS = 60_000;

const SHOWN_KEY = "footy_match_success:shown";
const GAP_KEY = "footy_match_success:gap";
const claimKey = (id) => `footy_match_success:told:${id}`;

const NO_LABELS = { main: "", goals: "", corners: "", shots: "", ht: "", gg: "", cards: "", result: "" };

/**
 * What came out at a match worth telling, or null.
 * @param {object} entry a finished match in the app's own shape (mapDbRowToHistoryEntry)
 */
export function matchSuccess(entry) {
  if (entry?.validation !== "win" || entry.recommendedMarketValid === false) return null;
  const odd = recommendedOdd(entry);
  if (odd == null || odd < SUCCESS_MIN_ODD) return null;

  const candidates = listSpecialBetCandidates(entry, NO_LABELS, entry.cardMarketValidations, entry.marketResults);
  const legs = pickSpecialBetLegs(candidates, SUCCESS_LEGS);
  if (legs.length < SUCCESS_LEGS || !legs.every((leg) => leg.outcome === "win")) return null;

  const settled = candidates.filter((c) => isSettledOutcome(c.outcome));
  const won = settled.filter((c) => c.outcome === "win").length;
  if (settled.length - won > SUCCESS_MAX_MISSES) return null;

  const { pick, family, period, scope, bookLine, line } = entry.recommended;
  return {
    fixtureId: Number(entry.id),
    teams: { home: entry.teams.home, away: entry.teams.away },
    score: { home: entry.score.home, away: entry.score.away },
    recommended: { pick, family, period, scope, bookLine, line },
    odd,
    legs: legs.length,
    won
  };
}

/** What a locked phone still shows of a title on one line. */
const TITLE_ROOM = 42;

/**
 * The title is the only part a phone draws in bold, so it carries what came out and at
 * what odds; each other fact has a line of its own.
 */
export function buildMatchSuccessPayload(s) {
  const pick = pickWords(s.recommended, s.teams, pickSayer("ro"));
  const odd = `cota ${s.odd.toFixed(2)}`;
  const title = `✅ ${pick}, ${odd}`;
  return {
    // A long pick would push the odds off the line: then they go first.
    title: title.length <= TITLE_ROOM ? title : `✅ C${odd.slice(1)}: ${pick}`,
    body: [
      `Am ales inspirat: ${s.teams.home} – ${s.teams.away} ${s.score.home}–${s.score.away}`,
      `🎯 ${roCount(s.won, "predicție reușită", "predicții reușite")} la acest meci`,
      `🎟️ Bilet din ${s.legs} selecții, câștigător`
    ].join("\n"),
    url: `/workspace/today?match=${s.fixtureId}`,
    tag: "match-success",
    level: PUSH_LEVEL.WIN
  };
}

async function recentSuccesses(supabase, now) {
  const rows = await read(
    supabase
      .from("predictions_history")
      .select(HYDRATION_SELECT)
      .gte("kickoff_at", new Date(now - LOOKBACK_MS).toISOString())
      .lte("kickoff_at", new Date(now).toISOString())
      .in("match_status", ["FT", "AET", "PEN"])
      .eq("validation", "win")
      .limit(MAX_ROWS),
    "predictions_history"
  );
  return rows
    .map(rehydrateHydrationRow)
    .filter(Boolean)
    .map((row) => matchSuccess(mapDbRowToHistoryEntry(row)))
    .filter(Boolean)
    .sort((a, b) => b.odd - a.odd || a.fixtureId - b.fixtureId);
}

/** Cron entry point: announces the best match not told yet. Never throws. */
export async function runMatchSuccessSafely({ kv, getVapidConfig, getSupabaseAdmin, sendNotification, now = Date.now() }) {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) return { skipped: true, reason: "supabase_not_configured" };
    for (const success of await recentSuccesses(supabase, now)) {
      // Claimed before sending: two overlapping runs must not both speak.
      if (!(await kv.set(claimKey(success.fixtureId), 1, { nx: true, ex: CLAIM_TTL_SEC }))) continue;
      if (!(await kv.set(GAP_KEY, 1, { nx: true, ex: SUCCESS_GAP_SEC }))) {
        await kv.del(claimKey(success.fixtureId));
        return { ok: true, waiting: true };
      }
      // The app shows it even when nobody is subscribed, or push is down.
      await kv.set(SHOWN_KEY, success, { ex: SHOWN_TTL_SEC });
      const vapid = getVapidConfig();
      const delivery = vapid
        ? await broadcastPush({
            supabase,
            vapid,
            payload: buildMatchSuccessPayload(success),
            sendNotification,
            deadlineAt: Date.now() + SEND_BUDGET_MS
          })
        : { skipped: true, reason: "push_not_configured" };
      return { ok: true, fixtureId: success.fixtureId, ...delivery };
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
