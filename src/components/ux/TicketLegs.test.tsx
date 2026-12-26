import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GlobalSpecialBetSelection } from "../../types/globalSpecialBet";
import TicketLegs from "./TicketLegs";

const fetchWithAuth = vi.fn();
vi.mock("../../utils/apiAuth", () => ({ fetchWithAuth: (...args: unknown[]) => fetchWithAuth(...args) }));

const leg = (fixture_id: number, market: string, selection: string, minutesAgo: number, result: unknown = null) =>
  ({
    id: `s${fixture_id}`, fixture_id, league_id: 39, fixture_label: "Arsenal – Chelsea", league_name: "Premier League",
    kickoff_at: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
    market, selection, odds: 1.8, confidence: 70, status: "pending", result
  }) as unknown as GlobalSpecialBetSelection;
const counts = () => screen.queryAllByText(/^(acum|now|final): /).map((el) => el.textContent?.replace(/^(acum|now)/, "now"));

beforeEach(() => fetchWithAuth.mockReset());
afterEach(cleanup);

describe("TicketLegs", () => {
  it("shows the stored result of finished matches without asking for anything", () => {
    const done = (over: object) => ({ status: "FT", score: { home: 2, away: 1 }, marketTotals: {}, ...over });
    render(
      <TicketLegs
        selections={[
          leg(1, "corners", "Over 9.5", 300, done({ marketTotals: { cornersTotal: 12 } })),
          leg(2, "dc", "1X", 300, done({})),
          leg(3, "ou", "Over 1.5", 300, done({})),
          leg(4, "corners", "Over 9.5", -600)
        ]}
      />
    );
    expect(counts()).toEqual(["final: 12", "final: 2–1", "final: 3"]);
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  it("follows a match that is on, from the live poll", async () => {
    const team = (corners: number) => ({ possession: 50, shotsTotal: 5, shotsOnTarget: 2, corners, yellowCards: 0, redCards: 0 });
    fetchWithAuth.mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        fixtures: [{
          id: 7, status: "2H", elapsed: 60, score: { home: 0, away: 0 },
          momentum: { homeMomentum: 50, awayMomentum: 50, dominantTeam: "balanced", trend: "stable", confidence: 50, raw: { home: team(4), away: team(3) } }
        }]
      })
    });
    render(<TicketLegs selections={[leg(7, "corners", "Over 11.5", 70)]} />);
    await waitFor(() => expect(counts()).toEqual(["now: 7"]));
    expect(fetchWithAuth.mock.calls[0][0]).toContain("view=live&ids=7");
  });
});
