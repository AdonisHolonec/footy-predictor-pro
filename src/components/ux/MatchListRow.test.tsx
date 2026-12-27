import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { mergePredictionRows } from "../../utils/appUtils";
import MatchListRow from "./MatchListRow";
import HomeSection from "./HomeSection";
import MatchesSection from "./MatchesSection";
import { en } from "../../i18n/en";
import { ro } from "../../i18n/ro";
import type { PredictionRow } from "../../types";

/**
 * UX-A — the list row. LIST = scan + selection: one structure for pre-match,
 * live and settled; both shirts on every row; the prediction is the only
 * accent; confidence and odds are read, not decorated; everything else lives
 * behind the row in Match Detail.
 */

type Leaves = Record<string, Record<string, string>>;
const E = en as unknown as Leaves;
const R = ro as unknown as Leaves;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const either = (ns: string, key: string) => new RegExp(`(${esc(E[ns][key])}|${esc(R[ns][key])})`);

vi.mock("./GlobalSpecialBetSection", () => ({ default: () => null }));
vi.mock("./RecentPerformanceCard", () => ({ default: () => null }));

afterEach(cleanup);

function row(overrides: Record<string, unknown> = {}): PredictionRow {
  return {
    id: 1,
    leagueId: 39,
    league: "Premier League",
    teams: { home: "Arsenal", away: "Chelsea" },
    kickoff: "2026-08-25T17:30:00.000Z",
    status: "NS",
    logos: { home: "https://img/arsenal.png", away: "https://img/chelsea.png" },
    probs: { p1: 0.5, pX: 0.25, p2: 0.25 },
    recommended: { pick: "Over 2.5", family: "Over/Under", confidence: 78, odd: 1.85 },
    ...overrides
  } as unknown as PredictionRow;
}

function renderRow(r: PredictionRow, props: Record<string, unknown> = {}) {
  const onOpen = vi.fn();
  const onToggleWatch = vi.fn();
  const { container } = render(
    <ul>
      <MatchListRow row={r} onOpen={onOpen} onToggleWatch={onToggleWatch} {...props} />
    </ul>
  );
  const li = container.querySelector("li")!;
  const slot = (name: string) => li.querySelector(`[data-slot="${name}"]`) as HTMLElement | null;
  return { container, li, slot, onOpen, onToggleWatch };
}

const kickoffText = new Date("2026-08-25T17:30:00.000Z").toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" });

