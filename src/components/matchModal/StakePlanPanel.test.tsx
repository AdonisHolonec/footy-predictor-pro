import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import StakePlanPanel from "./StakePlanPanel";
import { translate } from "../../i18n";
import type { ValueBet } from "../../types";

/**
 * The stake plan shows the final stake (valueBet.kelly = finalKelly, after the stake
 * policy) and, on legacy rows that still carry an ensemble breakdown, the base Kelly it
 * started from. Both are Kelly-derived numbers for one selection, so each is labelled
 * by its stage instead of the old bare "Stake" / "kelly base" / "adj".
 */
const tr = (key: string, params?: Record<string, string | number>) => translate("ro", key, params);

const BET: ValueBet = {
  detected: true,
  type: "1",
  ev: 4.1,
  kelly: 0.62,
  stakePlan: "S:0.62% • E:4.1%",
  ensemble: { baseKelly: 1.4, adjustment: 0.92 }
};

afterEach(cleanup);

describe("StakePlanPanel — every stake figure names its stage", () => {
  it("labels the final figure as the recommended stake", () => {
    const { container } = render(<StakePlanPanel valueBet={BET} tr={tr} />);
    expect(container.textContent).toMatch(/Miză recomandată 0\.62%/);
    expect(container.textContent).not.toMatch(/Stake 0\.62%/);
  });

  it("labels the legacy breakdown in words, not 'kelly base' / 'adj'", () => {
    const { container } = render(<StakePlanPanel valueBet={BET} tr={tr} />);
    expect(container.textContent).toMatch(/Kelly de bază \(înainte de ajustări\) · 1\.4%/);
    expect(container.textContent).toMatch(/Ajustare ×0\.920/);
    expect(container.textContent).not.toMatch(/kelly base|adj ×/);
  });

  it("omits the breakdown when the row has none (current pipeline)", () => {
    const { container } = render(<StakePlanPanel valueBet={{ ...BET, ensemble: undefined }} tr={tr} />);
    expect(container.textContent).not.toMatch(/Kelly de bază/);
    expect(container.textContent).toMatch(/Plan miză/);
  });

  it("does not repeat the stake in the raw 'S:x% • E:y%' plan string", () => {
    const { container } = render(<StakePlanPanel valueBet={BET} tr={tr} />);
    expect(container.textContent).not.toMatch(/S:0\.62%/);
    expect(container.textContent?.match(/0\.62%/g)?.length).toBe(1);
    expect(container.textContent).toMatch(/EV \+4\.1%/);
  });

  it("renders nothing without a detected value bet or a stake plan", () => {
    const none = render(<StakePlanPanel valueBet={{ ...BET, stakePlan: "" }} tr={tr} />);
    expect(none.container.textContent).toBe("");
    none.unmount();
    const undetected = render(<StakePlanPanel valueBet={{ ...BET, detected: false }} tr={tr} />);
    expect(undetected.container.textContent).toBe("");
  });
});
