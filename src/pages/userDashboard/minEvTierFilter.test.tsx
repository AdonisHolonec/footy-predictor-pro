import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useDerivedPredictions } from "./useDerivedPredictions";
import type { PredictionRow } from "../../types";
import type { UiPrefsV3 } from "../../hooks/useUiPrefs";

/**
 * PREMIUM receives no exact EV (valueEngineTierMask.js). A minEv saved earlier must
 * not then hide every row: the filter applies only when the feed carries EV.
 */
function row(id: number, ev: number | undefined): PredictionRow {
  return {
    id,
    leagueId: 39,
    league: "Premier League",
    teams: { home: `Home${id}`, away: `Away${id}` },
    kickoff: `2026-08-25T1${id}:00:00.000Z`,
    status: "NS",
    probs: { p1: 50, pX: 25, p2: 25 },
    recommended: { pick: "1", family: "1X2", confidence: 60, odd: 2 },
    valueBet: { detected: true, type: "1", ...(ev === undefined ? {} : { ev }) },
    valueEngine: { signal: "positive", positiveEV: true, ...(ev === undefined ? {} : { expectedValue: ev }) }
  } as unknown as PredictionRow;
}

const prefs = { watchlistFixtureIds: [], minEv: 2, preferredMarkets: [], notifyLiveSwing: false } as unknown as UiPrefsV3;

function visibleIds(preds: PredictionRow[]) {
  const { result } = renderHook(() =>
    useDerivedPredictions({ preds, history: [], prefs, matchesFilter: "all", matchSearch: "", showSettledMarketsOnly: false })
  );
  return result.current.visiblePreds.map((r) => r.id);
}

describe("saved minEv vs a tier without EV", () => {
  it("still filters when rows carry EV (FREE / ULTRA)", () => {
    expect(visibleIds([row(1, 1), row(2, 3)])).toEqual([2]);
  });

  it("does not empty the board when no row carries EV (PREMIUM)", () => {
    expect(visibleIds([row(1, undefined), row(2, undefined)])).toEqual([1, 2]);
  });
});
