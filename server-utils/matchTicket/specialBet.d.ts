/** Types of specialBet.js, generated from its TypeScript original. */
import type { CardMarketValidations, PredictionRow } from "../../src/types";
import { outcomeTextClass, type CardMarketId, type MarketOutcome } from "./cardMarketOutcome.js";
import { type MarketFamilyKey } from "../../src/utils/formatRecommendation";
export type SpecialBetLegId = CardMarketId | "ht" | "gg" | "cards";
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
export declare function listSpecialBetCandidates(
  row: PredictionRow,
  labels: SpecialBetLabels,
  stored?: CardMarketValidations | null,
  marketResults?: PredictionRow["marketResults"] | null
): SpecialBetLeg[];
/**
 * Selects `legCount` base legs plus up to `MAX_EXTRA_STRONG_LEGS` extra legs with
 * probability ≥ SPECIAL_BET_STRONG_SIGNAL — greedily, by market family diversity.
 *
 * Pipeline (Phase 1):
 *   1. Re-sort by Recommendation Score desc (defensive — listSpecialBetCandidates
 *      already sorts; this guarantees callers cannot bypass determinism).
 *   2. Take the highest-scoring remaining candidate.
 *   3. Mark its MarketFamilyKey as used and skip every other same-family candidate.
 *   4. Repeat until `legCount`, then optionally append premium extras (≥85%).
 *
 * Same-family pairs that are impossible after this pass include two Corners
 * lines, Goals + HT Goals, duplicated BTTS/Cards/1X2/Double Chance, etc.
 * 1X2 and Double Chance remain DISTINCT families in Phase 1 (Home Win + 1X is
 * Phase 2 correlation, not same-family diversity).
 *
 * Deterministic — no randomness; score ties break via LEG_ID_TIEBREAK.
 *
 * ---------------------------------------------------------------------------
 * Phase 2 — Correlation Matrix (DO NOT IMPLEMENT HERE)
 * ---------------------------------------------------------------------------
 * After family diversity, optionally reject cross-family pairs that are still
 * strongly dependent, e.g.:
 *   - 1X2 Home Win + Double Chance 1X
 *   - Over 2.5 Goals + BTTS Yes
 *   - Under 2.5 Goals + BTTS No
 *   - Goals total + Team Goals (when that slot exists)
 *
 * Integration without touching PredictorV3 / recommendation engine / odds:
 *   - Keep listSpecialBetCandidates() and MarketFamilyKey as-is.
 *   - Add a pure `areStronglyCorrelated(a, b): boolean` table in this module
 *     (or a sibling `specialBetCorrelation.ts`) keyed by family + pick shape.
 *   - Inside pickSpecialBetLegs, after the family check, also skip a candidate
 *     when it correlates with any already-selected leg.
 *   - UI continues to only render pickSpecialBetLegs output — no component
 *     filtering. Probabilities / confidence / odds stay read-only inputs.
 */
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
