import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../../i18n/en";
import { ro } from "../../i18n/ro";
import { translate } from "../../i18n/translate";
import type { MatchLiveEvent, PredictionRow } from "../../types";
import { eventLines } from "../../utils/liveEvents";
import MatchList from "../ux/MatchList";
import MatchListRow from "../ux/MatchListRow";

const fetchWithAuth = vi.fn();
vi.mock("../../utils/apiAuth", () => ({ fetchWithAuth: (...args: unknown[]) => fetchWithAuth(...args) }));

const stats = (shotsTotal: number, over = {}) => ({ possession: 50, shotsTotal, shotsOnTarget: 1, corners: 2, yellowCards: 0, redCards: 0, ...over });
const RAW = { home: stats(9, { fouls: 7, shotsInsideBox: 4 }), away: stats(4, { fouls: 11, shotsInsideBox: 1 }) };
const EVENTS: MatchLiveEvent[] = [
  { minute: 12, team: "home", type: "goal", player: "A. One", assist: "B. Two" },
  { minute: 58, team: "away", type: "substitution", player: "C. Three", assist: "D. Four", playerIn: "D. Four", playerOut: "C. Three" }
];
const row = (over: Partial<PredictionRow> = {}) =>
  ({
    id: 77,
    leagueId: 39,
    league: "Premier League",
    teams: { home: "North", away: "Harbour" },
    kickoff: new Date(Date.now() - 3_600_000).toISOString(),
    status: "2H",
    score: { home: 1, away: 0, minute: 60 },
    probs: { p1: 50, pX: 28, p2: 22 },
    predictions: {},
    recommended: { pick: "Over 2.5", confidence: 72, odd: 1.8 },
    momentum: { homeMomentum: 64, awayMomentum: 36, dominantTeam: "home", trend: "up", confidence: 80, raw: RAW, history: [{ minute: 60, raw: RAW }] },
    liveEvents: EVENTS,
    ...over
  }) as unknown as PredictionRow;

const onOpen = vi.fn();
const mount = (match = row()) => render(<MatchList label="list"><MatchListRow row={match} onOpen={onOpen} /></MatchList>);
const strip = () => document.querySelector("li button[aria-expanded]") as HTMLElement | null;
const open = async () => {
  await act(async () => {
    fireEvent.click(strip()!);
  });
};
const historyCalls = () => fetchWithAuth.mock.calls.filter(([url]) => String(url).includes("live-history"));

beforeEach(() => {
  onOpen.mockReset();
  fetchWithAuth.mockReset().mockResolvedValue({ ok: true, json: async () => ({ ok: true, points: [] }) });
});
afterEach(cleanup);

