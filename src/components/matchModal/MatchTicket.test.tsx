// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../../context/LocaleContext";
import type { PredictionRow } from "../../types";
import type { MarketOutcome } from "../../utils/cardMarketOutcome";
import type { SpecialBetLeg } from "../../utils/specialBet";
import { translate, type TranslateFn } from "../../i18n";
import MatchTicket from "./MatchTicket";
import PerformanceCounterModal from "../PerformanceCounterModal";

afterEach(cleanup);

const t: TranslateFn = (key, vars) => translate("ro", key, vars);
const match = {
  teams: { home: "Fulham", away: "Brighton" },
  recommended: { pick: "Over 8.5", family: "Corners", confidence: 92 }
} as unknown as PredictionRow;
const leg = (id: SpecialBetLeg["id"], pick: string, outcome: MarketOutcome = null) =>
  ({ id, pick, label: "GG", probability: 92.4, odd: 1.17, outcome, family: "BTTS" }) as SpecialBetLeg;

const show = (over: Partial<Parameters<typeof MatchTicket>[0]> = {}) => {
  const props = {
    match, unlocked: true, onUnlock: vi.fn(), legs: [leg("recommended", "Over 8.5"), leg("gg", "GG")], candidates: 3,
    legCount: 2 as const, onLegCount: vi.fn(), combinedOdd: 1.369, combinedOutcome: null as MarketOutcome, ...over
  };
  render(<LocaleProvider><MatchTicket {...props} /></LocaleProvider>);
  return props;
};

describe("the ticket of one match", () => {
  it("says each pick in full words, with its chance and odds", () => {
    show();
    const text = screen.getByTestId("match-ticket").textContent!;
    expect(text).toMatch(/92%/);
    expect(text).toMatch(/1\.17/);
    expect(text).toMatch(/1\.37/);
    expect(text).not.toMatch(/\b(GG|WIN|LOSE|Over)\b/);
  });

  it("names a pick on the result by the team it is about", () => {
    show({ legs: [leg("result", "1X"), leg("goals", "Over 1.5")] });
    const text = screen.getByTestId("match-ticket").textContent!;
    expect(text).toContain(t("recommendation.teamNoLoss", { team: "Fulham" }));
  });

  it("marks a settled ticket in words a screen reader can say, and an open one not at all", () => {
    show();
    expect(screen.queryByText(t("history.win"))).toBeNull();
    cleanup();
    show({ legs: [leg("goals", "Over 1.5", "win"), leg("gg", "GG", "loss")], combinedOutcome: "loss" });
    expect(screen.getAllByText(t("history.win"))).toHaveLength(1);
    expect(screen.getAllByText(t("history.loss"))).toHaveLength(2);
  });

  it("switches between two and three picks", () => {
    const { onLegCount } = show();
    fireEvent.click(screen.getByRole("button", { name: t("match.specialBetLegs", { n: 3 }) }));
    expect(onLegCount).toHaveBeenCalledWith(3);
  });

  it("offers the way in when the plan leaves tickets out, and shows no pick", () => {
    const { onUnlock } = show({ unlocked: false });
    expect(document.body.textContent).not.toMatch(/1\.17/);
    fireEvent.click(screen.getByRole("button", { name: t("card.unlock") }));
    expect(onUnlock).toHaveBeenCalledOnce();
  });
});

describe("results by league", () => {
  it("counts settled picks in words and leaves out leagues with none", () => {
    const row = (leagueId: number, leagueName: string, wins: number, losses: number) =>
      ({ leagueId, leagueName, wins, losses, pending: 3, settled: wins + losses, winRate: wins + losses ? (100 * wins) / (wins + losses) : 0 });
    render(<LocaleProvider><PerformanceCounterModal open onClose={() => {}} days={30} byLeague={[row(1, "La Liga", 20, 4), row(2, "Serie A", 0, 0)]} /></LocaleProvider>);
    expect(screen.getByText(t("perfLeagues.line", { won: 20, settled: 24 }))).toBeTruthy();
    expect(screen.getByText("83%")).toBeTruthy();
    expect(screen.queryByText("Serie A")).toBeNull();
  });
});
