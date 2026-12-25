import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { LocaleProvider } from "../context/LocaleContext";
import { ro } from "../i18n/ro";
import { en } from "../i18n/en";
import LandingAccess from "../pages/LandingAccess";
import TrackRecordSection from "./TrackRecordSection";
import { loadPublicTrackRecord, type PublicTrackRecord, type RecommendedRecord } from "../services/trackRecordService";

/**
 * The public pages used to headline the all-market aggregate as "real accuracy".
 * They must show the recommended pick, beside the rate its odds required, and
 * must never let the value-bet figures read as the same population.
 */
vi.mock("../services/trackRecordService", () => ({ loadPublicTrackRecord: vi.fn() }));
vi.mock("../hooks/useAuth", () => ({ useAuth: () => ({ user: null, loading: false }) }));

const stats = { pushes: 0, halfWins: 0, halfLosses: 0, pnlUnits: -5 };
const RECORD: RecommendedRecord = {
  ...stats,
  days: 30,
  settled: 161, wins: 106, losses: 55, hitRate: 65.8, breakEvenRate: 74.3, promisedRate: 74, roi: -11.1, roiCi95: 10.1,
  byFamily: [
    { ...stats, family: "Corners", settled: 90, wins: 60, losses: 30, hitRate: 66.7, breakEvenRate: 76, promisedRate: 77, roi: -12, roiCi95: 9 },
    { ...stats, family: "BTTS", settled: 4, wins: 3, losses: 1, hitRate: 75, breakEvenRate: 60, promisedRate: 58, roi: 22, roiCi95: 90 }
  ],
  gaps: [{ from: "2026-11-25", to: "2026-12-16", days: 21 }],
  excluded: { invalidMarket: 1, implausibleOdds: 1 }
};
const payload = (recommended: RecommendedRecord | null): PublicTrackRecord => ({
  ok: true, public: true, source: "snapshots", days: 45, asOf: "2026-12-25", recommended, trend: [], disclaimer: "",
  summary: { settled: 152, wins: 75, losses: 77, hitRate: 49.3, roi: 13.3, pnlUnits: 0.38, drawdown: 0.17, totalStake: 2.9, expectedValue: 0 }
});
const wrap = (ui: React.ReactElement) => render(<LocaleProvider><MemoryRouter>{ui}</MemoryRouter></LocaleProvider>);

beforeEach(() => vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("no network"))));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("recommended-pick record", () => {
  it("track record: leads with the pick, discloses gaps and exclusions, then names the value-bet block", async () => {
    vi.mocked(loadPublicTrackRecord).mockResolvedValue(payload(RECORD));
    wrap(<TrackRecordSection showLinkToFull={false} />);
    const panel = await screen.findByTestId("recommended-record");
    for (const text of ["65.8%", "74.3%", "-11.1%"]) expect(panel.textContent).toContain(text);
    expect(screen.getAllByTestId("record-gap")).toHaveLength(1);
    // The other population stays closed until asked for, and says it is another one.
    const section = screen.getByTestId("track-record-section");
    expect(section.textContent).not.toContain("49.3%");
    const more = screen.getByRole("button", { name: /value bets/i });
    expect(more.textContent).toContain("Nu se compară cu pickul recomandat");
    fireEvent.click(more);
    const text = section.textContent || "";
    expect(text.indexOf("-11.1%")).toBeLessThan(text.indexOf("49.3%"));
  });

  it("says the result in money, as a loss when it is one", async () => {
    vi.mocked(loadPublicTrackRecord).mockResolvedValue(payload({ ...RECORD, pnlUnits: -17.9 }));
    wrap(<TrackRecordSection showLinkToFull={false} />);
    expect((await screen.findByTestId("record-money")).textContent).toMatch(/^Cu 10 lei pe fiecare pick, ai fi pierdut 179 lei din 1\.?610 \(-11\.1%\)\.$/);
    cleanup();
    vi.mocked(loadPublicTrackRecord).mockResolvedValue(payload({ ...RECORD, roi: 4, pnlUnits: 6.4 }));
    wrap(<TrackRecordSection showLinkToFull={false} />);
    expect((await screen.findByTestId("record-money")).textContent).toMatch(/ai fi câștigat 64 lei/);
  });

  it("a tiny family sample is shown but not coloured as a result", async () => {
    vi.mocked(loadPublicTrackRecord).mockResolvedValue(payload(RECORD));
    wrap(<TrackRecordSection showLinkToFull={false} />);
    await screen.findByTestId("recommended-record");
    expect(screen.getByText("+22.0%").className).not.toMatch(/success/);
    expect(screen.getByText("-12.0%").className).toMatch(/danger/);
  });

  it("landing: shows won beside break-even, and hides the strip when the record is unavailable", async () => {
    vi.mocked(loadPublicTrackRecord).mockResolvedValue(payload(RECORD));
    wrap(<LandingAccess />);
    const strip = await screen.findByTestId("landing-record");
    expect(strip.textContent).toContain("65.8%");
    expect(strip.textContent).toContain("74.3%");
    cleanup();
    vi.mocked(loadPublicTrackRecord).mockResolvedValue(payload(null));
    wrap(<LandingAccess />);
    await waitFor(() => expect(loadPublicTrackRecord).toHaveBeenCalled());
    expect(screen.queryByTestId("landing-record")).toBeNull();
  });

  it("both dictionaries carry the same track keys", () => {
    expect(Object.keys(ro.track).sort()).toEqual(Object.keys(en.track).sort());
  });
});
