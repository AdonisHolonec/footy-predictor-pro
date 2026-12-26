import { describe, expect, it } from "vitest";
import type { PredictionRow } from "../types";
import { isMissingFinalCount, legActual, pickActual } from "./pickActual";

const side = (o = {}) => ({ possession: 50, shotsTotal: 6, shotsOnTarget: 2, corners: 3, yellowCards: 1, redCards: null, ...o });
const live = (home = {}, away = {}) => ({ momentum: { raw: { home: side(home), away: side(away) } } });
const row = (pick: string, family: string, over: Record<string, unknown> = {}) =>
  ({ status: "2H", score: { home: 1, away: 1 }, recommended: { pick, family, period: "full_match", scope: "match" }, ...over }) as unknown as PredictionRow;

describe("the count behind a recommendation", () => {
  it("while the match is on, adds both teams for each kind of pick", () => {
    expect(pickActual(row("Over 11.5", "Corners", live({ corners: 4 })))).toEqual({ total: 7, final: false });
    expect(pickActual(row("Shots Under 26.5", "Shots", live()))).toEqual({ total: 12, final: false });
    expect(pickActual(row("SOT Over 7.5", "Shots on Target", live()))).toEqual({ total: 4, final: false });
    expect(pickActual(row("Cards Over 3.5", "Cards", live({ redCards: 1 })))).toEqual({ total: 3, final: false });
    expect(pickActual(row("Peste 1.5", "Over/Under", live()))).toEqual({ total: 2, final: false });
  });

  it("at the end uses the final numbers, never the last live ones", () => {
    const done = { status: "FT", ...live(), marketResults: { cornersTotal: 12 } };
    expect(pickActual(row("Over 11.5", "Corners", done))).toEqual({ total: 12, final: true });
    expect(pickActual(row("Over 11.5", "Corners", { status: "FT", ...live() }))).toBeNull();
    expect(pickActual(row("Over 11.5", "Corners", { status: "FT" }), { cornersTotal: 10 })).toEqual({ total: 10, final: true });
  });

  it("shows a real zero, but never invents one", () => {
    expect(pickActual(row("Over 11.5", "Corners", live({ corners: 0 }, { corners: 0 })))?.total).toBe(0);
    expect(pickActual(row("Over 11.5", "Corners", live({ corners: null })))).toBeNull();
    expect(pickActual(row("Over 11.5", "Corners"))).toBeNull();
  });

  it("stays silent before kickoff, on result picks and on a part of the match", () => {
    expect(pickActual(row("Over 11.5", "Corners", { status: "NS", ...live() }))).toBeNull();
    for (const [p, f] of [["1X", "Double Chance"], ["1", "1X2"], ["GG", "BTTS"], ["2-1", "Correct Score"]]) {
      expect(pickActual(row(p, f, live()))).toBeNull();
    }
    const half = { ...live(), recommended: { pick: "Over 1.5", family: "Over/Under", period: "first_half" } };
    expect(pickActual(row("", "", half))).toBeNull();
  });

  it("knows which finished matches still need their count asked for", () => {
    expect(isMissingFinalCount(row("Over 11.5", "Corners", { status: "FT" }))).toBe(true);
    expect(isMissingFinalCount(row("Over 11.5", "Corners", { status: "FT", marketResults: { cornersTotal: 9 } }))).toBe(false);
    expect(isMissingFinalCount(row("1X", "Double Chance", { status: "FT" }))).toBe(false);
    // Days later nobody is going to publish it: stop asking.
    expect(isMissingFinalCount(row("Over 11.5", "Corners", { status: "FT", kickoff: "2026-08-01T18:00:00Z" }))).toBe(false);
  });

  it("on a ticket, a pick on the result is answered by the score, a missing count is not", () => {
    expect(legActual(row("1X", "Double Chance", { score: { home: 1, away: 0 } }))).toEqual({ total: "1–0", final: false });
    expect(legActual(row("GG", "BTTS", { status: "FT", score: { home: 2, away: 1 } }))).toEqual({ total: "2–1", final: true });
    expect(legActual(row("1X", "Double Chance", { status: "NS", score: { home: 0, away: 0 } }))).toBeNull();
    expect(legActual(row("Over 11.5", "Corners"))).toBeNull();
  });
});
