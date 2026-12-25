/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../../context/LocaleContext";
import type { PredictionRow } from "../../types";
import { chanceWords, finishedToday, priceNews, todayDeck, upcomingByLeague } from "../../utils/todayDeck";
import DeckCard from "../match/DeckCard";
import ChanceRow from "../match/ChanceRow";
import PriceNewsStrip from "./PriceNewsStrip";

afterEach(cleanup);

const FAIR = { pick: "Peste 2.5", family: "Over/Under", confidence: 60, odd: 1.5 };
const GOOD = { ...FAIR, odd: 1.8 };
const row = (id: number, probs: [number, number, number] | null, extra: Record<string, unknown> = {}) =>
  ({
    id, leagueId: 39, league: "Premier League", status: "NS", kickoff: "2026-12-26T17:00:00Z",
    teams: { home: `Home ${id}`, away: `Away ${id}` },
    probs: probs ? { p1: probs[0], pX: probs[1], p2: probs[2] } : {},
    recommended: FAIR, ...extra
  }) as unknown as PredictionRow;
const ids = (rows: PredictionRow[]) => rows.map((r) => r.id);

describe("the day's cards", () => {
  it("puts a good price first, then the clearest favourites", () => {
    expect(ids(todayDeck([row(1, [40, 30, 30]), row(2, [20, 20, 60]), row(3, [36, 32, 32], { recommended: GOOD })]))).toEqual([3, 2, 1]);
  });

  it("leaves out started, finished and incomplete matches", () => {
    const rows = [row(1, [40, 30, 30], { status: "1H" }), row(2, [40, 30, 30], { status: "FT" }), row(3, null), row(4, [40, 30, 30], { insufficientData: true })];
    expect(todayDeck(rows)).toEqual([]);
  });
});

describe("price news", () => {
  it("names the pick that beats our minimum", () => {
    expect(priceNews([row(1, [40, 30, 30]), row(2, [40, 30, 30], { recommended: GOOD })])).toMatchObject({ status: "found", odd: 1.8, minOdd: 1.67 });
  });

  it("says none only when prices could be checked", () => {
    expect(priceNews([row(1, [40, 30, 30])])).toEqual({ status: "none" });
    // A plan that hides the confidence, or a day already played: nothing to claim.
    expect(priceNews([row(1, [40, 30, 30], { recommended: { ...FAIR, confidence: null } })])).toBeNull();
    expect(priceNews([row(1, [40, 30, 30], { status: "FT" })])).toBeNull();
  });

  it("opens the match it names", () => {
    const onOpen = vi.fn();
    const good = row(2, [40, 30, 30], { recommended: GOOD });
    render(<LocaleProvider><PriceNewsStrip news={priceNews([good])!} onOpen={onOpen} /></LocaleProvider>);
    fireEvent.click(screen.getByRole("button"));
    expect(onOpen).toHaveBeenCalledWith(good);
  });
});

describe("by league", () => {
  it("groups what is to come; finished matches follow while there is room", () => {
    const rows = [row(1, [40, 30, 30], { status: "FT" }), row(2, [40, 30, 30], { status: "2H" }), row(3, [40, 30, 30]), row(4, [40, 30, 30], { leagueId: 283, league: "Liga I" })];
    expect(upcomingByLeague(rows).map((g) => [g.league, ids(g.rows)])).toEqual([["Premier League", [3]], ["Liga I", [4]]]);
    expect(ids(finishedToday(rows))).toEqual([1]);
    const full = Array.from({ length: 8 }, (_, i) => row(10 + i, [40, 30, 30]));
    expect(finishedToday([rows[0], ...full])).toEqual([]);
  });
});

describe("chances in words", () => {
  it.each([
    [[51, 23, 26], { kind: "side", side: "home", wins: 1, of: 2 }],
    [[19, 21, 60], { kind: "side", side: "away", wins: 3, of: 5 }],
    [[36, 30, 34], { kind: "level" }],
    [[30, 38, 32], { kind: "draw" }]
  ])("%j", ([home, draw, away], expected) => {
    expect(chanceWords({ home, draw, away })).toEqual(expected);
  });

  it("the card and the row state the same numbers", () => {
    const match = row(1, [19, 21, 60]);
    render(<LocaleProvider><DeckCard match={match} onOpen={() => {}} /><ChanceRow match={match} onOpen={() => {}} /></LocaleProvider>);
    expect(document.body.textContent).toContain("Away 1 câștigă cam 3 meciuri din 5.");
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe("Home 1 19%, Egal 21%, Away 1 60%");
    expect(document.querySelector("[data-chance-row] button")!.getAttribute("aria-label")).toMatch(/Home 1 19%, Egal 21%, Away 1 60%$/);
  });
});
