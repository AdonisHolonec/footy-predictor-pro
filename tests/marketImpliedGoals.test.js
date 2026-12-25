import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { computeMatchProbs } from "../server-utils/math.js";
import {
  LOOKS, clusteredMean, decide, evaluate, impliedGoalMarkets, scoreRow, solveImpliedLambdas
} from "../server-utils/validation/marketImpliedGoals.js";

const near = (a, b, eps) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`);
const row = (over = {}) => ({
  fixture_id: 1, saved_at: "2026-12-27T08:00:00Z", kickoff_at: "2026-12-27T15:00:00Z", match_status: "FT",
  score_home: 2, score_away: 1, odds_home: 1.9, odds_draw: 3.6, odds_away: 4.2,
  probs: { pGG: 52, pO15: 75, pO25: 50, pO35: 28 }, goals25: { bookLine: 2.5, over: 1.85, under: 1.98 }, ...over
});
const many = (n, over) => Array.from({ length: n }, (_, i) => {
  const day = new Date(Date.UTC(2026, 11, 27 + Math.floor(i / 25))).toISOString().slice(0, 10);
  return row({ fixture_id: i + 1, saved_at: `${day}T08:00:00Z`, kickoff_at: `${day}T15:00:00Z`, ...over?.(i) });
});

test("recovers the expected goals that produced the prices", () => {
  for (const [home, away] of [[1.6, 1.1], [0.8, 2.1], [2.9, 0.6], [1.0, 1.0]]) {
    const p = computeMatchProbs(home, away, 0, { correlation: 0, rho: -0.1 }).probs;
    const got = solveImpliedLambdas((p.p1 - p.p2) / 100, p.pO25 / 100);
    near(got.home, home, 0.002);
    near(got.away, away, 0.002);
  }
});

test("implied markets reproduce the quoted total and stay ordered", () => {
  const p = impliedGoalMarkets({ home: 1.9, draw: 3.6, away: 4.2, over25: 1.85, under25: 1.98 });
  near(p.O25, 1 / 1.85 / (1 / 1.85 + 1 / 1.98), 1e-4);
  assert.ok(p.O15 > p.O25 && p.O25 > p.O35);
});

test("refuses incoherent or missing prices", () => {
  const ok = { home: 1.9, draw: 3.6, away: 4.2, over25: 1.85, under25: 1.98 };
  assert.equal(impliedGoalMarkets({ ...ok, under25: null }), null);
  assert.equal(impliedGoalMarkets({ ...ok, over25: 26 }), null);
  assert.equal(impliedGoalMarkets({ ...ok, home: 1.2 }), null);
});

test("every exclusion has a reason", () => {
  assert.equal(scoreRow(row({ saved_at: "2026-12-25T08:00:00Z" })).excluded, "before_population");
  assert.equal(scoreRow(row({ saved_at: "2026-12-27T15:30:00Z" })).excluded, "saved_after_kickoff");
  assert.equal(scoreRow(row({ match_status: "AET" })).excluded, "not_settled_ft");
  assert.equal(scoreRow(row({ probs: { pGG: 52 } })).excluded, "served_missing");
  assert.equal(scoreRow(row({ goals25: { bookLine: 3.5, over: 2, under: 1.8 } })).excluded, "no_over_under_25");
});

test("shows no outcome before the first look, and only the first N at a look", () => {
  const before = evaluate(many(LOOKS[0] - 1));
  assert.equal(before.status, "WAITING");
  assert.deepEqual(Object.keys(before).sort(), ["excluded", "experiment", "nextLook", "status", "usable"]);

  const atLook = evaluate(many(LOOKS[0]));
  const later = evaluate(many(LOOKS[0] + 300, (i) => (i >= LOOKS[0] ? { score_home: 0, score_away: 0 } : {})));
  assert.deepEqual(later.all, atLook.all, "extra fixtures must not move an earlier look");
  assert.equal(later.look, LOOKS[0]);
});

test("the interval resamples whole dates and is reproducible", () => {
  const items = many(200).map((r, i) => ({ kickoffAt: r.kickoff_at, v: i % 3 }));
  const a = clusteredMean(items, (r) => r.v);
  assert.deepEqual(a, clusteredMean(items, (r) => r.v));
  assert.equal(a.days, 8);
  assert.ok(a.lo <= a.mean && a.mean <= a.hi);
});

test("decision rule", () => {
  const m = (lo) => ({ GG: { lo }, O15: { lo: -1 }, O25: { lo: -1 }, O35: { lo: -1 } });
  assert.equal(decide({ mean: -0.007, hi: -0.003 }, m(-1), false), "ADOPT");
  assert.equal(decide({ mean: -0.007, hi: -0.003 }, m(0.001), false), "HOLD", "one market clearly worse blocks adoption");
  assert.equal(decide({ mean: -0.002, hi: 0.001 }, m(-1), false), "HOLD");
  assert.equal(decide({ mean: -0.002, hi: 0.001 }, m(-1), true), "STOP");
  assert.equal(decide({ mean: 0.001, hi: 0.003 }, m(-1), false), "STOP");
});

test("no production code imports the evaluator", () => {
  const files = ["api", "server-utils", "src"].flatMap((dir) =>
    fs.readdirSync(dir, { recursive: true }).map((f) => path.join(dir, String(f))));
  const users = files.filter((f) => /\.(js|ts|tsx)$/.test(f) && !f.endsWith("marketImpliedGoals.js"))
    .filter((f) => fs.readFileSync(f, "utf8").includes("marketImpliedGoals"));
  assert.deepEqual(users, []);
});
