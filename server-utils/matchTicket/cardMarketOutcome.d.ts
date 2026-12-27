/** Types of cardMarketOutcome.js, generated from its TypeScript original. */
import type { CardMarketValidations, PredictionRow, SettlementOutcome } from "../../src/types";
export type CardMarketId = "recommended" | "goals" | "corners" | "shots" | "cards";
export type MarketOutcome = SettlementOutcome | null;
export declare function isFinalMatchStatus(status?: string): boolean;
/** A settled (non-pending) outcome the UI can render as final. */
export declare function isSettledOutcome(outcome: MarketOutcome): boolean;
/**
 * The single Over/Under comparison in the app, with full Asian semantics.
 * Mirror of asianTotals.js `settleOuAsian` (kept in
 * sync by tests; src/ never imports server-utils):
 *   integer line — actual == line settles as "push" (stake returned)
 *   half line    — strict over/under, no push (unchanged behaviour)
 *   quarter line — 50/50 split over the neighbouring integer + half components;
 *                  a push on one component yields "half_win" / "half_loss"
 */
export declare function gradeOverUnder(
  side: "over" | "under",
  line: number,
  total: number | null | undefined
): MarketOutcome;
/** The O/U selection each card market settles, derived once for every surface. */
export declare function deriveCardMarketPick(
  marketId: Exclude<CardMarketId, "recommended">,
  row: PredictionRow
): {
  side: "over" | "under";
  line: number;
} | null;
/**
 * The official figure a market settles against — the fixture statistics the
 * server hydrates into `marketResults`, or the final score for goals.
 */
export declare function officialTotalFor(
  marketId: Exclude<CardMarketId, "recommended">,
  row: PredictionRow
): number | null;
/** Tailwind text color for settled / pending market lines. */
export declare function outcomeTextClass(outcome: MarketOutcome): string;
/**
 * Resolve WIN/LOSS for a FocusCard market row.
 * Prefers history `cardMarketValidations` (source of truth for the global counter);
 * falls back to live score / marketResults after FT.
 */
export declare function resolveCardMarketOutcome(
  marketId: CardMarketId,
  row: PredictionRow,
  stored?: CardMarketValidations | null
): MarketOutcome;
export declare function resolveAllCardMarketOutcomes(
  row: PredictionRow,
  stored?: CardMarketValidations | null
): CardMarketValidations;
