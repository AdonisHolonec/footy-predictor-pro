import type { PredictionRow } from "../types";
import { pickCounts } from "../../server-utils/pickWords.js";
import { cardsFromCounts } from "../../server-utils/fixtureCardTotals.js";
import { isClosedWithoutResult } from "../../server-utils/unsettledVerdict.js";
import { isFixtureInPlay } from "./appUtils";
import { isFinalMatchStatus, officialTotalFor } from "./cardMarketOutcome";

type Counted = NonNullable<ReturnType<typeof pickCounts>>;
type MarketTotals = PredictionRow["marketResults"];

/** How much of what the pick counts has happened: so far, or in the whole match. */
export type PickActual = { total: number | string; final: boolean };

const both = (home: number | null | undefined, away: number | null | undefined) =>
  home == null || away == null ? null : home + away;

function liveTotal(counted: Exclude<Counted, "goals">, row: PredictionRow): number | null {
  const raw = row.momentum?.raw;
  if (!raw) return null;
  if (counted === "corners") return both(raw.home.corners, raw.away.corners);
  if (counted === "shots") return both(raw.home.shotsTotal, raw.away.shotsTotal);
  if (counted === "shotsOnTarget") return both(raw.home.shotsOnTarget, raw.away.shotsOnTarget);
  return both(
    cardsFromCounts(raw.home.yellowCards, raw.home.redCards)?.count,
    cardsFromCounts(raw.away.yellowCards, raw.away.redCards)?.count
  );
}

const FINAL_KEY = { corners: "cornersTotal", shots: "shotsTotal", shotsOnTarget: "shotsOnTargetTotal", cards: "cardsTotal" } as const;

/**
 * The real count behind an over/under recommendation, or null when there is none to
 * give: the match has not started, the source has not published it, or the pick is on
 * the result itself, which the score beside it already answers.
 *
 * Live counts come from the live poll and never enter `marketResults`: that field grades
 * the pick once the match ends, and must only ever hold final numbers.
 */
export function pickActual(row: PredictionRow, finalTotals?: MarketTotals | null): PickActual | null {
  const pick = row.recommended;
  const counted = pickCounts(pick?.pick, pick?.family);
  // The counts we hold are for the whole match and both teams.
  if (!counted || (pick?.period && pick.period !== "full_match") || (pick?.scope && pick.scope !== "match")) return null;

  const final = isFinalMatchStatus(row.status);
  if (!final && !isFixtureInPlay(row.status)) return null;

  const total =
    counted === "goals"
      ? officialTotalFor("goals", row)
      : final
        ? (row.marketResults?.[FINAL_KEY[counted]] ?? finalTotals?.[FINAL_KEY[counted]])
        : liveTotal(counted, row);
  return total == null || !Number.isFinite(Number(total)) ? null : { total: Number(total), final };
}

/**
 * The same for a ticket leg, where no score stands beside the pick: a pick on the result
 * is answered by the score. A count nobody published is never replaced by the score.
 */
export function legActual(row: PredictionRow): PickActual | null {
  if (pickCounts(row.recommended?.pick, row.recommended?.family)) return pickActual(row);
  const final = isFinalMatchStatus(row.status);
  if ((!final && !isFixtureInPlay(row.status)) || row.score?.home == null || row.score.away == null) return null;
  return { total: `${row.score.home}–${row.score.away}`, final };
}

/** A finished match whose recommendation still has no count to show, while one may still come. */
export function isMissingFinalCount(row: PredictionRow): boolean {
  const counted = pickCounts(row.recommended?.pick, row.recommended?.family);
  return Boolean(counted) && counted !== "goals" && isFinalMatchStatus(row.status) && !pickActual(row) && !isClosedWithoutResult(row);
}
