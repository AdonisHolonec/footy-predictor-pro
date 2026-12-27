/** The ticket of one match. Shared by the app (through src/utils/specialBet.ts) and the server; types in specialBet.d.ts. */

import {
  gradeOverUnder,
  isFinalMatchStatus,
  isSettledOutcome,
  officialTotalFor,
  outcomeTextClass,
  resolveCardMarketOutcome
} from "./cardMarketOutcome.js";
import {
  deriveAlignedOuPick,
  deriveCardGoalsPick,
  goalsOddForLine,
  listGoalsPickCandidates,
  matchingMarketOdd,
  parseGoalsOuPick,
  parseOuSide,
  recommendedOdd,
  resolveFirstHalfGoalsActual,
  shotsDisplayOdd
} from "./marketPicks.js";
import { formatLineLabel } from "../marketIdentity.js";
import { pickFamily } from "../pickWords.js";
import { MIN_DISPLAY_ODDS } from "../predictionDisplayGate.js";

/**
 * Prefer the highest-probability goals O/U that also has a real book quote.
 * Without this, Over 1.5 can win on model % while lacking goals15 odds and get
 * filtered out of the special-bet pool entirely.
 */
function deriveSpecialBetGoalsPick(row) {
  const exclude = parseGoalsOuPick(row.recommended?.pick);
  const candidates = listGoalsPickCandidates(row).filter((c) => {
    if (!exclude) return true;
    return !(c.side === exclude.side && Math.abs(c.line - exclude.line) < 1e-6);
  });
  for (const c of candidates) {
    if (goalsOddForLine(row, c.line, c.side) != null) return c;
  }
  return candidates[0] || deriveCardGoalsPick(row);
}

/** Compact display badge for the "recommended" leg's live momentum nudge (Sprint 2). Neutral is not shown — matches the notification threshold pattern (Sprint 3) of only surfacing non-stable signal. */
export function specialBetLiveAdjustmentBadge(liveAdjustment) {
  if (!liveAdjustment || liveAdjustment.reason === "neutral") return null;
  return {
    delta: liveAdjustment.delta > 0 ? `+${liveAdjustment.delta}` : String(liveAdjustment.delta),
    tone: liveAdjustment.reason === "aligned" ? "success" : "danger"
  };
}

/** Same threshold as HOT chips on MatchCard. */
export const SPECIAL_BET_STRONG_SIGNAL = 85;
const MAX_EXTRA_STRONG_LEGS = 2;

function hasValidOdd(n) {
  const v = Number(n);
  return Number.isFinite(v) && v > 1;
}

function bttsOddForPick(row, pick) {
  const yes = Number(row.marketOdds?.btts?.odd);
  if (!Number.isFinite(yes) || yes <= 1) return null;
  if (pick === "GG") return yes;
  // Book often stores only BTTS Yes; derive No as complement when needed.
  const no = yes / (yes - 1);
  return Number.isFinite(no) && no > 1 ? no : null;
}

function deriveCardsPick(row) {
  const quote = row.marketOdds?.cards;
  const line = Number(quote?.line);
  const lineOk = Number.isFinite(line) && line > 0 ? line : 3.5;

  const fromVe = (row.valueEngine?.markets || []).find((m) =>
    /card|booking|cartona/i.test(`${m?.type || ""} ${m?.family || ""}`)
  );
  if (fromVe && Number(fromVe.probability) > 0) {
    const side =
      parseOuSide(String(fromVe.type || "")) || (Number(fromVe.probability) >= 50 ? "over" : "under");
    const veLine = Number(fromVe.line);
    const useLine = Number.isFinite(veLine) && veLine > 0 ? veLine : lineOk;
    return {
      pick: `${side === "over" ? "Over" : "Under"} ${formatLineLabel(useLine)}`,
      side,
      line: useLine,
      probability: Number(fromVe.probability)
    };
  }

  const pred = String(row.predictions?.cards || "").trim();
  if (pred) {
    const side = parseOuSide(pred);
    if (side) {
      const m = pred.match(/(\d+(?:[.,]\d+)?)/);
      const parsedLine = m ? Number(m[1].replace(",", ".")) : lineOk;
      return {
        pick: pred,
        side,
        line: Number.isFinite(parsedLine) ? parsedLine : lineOk,
        // Without model %, treat as lean — only enters special bet if odds exist and we
        // later require strong signal for extras; base pool needs probability > 0.
        probability: 55
      };
    }
  }

  // Fallback: prefer Over when over odd is the shorter price (higher implied), else Under.
  if (quote && (hasValidOdd(quote.over) || hasValidOdd(quote.under) || hasValidOdd(quote.odd))) {
    const over = Number(quote.over ?? quote.odd);
    const under = Number(quote.under);
    if (hasValidOdd(over) && hasValidOdd(under)) {
      const side = over <= under ? "over" : "under";
      return {
        pick: `${side === "over" ? "Over" : "Under"} ${formatLineLabel(lineOk)}`,
        side,
        line: lineOk,
        probability: 52
      };
    }
  }
  return null;
}

