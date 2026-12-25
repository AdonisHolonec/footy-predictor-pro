import type { PredictionRow } from "../types";

export type MatchChances = { home: number; draw: number; away: number };

/** The model's three match chances, or null when any is missing: a gap is never drawn as zero. */
export function readChances(probs: PredictionRow["probs"] | null | undefined): MatchChances | null {
  if (probs?.p1 == null || probs.pX == null || probs.p2 == null) return null;
  const chances = { home: Number(probs.p1), draw: Number(probs.pX), away: Number(probs.p2) };
  const values = Object.values(chances);
  return values.every((v) => Number.isFinite(v) && v >= 0) && values.some((v) => v > 0) ? chances : null;
}
