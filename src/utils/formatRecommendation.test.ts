import { beforeAll, describe, expect, it } from "vitest";
import {
  formatLineLabel,
  formatRecommendedPick,
  resolveMarketFamilyKey,
  type NamedPick
} from "./formatRecommendation";
import { ensureCatalog, translate } from "../i18n/translate";

// EN registers lazily; without awaiting this the fallback chain serves RO.
// (RO is eager — no ensure needed for tRo.)
beforeAll(() => ensureCatalog("en"));
const t = (key: string, params?: Record<string, string | number>) => translate("en", key, params);
const tRo = (key: string, params?: Record<string, string | number>) => translate("ro", key, params);

describe("resolveMarketFamilyKey", () => {
  it("maps explicit Corners family and pick tokens to CORNERS", () => {
    expect(resolveMarketFamilyKey("Under 10.5", "Corners")).toBe("CORNERS");
    expect(resolveMarketFamilyKey("Over 9.5 Corners", "Over/Under")).toBe("CORNERS");
  });

  it("remaps Over/Under + non-goals line to CORNERS", () => {
    expect(resolveMarketFamilyKey("Under 10.5", "Over/Under")).toBe("CORNERS");
    expect(resolveMarketFamilyKey("Over 8.5", "Over/Under")).toBe("CORNERS");
  });

  it("keeps Over/Under goals lines as GOALS", () => {
    expect(resolveMarketFamilyKey("Over 2.5", "Over/Under")).toBe("GOALS");
    expect(resolveMarketFamilyKey("Peste 1.5", "Over/Under")).toBe("GOALS");
  });

  it("infers high bare O/U lines as CORNERS when family is missing (legacy)", () => {
    expect(resolveMarketFamilyKey("Under 11.5")).toBe("CORNERS");
    expect(resolveMarketFamilyKey("Over 2.5")).toBe("GOALS");
  });

  it("accepts case-insensitive and legacy family separators", () => {
    expect(resolveMarketFamilyKey("1", "1x2")).toBe("1X2");
    expect(resolveMarketFamilyKey("1X", "double chance")).toBe("DOUBLE_CHANCE");
    expect(resolveMarketFamilyKey("Over 2.5", "over-under")).toBe("GOALS");
    expect(resolveMarketFamilyKey("Under 10.5", "CORNERS")).toBe("CORNERS");
    expect(resolveMarketFamilyKey("Over 3.5", "cards")).toBe("CARDS");
  });

  it("maps 1X2, Double Chance, BTTS, Cards from pick or family", () => {
    expect(resolveMarketFamilyKey("1", "1X2")).toBe("1X2");
    expect(resolveMarketFamilyKey("1X", "Double Chance")).toBe("DOUBLE_CHANCE");
    expect(resolveMarketFamilyKey("GG", "BTTS")).toBe("BTTS");
    expect(resolveMarketFamilyKey("Cards Under 3.5", "Over/Under")).toBe("CARDS");
    expect(resolveMarketFamilyKey("ngg")).toBe("BTTS");
    expect(resolveMarketFamilyKey("x2")).toBe("DOUBLE_CHANCE");
  });

  it("falls back safely on malformed / unknown family values", () => {
    expect(resolveMarketFamilyKey("1", "not-a-family")).toBe("1X2");
    expect(resolveMarketFamilyKey("Over 2.5", "")).toBe("GOALS");
    expect(resolveMarketFamilyKey("Over 2.5", null)).toBe("GOALS");
    expect(resolveMarketFamilyKey("", "Corners")).toBe("CORNERS");
    expect(resolveMarketFamilyKey(undefined, undefined)).toBe("OTHER");
  });
});

describe("formatLineLabel (lossless)", () => {
  it("keeps integer, quarter and half lines exact — never toFixed(1)", () => {
    expect(formatLineLabel(10)).toBe("10");
    expect(formatLineLabel(10.25)).toBe("10.25");
    expect(formatLineLabel(10.5)).toBe("10.5");
    expect(formatLineLabel(10.75)).toBe("10.75");
    expect(formatLineLabel(3.5)).toBe("3.5");
  });
});

const teams = { home: "Genoa", away: "Udinese" };
const say = (pick: NamedPick, named: typeof teams | null = teams) => [
  formatRecommendedPick(pick, named, tRo).label,
  formatRecommendedPick(pick, named, t).label
];
const full = { period: "full_match", scope: "match" };