describe("the live card under a match in the list", () => {
  it("closed, it says the last event; it opens in place, without opening the match", async () => {
    mount();
    expect(strip()!.textContent).toMatch(/58'.*Harbour, D\. Four/);
    expect(historyCalls()).toHaveLength(0);
    await open();
    expect(strip()!.getAttribute("aria-expanded")).toBe("true");
    expect(onOpen).not.toHaveBeenCalled();
    expect(document.querySelector("[data-slot='live-events']")).toBeTruthy();
    expect(document.querySelector("[data-slot='live-stats']")).toBeTruthy();
    expect(screen.getAllByTestId("momentum-root")).toHaveLength(1);
    expect(historyCalls().map(([url]) => url)).toEqual(["/api/fixtures?view=live-history&id=77"]);
    fireEvent.click(document.querySelector("li > button")!);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("says what a press does, beside the news and not in place of it", async () => {
    mount();
    expect(strip()!.textContent).toMatch(/D\. Four.*Vezi statistici$/);
    await open();
    expect(strip()!.textContent).toMatch(/D\. Four.*Ascunde$/);
  });

  it("only a match being played has one, and only when there is something to say", () => {
    for (const over of [{ status: "NS" }, { status: "FT" }, { momentum: null, liveEvents: [] }] as Partial<PredictionRow>[]) {
      mount(row(over));
      expect(strip(), JSON.stringify(over)).toBeNull();
      cleanup();
    }
  });

  it("without events it says who is pressing", () => {
    mount(row({ liveEvents: [] }));
    expect(strip()!.textContent).toMatch(/North/);
  });

  it("the wave covers what others recorded before this person arrived", async () => {
    mount();
    await open();
    expect(document.querySelectorAll("[data-slot='wave']")).toHaveLength(0);
    expect(document.querySelector("[data-slot='wave-gap']")).toBeTruthy();
    cleanup();
    const points = Array.from({ length: 20 }, (_, i) => ({ minute: (i + 1) * 3, raw: { home: stats(i), away: stats(0) } }));
    fetchWithAuth.mockResolvedValue({ ok: true, json: async () => ({ ok: true, points }) });
    mount();
    await open();
    await waitFor(() => expect(document.querySelectorAll("[data-slot='wave']")).toHaveLength(1));
    expect(document.querySelector("[data-slot='wave-gap']")).toBeNull();
    expect(document.querySelector("[data-slot='wave-now']")).toBeTruthy();
  });

  it("still opens when the recorded readings cannot be had", async () => {
    fetchWithAuth.mockRejectedValue(new Error("offline"));
    mount();
    await open();
    expect(document.querySelector("[data-slot='live-events']")).toBeTruthy();
  });

  it("shows the first events and all of them on request", async () => {
    mount(row({ liveEvents: Array.from({ length: 9 }, (_, i) => ({ minute: i + 1, team: "home" as const, type: "yellow" as const, player: `P${i}` })) }));
    await open();
    const items = () => document.querySelectorAll("[data-slot='live-events'] li").length;
    expect(items()).toBe(5);
    fireEvent.click(screen.getByRole("button", { name: /\(9\)/ }));
    expect(items()).toBe(9);
  });

  it("every statistic shown has a name in both languages", async () => {
    mount(row({ momentum: { ...row().momentum!, raw: { home: { ...RAW.home, offsides: 1, saves: 2, passAccuracy: 81, expectedGoals: 1.2 }, away: RAW.away } } }));
    await open();
    fireEvent.click(screen.getByRole("button", { name: /\(12\)/ }));
    const names = [...document.querySelectorAll("[data-slot='live-stats'] > div > span:nth-of-type(2)")].map((el) => el.textContent);
    expect(names).toHaveLength(12);
    for (const name of names) expect(name).not.toMatch(/match\.|^$/);
  });
});

describe("the players of the match", () => {
  const player = (name: string, rating: number, goals = 0, assists = 0) => ({ name, rating, goals, assists });
  const topPlayers = {
    best: "away" as const,
    home: [player("H. One", 7.9, 0, 1), player("H. Two", 7), player("H. Three", 6.95)],
    away: [player("A. One", 8.7, 2, 2), player("A. Two", 7.2, 1), player("A. Three", 7.1)]
  };
  const section = () => document.querySelector("[data-slot='top-players']");

  it("names the best one and the first three of each side, in words", async () => {
    mount(row({ topPlayers }));
    await open();
    expect(section()!.firstElementChild!.textContent).toMatch(/A\. OneHarbour, 2 goluri, 2 pase decisive8\.7/);
    expect([...section()!.querySelectorAll("li")].map((li) => li.textContent)).toEqual([
      "7.9H. One1 pasă decisivă", "7.0H. Two", "7.0H. Three", "8.7A. One2 goluri, 2 pase decisive", "7.2A. Two1 gol", "7.1A. Three"
    ]);
    expect(screen.getAllByRole("img", { name: "Nota 8.7" })).toHaveLength(2);
  });

  it("is left out where there are no ratings", async () => {
    for (const none of [null, undefined]) {
      mount(row({ topPlayers: none }));
      await open();
      expect(section()).toBeNull();
      cleanup();
    }
  });
});

describe("events in words", () => {
  const t = (key: string, params?: Record<string, string | number>) => translate("ro", key, params);
  const lines = (event: Partial<MatchLiveEvent>) => eventLines({ minute: 1, team: "home", type: "goal", ...event } as MatchLiveEvent, t);

  it("names the scorer and the assist, and what kind of goal it was", () => {
    expect(lines({ player: "A", assist: "B" })).toEqual({ main: "A", more: "Pasă decisivă: B" });
    expect(lines({ type: "ownGoal", player: "A" })).toEqual({ main: "A", more: "Autogol" });
    expect(lines({})).toEqual({ main: "Gol", more: null });
  });

  it("says who came on only when it is known", () => {
    expect(lines({ type: "substitution", player: "A", assist: "B", playerIn: "B", playerOut: "A" })).toEqual({ main: "Intră B", more: "Iese A" });
    expect(lines({ type: "substitution", player: "A", assist: "B" })).toEqual({ main: "A ↔ B", more: null });
  });

  it("puts a reason in the reader's language and never shows one it does not recognise", () => {
    expect(lines({ type: "yellow", player: "A", reason: "Foul" })).toEqual({ main: "A", more: "fault" });
    expect(lines({ type: "red", player: "A", reason: "Serious Foul" })).toEqual({ main: "A", more: "fault grav" });
    expect(lines({ type: "yellow", player: "A", reason: "Something odd" })).toEqual({ main: "A", more: null });
    expect(lines({ type: "var", detail: "Goal Disallowed - offside", player: "A" })).toEqual({ main: "Gol anulat", more: "A, ofsaid" });
    expect(lines({ type: "var", detail: "Penalty confirmed" })).toEqual({ main: "Penalty confirmat", more: null });
    expect(lines({ type: "var", detail: "Unknown" })).toEqual({ main: "VAR", more: null });
  });

  it("the new texts exist in both languages", () => {
    expect(Object.keys(en.match).sort()).toEqual(Object.keys(ro.match).sort());
  });
});
