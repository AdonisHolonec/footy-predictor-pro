import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import PriceVerdict from "../components/PriceVerdict";
import FeaturedPredictionCard from "../components/ux/FeaturedPredictionCard";
import { LocaleProvider } from "../context/LocaleContext";
import type { PredictionRow } from "../types";
import { comparePrice } from "./priceComparison";

const row = (recommended: Record<string, unknown> = {}, rest: Record<string, unknown> = {}) =>
  ({
    id: 1, league: "Serie A", teams: { home: "Genoa", away: "Udinese" }, kickoff: "2026-12-20T17:00:00Z", status: "NS",
    recommended: { pick: "Peste 1.5", family: "Over/Under", bookLine: 1.5, confidence: 78.018, odd: 1.42, ...recommended }, ...rest
  }) as unknown as PredictionRow;

afterEach(cleanup);

describe("comparePrice", () => {
  it("states the minimum and the edge, on real fixtures", () => {
    expect(comparePrice(row())).toEqual({ status: "edge", minOdd: 1.29, odd: 1.42 });
    expect(comparePrice(row({ confidence: 72.208, odd: 1.29 }))).toEqual({ status: "no_edge", minOdd: 1.39, odd: 1.29 });
  });

  it("rounds the minimum up, so the printed odds always break even", () => {
    for (let p = 50; p < 100; p += 0.37) {
      const result = comparePrice(row({ confidence: p }));
      if (!result || result.status === "untested") throw new Error("expected a comparison");
      expect((p / 100) * result.minOdd).toBeGreaterThanOrEqual(1 - 1e-9);
    }
    expect(comparePrice(row({ confidence: 80, odd: 1.25 }))).toMatchObject({ status: "edge", minOdd: 1.25 });
  });

  it("makes no claim for families whose probability is under test", () => {
    for (const family of ["Corners", "Shots", "Double Chance"]) expect(comparePrice(row({ family }))).toEqual({ status: "untested" });
  });

  it("stays silent after kickoff, without odds, on lines that can push, and when the tier hides the confidence", () => {
    expect(comparePrice(row({}, { status: "1H" }))).toBeNull();
    expect(comparePrice(row({}, { status: "FT" }))).toBeNull();
    expect(comparePrice(row({ odd: null }))).toBeNull();
    expect(comparePrice(row({ bookmakersUsed: 1 }))).toBeNull();
    expect(comparePrice(row({ bookmakersUsed: 5 }))).not.toBeNull();
    expect(comparePrice(row({ bookLine: 9 }))).toBeNull();
    expect(comparePrice(row({ bookLine: 8.25 }))).toBeNull();
    expect(comparePrice(row({ confidence: null, confidenceCategory: "high" }))).toBeNull();
  });
});

describe("price verdict surfaces", () => {
  it("value amber marks an edge only; no win/loss ink on either side", () => {
    const { container, rerender } = render(<LocaleProvider><PriceVerdict price={{ status: "edge", minOdd: 1.29, odd: 1.42 }} /></LocaleProvider>);
    expect(container.innerHTML).toMatch(/fp-value/);
    rerender(<LocaleProvider><PriceVerdict price={{ status: "no_edge", minOdd: 1.39, odd: 1.29 }} /></LocaleProvider>);
    expect(container.innerHTML).not.toMatch(/fp-value|fp-success|fp-danger/);
    expect(container.textContent).toContain("1.39");
  });

  it("the featured card compares the pick's own price, never the value bet's EV", () => {
    render(<LocaleProvider><FeaturedPredictionCard match={row({}, { valueBet: { detected: true, type: "2", ev: 39 } })} onOpenAnalysis={() => {}} /></LocaleProvider>);
    expect(screen.getByTestId("price-verdict").getAttribute("data-price")).toBe("edge");
    expect(document.body.textContent).not.toMatch(/39/);
  });
});
