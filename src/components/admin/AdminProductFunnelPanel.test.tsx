import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminProductFunnelPanel from "./AdminProductFunnelPanel";

const fetchProductFunnel = vi.fn();

vi.mock("../../services/productFunnelService", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../services/productFunnelService")>();
  return { ...actual, fetchProductFunnel: (...args: unknown[]) => fetchProductFunnel(...args) };
});

const SUMMARY = {
  days: 30,
  totals: [
    { event: "match_open", events: 120, visitors: 40, signedInVisitors: 12 },
    { event: "value_engine_view", events: 30, visitors: 20, signedInVisitors: 8 },
    { event: "watchlist_add", events: 9, visitors: 5, signedInVisitors: 5 },
    { event: "ticket_build", events: 0, visitors: 0, signedInVisitors: 0 }
  ],
  funnels: [
    {
      id: "discovery",
      steps: [
        { event: "match_open", visitors: 40 },
        { event: "value_engine_view", visitors: 20 },
        { event: "watchlist_add", visitors: 5 }
      ]
    }
  ]
};

describe("AdminProductFunnelPanel", () => {
  beforeEach(() => fetchProductFunnel.mockReset());
  afterEach(() => cleanup());

  it("loads the 30-day window and shows each funnel step with its conversion", async () => {
    fetchProductFunnel.mockResolvedValue(SUMMARY);
    render(<AdminProductFunnelPanel />);
    expect(fetchProductFunnel).toHaveBeenCalledWith(30);
    const funnel = await screen.findByRole("list", { name: "De la meci la urmărire" });
    expect(funnel.textContent).toContain("Au deschis un meci");
    expect(funnel.textContent).toContain("40");
    expect(funnel.textContent).toContain("50% din pasul anterior");
    expect(funnel.textContent).toContain("25% din pasul anterior");
    expect(funnel.textContent).toContain("13% din primul pas");
  });

  it("lists every event with totals, and an event nobody did reads as zero", async () => {
    fetchProductFunnel.mockResolvedValue(SUMMARY);
    render(<AdminProductFunnelPanel />);
    const row = await screen.findByRole("row", { name: /Au făcut un bilet/ });
    expect(row.textContent).toContain("0");
    expect(screen.getByRole("row", { name: /Au deschis un meci/ }).textContent).toContain("120");
  });

  it("switches the window and reloads", async () => {
    fetchProductFunnel.mockResolvedValue(SUMMARY);
    render(<AdminProductFunnelPanel />);
    await screen.findByRole("list", { name: "De la meci la urmărire" });
    fireEvent.click(screen.getByRole("button", { name: "7 zile" }));
    await waitFor(() => expect(fetchProductFunnel).toHaveBeenLastCalledWith(7));
  });

  it("says plainly when nothing has been recorded yet", async () => {
    fetchProductFunnel.mockResolvedValue({
      days: 30,
      totals: SUMMARY.totals.map((t) => ({ ...t, events: 0, visitors: 0, signedInVisitors: 0 })),
      funnels: []
    });
    render(<AdminProductFunnelPanel />);
    expect(await screen.findByText("Nimic înregistrat în această perioadă")).toBeTruthy();
  });

});
