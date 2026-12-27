/**
 * Global Special Bet — settlement logic.
 *
 * Pure and deterministic: no clock, no I/O, no Supabase. `now` is an argument,
 * exactly as in the selection engine, so a 48-hour boundary is testable instead
 * of being whatever the machine happened to think the time was.
 *
 * Reuses the settlement the server already has — `validationFromOu` for totals
 * markets and `evaluateTopPick` for 1X2 / Double Chance / BTTS. Nothing here
 * re-implements a grader, and nothing parses a selection out of prose: the
 * snapshot stores `market`, `side` and `line` explicitly, which is what stops
 * the class of bug fixed in d0feb89e from ever applying here.
 *
 * Persistence lives in globalSpecialBets.js; this module only decides.
 */

import { CANCELLED } from "./closingOddsCapture.js";
import { parseOuPickAnywhere, validationFromOu } from "./cardMarketSettlement.js";
import { evaluateTopPick, isFinalStatus } from "./predictionsHistory.js";
import {
  BET_STATUS,
  SELECTION_STATUS,
  aggregateBetStatus,
  computeSettledTotalOdds,
  gradeTicket,
  settleTicket,
  ticketCombinationCount
} from "./ticketMath.js";

/**
 * How long a finished fixture may go without the official statistic a selection
 * needs before the selection is voided rather than left pending forever.
 * Measured from kickoff.
 */
export const MISSING_STATS_VOID_AFTER_MS = 48 * 60 * 60 * 1000;

/** Families settled against an observed total. */
const TOTALS_FAMILIES = new Set(["ou", "corners", "shots"]);
/** Families settled against the final score by their pick label. */
const PICK_FAMILIES = new Set(["1x2", "dc", "btts"]);

export { BET_STATUS, SELECTION_STATUS, aggregateBetStatus, computeSettledTotalOdds, settleTicket, ticketCombinationCount };

/**
 * Which `marketResults` figure a shots leg settles against, read from the label
 * the engine stored: "SOT …" is shots on target, "Shots …" is total shots. Both
 * share the `shots` market family (metaLearning/marketFamily.js collapses them),
 * so the label prefix is the only record of the statistic. An unprefixed or
 * unrecognised label returns null — the leg stays ungraded rather than being
 * scored against a statistic it may not be about.
 */
export function shotsStatisticFor(selectionLabel) {
  const label = String(selectionLabel || "").trim().toLowerCase();
  if (/^sot\b/.test(label) || label.includes("on target")) return "shotsOnTargetTotal";
  if (/^shots?\b/.test(label)) return "shotsTotal";
  return null;
}

/**
 * The official figure a totals selection settles against.
 *
 * Goals come from the score; corners, total shots and shots on target from the
 * fixture statistics the history sync already hydrates into `marketResults`.
 *
 * @param {string} market stored family ("ou" | "corners" | "shots")
 * @param {{ score?: object, marketTotals?: object }} fixture
 * @param {string} [selectionLabel] the stored selection label — required to
 *   tell a total-shots leg from a shots-on-target leg
 */
export function officialTotalForFamily(market, { score, marketTotals } = {}, selectionLabel = "") {
  if (market === "ou") {
    if (score?.home == null || score?.away == null) return null;
    const total = Number(score.home) + Number(score.away);
    return Number.isFinite(total) ? total : null;
  }
  let raw;
  if (market === "corners") {
    raw = marketTotals?.cornersTotal;
  } else if (market === "shots") {
    const key = shotsStatisticFor(selectionLabel);
    if (!key) return null;
    raw = marketTotals?.[key];
  } else {
    return null;
  }
  if (raw === null || raw === undefined || raw === "") return null;
  const total = Number(raw);
  return Number.isFinite(total) ? total : null;
}

/**
 * The side and line a totals leg is graded on.
 *
 * New rows carry both explicitly. Rows written before T2 carry `line` but
 * `side = null` for every shots leg (the engine derived it with the anchored
 * goals parser, which rejects the "SOT " / "Shots " prefix), so the side is
 * recovered from the stored label — the same text the user was shown — and the
 * stored line is kept as the authority when both are present.
 */
export function resolveTotalsSelection(selection) {
  const storedSide = selection?.side === "over" || selection?.side === "under" ? selection.side : null;
  const storedLine = selection?.line === null || selection?.line === undefined ? null : Number(selection.line);
  if (storedSide && storedLine !== null) return { side: storedSide, line: storedLine };
  const parsed = parseOuPickAnywhere(selection?.selection);
  return {
    side: storedSide ?? parsed?.side ?? null,
    line: storedLine ?? parsed?.line ?? null
  };
}

/**
 * Settle one stored selection.
 *
 * @param {{ market: string, side: string|null, line: number|null, selection: string, kickoff_at: string }} selection
 * @param {{ status: string, score: {home: number|null, away: number|null}, marketTotals: object }} fixture
 * @param {number} now
 * @returns {"pending"|"won"|"lost"|"void"}
 */
