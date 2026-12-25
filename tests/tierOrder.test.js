import assert from "node:assert/strict";
import { test } from "node:test";
import { USER_TIERS, maskPredictionForTier } from "../server-utils/accessTier.js";

const market = (family, type, extra = {}) => ({
  family, type, expectedValue: 12, kellyPct: 2, edge: 1.2, fairOdds: 1.5, impliedProb: 0.6, positiveEV: true, signal: "positive", explanation: ["Kelly 2%"], ...extra
});
const row = () => ({
  id: 1,
  recommended: { pick: "Over 9.5", family: "Corners", confidence: 71.4, odd: 1.6, bookLine: 9.5 },
  probs: { p1: 50, pX: 25, p2: 25, pO25: 55, corners: { total: {} }, cards: {}, shotsTotal: {}, shotsOnTarget: {}, firstHalf: {} },
  valueBet: { detected: true, type: "1", ev: 12, kelly: 2, stakePlan: "S:2% • E:12%" },
  valueEngine: { ...market("1X2", "1"), detected: true, bestMarket: market("1X2", "1"), markets: [market("1X2", "1"), market("Corners", "Over 9.5"), market("Cards", "Over 4.5")] },
  modelMeta: { method: "x", topPickLift: 3, elo: {} }
});

/** Every leaf of a value, as path → value; arrays of markets are keyed by market, not position. */
function leaves(value, path = "", out = new Map()) {
  if (Array.isArray(value)) value.forEach((v, i) => leaves(v, `${path}[${v?.type ? `${v.family}/${v.type}` : i}]`, out));
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) leaves(v, `${path}.${k}`, out);
  else out.set(path, value);
  return out;
}

/** Counts describe the visible markets, so they rightly grow with the plan. */
const isCount = (path) => /Count$/.test(path);

test("a paid plan never receives less than the plan below it", () => {
  const [free, premium, ultra] = [USER_TIERS.FREE, USER_TIERS.PREMIUM, USER_TIERS.ULTRA].map((tier) => leaves(maskPredictionForTier(row(), tier)));
  assert.ok(free.size > 10);
  for (const [path, value] of free) if (!isCount(path)) assert.equal(premium.get(path), value, `PREMIUM lost ${path}`);
  assert.deepEqual(ultra, leaves(row()), "ULTRA receives the row whole");
  assert.equal(premium.get(".recommended.confidence"), 71.4);
});

test("Kelly, the stake plan and the ULTRA markets stay with ULTRA", () => {
  const masked = maskPredictionForTier(row(), USER_TIERS.PREMIUM);
  assert.equal(JSON.stringify(masked).includes("kellyPct"), false);
  assert.equal(masked.valueBet.kelly, 0);
  assert.equal(masked.valueBet.stakePlan, "");
  assert.deepEqual(Object.keys(masked.probs).sort(), ["corners", "p1", "p2", "pO25", "pX"]);
  assert.equal("elo" in masked.modelMeta, false);
});
