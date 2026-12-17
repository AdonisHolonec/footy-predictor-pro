import test from "node:test";
import assert from "node:assert/strict";

import { USER_TIERS, maskPredictionForTier } from "../server-utils/accessTier.js";

/**
 * `valueEngine` must obey the same entitlement as `probs` and `valueBet`.
 *
 * maskPredictionForTier already removes, per tier, the paid market families from
 * `probs` and Kelly / exact EV from `valueBet`. `valueEngine` carried the same
 * numbers (kellyPct, expectedValue, edge) and the same paid families (Corners,
 * Cards, Shots, Shots on Target, first-half lines) through unmasked, so a FREE or
 * PREMIUM caller received exactly what the other two fields withheld.
 *
 * These tests pin the rule: valueEngine reveals nothing for a tier that probs and
 * valueBet do not already reveal for it. ULTRA stays byte-identical.
 */

function market(family, type, { ev = 3, kelly = 0.8, period = "full_match", score = 60 } = {}) {
  return {
    type,
    family,
    period,
    probability: 0.55,
    odds: 2.1,
    expectedValue: ev,
    kellyPct: kelly,
    edge: 1.06,
    fairOdds: 1.82,
    impliedProb: 0.48,
    valueScore: score,
    signal: ev >= 1.25 ? "positive" : ev > 0 ? "neutral" : "negative",
    positiveEV: ev > 0,
    negativeEV: ev < 0,
    recommendable: ev > 0,
    // buildExplanation writes the exact numbers into text.
    explanation: [`Market ${family} · ${type}`, `EV +${ev}% · edge 1.06×`, `Kelly ${kelly}% · Value Score ${score}/100`]
  };
}

const MARKETS = [
  market("Corners", "Over 9.5 Corners", { ev: 6, kelly: 1.4, score: 80 }),
  market("1X2", "1", { ev: 3, kelly: 0.8, score: 70 }),
  market("Over/Under", "Over 2.5", { ev: 2, kelly: 0.5, score: 65 }),
  market("Over/Under", "Over 0.5 FH", { ev: 4, kelly: 0.9, period: "first_half", score: 75 }),
  market("Shots", "Over 24.5 Shots", { ev: 5, kelly: 1.1, score: 78 }),
  market("Shots on Target", "Over 8.5 SOT", { ev: 1, kelly: 0.2, score: 50 }),
  market("Cards", "Over 4.5 Cards", { ev: 1.5, kelly: 0.3, score: 52 }),
  market("BTTS", "BTTS No", { ev: -2, kelly: 0, score: 20 })
];

function row(bestFamily = "Corners") {
  const best = MARKETS.find((m) => m.family === bestFamily);
  return {
    id: 1,
    probs: { p1: 50, pX: 25, p2: 25, corners: {}, cards: {}, shotsTotal: {}, shotsOnTarget: {}, firstHalf: {} },
    recommended: { pick: "1", confidence: 71 },
    valueBet: { detected: true, type: best.type, ev: best.expectedValue, kelly: best.kellyPct, stakePlan: "S:1.40% • E:6.0%" },
    valueEngine: {
      ...best,
      detected: true,
      highlighted: true,
      bestMarket: { ...best, recommendable: true },
      markets: MARKETS,
      positiveMarkets: MARKETS.filter((m) => m.expectedValue > 0),
      negativeMarkets: MARKETS.filter((m) => m.expectedValue < 0),
      rejectedNegativeCount: 1,
      positiveEvCount: 7,
      negativeEvCount: 1,
      familiesSupported: ["1X2", "Double Chance", "BTTS", "Over/Under", "Corners", "Cards", "Shots", "Shots on Target", "Correct Score"],
      familiesPresent: ["Corners", "1X2", "Over/Under", "Shots", "Shots on Target", "Cards", "BTTS"],
      rule: "never_recommend_negative_ev"
    }
  };
}

/** Every market-shaped object the engine exposes: top level, best, and the lists. */
function allMarketViews(engine) {
  return [
    engine,
    engine.bestMarket,
    ...(engine.markets || []),
    ...(engine.positiveMarkets || []),
    ...(engine.negativeMarkets || [])
  ].filter(Boolean);
}

const PAID_FREE = new Set(["Corners", "Cards", "Shots", "Shots on Target"]);
const PAID_PREMIUM = new Set(["Cards", "Shots", "Shots on Target"]);

test("FREE: no Kelly anywhere in valueEngine", () => {
  const ve = maskPredictionForTier(row(), USER_TIERS.FREE).valueEngine;
  for (const m of allMarketViews(ve)) {
    assert.equal("kellyPct" in m, false, `kellyPct leaked on ${m.type}`);
    assert.equal("explanation" in m, false, `explanation (carries Kelly as text) leaked on ${m.type}`);
  }
});

test("FREE: Corners / Cards / Shots / SOT / first-half markets are removed", () => {
  const ve = maskPredictionForTier(row(), USER_TIERS.FREE).valueEngine;
  for (const m of allMarketViews(ve)) {
    assert.equal(PAID_FREE.has(m.family), false, `paid family ${m.family} leaked (${m.type})`);
    assert.notEqual(m.period, "first_half", `first-half market leaked (${m.type})`);
  }
  assert.deepEqual(ve.markets.map((m) => m.type), ["1", "Over 2.5", "BTTS No"]);
  assert.deepEqual(ve.familiesPresent, ["1X2", "Over/Under", "BTTS"]);
  assert.deepEqual(ve.familiesSupported, ["1X2", "Double Chance", "BTTS", "Over/Under", "Correct Score"]);
});