describe("MatchListRow · pre-match", () => {
  it("[1][11] renders kickoff in the time slot and nothing between the names", () => {
    const { slot } = renderRow(row());
    expect(slot("time-value")?.textContent).toBe(kickoffText);
    expect(slot("score")).toBeNull();
  });

  it("in play with a null score shows no score — never null–null (live-state audit, case B)", () => {
    const { slot } = renderRow(row({ status: "1H", score: { home: null, away: null, minute: 12 } }));
    expect(slot("score")).toBeNull();
    expect(slot("teams")?.textContent).not.toMatch(/null/);
    expect(slot("time")?.textContent).toMatch(/12/);
  });

  it("in play with 0–0 prints the real score", () => {
    const { slot } = renderRow(row({ status: "1H", score: { home: 0, away: 0, minute: 3 } }));
    expect(slot("score")?.textContent).toMatch(/0–0/);
  });

  it("[4][5] shows both clubs' shirts, and the chances as a split bar", () => {
    const { li, slot } = renderRow(row());
    expect([...li.querySelectorAll("[data-shirt]")].map((n) => n.getAttribute("data-shirt"))).toEqual(["Arsenal", "Chelsea"]);
    expect([...slot("chances")!.children].map((n) => n.textContent)).toEqual(["50%", "25%", "25%"]);
    expect(li.querySelector("button")!.getAttribute("aria-label")).toMatch(/Arsenal 50%, (Egal|Draw) 25%, Chelsea 25%/);
  });

  it("draws no bar when a chance is missing, and none in play: those were the chances before kickoff", () => {
    expect(renderRow(row({ probs: { p1: 50, pX: null, p2: 25 } })).slot("chances")).toBeNull();
    cleanup();
    expect(renderRow(row({ status: "2H", score: { home: 1, away: 0, minute: 67 } })).slot("chances")).toBeNull();
  });

  it("[6][7][8] shows prediction, confidence and odds", () => {
    const { slot } = renderRow(row());
    expect(slot("prediction")?.textContent).toMatch(/2\.5/);
    // Each number is named: the bar above it has percentages of its own.
    expect(slot("confidence")?.textContent).toBe(`${R.match.confidence} 78%`);
    // 78% breaks even at 1.29 (rounded up), stated beside the offered price.
    expect(slot("min-odds")?.textContent).toBe("merită de la 1.29");
    expect(slot("odds")?.textContent).toBe("cota 1.85");
  });

  /*
    The row's accessible name is assembled from i18n keys, and a key that does
    not exist is not a crash — `t()` returns the KEY, so the label silently
    reads "match.odds 1.85" to a screen reader. That shipped for three weeks
    (t("match.odds") against a dictionary defining match.odd) and was found only
    when an E2E test lost the word it was matching on.

    So this asserts the resolved word, and then asserts that NO dotted key
    survives anywhere in the name — the second half is what would have caught
    the original defect, and catches the next one in any of the five keys this
    label is built from.
  */
  it("speaks the odds label, and leaks no unresolved i18n key into the accessible name", () => {
    const { li } = renderRow(row());
    const name = li.querySelector("button[aria-label]")!.getAttribute("aria-label")!;

    // The label must sit against its VALUE. Matching the bare word is not
    // enough: "odd" is a substring of the broken "match.odds", so a looser
    // assertion passed while the defect was still there.
    expect(name).toMatch(new RegExp(`${either("match", "odd").source} 1[.]85`));
    expect(name).toMatch(new RegExp(`${either("match", "confidence").source} 78%`));
    // Any `namespace.key` token means t() fell through to the key it was given.
    // `history` is in the list because the settled rows add t("history.win"|"loss"|
    // "outcomePush") to this same name (MatchListRow.tsx:127-131).
    expect(name, `unresolved i18n key in the row's accessible name: "${name}"`).not.toMatch(
      /(?:match|card|common|dash|list|shell|history)\.[a-zA-Z]/
    );
  });

  it("prediction carries the accent and nothing else does", () => {
    const { slot, li } = renderRow(row());
    expect(slot("prediction")?.className).toMatch(/--fp-accent/);
    expect(slot("confidence")?.className).not.toMatch(/--fp-accent|success|danger/);
    expect(slot("odds")?.className).not.toMatch(/--fp-accent|success|danger/);
    // No red/green before settlement, anywhere in the row.
    expect(li.innerHTML).not.toMatch(/fp-success|fp-danger/);
  });
});