describe("formatRecommendedPick: plain words", () => {
  it.each([
    ["1", "1X2", "Câștigă Genoa", "Genoa to win"],
    ["X", "1X2", "Egal", "Draw"],
    ["2", "1X2", "Câștigă Udinese", "Udinese to win"],
    ["1X", "Double Chance", "Genoa nu pierde", "Genoa win or draw"],
    ["12", "Double Chance", "Nu se termină egal", "No draw"],
    ["X2", "Double Chance", "Udinese nu pierde", "Udinese win or draw"],
    ["GG", "BTTS", "Ambele echipe marchează", "Both teams score"],
    ["NGG", "BTTS", "Cel puțin o echipă nu marchează", "At least one team does not score"],
    ["2-1", "Correct Score", "Scor exact 2-1", "Exact score 2-1"],
    ["Peste 1.5", "Over/Under", "Peste 1.5 goluri", "Over 1.5 goals"],
    ["Under 11.5", "Corners", "Sub 11.5 cornere", "Under 11.5 corners"],
    ["Cards Under 3.5", "Cards", "Sub 3.5 cartonașe", "Under 3.5 cards"]
  ])("%s (%s)", (pick, family, ro, en) => {
    expect(say({ pick, family, ...full })).toEqual([ro, en]);
  });

  it("without team names it says home and away", () => {
    expect(say({ pick: "1", family: "1X2" }, null)).toEqual(["Câștigă gazdele", "Home team to win"]);
    expect(say({ pick: "X2", family: "Double Chance" }, null)).toEqual(["Oaspeții nu pierd", "Away win or draw"]);
  });

  it("names a part of the match, never the whole match, and invents nothing for an unknown one", () => {
    const pick = { pick: "Over 1.5", family: "Over/Under", bookLine: 1.5 };
    expect(say({ ...pick, period: "first_half" })).toEqual(["Peste 1.5 goluri în prima repriză", "Over 1.5 goals in the first half"]);
    expect(say({ ...pick, period: "second_half" })[0]).toBe("Peste 1.5 goluri în repriza a doua");
    expect(say({ ...pick, period: "extra_time" })[0]).toBe("Peste 1.5 goluri în prelungiri");
    for (const period of ["full_match", "weird", null]) expect(say({ ...pick, period })[0]).toBe("Peste 1.5 goluri");
  });

  it("a pick on one team's count names the team", () => {
    const pick = { pick: "Over 3.5", family: "Corners", bookLine: 3.5 };
    expect(say({ ...pick, scope: "home" })).toEqual(["Genoa: peste 3.5 cornere", "Genoa: over 3.5 corners"]);
    expect(say({ ...pick, scope: "away" }, null)[0]).toBe("Oaspeți: peste 3.5 cornere");
    expect(say({ ...pick, scope: "weird" })[0]).toBe("Peste 3.5 cornere");
  });

  it("the bookmaker's stored line wins over a rounded label, and stays exact", () => {
    expect(say({ pick: "Under 10.3", family: "Corners", bookLine: 10.25 })[1]).toBe("Under 10.25 corners");
    expect(say({ pick: "Under 10.0", family: "Corners", bookLine: 10 })[1]).toBe("Under 10 corners");
    expect(say({ pick: "Under 10.5", family: "Corners", bookLine: null })[1]).toBe("Under 10.5 corners");
  });

  it("total shots and shots on target are never confused (fixture 1557383)", () => {
    expect(say({ pick: "Shots Over 21.5", family: "Shots" })).toEqual(["Peste 21.5 șuturi în total", "Over 21.5 total shots"]);
    expect(say({ pick: "SOT Under 9.5", family: "Shots on Target" })).toEqual(["Sub 9.5 șuturi pe poartă", "Under 9.5 shots on target"]);
    expect(say({ pick: "SOT Over 7.5" })[1]).toBe("Over 7.5 shots on target");
    expect(formatRecommendedPick({ pick: "SOT Over 7.5" }, teams, t).familyKey).toBe("SHOTS");
  });

  it("an unknown shape stays as stored; a missing pick is a dash", () => {
    expect(say({ pick: "Handicap -1", family: "Asian" })).toEqual(["Handicap -1", "Handicap -1"]);
    expect(formatRecommendedPick(null, teams, t)).toEqual({ label: "—", familyKey: "OTHER" });
  });

  it("no stored code reaches the reader", () => {
    for (const pick of ["1X", "12", "X2", "GG", "NGG"]) {
      for (const words of say({ pick, ...full })) expect(words).not.toMatch(/\b(DC|1X|X2|12|N?GG|BTTS|FT)\b/);
    }
  });
});