export function settleSelection(selection, fixture, now) {
  const status = String(fixture?.status || "").toUpperCase();

  // A fixture that will never produce a result voids its selection immediately;
  // waiting 48 hours for a postponed match to settle would be theatre.
  if (CANCELLED.has(status)) return SELECTION_STATUS.VOID;

  let outcome = "pending";
  const market = String(selection?.market || "");

  if (TOTALS_FAMILIES.has(market)) {
    // An absent total is rejected inside settleOuValidation, which is the one
    // place that decides what "no answer" means. This module previously guarded
    // here as well; that duplicate is gone now the boundary itself is correct.
    const { side, line } = resolveTotalsSelection(selection);
    outcome = validationFromOu(status, side, line, officialTotalForFamily(market, fixture, selection?.selection));
  } else if (PICK_FAMILIES.has(market)) {
    if (isFinalStatus(status)) {
      const hit = evaluateTopPick(selection?.selection, fixture?.score);
      outcome = hit === null ? "pending" : hit ? "win" : "loss";
    }
  }
  // Any other family cannot be graded. The engine refuses to select one
  // (SETTLEABLE_MARKET_FAMILIES), so reaching here means a legacy row — it stays
  // pending and is voided by the 48-hour rule rather than guessed at.

  if (outcome === "win") return SELECTION_STATUS.WON;
  if (outcome === "loss") return SELECTION_STATUS.LOST;
  // Asian push: the stake is returned. VOID is exactly that here — the leg
  // contributes 1.00 to settled odds and the bet continues on its other legs
  // (aggregateBetStatus / computeSettledTotalOdds already treat VOID this way).
  if (outcome === "push") return SELECTION_STATUS.VOID;
  // half_win / half_loss cannot be represented by the status CHECK (043) or by
  // a per-leg multiplier column, so quarter lines are refused at bet-generation
  // time (globalSpecialBetEngine). A legacy quarter leg that somehow reaches a
  // half outcome stays PENDING and falls to the 48-hour void below rather than
  // being settled as a full win or loss it did not earn.

  // Still ungraded: the official statistic never arrived. Void it once the
  // window has passed so a bet cannot hang on a number that is not coming.
  const kickoffMs = Date.parse(selection?.kickoff_at || "");
  if (Number.isFinite(kickoffMs) && now - kickoffMs >= MISSING_STATS_VOID_AFTER_MS) {
    return SELECTION_STATUS.VOID;
  }
  return SELECTION_STATUS.PENDING;
}

/**
 * Settle a whole bet: every selection, then the aggregate, then the settled odds.
 *
 * Returns the intended end state rather than writing it — the caller decides
 * whether anything changed and performs the update. Re-running on an already
 * settled bet produces exactly the same object, which is what makes the cron
 * safe to run twice.
 *
 * PER-LEG SETTLEMENT IS SHARED. A leg is a leg: settleSelection grades it the
 * same way whichever kind of ticket it belongs to. Only the aggregation differs,
 * and the branch is on `bet.bet_kind` alone:
 *
 *   combo (or absent)  aggregateBetStatus + computeSettledTotalOdds — untouched
 *   system             settleTicket({ selections, k: bet.system_k })
 *
 * Absent is combo on purpose: every row written before migration 052 carries no
 * kind, and reading one of those as a system would grade it against a k it never
 * had. `settled_total_odds` means the same thing on both branches — gross return
 * per unit staked — so no column changes meaning.
 *
 * @param {{ bet: object, selections: object[], fixturesById: Map<number, object>, now: number }} params
 * @returns {{ selections: object[], betStatus: string, settledTotalOdds: number|null,
 *             selectionChanges: object[], changed: boolean, isTerminal: boolean,
 *             error?: string }} `error` means nothing may be written for this bet
 */
export function settleGlobalSpecialBet({ bet, selections, fixturesById, now }) {
  const settledSelections = (selections || []).map((selection) => {
    const fixture = fixturesById?.get(Number(selection.fixture_id));
    // No fixture row at all is indistinguishable from missing statistics: leave
    // it pending, and let the 48-hour rule decide.
    const status = fixture
      ? settleSelection(selection, fixture, now)
      : settleSelection(selection, { status: "", score: {}, marketTotals: {} }, now);
    return { id: selection.id, odds: Number(selection.odds), status, previousStatus: selection.status };
  });

  const outcome = gradeTicket(bet, settledSelections);
  if (!outcome) {
    // A system row whose shape cannot be settled — a k that is missing, not an
    // integer, or outside 1..n. Refusing is the only safe answer: writing a
    // status derived from a k we do not have would be a corrupt settlement,
    // and leaving it pending keeps it visible for the next run and for the
    // failure list the caller reports.
    return {
      selections: settledSelections,
      betStatus: BET_STATUS.PENDING,
      settledTotalOdds: null,
      selectionChanges: [],
      changed: false,
      isTerminal: false,
      error:
        `system bet ${bet?.id} has an unsettleable shape ` +
        `(system_k=${bet?.system_k}, selections=${settledSelections.length})`
    };
  }
  const betStatus = outcome.status;
  const settledTotalOdds = outcome.returnMultiple;

  const selectionChanges = settledSelections.filter((s) => s.status !== s.previousStatus);
  const betChanged =
    bet?.status !== betStatus ||
    Number(bet?.settled_total_odds ?? Number.NaN) !== Number(settledTotalOdds ?? Number.NaN);

  return {
    selections: settledSelections,
    betStatus,
    settledTotalOdds,
    selectionChanges,
    // Nothing to write when the answer is unchanged — the cheapest form of
    // idempotency is not issuing the update at all.
    changed: selectionChanges.length > 0 || betChanged,
    // A bet only reaches a terminal state once; settled_at is stamped then.
    isTerminal: betStatus !== BET_STATUS.PENDING
  };
}

export default {
  MISSING_STATS_VOID_AFTER_MS,
  SELECTION_STATUS,
  BET_STATUS,
  aggregateBetStatus,
  computeSettledTotalOdds,
  officialTotalForFamily,
  resolveTotalsSelection,
  shotsStatisticFor,
  settleGlobalSpecialBet,
  settleSelection,
  ticketCombinationCount,
  settleTicket
};