describe("MatchListRow · live", () => {
  const liveRow = row({ status: "2H", score: { home: 1, away: 0, minute: 67 } });

  it("[2][10] renders minute and score in the same two slots", () => {
    const { slot } = renderRow(liveRow);
    expect(slot("time-value")?.textContent).toBe("67'");
    expect(slot("score")?.textContent).toBe("1–0");
  });

  it("formats stoppage time from upstream minute + extra", () => {
    const { slot } = renderRow(row({ status: "1H", score: { home: 0, away: 0, minute: 45, extra: 2 } }));
    expect(slot("time-value")?.textContent).toBe("45+2'");
  });

  it("[3] is the same component with the same structure as pre-match", () => {
    const pre = renderRow(row());
    // The day label ("Astăzi") is pre-match-only by design: a live match is
    // today by definition and a finished one has no upcoming day. Everything
    // else must be structurally identical across states.
    // The minimum odds follow the same rule: after kickoff there is no offer to compare.
    // The pick's count is the opposite: before kickoff there is nothing to count.
    const DAY_SLOTS = new Set(["day", "min-odds", "score", "chances", "pick-count"]);
    const slotsOf = (root: HTMLElement) =>
      [...root.querySelectorAll("[data-slot]")].map((el) => el.getAttribute("data-slot")).filter((s) => !DAY_SLOTS.has(s || ""));
    const preSlots = slotsOf(pre.li);
    const preClasses = (pre.li.querySelector("button") as HTMLElement).className;
    cleanup();
    const live = renderRow(liveRow);
    const liveSlots = slotsOf(live.li);
    const liveClasses = (live.li.querySelector("button") as HTMLElement).className;
    expect(liveSlots).toEqual(preSlots);
    expect(liveClasses).toBe(preClasses);
    // Every slot keeps its exact classes across states, except the two whose
    // DATA changes colour by design (time → live token, score → live token).
    const classesOf = (root: HTMLElement) =>
      [...root.querySelectorAll("[data-slot]")]
        .filter((el) => !["time", "score"].includes(el.getAttribute("data-slot") || "") && !DAY_SLOTS.has(el.getAttribute("data-slot") || ""))
        .map((el) => `${el.getAttribute("data-slot")}:${el.className}`);
    expect(classesOf(live.li)).toEqual(classesOf(pre.li));
  });

  it("marks live with the live token only, never red/green", () => {
    const { slot, li } = renderRow(liveRow);
    expect(slot("time")?.className).toMatch(/--fp-live/);
    expect(li.innerHTML).not.toMatch(/fp-success|fp-danger/);
    expect(li.getAttribute("data-match-row")).toBe("live");
  });

  it("[21][22][23] carries no momentum, market table, win-probability strip or referee/weather", () => {
    const { li } = renderRow(
      row({
        status: "2H",
        score: { home: 1, away: 0, minute: 67 },
        referee: "Michael Oliver",
        momentum: { homeMomentum: 60, awayMomentum: 40, dominantTeam: "home", trend: "up", confidence: 70 }
      })
    );
    expect(li.querySelector("table")).toBeNull();
    expect(li.textContent).not.toMatch(/Michael Oliver|°C/);
    expect(li.textContent).not.toMatch(either("card", "momentum"));
    expect(li.querySelector("[aria-label*='robab']")).toBeNull();
  });
});

describe("MatchListRow · fallbacks and settled", () => {
  it("[12] shows the compact fallback when odds are missing", () => {
    const { slot } = renderRow(row({ recommended: { pick: "Over 2.5", family: "Over/Under", confidence: 78 }, odds: undefined }));
    expect(slot("odds")?.textContent).toBe(R.price.none);
  });

  it("[13] a club without a known shirt shows its crest, and the neutral shirt when that fails to load", () => {
    const { li } = renderRow(row({ teams: { home: "Luton", away: "Chelsea" } }));
    const crest = li.querySelector("[data-crest='Luton']") as HTMLImageElement;
    expect(crest.src).toContain("arsenal");
    expect(li.querySelectorAll("[data-crest]")).toHaveLength(1);
    fireEvent.error(crest);
    expect(li.querySelector("[data-crest]")).toBeNull();
    expect(li.querySelector("[data-shirt='neutral']")).toBeTruthy();
  });

  it("[14] settled: FT in the time slot, score in the centre, outcome token, prediction no longer accented", () => {
    const { slot, li } = renderRow(
      row({ status: "FT", score: { home: 3, away: 1 }, cardMarketValidations: { recommended: "win" } })
    );
    expect(slot("time-value")?.textContent).toMatch(either("list", "fullTimeShort"));
    expect(slot("score")?.textContent).toBe("3–1");
    expect(slot("prediction")?.className).not.toMatch(/--fp-accent/);
    expect(li.getAttribute("data-match-row")).toBe("final");
    expect(li.textContent).toMatch(either("history", "win"));
  });
});

