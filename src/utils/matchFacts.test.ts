import { describe, expect, it } from "vitest";
import { ensureCatalog, translate } from "../i18n";
import type { TranslateFn } from "../i18n";
import type { PredictionRow } from "../types";
import { countOf } from "./countWords";
import { marketChances, matchHeadline, matchStory } from "./matchFacts";

const ro = ((key: string, vars?: Record<string, string | number>) => translate("ro", key, vars)) as TranslateFn;
const en = ((key: string, vars?: Record<string, string | number>) => translate("en", key, vars)) as TranslateFn;
const match = (extra: Record<string, unknown> = {}) =>
  ({
    teams: { home: "Blackburn", away: "Birmingham" },
    probs: { p1: 29, pX: 26, p2: 45 },
    explanation: { expectedGoals: 2.27 },
    teamContext: { home: { rank: 15, played: 20, goalsFor: 31, goalsAgainst: 34, form: "WLDLL" }, away: { rank: 5, played: 20, goalsFor: 37, goalsAgainst: 26, form: "WWLDWWLDWW" } },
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
      "Birmingham e pe locul 5 și marchează în medie 1,9 goluri pe meci. Ultimele 10 meciuri: 6 victorii, 2 egaluri, 2 înfrângeri.",
      "Blackburn e pe locul 15 și primește în medie 1,7 goluri pe meci. Ultimele 5 meciuri: o victorie, un egal, 3 înfrângeri.",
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
      "Birmingham: în deplasare, în acest sezon: 17 victorii, 2 egaluri, o înfrângere. Nu a pierdut în ultimele 6 meciuri.",
      "Blackburn: acasă, în acest sezon: nicio victorie, un egal, 9 înfrângeri. A pierdut ultimele 5 meciuri."
    ]);
  });

  it("gets the Romanian number form right", () => {
    expect([0, 1, 19, 20, 103, 120].map((n) => countOf(n, "goals", ro))).toEqual(["niciun gol", "un gol", "19 goluri", "20 de goluri", "103 goluri", "120 de goluri"]);
  });

  it("leaves out what it does not know and says when the market differs", () => {
    expect(matchStory(match({ explanation: null, teamContext: null, odds: undefined }), ro, "ro")).toEqual([]);
    expect(matchStory(match({ explanation: null, teamContext: null, odds: { home: 6, draw: 4.2, away: 1.5 } }), ro, "ro")).toEqual(["Piața îi dă echipei Birmingham șanse mai mari decât noi."]);
    expect(marketChances({ home: 0, draw: 3, away: 2 })).toBeNull();
  });
});
