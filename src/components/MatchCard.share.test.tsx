import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MatchCard from "./MatchCard";
import { LocaleProvider } from "../context/LocaleContext";
import { matchShareUrl } from "../utils/matchShare";
import type { PredictionRow } from "../types";

const row = (over: Record<string, unknown> = {}) =>
  ({
    id: 901,
    leagueId: 39,
    league: "Premier League",
    teams: { home: "Arsenal", away: "Chelsea" },
    kickoff: new Date(Date.now() + 3_600_000).toISOString(),
    status: "NS",
    probs: { p1: 50, pX: 28, p2: 22 },
    predictions: { oneXtwo: "1", gg: "GG", over25: "Peste 2.5", correctScore: "1-0" },
    recommended: { pick: "Over 2.5", family: "Over/Under", confidence: 72, odd: 1.8 },
    ...over
  }) as unknown as PredictionRow;
const PAGE = "https://footy-predictor-pro.vercel.app/meci/arsenal-chelsea-901";

const writeText = vi.fn();
function clickShare(r: PredictionRow) {
  const onShare = vi.fn();
  render(
    <LocaleProvider>
      <MatchCard row={r} logoColors={{}} onClick={() => {}} hashColor={() => "rgb(1,1,1)"} onShare={onShare} />
    </LocaleProvider>
  );
  fireEvent.click(screen.getByLabelText("Distribuie predicția"));
  return onShare;
}

beforeEach(() => {
  writeText.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, "share");
});

describe("sharing a match", () => {
  it("copies the text with the match's public page", async () => {
    const onShare = clickShare(row());
    expect(writeText.mock.calls[0][0]).toMatch(/^Arsenal .* Chelsea · .*72%\nhttps/);
    expect(writeText.mock.calls[0][0].endsWith(PAGE)).toBe(true);
    await waitFor(() => expect(onShare).toHaveBeenCalledWith("Link copiat"));
  });

  it("hands the link to the phone's share sheet", () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    clickShare(row());
    expect(share.mock.calls[0][0].url).toBe(PAGE);
  });

  it("shares only text for a league without pages, and does not claim a link", async () => {
    const onShare = clickShare(row({ leagueId: 40 }));
    expect(writeText.mock.calls[0][0]).not.toContain("http");
    await waitFor(() => expect(onShare).toHaveBeenCalledWith("Text copiat"));
  });

  it("does not share a made-up 0% when the confidence is not available", () => {
    clickShare(row({ recommended: { pick: "Over 2.5", family: "Over/Under", confidence: null } }));
    expect(writeText.mock.calls[0][0]).not.toContain("0%");
  });

  it("links in the reader's language, and never to a prediction saved after kickoff", () => {
    const kickoff = "2026-12-20T15:00:00Z";
    expect(matchShareUrl(row({ kickoff, savedAt: "2026-12-20T09:00:00Z" }), "en")).toContain("/en/match/arsenal-chelsea-901");
    expect(matchShareUrl(row({ kickoff, savedAt: "2026-12-20T15:00:00Z" }), "ro")).toBeNull();
  });
});