describe("MatchListRow · interaction and accessibility", () => {
  it("[16] the row is a real button: click and keyboard open the match", () => {
    const { li, onOpen } = renderRow(row());
    const btn = li.querySelector("button")!;
    expect(btn.getAttribute("type")).toBe("button");
    fireEvent.click(btn);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(btn.className).toMatch(/focus-visible:outline/);
  });

  it("has an accessible name carrying teams, time, prediction, confidence, odds and state", () => {
    const { li } = renderRow(row({ status: "2H", score: { home: 1, away: 0, minute: 67 } }));
    const name = li.querySelector("button")!.getAttribute("aria-label")!;
    expect(name).toMatch(/Arsenal/);
    expect(name).toMatch(/Chelsea/);
    expect(name).toMatch(/67'/);
    expect(name).toMatch(/1–0/);
    expect(name).toMatch(/2\.5/);
    expect(name).toMatch(/78%/);
    expect(name).toMatch(/1\.85/);
    expect(name).toMatch(either("card", "live"));
  });

  it("[15] the favourite control is a 44 px sibling that never opens the row", () => {
    const { li, onOpen, onToggleWatch } = renderRow(row());
    const star = screen.getByRole("button", { name: either("card", "addFavorite") });
    expect(star.parentElement).toBe(li);
    expect(star.className).toMatch(/\bh-11\b/);
    expect(star.className).toMatch(/\bw-11\b/);
    fireEvent.click(star);
    expect(onToggleWatch).toHaveBeenCalledTimes(1);
    expect(onOpen).not.toHaveBeenCalled();
    expect(star.getAttribute("aria-pressed")).toBe("false");
  });

  it("renders no favourite slot when the handler is absent", () => {
    const { li } = renderRow(row(), { onToggleWatch: undefined });
    expect(li.querySelectorAll("button")).toHaveLength(1);
  });
});

describe("MatchListRow · layout grammar", () => {
  it("puts the pick, then when, on their own line, beside the teams from lg", () => {
    const { slot } = renderRow(row());
    expect(slot("facts")?.className).toMatch(/col-span-3/);
    expect(slot("facts")?.className).toMatch(/lg:col-span-1/);
    expect([...slot("facts")!.children].map((n) => n.getAttribute("data-slot"))).toEqual([null, "time"]);
    expect(slot("prediction")!.nextElementSibling!.contains(slot("confidence"))).toBe(true);
    expect(slot("prediction")!.nextElementSibling!.contains(slot("odds"))).toBe(true);
  });

  it("never cuts a team name", () => {
    const { slot } = renderRow(row({ teams: { home: "Sepsi OSK Sfantu Gheorghe", away: "Universitatea Craiova" } }));
    for (const side of ["home", "away"]) expect(slot(side)!.className).not.toMatch(/truncate|nowrap/);
  });

  it("sets no text below 14 px", () => {
    const src = readFileSync(join(__dirname, "MatchListRow.tsx"), "utf8");
    expect(src).not.toMatch(/text-xs|text-\[\d+px\]/);
  });
});

function renderHome(overrides: Record<string, unknown> = {}) {
  const matches = [
    row({ id: 1, teams: { home: "Arsenal", away: "Chelsea" }, recommended: { pick: "Over 2.5", family: "Over/Under", confidence: 88, odd: 1.8 } }),
    row({ id: 2, teams: { home: "Leeds", away: "Burnley" }, recommended: { pick: "Over 2.5", family: "Over/Under", confidence: 81, odd: 1.9 } }),
    row({ id: 3, teams: { home: "Rayo", away: "Alaves" }, status: "2H", score: { home: 1, away: 0, minute: 67 } }),
    row({ id: 4, teams: { home: "Wolves", away: "Brentford" }, recommended: { pick: "Over 2.5", family: "Over/Under", confidence: 72, odd: 2.0 } })
  ];
  render(
    <HomeSection
      matches={matches}
      counts={{ total: 4 }}
      liveCount={1}
      accessTier="ultra"
      marketValidationsByFixtureId={new Map()}
      isWatched={() => false}
      onToggleWatch={() => {}}
      onOpenMatch={() => {}}
      onUpgradeRequired={() => {}}
      onGoMatches={() => {}}
      onGoLive={() => {}}
      onGoHistory={() => {}}
      trackerStats={{ wins: 0, losses: 0, winRate: 0, settled: 0, pending: 0 } as never}
      selectedDate="2026-08-25"
      {...overrides}
    />
  );
}

describe("Home · list-first composition", () => {
  it("[20] in-play rows stay in the ticker; the rest are listed by league", () => {
    renderHome();
    expect(document.querySelectorAll("li[data-match-row]")).toHaveLength(1);
    expect(document.querySelectorAll("li[data-chance-row]")).toHaveLength(3);
  });
});

describe("Matches · list composition", () => {
  it("renders every match as a row, in play first and then by league, no cards, no table", () => {
    render(
      <MatchesSection
        matches={[row({ id: 1 }), row({ id: 2, status: "2H", score: { home: 0, away: 2, minute: 80 } })]}
        accessTier="free"
        marketValidationsByFixtureId={new Map()}
        isWatched={() => false}
        onToggleWatch={() => {}}
        onOpenMatch={() => {}}
        onUpgradeRequired={() => {}}
        matchesFilter="all"
        onSetFilter={() => {}}
        loading={false}
      />
    );
    expect(screen.getAllByRole("list").map((l) => l.getAttribute("aria-label"))).toEqual([expect.stringMatching(either("dash", "inPlayNow")), "Premier League"]);
    expect(document.querySelector("li[data-match-row]")!.getAttribute("data-match-row")).toBe("live");
    expect(document.querySelectorAll("li[data-match-row]")).toHaveLength(2);
    expect(document.querySelector("table")).toBeNull();
  });
});

describe("MatchListRow · the count behind the pick", () => {
  const corners = { recommended: { pick: "Over 11.5", family: "Corners", confidence: 70, odd: 1.8 } };
  const count = (c: HTMLElement) => c.querySelector("[data-slot='pick-count']");

  it("follows the pick while the match is on, and in the spoken name", () => {
    const team = (n: number) => ({ possession: 50, shotsTotal: 1, shotsOnTarget: 1, corners: n, yellowCards: 0, redCards: 0 });
    const { container } = renderRow(row({ ...corners, status: "2H", score: { home: 0, away: 0, minute: 60 }, momentum: { raw: { home: team(4), away: team(3) } } }));
    expect(count(container)?.textContent).toMatch(/: 7$/);
    expect(count(container)?.getAttribute("data-final")).toBe("false");
    expect(container.querySelector("button")?.getAttribute("aria-label")).toMatch(/: 7/);
  });

  it("gives the final number after the match, and nothing before it", () => {
    const done = renderRow(row({ ...corners, status: "FT", score: { home: 1, away: 0 }, marketResults: { cornersTotal: 12 } }));
    expect(count(done.container)?.textContent).toMatch(/final: 12/);
    expect(count(renderRow(row(corners)).container)).toBeNull();
  });
});

describe("MatchListRow · no odds worth the risk", () => {
  const none = { recommended: { pick: "", family: null, confidence: null } };

  it("says there is no recommendation, with no confidence or odds beside it", () => {
    const { container, slot } = renderRow(row(none));
    expect(slot("no-pick")?.textContent).toMatch(either("price", "noPick"));
    for (const name of ["prediction", "confidence", "odds"]) expect(slot(name)).toBeNull();
    const spoken = container.querySelector("button")!.getAttribute("aria-label")!;
    expect(spoken).toMatch(either("price", "noPick"));
    expect(spoken).not.toMatch(either("match", "confidence"));
  });

  it("does not let the match's previous pick show through", () => {
    const [merged] = mergePredictionRows([row()], [row(none)]);
    expect(merged.recommended).toEqual(none.recommended);
  });
});