test("FREE: EV stays, as it does on valueBet", () => {
  const ve = maskPredictionForTier(row("1X2"), USER_TIERS.FREE).valueEngine;
  assert.equal(ve.bestMarket.expectedValue, 3);
  assert.equal(ve.expectedValue, 3);
});

test("FREE: a paid best market is dropped, not promoted, and its numbers do not stay on top", () => {
  const ve = maskPredictionForTier(row("Corners"), USER_TIERS.FREE).valueEngine;
  assert.equal(ve.bestMarket, null);
  assert.equal(ve.detected, false);
  assert.equal(ve.highlighted, false);
  assert.equal(ve.recommendable, false);
  // The top level is the display market; it must now be an allowed one.
  assert.notEqual(ve.family, "Corners");
  assert.notEqual(ve.type, "Over 9.5 Corners");
  assert.equal(PAID_FREE.has(ve.family), false);
});

test("FREE: counts are recomputed over the visible markets only", () => {
  const ve = maskPredictionForTier(row(), USER_TIERS.FREE).valueEngine;
  assert.equal(ve.positiveEvCount, 2);
  assert.equal(ve.negativeEvCount, 1);
  assert.equal(ve.rejectedNegativeCount, 1);
});

test("PREMIUM: Corners stay; Cards / Shots / SOT / first-half are removed", () => {
  const ve = maskPredictionForTier(row(), USER_TIERS.PREMIUM).valueEngine;
  for (const m of allMarketViews(ve)) {
    assert.equal(PAID_PREMIUM.has(m.family), false, `paid family ${m.family} leaked (${m.type})`);
    assert.notEqual(m.period, "first_half");
  }
  assert.equal(ve.bestMarket.family, "Corners");
  assert.equal(ve.detected, true);
  assert.deepEqual(ve.markets.map((m) => m.type), ["Over 9.5 Corners", "1", "Over 2.5", "BTTS No"]);
});

test("PREMIUM: exact EV, Kelly and edge are removed; the value signal stays", () => {
  const ve = maskPredictionForTier(row(), USER_TIERS.PREMIUM).valueEngine;
  for (const m of allMarketViews(ve)) {
    for (const key of ["expectedValue", "kellyPct", "edge", "fairOdds", "impliedProb", "explanation"]) {
      assert.equal(key in m, false, `${key} leaked on ${m.type}`);
    }
  }
  assert.equal(ve.signal, "positive");
  assert.equal(ve.positiveEV, true);
  assert.equal(ve.bestMarket.signal, "positive");
});

test("PREMIUM: stakePlan no longer carries the exact Kelly and EV it encodes", () => {
  const vb = maskPredictionForTier(row(), USER_TIERS.PREMIUM).valueBet;
  assert.equal(vb.stakePlan, "");
  assert.equal("ev" in vb, false);
  assert.equal("kelly" in vb, false);
});

test("ULTRA: valueEngine and valueBet are untouched", () => {
  const input = row();
  const masked = maskPredictionForTier(input, USER_TIERS.ULTRA);
  assert.deepEqual(masked.valueEngine, input.valueEngine);
  assert.deepEqual(masked.valueBet, input.valueBet);
});

test("rows without valueEngine, or with the #278 compact shape, are handled", () => {
  const noEngine = { ...row(), valueEngine: undefined };
  assert.equal(maskPredictionForTier(noEngine, USER_TIERS.FREE).valueEngine, undefined);

  const compact = row("1X2");
  delete compact.valueEngine.positiveMarkets;
  delete compact.valueEngine.negativeMarkets;
  const ve = maskPredictionForTier(compact, USER_TIERS.FREE).valueEngine;
  assert.equal("positiveMarkets" in ve, false);
  assert.equal("negativeMarkets" in ve, false);
  assert.equal(ve.positiveEvCount, 2);
  assert.equal(ve.negativeEvCount, 1);
});

test("the input row is not mutated", () => {
  const input = row();
  const snapshot = JSON.stringify(input);
  maskPredictionForTier(input, USER_TIERS.FREE);
  maskPredictionForTier(input, USER_TIERS.PREMIUM);
  assert.equal(JSON.stringify(input), snapshot);
});

test("a reduced markets list does not produce invented counts", () => {
  const input = row("1X2");
  input.valueEngine.markets = [MARKETS[1]]; // only "1", while the engine counted 7 + 1
  const ve = maskPredictionForTier(input, USER_TIERS.FREE).valueEngine;
  assert.equal("positiveEvCount" in ve, false);
  assert.equal("negativeEvCount" in ve, false);
  assert.equal("rejectedNegativeCount" in ve, false);
});

test("FREE: a paid best market without a period on top still clears the top level", () => {
  const input = row("Over/Under");
  const fh = MARKETS.find((m) => m.period === "first_half");
  // The top level as a projection would leave it: first-half best, period dropped.
  const { period: _period, ...topWithoutPeriod } = fh;
  input.valueEngine = { ...input.valueEngine, ...topWithoutPeriod, bestMarket: { ...fh } };
  delete input.valueEngine.period;
  const ve = maskPredictionForTier(input, USER_TIERS.FREE).valueEngine;
  assert.equal(ve.bestMarket, null);
  assert.notEqual(ve.type, "Over 0.5 FH");
});
