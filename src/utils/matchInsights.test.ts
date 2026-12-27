import { beforeAll, describe, expect, it } from "vitest";
import { ensureCatalog, translate } from "../i18n";
import type { TranslateFn } from "../i18n";
import type { PredictionRow } from "../types";
import { cardEstimatesFor, matchInsights } from "./matchInsights";

const ro = ((key: string, vars?: Record<string, string | number>) => translate("ro", key, vars)) as TranslateFn;
const en = ((key: string, vars?: Record<string, string | number>) => translate("en", key, vars)) as TranslateFn;
beforeAll(() => ensureCatalog("en"));

const market = (expectedTotal: number, total: Record<string, number>, extra = {}) => ({ lambdaHome: 5, lambdaAway: 5, expectedTotal, total, ...extra });
const probs = {
  p1: 25, pX: 25, p2: 50, pO25: 63.2, pGG: 48,
  corners: market(11.24, { o7_5: 88, o8_5: 79, o9_5: 66.4, o10_5: 52 }, { leagueBaseline: 10.7 }),
  shotsTotal: market(24.3, { o18_5: 86, o20_5: 73.7 }),
  cards: market(4.57, { o3_5: 66.5, o4_5: 48 }, { leagueBaseline: 4.576 }),
  firstHalf: { pO05: 71.6 }
};
const team = {
  total: { played: 20 }, cleanSheets: 9, blanks: 1, twoPlus: 14,
  firstHalf: { scored: { first: 16, all: 41 } },
  corners: { n: 10, for: 6.3, against: 3 }, shots: { n: 10, for: 15.2, against: 8, onTarget: 5.4 }, cards: { n: 10, for: 1.8, against: 2.4 }
};
const underdog = { total: { played: 20 }, cleanSheets: 3, blanks: 8, twoPlus: 6, corners: { n: 10, for: 6.1, against: 4 }, shots: { n: 10, for: 9, against: 14 } };
const row = (extra: Record<string, unknown> = {}) =>
  ({ teams: { home: "Leeds", away: "Arsenal" }, probs, matchStats: { home: underdog, away: team, h2h: { n: 5, home: 1, draw: 0, away: 4, goals: 17, bothScored: 3 }, missing: { home: { n: 6, names: ["A", "B", "C", "D"] } } }, ...extra }) as unknown as PredictionRow;
const byKey = (match: PredictionRow, t = ro, locale = "ro") => Object.fromEntries(matchInsights(match, t, locale).map((i) => [i.key, i]));

describe("match insights", () => {
  it("puts the season's figures into words, market by market", () => {
    const i = byKey(row());
    expect(Object.keys(i)).toEqual(["goals", "opponent", "corners", "firstHalf", "shots", "cards", "h2h", "missing"]);
    expect(i.goals.estimates).toEqual([{ label: "Peste 2.5 goluri", pct: 63 }]);
    expect(i.goals.facts).toEqual([
      "Arsenal a marcat cel puțin două goluri în 14 din 20 de meciuri.",
      "Arsenal a marcat în 19 din 20 de meciuri."
    ]);
    expect(i.opponent).toMatchObject({ title: "Atuul echipei Leeds", facts: ["Leeds are în medie 6,1 cornere pe meci, iar adversarii 4."] });
    expect(i.firstHalf).toMatchObject({ estimates: [{ label: "Gol în prima repriză", pct: 72 }], facts: ["Arsenal a marcat 16 din 41 de goluri înainte de pauză."] });
    expect(i.corners).toMatchObject({
      estimates: [{ label: "Peste 9.5 cornere", pct: 66 }],
      facts: ["Ne așteptăm la circa 11,2 cornere.", "Arsenal are în medie 6,3 cornere pe meci, iar adversarii 3."]
    });
    expect(i.h2h.facts).toEqual(["În ultimele 5 întâlniri: o victorie pentru Leeds, niciun egal, 4 victorii pentru Arsenal.", "S-au marcat în medie 3,4 goluri pe meci. Ambele echipe au marcat în 3 din 5."]);
    expect(i.missing.facts).toEqual(["Leeds: A, B, C, D și încă 2."]);
    expect(byKey(row(), en, "en").corners.facts[0]).toBe("We expect about 11.2 corners.");
  });

  it("names the line that should hold when we expect fewer than usual", () => {
    const corners = market(8.2, { o7_5: 57.6, o8_5: 43.8, o9_5: 31.2, o10_5: 20.8 }, { leagueBaseline: 10.7 });
    expect(byKey(row({ probs: { corners } })).corners.estimates).toEqual([{ label: "Sub 9.5 cornere", pct: 69 }]);
  });

  it("never shows the competition's average as if it were about this match", () => {
    expect(byKey(row()).cards).toMatchObject({ estimates: [], facts: ["Arsenal primește în medie 1,8 cartonașe pe meci, iar adversarii 2,4."] });
    expect(JSON.stringify(matchInsights(row(), ro, "ro"))).not.toMatch(/competiți/);
  });

  it("names no strength for a side that has none", () => {
    const plain = { total: { played: 20 }, cleanSheets: 3, blanks: 8, twoPlus: 6 };
    expect(byKey(row({ matchStats: { home: plain, away: team } }))).not.toHaveProperty("opponent");
  });

  it("gives no estimate where the model has nothing true to say about these teams", () => {
    const i = byKey(row({ matchStats: undefined, probs: { p1: 1, pX: 1, p2: 1, pO25: 52, corners: { ...probs.corners, usedFallback: true }, shotsTotal: { ...probs.shotsTotal, lambdaAway: 14 } } }));
    expect(i).toEqual({});
  });

  it("trusts 14 shots for one team once the estimate has a competition average", () => {
    const shotsTotal = market(29.5, { o18_5: 98, o24_5: 82 }, { lambdaHome: 15.5, lambdaAway: 14, leagueBaseline: 27.9 });
    expect(byKey(row({ probs: { shotsTotal } })).shots.estimates[0].pct).toBe(82);
  });

  it("still speaks for a match saved before the season facts existed", () => {
    expect(Object.keys(byKey(row({ matchStats: undefined })))).toEqual(["goals", "corners", "firstHalf", "shots"]);
  });

  it("keeps a card to two estimates, never one shared by the whole competition", () => {
    expect(cardEstimatesFor(row(), ro).map((e) => e.label)).toEqual(["Peste 2.5 goluri", "Peste 9.5 cornere"]);
    expect(cardEstimatesFor(row({ probs: { pO25: 40, pGG: 41, cards: probs.cards } }), ro).map((e) => e.label)).toEqual(["Sub 2.5 goluri", "Cel puțin o echipă nu marchează"]);
    expect(cardEstimatesFor(row({ probs: { pO25: 51 } }), ro)).toEqual([]);
  });
});
