/** Types of specialBet.js, generated from its TypeScript original. */
import type { CardMarketValidations, PredictionRow } from "../../src/types";
import { outcomeTextClass, type CardMarketId, type MarketOutcome } from "./cardMarketOutcome.js";
import { type MarketFamilyKey } from "../../src/utils/formatRecommendation";
export type SpecialBetLegId = CardMarketId | "ht" | "gg" | "cards" | "result";
export type SpecialBetLiveAdjustment = NonNullable<
  NonNullable<PredictionRow["confidenceEngine"]>["liveAdjustment"]
>;
export type SpecialBetLeg = {
  id: SpecialBetLegId;
  label: string;
  pick: string;
  probability: number;
  odd: number;
  outcome: MarketOutcome;
  /** Market family this leg belongs to (Goals / Corners / Cards / BTTS / 1X2 / Double Chance / Shots) — drives one-per-family diversity in pickSpecialBetLegs(). */
  family: MarketFamilyKey;
  /** What settles the leg; a ticket takes one leg per group. Falls back to `family`. */
  group?: string;
  /** Live momentum nudge (Sprint 2), display-only — only ever set on the "recommended" leg. */
  liveAdjustment?: SpecialBetLiveAdjustment | null;
};
export type SpecialBetLabels = {
  main: string;
  goals: string;
  corners: string;
  shots: string;
  ht: string;
  gg: string;
  cards: string;
  result: string;
};
/** Compact display badge for the "recommended" leg's live momentum nudge (Sprint 2). Neutral is not shown — matches the notification threshold pattern (Sprint 3) of only surfacing non-stable signal. */
export declare function specialBetLiveAdjustmentBadge(liveAdjustment?: SpecialBetLiveAdjustment | null): {
  delta: string;
  tone: "success" | "danger";
} | null;
/** Same threshold as HOT chips on MatchCard. */
export declare const SPECIAL_BET_STRONG_SIGNAL = 85;
/**
 * All special-bet candidates with bookmaker odds, sorted by probability (desc).
 */
export declare const INDEPENDENT_LEGS_FROM: number;

export declare function listSpecialBetCandidates(
  row: PredictionRow,
  labels: SpecialBetLabels,
  stored?: CardMarketValidations | null,
  marketResults?: PredictionRow["marketResults"] | null
): SpecialBetLeg[];
/** The likeliest legs, one per `group`: see specialBet.js. */
export declare function pickSpecialBetLegs(candidates: SpecialBetLeg[], legCount: 2 | 3): SpecialBetLeg[];
/**
 * Build special-bet legs that all contribute to the combined odd.
 * Only legs with bookmaker odds > 1 are included.
 */
export declare function buildSpecialBetLegs(
  row: PredictionRow,
  labels: SpecialBetLabels,
  legCount: 2 | 3,
  stored?: CardMarketValidations | null,
  marketResults?: PredictionRow["marketResults"] | null
): SpecialBetLeg[];
export declare function specialBetCombinedOdd(legs: SpecialBetLeg[]): number | null;
/** Combined accumulator tone: win only if every leg won; loss if any lost; else pending/gray. */
export declare function specialBetCombinedOutcome(legs: SpecialBetLeg[]): MarketOutcome;
export { outcomeTextClass };
export type { MarketOutcome };
