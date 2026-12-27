import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import HistorySection from "./HistorySection";
import { en } from "../../i18n/en";
import { ro } from "../../i18n/ro";

afterEach(cleanup);

/** The one performance block. Its content is irrelevant here — its count is not. */

/**
 * Whichever locale the environment resolves to, the copy must be one of these.
 *
 * `Dict` is recursive (`string | Dict`), so the leaf is narrowed explicitly
 * rather than reached through dotted access, which does not typecheck.
 */
function eitherLocale(key: "emptyDayTitle" | "emptyDayDesc"): RegExp {
  const leaf = (d: typeof en) => (d.history as unknown as Record<string, string>)[key];
  const variants = [leaf(en), leaf(ro)].map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(variants.join("|"));
}

describe("HistorySection", () => {
  it("renders no performance tracker — Results answers what happened, Performance answers how well", () => {
    render(<HistorySection history={[]} />);
    expect(screen.queryByTestId("tracker")).toBeNull();
    expect(screen.queryByText("W / L")).toBeNull();
  });

  it("explains an empty history instead of stating it", () => {
    render(<HistorySection history={[]} />);

    // EmptyState gives the user a heading plus a reason. The old bare Card gave
    // one muted line that named "sync" — an internal concept, not a user action.
    expect(screen.getByText(eitherLocale("emptyDayTitle"))).toBeTruthy();
    expect(screen.getByText(eitherLocale("emptyDayDesc"))).toBeTruthy();
    expect(screen.queryByText(/sync/i)).toBeNull();
  });

  it("still renders match rows when history has entries", () => {
    const history = [
      {
        id: 1,
        kickoff: "2026-08-17T18:00:00Z",
        teams: { home: "Rapid", away: "Farul" },
        validation: "win"
      }
    ] as unknown as Parameters<typeof HistorySection>[0]["history"];

    render(<HistorySection history={history} today="2026-08-17" />);

    expect(screen.getByText(/Rapid/)).toBeTruthy();
  });
});

/**
 * Exactly what `?view=list` returns: the eight fields the list reads, and none
 * of the analytical payload. Any component in this subtree that quietly assumed
 * a full row would throw here rather than in production.
 */
const LIGHT_ROW = {
  id: 1234567,
  leagueId: 283,
  league: "Liga I - Superliga",
  teams: { home: "FCSB Bucuresti", away: "CFR 1907 Cluj" },
  kickoff: "2026-08-01T18:00:00.000Z",
  status: "FT",
  score: { home: 2, away: 1 },
  recommended: { pick: "Peste 2.5", confidence: 0.71, odd: 1.85 },
  savedAt: "2026-08-01T21:05:00.000Z",
  validation: "win",
  cardMarkets: null,
  cardMarketValidations: { corners: "win" },
  modelVersion: "v3.2.1",
  logos: { home: "https://media.api-sports.io/football/teams/2246.png", away: "https://media.api-sports.io/football/teams/2249.png" },
  probs: { corners: { over85: 0.51 } }
} as unknown as Parameters<typeof HistorySection>[0]["history"][number];

describe("HistorySection on the light list projection", () => {
  it("renders a row that carries no analytical payload", () => {
    render(<HistorySection history={[LIGHT_ROW]} today="2026-08-01" />);

    // Teams, score and recommendation all come from the light contract now.
    expect(screen.getByText(/FCSB Bucuresti/)).toBeTruthy();
    expect(screen.getByText(/CFR 1907 Cluj/)).toBeTruthy();
    expect(screen.getByText(/2\s*-\s*1|2\s*–\s*1|2:1/)).toBeTruthy();
  });

  it("draws a known club's shirt and still uses the light row's crest for the other", () => {
    const { container } = render(<HistorySection history={[LIGHT_ROW]} today="2026-08-01" />);
    const logos = Array.from(container.querySelectorAll("img")).map((i) => i.getAttribute("src") || "");
    expect(logos.filter((s) => s.includes("2246.png"))).toHaveLength(1);
    expect(container.querySelectorAll("[data-shirt]:not([data-shirt='neutral'])")).toHaveLength(1);
  });

  it("does not fall back to the empty state for a light row", () => {
    render(<HistorySection history={[LIGHT_ROW]} today="2026-08-01" />);
    expect(screen.queryByText(eitherLocale("emptyDayTitle"))).toBeNull();
  });
});

describe("a pick that will never get a result", () => {
  const { voidNote, outcomeVoid } = ro.history as unknown as Record<string, string>;
  const enCopy = en.history as unknown as Record<string, string>;
  const old = (validation: string) =>
    [
      { id: 1, kickoff: "2026-08-17T18:00:00Z", status: "FT", teams: { home: "Rapid", away: "Farul" }, validation }
    ] as unknown as Parameters<typeof HistorySection>[0]["history"];

  it("says so on the row and explains it once, instead of waiting for ever", () => {
    render(<HistorySection history={old("pending")} today="2026-08-17" />);
    expect([voidNote, enCopy.voidNote]).toContain(screen.getByTestId("results-void").textContent);
    const row = document.querySelector("li[data-match-row] [data-slot='verdict']");
    expect([outcomeVoid, enCopy.outcomeVoid]).toContain(row?.textContent?.trim());
    expect(screen.queryByTestId("results-pending")).toBeNull();
  });

  it("a finished match that had no recommendation is neither waiting nor without a result", () => {
    const [none] = old("pending");
    const { container } = render(<HistorySection history={[{ ...none, recommended: { pick: "", confidence: null } }]} today="2026-08-17" />);
    expect(container.querySelector("[data-slot='no-pick']")).toBeTruthy();
    expect(screen.queryByTestId("results-pending")).toBeNull();
    expect(screen.queryByTestId("results-void")).toBeNull();
    expect(container.querySelector("[data-slot='verdict']")).toBeNull();
  });

  it("adds nothing on a day whose picks all have a result", () => {
    render(<HistorySection history={old("win")} today="2026-08-17" />);
    expect(screen.queryByTestId("results-void")).toBeNull();
  });
});
