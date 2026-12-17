import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { LocaleProvider } from "../context/LocaleContext";
import TrackRecordSection from "./TrackRecordSection";
import { loadPublicTrackRecord } from "../services/trackRecordService";
import { en } from "../i18n/en";
import { ro } from "../i18n/ro";

/**
 * With nothing settled in the window, /api/backtest?view=public-track reports
 * hitRate 0, roi 0, pnl 0. Those zeros are "no data", not a result: rendered as
 * numbers they read as a 0.0% hit rate and a green 0.0% ROI. They must render
 * as absent, in a neutral tone, with a localised explanation.
 */

vi.mock("../services/trackRecordService", () => ({ loadPublicTrackRecord: vi.fn() }));

const base = {
  ok: true,
  public: true,
  source: "live_settled" as const,
  days: 45,
  asOf: "2026-12-17",
  trend: [],
  disclaimer: ""
};
const EMPTY = { settled: 0, wins: 0, losses: 0, hitRate: 0, roi: 0, pnlUnits: 0, drawdown: 0, totalStake: 0, expectedValue: 0 };

const E = en as unknown as Record<string, Record<string, string>>;
const R = ro as unknown as Record<string, Record<string, string>>;
const emptyMsg = () => new RegExp(`^(${E.track.emptyWindow}|${R.track.emptyWindow})$`);

const wrap = (ui: React.ReactElement) => (
  <LocaleProvider>
    <MemoryRouter>{ui}</MemoryRouter>
  </LocaleProvider>
);

afterEach(cleanup);

function tileValue(label: string): HTMLElement {
  const labelEl = screen.getByText(label, { selector: "div" });
  return labelEl.nextElementSibling as HTMLElement;
}

describe("TrackRecordSection with nothing settled", () => {
  it("shows no rate, ROI or PnL figures and colours none of them as a result", async () => {
    vi.mocked(loadPublicTrackRecord).mockResolvedValue({ ...base, summary: EMPTY, byMarket: [] });
    render(wrap(<TrackRecordSection days={45} showLinkToFull={false} />));
    await waitFor(() => expect(screen.getByText("ROI", { selector: "div" })).toBeTruthy());

    const section = screen.getByTestId("track-record-section");
    expect(section.textContent).not.toMatch(/0\.0%/);
    expect(section.textContent).not.toMatch(/[+-]?0\.00u/);
    for (const label of ["ROI", "PnL", "Max DD"]) {
      const value = tileValue(label);
      expect(value.textContent, label).toBe("—");
      expect(value.className, label).not.toMatch(/fp-success|fp-danger|fp-warning/);
    }
  });

  it("explains the empty window in the active locale, from the dictionary", async () => {
    expect(E.track.emptyWindow, "en key").toBeTruthy();
    expect(R.track.emptyWindow, "ro key").toBeTruthy();
    vi.mocked(loadPublicTrackRecord).mockResolvedValue({ ...base, summary: EMPTY, byMarket: [] });
    render(wrap(<TrackRecordSection days={45} showLinkToFull={false} />));
    await waitFor(() => expect(screen.getByText(emptyMsg())).toBeTruthy());
  });

  it("a market row with nothing settled shows no hit rate or ROI either", async () => {
    vi.mocked(loadPublicTrackRecord).mockResolvedValue({
      ...base,
      summary: { ...EMPTY, settled: 4, wins: 3, losses: 1, hitRate: 75, roi: 12.5, pnlUnits: 0.5 },
      byMarket: [
        { key: "1X2", settled: 4, hitRate: 75, roi: 12.5 },
        { key: "BTTS", settled: 0, hitRate: 0, roi: 0 }
      ]
    });
    render(wrap(<TrackRecordSection days={45} showLinkToFull={false} />));
    await waitFor(() => expect(screen.getByText("BTTS")).toBeTruthy());
    const row = screen.getByText("BTTS").closest("tr") as HTMLElement;
    const cells = Array.from(row.querySelectorAll("td")).map((td) => td.textContent);
    expect(cells).toEqual(["BTTS", "0", "—", "—"]);
    expect((row.querySelectorAll("td")[3] as HTMLElement).className).not.toMatch(/fp-success|fp-danger/);
  });

  it("a window with settled bets still shows its figures, zeros included", async () => {
    vi.mocked(loadPublicTrackRecord).mockResolvedValue({
      ...base,
      summary: { ...EMPTY, settled: 10, wins: 5, losses: 5, hitRate: 50, roi: 0, pnlUnits: 0 },
      byMarket: []
    });
    render(wrap(<TrackRecordSection days={45} showLinkToFull={false} />));
    await waitFor(() => expect(screen.getByText("50.0%")).toBeTruthy());
    expect(tileValue("ROI").textContent).toBe("0.0%");
    expect(screen.queryByText(emptyMsg())).toBeNull();
  });
});