function gradeGgOutcome(row, pick) {
  if (!["FT", "AET", "PEN"].includes(String(row.status || "").toUpperCase())) return null;
  const home = row.score?.home;
  const away = row.score?.away;
  if (home == null || away == null) return "pending";
  const h = Number(home);
  const a = Number(away);
  if (!Number.isFinite(h) || !Number.isFinite(a)) return "pending";
  const gg = h > 0 && a > 0;
  const ok = pick === "GG" ? gg : !gg;
  return ok ? "win" : "loss";
}

/**
 * Matches from this kickoff on never combine picks that depend on each other. Earlier ones
 * keep the ticket people saw: a rule must not rewrite a ticket after its match was played.
 */
export const INDEPENDENT_LEGS_FROM = Date.parse("2026-12-29T00:00:00+02:00");

/** Picks settled by the same thing. Both teams scoring already means over 1.5 goals; a win already means no defeat. */
const GROUP = { GOALS: "GOALS", BTTS: "GOALS", "1X2": "RESULT", DOUBLE_CHANCE: "RESULT", CORRECT_SCORE: "RESULT" };

function groupOf(family, independent) {
  return independent ? (GROUP[family] ?? family) : family;
}

/** The likeliest pick on the result at odds we would show, from the book's own prices; null when there is none. */
function deriveResultPick(row) {
  const { probs, odds } = row;
  const dc = row.marketOdds?.doubleChance;
  return (
    [
      { pick: "1X", probability: Number(probs?.pDC1X), odd: Number(dc?.homeDraw) },
      { pick: "12", probability: Number(probs?.pDC12), odd: Number(dc?.homeAway) },
      { pick: "X2", probability: Number(probs?.pDCX2), odd: Number(dc?.drawAway) },
      { pick: "1", probability: Number(probs?.p1), odd: Number(odds?.home) },
      { pick: "2", probability: Number(probs?.p2), odd: Number(odds?.away) }
    ]
      .filter((c) => c.probability >= 50 && c.odd >= MIN_DISPLAY_ODDS)
      .sort((a, b) => b.probability - a.probability)[0] ?? null
  );
}

function gradeResult(row, pick) {
  if (!isFinalMatchStatus(row.status)) return null;
  if (row.score?.home == null || row.score?.away == null) return "pending";
  const diff = Number(row.score.home) - Number(row.score.away);
  if (!Number.isFinite(diff)) return "pending";
  return pick.includes(diff > 0 ? "1" : diff < 0 ? "2" : "X") ? "win" : "loss";
}

/**
 * All special-bet candidates with bookmaker odds, sorted by probability (desc).
 */
