import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import ValueCard from "./ValueCard";
import type { PredictionRow } from "../types";
import { en } from "../i18n/en";
import { ro } from "../i18n/ro";

type Engine = NonNullable<PredictionRow["valueEngine"]>;

/** A panels.* label in whichever locale the test environment resolved. */
type PanelKey = "kelly" | "kellyHint" | "kellyRawNote" | "expectedValue" | "colKelly" | "colEv";

/** The raw panels.* strings (en, ro), regex-escaped. */
function variants(key: PanelKey): string[] {
  const pick = (d: typeof en) => (d.panels as unknown as Record<string, string>)[key];
  return [pick(en), pick(ro as unknown as typeof en)].map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
}

function label(key: PanelKey): RegExp {
  return new RegExp(`^(${variants(key).join("|")})$`);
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

/** A row saved while PREMIUM received the signal without EV or Kelly. */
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

/**
 * The headline kellyPct is the stake AFTER applyStakePolicyV2 (confidence bucket ×
 * data quality, capped by league/cooldown); markets[].kellyPct is the raw fractional
 * Kelly BEFORE that policy. Same selection, two numbers: each must say which it is.
 */
describe("ValueCard — Kelly figures say which stage they come from", () => {
  const anyOf = (key: PanelKey) => `(${variants(key).join("|")})`;

  it("names the headline figure as the recommended stake, after the stake policy", () => {
    render(<ValueCard engine={ULTRA} />);
    expect(screen.getByText(label("kelly"))).toBeTruthy();
    expect(screen.getByText(label("kellyHint"))).toBeTruthy();
  });

  it("names the per-market column as raw Kelly and explains it is pre-policy", () => {
    const { container } = render(<ValueCard engine={ULTRA} />);
    expect(screen.getAllByText(label("colKelly")).length).toBeGreaterThan(0);
    expect(container.textContent).toMatch(new RegExp(anyOf("kellyRawNote")));
  });

  it("does not explain a raw Kelly column that is not drawn", () => {
    const { container } = render(<ValueCard engine={FREE} />);
    expect(container.textContent).not.toMatch(new RegExp(anyOf("colKelly")));
  });

  it("compact tooltip labels the stake, not a bare Kelly", () => {
    const { container } = render(<ValueCard engine={ULTRA} compact />);
    const title = container.firstElementChild?.getAttribute("title") ?? "";
    expect(title).toMatch(new RegExp(`${anyOf("kelly")} 0\\.77%`));
    expect(title).not.toMatch(/(^|· )Kelly 0\.77%/);
  });

  /**
   * applyValueEngine only overwrites the top-level kellyPct with the post-policy stake
   * when a value bet is detected; otherwise it is the display market's raw Kelly.
   */
  const UNDETECTED: Engine = {
    ...ULTRA,
    detected: false,
    recommendable: false,
    kellyPct: 0.9,
    bestMarket: { ...ULTRA.bestMarket, kellyPct: 0.9, recommendable: false }
  };

  it("undetected: the headline is raw Kelly, never a recommended stake", () => {
    render(<ValueCard engine={UNDETECTED} />);
    expect(screen.queryByText(label("kelly"))).toBeNull();
    expect(screen.queryByText(label("kellyHint"))).toBeNull();
    expect(screen.getAllByText(label("colKelly")).length).toBeGreaterThan(0);
    expect(screen.getByText("0.90%")).toBeTruthy();
  });

  it("undetected compact tooltip says raw Kelly", () => {
    const { container } = render(<ValueCard engine={UNDETECTED} compact />);
    const title = container.firstElementChild?.getAttribute("title") ?? "";
    expect(title).toMatch(new RegExp(`${anyOf("colKelly")} 0\\.9%`));
    expect(title).not.toMatch(new RegExp(anyOf("kelly")));
  });

  it("the engine's explanation line names its Kelly as raw", () => {
    const engine: Engine = { ...ULTRA, explanation: ["Kelly 1.2% · Value Score 70/100 · signal positive"] };
    const { container } = render(<ValueCard engine={engine} />);
    expect(container.textContent).toMatch(new RegExp(`${anyOf("colKelly")} 1\\.2% · Value Score`));
    expect(container.textContent).not.toMatch(/· Kelly 1\.2%/);
  });
});
