import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { UiPrefsV3 } from "../../hooks/useUiPrefs";
import type { PredictionRow } from "../../types";
import { useDerivedPredictions } from "./useDerivedPredictions";

const row = (id: number) =>
  ({
    id,
    leagueId: 39,
    league: "Premier League",
    teams: { home: `Home${id}`, away: `Away${id}` },
    kickoff: `2026-08-25T1${id}:00:00.000Z`,
    status: "NS",
    probs: { p1: 50, pX: 25, p2: 25 },
    predictions: { marketTiers: { gg: { tier: id === 1 ? "strong" : "toss" } } },
    recommended: { pick: "1", family: "1X2", confidence: 60, odd: 2 },
    valueBet: { detected: true, type: "1", ev: id }
  }) as unknown as PredictionRow;

/** Saved by the old "which markets do you prefer?" question and an old EV slider, still in people's browsers. */
const saved = { watchlistFixtureIds: [], notifyLiveSwing: false, minEv: 2, preferredMarkets: ["btts"] } as unknown as UiPrefsV3;

describe("filters saved by earlier versions", () => {
  it("hide no match any more, in the list or on Today", () => {
    const { result } = renderHook(() =>
      useDerivedPredictions({ preds: [row(1), row(2)], history: [], prefs: saved, matchesFilter: "all", matchSearch: "", showSettledMarketsOnly: false })
    );
    expect(result.current.visiblePreds.map((r) => r.id)).toEqual([1, 2]);
    expect(result.current.homePreds.map((r) => r.id)).toEqual([1, 2]);
  });
});