export function listSpecialBetCandidates(row, labels, stored, marketResults) {
  const conf = Number(row.recommended?.confidence);
  const confPct = Number.isFinite(conf) ? conf : 0;
  const goalsPick = deriveSpecialBetGoalsPick(row);
  const cornersPick = row.probs?.corners
    ? deriveAlignedOuPick(row.probs.corners.total, row.marketOdds?.corners)
    : null;
  const shotsPick = row.probs?.shotsOnTarget
    ? deriveAlignedOuPick(row.probs.shotsOnTarget.total, row.marketOdds?.shotsOnTarget)
    : null;
  const firstHalfPick = row.probs?.firstHalf
    ? row.probs.firstHalf.pO15 >= 50
      ? { pick: "Over 1.5 FH", side: "over", line: 1.5, probability: row.probs.firstHalf.pO15 }
      : {
          pick: "Under 1.5 FH",
          side: "under",
          line: 1.5,
          probability: 100 - row.probs.firstHalf.pO15
        }
    : null;

  const pGG = Number(row.probs?.pGG);
  const ggPick = Number.isFinite(pGG) ? (pGG >= 50 ? "GG" : "NGG") : null;
  const ggProbability = ggPick === "GG" ? pGG : ggPick === "NGG" ? 100 - pGG : 0;
  const cardsPick = deriveCardsPick(row);
  const kickoff = Date.parse(row.kickoff);
  const independent = !Number.isFinite(kickoff) || kickoff >= INDEPENDENT_LEGS_FROM;
  const resultPick = independent ? deriveResultPick(row) : null;

  const enrichedRow = {
    ...row,
    marketResults: marketResults ?? row.marketResults
  };

  /**
   * A leg settles the selection it DISPLAYS. `resolveCardMarketOutcome` re-derives
   * the market's own pick, which is the same selection for Corners and Shots but not
   * always for Goals — this module deliberately prefers a goals line that has a real
   * book quote, so the card could show "Over 1.5" while the resolver graded a
   * different line. Grading the displayed side/line against the same official total
   * the market tiles use keeps every surface on one answer.
   */
  const gradeLeg = (marketId, displayed) => {
    if (!displayed) return resolveCardMarketOutcome(marketId, enrichedRow, stored);
    if (!isFinalMatchStatus(enrichedRow.status)) {
      return resolveCardMarketOutcome(marketId, enrichedRow, stored);
    }
    const local = gradeOverUnder(displayed.side, displayed.line, officialTotalFor(marketId, enrichedRow));
    if (isSettledOutcome(local)) return local;
    return resolveCardMarketOutcome(marketId, enrichedRow, stored);
  };

  const pool = [
    {
      id: "recommended",
      label: labels.main,
      pick: row.recommended?.pick || "",
      probability: confPct,
      odd: Number(recommendedOdd(row)),
      outcome: resolveCardMarketOutcome("recommended", enrichedRow, stored),
      family: pickFamily(row.recommended?.pick, row.recommended?.family),
      liveAdjustment: row.confidenceEngine?.liveAdjustment ?? null
    },
    {
      id: "goals",
      label: labels.goals,
      pick: goalsPick
        ? `${goalsPick.side === "over" ? "Over" : "Under"} ${formatLineLabel(goalsPick.line)}`
        : "",
      probability: Number(goalsPick?.probability || 0),
      odd: goalsPick ? Number(goalsOddForLine(row, goalsPick.line, goalsPick.side) ?? NaN) : NaN,
      outcome: gradeLeg("goals", goalsPick),
      family: "GOALS"
    },
    {
      id: "gg",
      label: labels.gg,
      pick: ggPick || "",
      probability: ggProbability,
      odd: ggPick ? Number(bttsOddForPick(row, ggPick) ?? NaN) : NaN,
      outcome: ggPick ? gradeGgOutcome(enrichedRow, ggPick) : null,
      family: "BTTS"
    },
    {
      id: "corners",
      label: labels.corners,
      pick: cornersPick
        ? `${cornersPick.side === "over" ? "Over" : "Under"} ${formatLineLabel(cornersPick.line)}`
        : "",
      probability: Number(cornersPick?.probability || 0),
      // No raw `?? marketOdds.corners.odd` escape: that odd may belong to another line.
      // A leg with no price for its own line is dropped by the hasValidOdd filter below.
      odd: cornersPick
        ? Number(matchingMarketOdd(row.marketOdds?.corners, cornersPick.side, cornersPick.line) ?? NaN)
        : NaN,
      outcome: gradeLeg("corners", cornersPick),
      family: "CORNERS"
    },
    {
      id: "shots",
      label: labels.shots,
      pick: shotsPick
        ? `${shotsPick.side === "over" ? "Over" : "Under"} ${formatLineLabel(shotsPick.line)}`
        : "",
      probability: Number(shotsPick?.probability || 0),
      odd: shotsPick ? Number(shotsDisplayOdd(row, shotsPick.side, shotsPick.line) ?? NaN) : NaN,
      outcome: gradeLeg("shots", shotsPick),
      family: "SHOTS"
    },
    {
      id: "ht",
      label: labels.ht,
      pick: firstHalfPick?.pick || "",
      probability: Number(firstHalfPick?.probability || 0),
      odd: firstHalfPick
        ? Number(
            matchingMarketOdd(row.marketOdds?.firstHalfGoals, firstHalfPick.side, firstHalfPick.line) ?? NaN
          )
        : NaN,
      outcome: (() => {
        if (!firstHalfPick) return null;
        if (!["FT", "AET", "PEN"].includes(String(row.status || "").toUpperCase())) return null;
        const ht = resolveFirstHalfGoalsActual(enrichedRow);
        if (ht == null || !Number.isFinite(Number(ht))) return "pending";
        const ok =
          firstHalfPick.side === "over" ? Number(ht) > firstHalfPick.line : Number(ht) < firstHalfPick.line;
        return ok ? "win" : "loss";
      })(),
      // First-half goals totals are the same underlying market as full-match Goals
      // (highly correlated) — grouped into GOALS so an accumulator never carries both.
      family: "GOALS"
    },
    {
      id: "cards",
      label: labels.cards,
      pick: cardsPick?.pick || "",
      probability: Number(cardsPick?.probability || 0),
      odd: cardsPick
        ? Number(matchingMarketOdd(row.marketOdds?.cards, cardsPick.side, cardsPick.line) ?? NaN)
        : NaN,
      outcome: gradeLeg("cards", cardsPick),
      family: "CARDS"
    },
    {
      id: "result",
      label: labels.result,
      pick: resultPick?.pick || "",
      probability: resultPick?.probability || 0,
      odd: resultPick?.odd ?? NaN,
      outcome: resultPick ? gradeResult(enrichedRow, resultPick.pick) : null,
      family: pickFamily(resultPick?.pick)
    }
  ];

  return pool
    .filter((x) => x.pick && Number.isFinite(x.probability) && x.probability > 0 && hasValidOdd(x.odd))
    .map((x) => ({ ...x, group: groupOf(x.family, independent) }))
    .sort(compareSpecialBetCandidates);
}

