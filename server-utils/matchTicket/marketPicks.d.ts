/** Types of marketPicks.js, generated from its TypeScript original. */
import type { PredictionRow } from "../../src/types";
export type GoalsOuPick = {
  pickKey: "over15" | "under15" | "over25" | "under25" | "over35" | "under35";
  line: number;
  side: "over" | "under";
  probability: number;
};
/** Parse recommended labels like "Peste 2.5" / "Over 2.5" / "Sub 1.5". */
export declare function parseGoalsOuPick(pick: string | null | undefined): {
  side: "over" | "under";
  line: number;
} | null;
/** Best Over/Under from Poisson total lines (keys like o9_5 → 9.5). */
export declare function deriveBestOverUnderPick(totalLines?: Record<string, number>): {
  line: number;
  side: "over" | "under";
  probability: number;
} | null;
/**
 * Align the displayed pick to the bookmaker's line — but only when the probability can
 * follow it there.
 *
 * The server already resolves this (repriceCandidateLine) and publishes
 * `probabilityLine` / `probabilityPct`, which are used directly when present. The local
 * ladder path remains for rows persisted before this contract existed.
 *
 * The important change: when the book quotes a line the ladder cannot price, this used
 * to return the book's line carrying the *model* line's probability — the same
 * line-transfer bug the server had. It now falls back to the model's own line, which
 * carries no bookmaker odd, so the UI shows a read without an unobtainable price.
 */
export declare function deriveAlignedOuPick(
  totalLines?: Record<string, number>,
  quote?: {
    pick?: string;
    line?: number | null;
    odd?: number | null;
    probabilityLine?: number | null;
    probabilityPct?: number | null;
    tradable?: boolean;
  } | null,
  maxLineDelta?: number
): {
  line: number;
  side: "over" | "under";
  probability: number;
} | null;
export declare function listGoalsPickCandidates(row: PredictionRow): GoalsOuPick[];
/** Best goals O/U among 1.5 / 2.5 / 3.5 from model probs. */
export declare function deriveBestGoalsPick(
  row: PredictionRow,
  options?: {
    exclude?: {
      side: "over" | "under";
      line: number;
    } | null;
  }
): GoalsOuPick | null;
/**
 * Goals row for the FocusCard: if recommended is already a goals O/U pick,
 * show the next-best goals line by probability.
 */
export declare function deriveCardGoalsPick(row: PredictionRow): GoalsOuPick | null;
/** Model EV% = (p * odd - 1) * 100; null when inputs are incomplete. */
export declare function modelValueEv(probabilityPct: number, odd: number | null | undefined): number | null;
/** Model EV% for a goals O/U pick vs quoted odds (null when odd missing). */
export declare function goalsPickValueEv(
  row: PredictionRow,
  side: "over" | "under",
  line: number,
  probability: number
): number | null;
/**
 * Bookmaker consensus odd for a goals line/side.
 * Never invents Under from Over — only real quote sides.
 */
export declare function goalsOddForLine(
  row: PredictionRow,
  line: number,
  side: "over" | "under"
): number | null;
export declare function recommendedOdd(row: PredictionRow): number | null;
/** EV% for the recommended pick only (not the separate value-bet market). */
export declare function recommendedPickValueEv(row: PredictionRow): number | null;
/** Parse Over/Under side from pick labels (EN/RO, with optional FH suffix). */
export declare function parseOuSide(pick: string | null | undefined): "over" | "under" | null;
/**
 * Consensus odd for exactly this side and line — or null.
 *
 * The server resolves line, probability and price together (repriceCandidateLine) and
 * publishes `tradable`. This helper must not go looking for a "close enough" price: a
 * quote for another line is a price for another bet. Two escapes that used to live here
 * are gone — a cross-market bypass that skipped the line check entirely for
 * total-shots / team-SOT sources, and callers passing a 4.0-wide tolerance.
 *
 * `maxLineDelta` defaults to 0 (exact line only). It exists only so a caller can accept
 * the server's already-repriced line; never to reach a line the server did not price.
 */
export declare function matchingMarketOdd(
  quote:
    | {
        pick?: string;
        line?: number | null;
        odd?: number | null;
        over?: number | null;
        under?: number | null;
        oddSource?: string | null;
        tradable?: boolean;
      }
    | null
    | undefined,
  side: "over" | "under",
  line: number,
  maxLineDelta?: number
): number | null;
/**
 * Display odd for the shots card — the SOT quote for this exact side and line, or null.
 *
 * Previously this fell back twice: to `shotsOnTarget.odd` with no line check at all, and
 * then to the total-shots quote with a 4.0-wide tolerance. Total shots is a different
 * market from shots on target, and a line four shots away is a different bet, so both
 * fallbacks could show a price the user could not get. The server now marks those cases
 * `tradable: false`; there is nothing left to fall back to.
 */
export declare function shotsDisplayOdd(
  row: PredictionRow,
  side: "over" | "under",
  line: number
): number | null;
/** HT goals total from marketResults or score.halftime. */
export declare function resolveFirstHalfGoalsActual(row: {
  marketResults?: {
    firstHalfGoals?: number | null;
  } | null;
  score?: {
    halftime?: {
      home?: number | null;
      away?: number | null;
    } | null;
  } | null;
}): number | null;
/** Format book odd or honest empty label. */
export declare function formatBookOdd(n: number | null | undefined, emptyLabel?: string): string;
