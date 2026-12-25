import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../context/LocaleContext";
import PickLedgerPanel from "./PickLedgerPanel";
import { loadPickLedger, type LedgerPick } from "../services/trackRecordService";

vi.mock("../services/trackRecordService", () => ({ loadPickLedger: vi.fn() }));

const pick = (o: Partial<LedgerPick> = {}): LedgerPick => ({
  fixtureId: 1, kickoffAt: "2026-12-19T18:00:00Z", savedAt: "2026-12-19T11:20:00Z", league: "SuperLiga", home: "FCSB", away: "CFR Cluj",
  score: { home: 2, away: 1 }, pick: "Over 7.5", family: "Corners", period: "full_match", scope: "match", bookLine: 7.5,
  odd: 1.32, confidence: 77, outcome: "win", profit: 0.32, excluded: null, ...o
});
const mount = () => render(<LocaleProvider><PickLedgerPanel days={45} /></LocaleProvider>);
const button = (i = 0) => screen.getAllByRole("button")[i] as HTMLButtonElement;

beforeEach(() => vi.mocked(loadPickLedger).mockReset());
afterEach(cleanup);

describe("PickLedgerPanel", () => {
  it("asks for nothing until opened, then shows the match, pick, price and outcome", async () => {
    vi.mocked(loadPickLedger).mockResolvedValue({ total: 26, page: 1, pages: 2, items: [pick(), pick({ fixtureId: 2, odd: 26, profit: null, excluded: "implausibleOdds" })] });
    mount();
    expect(loadPickLedger).not.toHaveBeenCalled();
    fireEvent.click(button());
    await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(2));
    const [counted, excluded] = screen.getAllByRole("listitem");
    for (const text of ["FCSB", "2–1", "CFR Cluj", "1.32", "77%", "Câștigat"]) expect(counted.textContent).toContain(text);
    expect(excluded.textContent).toContain("Nu intră în calcul");
    expect(excluded.innerHTML).not.toMatch(/fp-success/);
    expect(button(0).disabled).toBe(true);
    fireEvent.click(button(1));
    await waitFor(() => expect(loadPickLedger).toHaveBeenLastCalledWith(45, 2));
  });

  it("a failed load says so and retries the same page", async () => {
    vi.mocked(loadPickLedger).mockRejectedValueOnce(new Error("x")).mockResolvedValue({ total: 1, page: 1, pages: 1, items: [pick()] });
    mount();
    fireEvent.click(button());
    await screen.findByRole("alert");
    fireEvent.click(button());
    await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(1));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
