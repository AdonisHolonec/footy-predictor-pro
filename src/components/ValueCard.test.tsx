import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import ValueCard from "./ValueCard";
import type { PredictionRow } from "../types";
import { en } from "../i18n/en";
import { ro } from "../i18n/ro";

type Engine = NonNullable<PredictionRow["valueEngine"]>;

/** A panels.* label in whichever locale the test environment resolved. */
function label(key: "kelly" | "expectedValue" | "colKelly" | "colEv"): RegExp {
  const pick = (d: typeof en) => (d.panels as unknown as Record<string, string>)[key];
  const variants = [pick(en), pick(ro as unknown as typeof en)].map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`^(${variants.join("|")})$`);
}

const ULTRA: Engine = {
  type: "1",
  family: "1X2",
  expectedValue: 3.2,
  kellyPct: 0.77,
  valueScore: 70,
  signal: "positive",
  positiveEV: true,
  negativeEV: false,
  recommendable: true,
  detected: true,
  bestMarket: { type: "1", family: "1X2", expectedValue: 3.2, kellyPct: 0.77, valueScore: 70, signal: "positive", recommendable: true },
  markets: [{ type: "1", family: "1X2", expectedValue: 3.2, kellyPct: 0.45, valueScore: 70, signal: "positive", positiveEV: true }]
};

/** What maskValueEngineForTier sends a FREE caller: EV kept, Kelly absent. */
const FREE: Engine = {
  ...ULTRA,
  kellyPct: undefined,
  bestMarket: { ...ULTRA.bestMarket, kellyPct: undefined },
  markets: [{ ...ULTRA.markets![0], kellyPct: undefined }]
};

/** What a PREMIUM caller gets: the signal, no EV and no Kelly. */
const PREMIUM: Engine = {
  ...FREE,
  expectedValue: undefined,
  bestMarket: { ...FREE.bestMarket, expectedValue: undefined },
  markets: [{ ...FREE.markets![0], expectedValue: undefined }]
};

afterEach(cleanup);

describe("ValueCard — fields a tier does not receive are not drawn as 0", () => {
  it("ULTRA shows Kelly and EV, as before", () => {
    render(<ValueCard engine={ULTRA} />);
    expect(screen.getByText(label("kelly"))).toBeTruthy();
    expect(screen.getByText(label("colKelly"))).toBeTruthy();
    expect(screen.getByText("0.77%")).toBeTruthy();
  });

  it("FREE: no Kelly metric, no Kelly column, no 0.00%", () => {
    render(<ValueCard engine={FREE} />);
    expect(screen.queryByText(label("kelly"))).toBeNull();
    expect(screen.queryByText(label("colKelly"))).toBeNull();
    expect(screen.queryByText("0.00%")).toBeNull();
    expect(screen.getByText(label("expectedValue"))).toBeTruthy();
  });

  it("PREMIUM: no EV and no Kelly, but the pick is still recommendable on its signal", () => {
    render(<ValueCard engine={PREMIUM} />);
    expect(screen.queryByText(label("expectedValue"))).toBeNull();
    expect(screen.queryByText(label("colEv"))).toBeNull();
    expect(screen.queryByText(label("kelly"))).toBeNull();
    expect(screen.queryByText(/0\.00%/)).toBeNull();
    // The best-market badge is only drawn for a recommendable engine.
    expect(screen.getAllByText(/1X2/).length).toBeGreaterThan(0);
  });

  it("compact strip without EV shows the signal, not EV +0.00%", () => {
    const { container } = render(<ValueCard engine={PREMIUM} compact />);
    expect(container.textContent).not.toMatch(/0\.00%/);
    expect(container.textContent).not.toMatch(/Kelly/);
  });
});
