import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import PickCard from "../components/matchModal/PickCard";
import { LocaleProvider } from "../context/LocaleContext";
import type { PredictionRow } from "../types";
import { comparePrice, type PriceComparison } from "./priceComparison";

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

  it("never calls the odds too low on a pick chosen because they cover its chance", () => {
    const lowered = { confidence: 53, odd: 1.7 };
    expect(comparePrice(row(lowered))).toMatchObject({ status: "no_edge" });
    expect(comparePrice(row({ ...lowered, oddsCoverChance: true }))).toBeNull();
    expect(comparePrice(row({ ...lowered, oddsCoverChance: false }))).toMatchObject({ status: "no_edge" });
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
  const card = (price: PriceComparison | null, extra = {}) =>
    render(<LocaleProvider><PickCard pickLabel="Peste 1.5" familyKey="GOALS" odd={1.25} confidencePct={67} confidenceCategory={null} price={price} {...extra} /></LocaleProvider>);

  it("value amber marks an edge only; no win/loss ink on either side", () => {
    expect(card({ status: "edge", minOdd: 1.29, odd: 1.42 }).container.innerHTML).toMatch(/fp-value/);
    cleanup();
    const { container } = card({ status: "no_edge", minOdd: 1.51, odd: 1.25 });
    expect(container.innerHTML).not.toMatch(/fp-value|fp-success|fp-danger/);
    expect(container.textContent).toContain("Probabil, dar cota e prea mică. Ar merita de la 1.51.");
  });

  it("admits when a pick is only the closest to covering its risk, before kickoff", () => {
    const says = /cota e puțin sub riscul estimat/;
    expect(card({ status: "untested" }, { closest: true }).container.textContent).toMatch(says);
    cleanup();
    expect(card({ status: "no_edge", minOdd: 1.51, odd: 1.25 }, { closest: true }).container.textContent).toContain("Ar merita de la 1.51.");
    cleanup();
    expect(card(null, { closest: true, started: true }).container.textContent).not.toMatch(says);
  });

  it("calls it likely only when it is, and never offers odds after kickoff", () => {
    expect(card({ status: "no_edge", minOdd: 2.5, odd: 1.25 }, { confidencePct: 40 }).container.textContent).not.toContain("Probabil");
    cleanup();
    const { container } = card(null, { started: true });
    expect(container.textContent).toContain("cota la start");
    expect(container.textContent).not.toContain("cota acum");
  });
});
