import { calculateSyntheticXG } from "./advancedMath.js";

const SHOT_TYPES = ["shots insidebox", "shots outsidebox"];

function valueOf(statistics, type) {
  const row = (Array.isArray(statistics) ? statistics : []).find((s) => String(s?.type ?? "").toLowerCase() === type);
  if (row?.value == null || row.value === "") return null;
  const n = Number(row.value);
  return Number.isFinite(n) ? n : null;
}

/**
 * Expected goals of both sides from a match's statistics, the one source for every screen.
 *
 * The provider's own figure when it has one for both sides, else our estimate from the shots
 * and corners, for both: one side of each would compare two different measures. Null when not
 * even the shots are known, because an estimate of zero would read as a match without chances.
 *
 * @returns {{home: number, away: number} | null}
 */
export function matchXg(homeStatistics, awayStatistics) {
  const [home, away] = [homeStatistics, awayStatistics].map((s) => valueOf(s, "expected_goals"));
  if (home != null && away != null) return { home, away };
  const shotsKnown = [homeStatistics, awayStatistics].some((s) => SHOT_TYPES.some((type) => valueOf(s, type) != null));
  return shotsKnown ? { home: calculateSyntheticXG(homeStatistics), away: calculateSyntheticXG(awayStatistics) } : null;
}
