import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import StakePolicyLine from "./StakePolicyLine";
import { translate } from "../../i18n";

/**
 * Model audit line for the stake policy (Stage09: modelMeta.stakeBucket = the
 * confidence bucket label, modelMeta.stakeCap = the dynamic cap in % of bankroll).
 * It used to be hardcoded English: "Stake bucket · high · cap 1.9".
 */
const ro = (key: string, params?: Record<string, string | number>) => translate("ro", key, params);

afterEach(cleanup);

describe("StakePolicyLine — localised stake policy audit line", () => {
  it("names the bucket and the cap in the active locale, cap as a percentage", () => {
    const { container } = render(<StakePolicyLine bucket="high" cap={1.9} tr={ro} />);
    expect(container.textContent).toBe("Treaptă miză · ridicată · plafon 1.9%");
  });

  it("translates every bucket the pipeline emits", () => {
    const expected: Record<string, string> = {
      elite: "elită",
      high: "ridicată",
      medium: "medie",
      guarded: "prudentă",
      low: "scăzută"
    };
    for (const [bucket, word] of Object.entries(expected)) {
      const { container, unmount } = render(<StakePolicyLine bucket={bucket} tr={ro} />);
      expect(container.textContent).toBe(`Treaptă miză · ${word}`);
      unmount();
    }
  });

  it("shows an unknown or legacy bucket as-is rather than a raw i18n key", () => {
    const { container } = render(<StakePolicyLine bucket={2} tr={ro} />);
    expect(container.textContent).toBe("Treaptă miză · 2");
  });

  it("renders nothing without a bucket", () => {
    const { container } = render(<StakePolicyLine bucket={null} cap={1.9} tr={ro} />);
    expect(container.textContent).toBe("");
  });
});
