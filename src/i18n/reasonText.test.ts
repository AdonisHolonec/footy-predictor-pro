import { describe, expect, it } from "vitest";
import { buildPredictionExplanation } from "../../server-utils/explanation/PredictionExplanation.js";
import { en } from "./en";
import { ro } from "./ro";
import { localForm, reasonText } from "./reasonText";
import type { TranslateFn } from "./types";

const dict = (source: unknown): TranslateFn => (key, params = {}) => {
  const text = key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], source);
  return String(text ?? key).replace(/\{(\w+)\}/g, (_, name: string) => String(params[name]));
};
const RO = dict(ro);
const EN = dict(en);

describe("reasonText", () => {
  it("says the direction in words, never as a signed percent", () => {
    const weak = { code: "home_attack", label: "Home attack -5%", value: -4.7 };
    expect(reasonText(RO, weak)).toBe("Gazdele marchează cu 5% sub media ligii");
    expect(reasonText(EN, weak)).toBe("The home side scores 5% below the league average");
    // The engine's defence figure is positive when a side concedes less.
    expect(reasonText(RO, { code: "away_defense", label: "", value: 10 })).toBe("Oaspeții primesc cu 10% mai puține goluri decât media ligii");
    expect(reasonText(RO, { code: "home_attack", label: "", value: 0.3 })).toBe("Gazdele marchează cât media ligii");
  });

  it("covers every reason the engine writes with a number", () => {
    for (const code of ["home_attack", "away_attack", "home_defense", "away_defense", "home_advantage", "expected_goals", "referee_avg_goals", "btts_model", "ou25_prob", "odds_support", "odds_against", "odds_aligned"]) {
      for (const value of [-6, 0, 6]) {
        for (const t of [RO, EN]) expect(reasonText(t, { code, label: "RAW", value }), code).not.toMatch(/RAW|reason\.|\{/);
      }
    }
  });

  it("keeps the engine's label for a code it does not know", () => {
    expect(reasonText(RO, { code: "new_code", label: "New signal 4", value: 4 })).toBe("New signal 4");
    expect(reasonText(RO, { code: "home_attack", label: "Home attack n/a", value: null })).toBe("Home attack n/a");
  });

  it("writes form with the reader's initials", () => {
    expect(localForm("WWDL", RO)).toBe("VVEÎ");
    expect(localForm("WWDL", EN)).toBe("WWDL");
    expect(localForm(undefined, RO)).toBe("");
  });

  it("the engine's form is the ten latest matches, not the ten first of the season", () => {
    const built = buildPredictionExplanation({ pick: "1", formHome: "LLLLLLLWWWWWWWWWD", formAway: "WWW" });
    const form = (code: string) => (built?.reasons as unknown as { code: string; meta: { form: string } }[]).find((r) => r.code === code)?.meta.form;
    expect(form("home_form")).toBe("WWWWWWWWWD");
    expect(form("away_form")).toBe("WWW");
  });
});
