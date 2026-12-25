import { describe, expect, it } from "vitest";
import { ensureCatalog, translate } from "../i18n";
import type { TranslateFn } from "../i18n";
import type { PredictionRow } from "../types";
import { marketChances, matchFacts, matchHeadline } from "./matchFacts";

const ro = ((key: string, vars?: Record<string, string | number>) => translate("ro", key, vars)) as TranslateFn;
const en = ((key: string, vars?: Record<string, string | number>) => translate("en", key, vars)) as TranslateFn;
const match = (extra: Record<string, unknown> = {}) =>
  ({
    teams: { home: "Blackburn", away: "Birmingham" },
    probs: { p1: 29, pX: 26, p2: 45 },
    explanation: { expectedGoals: 2.27 },
    teamContext: { home: { rank: 15, goalsFor: 31, goalsAgainst: 34 }, away: { rank: 5, goalsFor: 37, goalsAgainst: 26 } },
    odds: { home: 3.45, draw: 3.55, away: 2.04 },
    ...extra
  }) as unknown as PredictionRow;

describe("match headline", () => {
  it.each([
    [[29, 26, 45], "Birmingham, ușor favorită"],
    [[52, 27, 21], "Blackburn, favorită"],
    [[19, 21, 60], "Birmingham, favorită clară"],
    [[36, 30, 34], "Meci echilibrat"],
    [[30, 38, 32], "Egalul e cel mai probabil"]
  ])("%j", ([home, draw, away], expected) => {
    expect(matchHeadline(match(), { home, draw, away }, ro)).toBe(expected);
  });
});

describe("match facts", () => {
  it("states goals, both standings and the market, in either language", async () => {
    await ensureCatalog("en");
    expect(matchFacts(match(), ro, "ro")).toEqual([
      "Estimăm 2,3 goluri în total.",
      "Birmingham e pe locul 5 și a marcat 37 de goluri.",
      "Blackburn e pe locul 15 și a primit 34 de goluri.",
      "Piața vede meciul aproape la fel."
    ]);
    expect(matchFacts(match(), en, "en")[0]).toBe("We expect 2.3 goals in total.");
  });

  it("gets the Romanian number form right", () => {
    const scored = (goalsFor: number) => matchFacts(match({ explanation: null, odds: undefined, teamContext: { away: { rank: 1, goalsFor } } }), ro, "ro")[0];
    expect(scored(1)).toContain("a marcat un gol.");
    expect(scored(19)).toContain("19 goluri");
    expect(scored(20)).toContain("20 de goluri");
    expect(scored(103)).toContain("103 goluri");
  });

  it("leaves out what it does not know and says when the market differs", () => {
    expect(matchFacts(match({ explanation: null, teamContext: null, odds: undefined }), ro, "ro")).toEqual([]);
    expect(matchFacts(match({ explanation: null, teamContext: null, odds: { home: 6, draw: 4.2, away: 1.5 } }), ro, "ro")).toEqual(["Piața îi dă echipei Birmingham șanse mai mari decât noi."]);
    expect(marketChances({ home: 0, draw: 3, away: 2 })).toBeNull();
  });
});