/**
 * Fixed slot order used only when Recommendation Scores tie — keeps the
 * generator fully deterministic across engines without changing quality ranking.
 */
const LEG_ID_TIEBREAK = {
  recommended: 0,
  goals: 1,
  gg: 2,
  corners: 3,
  shots: 4,
  ht: 5,
  cards: 6,
  result: 7
};

function compareSpecialBetCandidates(a, b) {
  const byScore = b.probability - a.probability;
  if (byScore !== 0) return byScore;
  return (LEG_ID_TIEBREAK[a.id] ?? 99) - (LEG_ID_TIEBREAK[b.id] ?? 99);
}

/**
 * Selects `legCount` base legs plus up to `MAX_EXTRA_STRONG_LEGS` extra legs with
 * probability ≥ SPECIAL_BET_STRONG_SIGNAL: the likeliest first, one per `group`.
 *
 * The total odds multiply the legs, which is only a fair figure when they do not depend
 * on each other; `group` (see groupOf) is what keeps dependent ones apart.
 *
 * Deterministic — no randomness; score ties break via LEG_ID_TIEBREAK.
 */
export function pickSpecialBetLegs(candidates, legCount) {
  const ranked = [...candidates].sort(compareSpecialBetCandidates);
  const usedGroups = new Set();

  const base = [];
  for (const candidate of ranked) {
    if (base.length >= legCount) break;
    if (usedGroups.has(candidate.group ?? candidate.family)) continue;
    base.push(candidate);
    usedGroups.add(candidate.group ?? candidate.family);
  }

  const usedIds = new Set(base.map((l) => l.id));
  const extras = [];
  for (const candidate of ranked) {
    if (extras.length >= MAX_EXTRA_STRONG_LEGS) break;
    if (usedIds.has(candidate.id) || usedGroups.has(candidate.group ?? candidate.family)) continue;
    if (candidate.probability < SPECIAL_BET_STRONG_SIGNAL) continue;
    extras.push(candidate);
    usedGroups.add(candidate.group ?? candidate.family);
  }

  return [...base, ...extras];
}

/**
 * Build special-bet legs that all contribute to the combined odd.
 * Only legs with bookmaker odds > 1 are included.
 */
export function buildSpecialBetLegs(row, labels, legCount, stored, marketResults) {
  return pickSpecialBetLegs(listSpecialBetCandidates(row, labels, stored, marketResults), legCount);
}

export function specialBetCombinedOdd(legs) {
  if (legs.length < 2) return null;
  const odds = legs.map((l) => Number(l.odd)).filter((n) => Number.isFinite(n) && n > 1);
  if (odds.length !== legs.length || odds.length < 2) return null;
  // A returned stake (push) counts 1.00, as in settlement.
  return odds.reduce((acc, v, i) => (legs[i].outcome === "push" ? acc : acc * v), 1);
}

/** Combined accumulator tone: win only if every leg won; loss if any lost; else pending/gray. */
export function specialBetCombinedOutcome(legs) {
  if (!legs.length) return null;
  if (legs.some((l) => l.outcome === "loss")) return "loss";
  if (legs.every((l) => l.outcome === "push")) return "push";
  if (legs.every((l) => l.outcome === "win" || l.outcome === "push")) return "win";
  if (legs.some((l) => l.outcome === "pending" || l.outcome == null)) return "pending";
  return "pending";
}

export { outcomeTextClass };
