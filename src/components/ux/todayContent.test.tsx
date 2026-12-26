import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ActiveTicketCard, pickActiveTicket } from "./TodayActiveTicket";
import TodayResultsSummary from "./TodayResultsSummary";
import { LocaleProvider } from "../../context/LocaleContext";
import type { GlobalSpecialBet, GlobalSpecialBetSelection } from "../../types/globalSpecialBet";

/**
 * Today is content, not a second menu (navigation step 1): the entry-card grid
 * that repeated the tab bar is gone, replaced by the user's active ticket and a
 * one-line results summary, each with exactly one "see all" link.
 */

const NOW = Date.parse("2026-12-20T15:00:00Z");

function leg(id: string, status: GlobalSpecialBetSelection["status"], kickoff: string): GlobalSpecialBetSelection {
  return {
    id,
    special_bet_id: "b",
    fixture_id: Number(id.replace(/\D/g, "")) || 1,
    league_id: 1,
    fixture_label: `Echipa ${id} - Rival ${id}`,
    league_name: "Liga 1",
    kickoff_at: kickoff,
    market: "1X2",
    selection: "1",
    side: null,
    line: null,
    odds: 1.5,
    confidence: 70,
    value_score: null,
    probability: 0.6,
    status,
    settled_at: null
  };
}

function bet(overrides: Partial<GlobalSpecialBet> = {}): GlobalSpecialBet {
  return {
    id: "b1",
    user_id: "u",
    bet_date: "2026-12-20",
    league_ids: [],
    league_scope: "all",
    variant: 3,
    bet_kind: "combo",
    system_k: null,
    status: "pending",
    total_odds: 3.38,
    created_at: "2026-12-20T09:00:00Z",
    selections: [
      leg("s1", "won", "2026-12-20T12:00:00Z"),
      leg("s2", "pending", "2026-12-20T14:30:00Z"),
      leg("s3", "pending", "2026-12-20T19:00:00Z")
    ],
    ...overrides
  } as unknown as GlobalSpecialBet;
}

const inRo = (ui: ReactNode) => render(<LocaleProvider>{ui}</LocaleProvider>);

describe("pickActiveTicket", () => {
  it("returns the first pending ticket and ignores settled ones", () => {
    const settled = bet({ id: "old", status: "won" });
    const active = bet({ id: "live" });
    expect(pickActiveTicket([settled, active])?.id).toBe("live");
  });

  it("returns null when nothing is pending", () => {
    expect(pickActiveTicket([bet({ status: "lost" }), bet({ status: "void" })])).toBeNull();
    expect(pickActiveTicket([])).toBeNull();
  });
});

describe("ActiveTicketCard", () => {
  afterEach(cleanup);

  it("shows the shape, the progress and one link to Tickets", () => {
    const onOpen = vi.fn();
    inRo(<ActiveTicketCard bet={bet()} nowMs={NOW} onOpen={onOpen} />);
    const card = screen.getByTestId("today-ticket");
    expect(card.textContent).toContain("Combinat · 3 selecții");
    expect(card.textContent).toContain("1/3");
    // One leg kicked off and is still open.
    expect(card.textContent).toMatch(/1 în desfășurare/);
    const links = card.querySelectorAll("button");
    expect(links).toHaveLength(1);
    fireEvent.click(links[0]);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});

describe("TodayResultsSummary", () => {
  afterEach(cleanup);

  it("renders the win rate over settled predictions with one link to History", () => {
    const onOpen = vi.fn();
    inRo(<TodayResultsSummary winRate={67.4} settled={46} onOpen={onOpen} />);
    const block = screen.getByTestId("today-results");
    expect(block.textContent).toContain("67%");
    expect(block.textContent).toContain("46");
    fireEvent.click(block.querySelector("button")!);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("renders nothing before anything has settled", () => {
    inRo(<TodayResultsSummary winRate={0} settled={0} onOpen={() => {}} />);
    expect(screen.queryByTestId("today-results")).toBeNull();
  });
});
