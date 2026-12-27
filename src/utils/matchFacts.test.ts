import { describe, expect, it } from "vitest";
import { ensureCatalog, translate } from "../i18n";
import type { TranslateFn } from "../i18n";
import type { PredictionRow } from "../types";
import { marketChances, matchHeadline, matchStory } from "./matchFacts";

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

describe("match story", () => {
  it("states goals, both standings and the market, in either language", async () => {
    await ensureCatalog("en");
    expect(matchStory(match(), ro, "ro")).toEqual([
      "Birmingham e pe locul 5 și a marcat 37 de goluri.",
      "Blackburn e pe locul 15 și a primit 34 de goluri.",
      "Estimăm 2,3 goluri în total. Piața vede meciul aproape la fel."
    ]);
    expect(matchStory(match(), en, "en")[2]).toMatch(/^We expect 2.3 goals in total. /);
  });

  it("tells each team's record on this ground and the run it is on", () => {
    const matchStats = {
      home: { venue: { played: 10, won: 0, drawn: 1, lost: 9, scored: 5, conceded: 20 }, run: { kind: "losses", n: 5 } },
      away: { venue: { played: 20, won: 17, drawn: 2, lost: 1, scored: 41, conceded: 9 }, run: { kind: "unbeaten", n: 6 } }
    };
    const only = match({ matchStats, explanation: null, odds: undefined, teamContext: null });
    expect(matchStory(only, ro, "ro")).toEqual([
      "În deplasare, în acest sezon: 17 victorii, 2 egaluri, o înfrângere. Nu a pierdut în ultimele 6 meciuri.",
      "Acasă, în acest sezon: nicio victorie, un egal, 9 înfrângeri. A pierdut ultimele 5 meciuri."
    ]);
  });

  it("gets the Romanian number form right", () => {
    const scored = (goalsFor: number) => matchStory(match({ explanation: null, odds: undefined, teamContext: { away: { rank: 1, goalsFor } } }), ro, "ro")[0];
    expect(scored(1)).toContain("a marcat un gol.");
    expect(scored(19)).toContain("19 goluri");
    expect(scored(20)).toContain("20 de goluri");
    expect(scored(103)).toContain("103 goluri");
  });

  it("leaves out what it does not know and says when the market differs", () => {
    expect(matchStory(match({ explanation: null, teamContext: null, odds: undefined }), ro, "ro")).toEqual([]);
    expect(matchStory(match({ explanation: null, teamContext: null, odds: { home: 6, draw: 4.2, away: 1.5 } }), ro, "ro")).toEqual(["Piața îi dă echipei Birmingham șanse mai mari decât noi."]);
    expect(marketChances({ home: 0, draw: 3, away: 2 })).toBeNull();
  });
});
