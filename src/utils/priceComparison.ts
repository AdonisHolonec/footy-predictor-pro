import type { PredictionRow } from "../types";
import { isFinalStatus } from "../components/matchCard/derivations";
import { isFixtureInPlay } from "./appUtils";
import { recommendedOdd } from "./marketPicks";

/**
 * "Our minimum vs the offered price" for the RECOMMENDED pick, before kickoff.
 *
 * Presentation only. It inverts the probability already on screen into the
 * lowest odds at which that probability breaks even; it never ranks, selects
 * or changes a pick.
 */
export type PriceComparison =
  | { status: "edge" | "no_edge"; minOdd: number; odd: number }
  | { status: "untested" };

/**
 * Families whose stated probability has not held up: a minimum derived from it
 * would advertise edges that are not there. Same set as CH-014
 * (docs/audits/CH-014-no-edge-suppression-preregistration.md); a family leaves
 * this list only through its own pre-registered test.
 */
export const UNTESTED_PRICE_FAMILIES: ReadonlySet<string> = new Set(["Corners", "Shots", "Double Chance"]);

/** Rounded UP: at the printed minimum the pick must really break even. */
function minimumOdd(probabilityPct: number): number {
  return Math.ceil(10000 / probabilityPct - 1e-9) / 100;
}

/** The offered odds clear our minimum, on a market whose probabilities have held up. */
export function beatsMinimumPrice(row: PredictionRow): boolean {
  return comparePrice(row)?.status === "edge";
}

export function comparePrice(row: PredictionRow): PriceComparison | null {
  // After kickoff the stored price is history, not an offer.
  if (isFixtureInPlay(row.status) || isFinalStatus(row.status)) return null;
  const odd = recommendedOdd(row);
  if (odd == null) return null;
  if (UNTESTED_PRICE_FAMILIES.has(String(row.recommended?.family))) return { status: "untested" };

  // Tiers that hide the exact confidence must not get it back through the minimum.
  const raw = row.recommended?.confidence;
  const probability = raw == null ? Number.NaN : Number(raw);
  if (!(probability > 0 && probability < 100)) return null;
  // Whole and quarter lines can push: 1/p is only the break-even price on .5 lines.
  const line = row.recommended?.bookLine;
  if (line != null && Math.abs(Number(line) % 1) !== 0.5) return null;

  // One bookmaker is a quote, not a market: a large gap there is as likely a
  // mismatched line as an edge. Absent counts (legacy rows) are not penalised.
  if (Number(row.recommended?.bookmakersUsed) === 1) return null;

  const minOdd = minimumOdd(probability);
  return { status: odd >= minOdd ? "edge" : "no_edge", minOdd, odd };
}
