import type { PredictionRow } from "../types";
import { priceVerdict } from "../../server-utils/priceRule.js";
import { isFinalStatus } from "../components/matchCard/derivations";
import { isFixtureInPlay } from "./appUtils";
import { recommendedOdd } from "./marketPicks";

export type PriceComparison =
  | { status: "edge" | "no_edge"; minOdd: number; odd: number }
  | { status: "untested" };

/** The offered odds clear our minimum, on a market whose probabilities have held up. */
export function beatsMinimumPrice(row: PredictionRow): boolean {
  return comparePrice(row)?.status === "edge";
}

/** The price verdict for a row's recommended pick, before kickoff. The rule itself is server-utils/priceRule.js. */
export function comparePrice(row: PredictionRow): PriceComparison | null {
  // After kickoff the stored price is history, not an offer.
  if (isFixtureInPlay(row.status) || isFinalStatus(row.status)) return null;
  const { family, confidence, bookLine, bookmakersUsed, oddsCoverChance } = row.recommended ?? {};
  const verdict = priceVerdict({ family, confidence, bookLine, bookmakersUsed, odd: recommendedOdd(row) }) as PriceComparison | null;
  // The confidence shown is lowered in leagues we know less, so it can fall just short of odds
  // the pick was chosen for. The two must not contradict each other: say nothing.
  return verdict?.status === "no_edge" && oddsCoverChance ? null : verdict;
}
