import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import ConfidenceEnginePanel from "./ConfidenceEnginePanel";
import ExplanationCard from "./ExplanationCard";
import type { PredictionRow } from "../types";
import { en } from "../i18n/en";
import { ro } from "../i18n/ro";

/**
 * Two concepts used to share the label "Încredere / Confidence":
 *  - the pick's confidence (recommended.confidence: calibrated probability × league ×
 *    data quality) — keeps "Încredere";
 *  - the Confidence Engine's context score (does not change the prediction) — now
 *    "Fiabilitate context / Context reliability".
 */
type Leaves = Record<string, Record<string, string>>;
const E = en as unknown as Leaves;
const R = ro as unknown as Leaves;
const either = (ns: string, key: string) => [E[ns][key], R[ns][key]];

const ENGINE: NonNullable<PredictionRow["confidenceEngine"]> = {
  overall: 64,
  category: "Medium",
  scores: {
    attack: 60,
    defense: 55,
    form: 70,
    standings: 50,
    referee: 40,
    injuries: 65,
    restDays: 50,
    oddsConsensus: 72,
    h2h: 45
  }
};

afterEach(cleanup);

describe("context reliability is not labelled as the pick's confidence", () => {
  it("the Confidence Engine panel is titled 'Fiabilitate context / Context reliability'", () => {
    const { container } = render(<ConfidenceEnginePanel engine={ENGINE} />);
    const text = container.textContent ?? "";
    expect(either("panels", "contextReliability").some((s) => text.includes(s))).toBe(true);
    expect(either("panels", "confidence").some((s) => text.includes(s))).toBe(false);
  });

  it("the dictionaries name the two concepts differently", () => {
    expect(R.panels.contextReliability).toBe("Fiabilitate context");
    expect(E.panels.contextReliability).toBe("Context reliability");
    expect(R.panels.confidence).toBe("Încredere");
    expect(R.card.confidenceCtxTip).toMatch(/^Fiabilitate context/);
    expect(E.card.confidenceCtxTip).toMatch(/^Context reliability/);
  });

  it("the pick's confidence keeps 'Încredere / Confidence'", () => {
    const { container } = render(
      <ExplanationCard explanation={{ pick: "1", confidence: 71, reasons: ["x"] } as never} />
    );
    const text = container.textContent ?? "";
    expect(either("panels", "confidence").some((s) => text.includes(s))).toBe(true);
  });
});
