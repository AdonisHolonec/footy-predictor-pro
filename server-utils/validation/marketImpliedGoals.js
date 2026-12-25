/**
 * CH-016 — goal-market probabilities implied by the 1X2 and Over/Under 2.5 prices.
 *
 * Offline evaluation only: nothing in the prediction pipeline imports this file.
 * Rules: docs/audits/CH-016-market-implied-goals-preregistration.md
 */

import { shinImpliedProbs } from "../advancedMath.js";
import { computeMatchProbs } from "../math.js";
import { actualBttsFromScore, actualOverFromScore, brierBinary } from "../probabilityMetrics.js";

export const EXPERIMENT = "CH-016";
export const POPULATION_START = "2026-12-26T00:00:00Z";
export const LOOKS = [1000, 2000];
export const MARKETS = ["GG", "O15", "O25", "O35"];

/** Independent Poisson plus a low-score correction, fixed on public matches played before July 2016. */
const PMF_OPTIONS = { correlation: 0, rho: -0.1 };
const MAX_OVERROUND = 1.25;
const TOLERANCE = 1e-5;

const goalMarkets = (home, away) => computeMatchProbs(home, away, 0, PMF_OPTIONS).probs;

/** Two unknowns (total goals, home share) against two targets: P(1) − P(2) and P(over 2.5). */
export function solveImpliedLambdas(supremacy, over25) {
  let logTotal = Math.log(2.6);
  let shareLogit = 0;
  const lambdas = (t, s) => {
    const total = Math.exp(t);
    const share = 1 / (1 + Math.exp(-s));
    return [total * share, total * (1 - share)];
  };
  const miss = (t, s) => {
    const p = goalMarkets(...lambdas(t, s));
    return [(p.p1 - p.p2) / 100 - supremacy, p.pO25 / 100 - over25];
  };
  const step = (v, max) => Math.max(-max, Math.min(max, v));
  const h = 1e-4;
  for (let i = 0; i < 30; i += 1) {
    const [a, b] = miss(logTotal, shareLogit);
    if (Math.max(Math.abs(a), Math.abs(b)) < TOLERANCE) {
      const [home, away] = lambdas(logTotal, shareLogit);
      return { home, away };
    }
    const [at, bt] = miss(logTotal + h, shareLogit).map((v, k) => (v - [a, b][k]) / h);
    const [as, bs] = miss(logTotal, shareLogit + h).map((v, k) => (v - [a, b][k]) / h);
    const det = at * bs - as * bt;
    if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null;
    logTotal -= step((a * bs - as * b) / det, 0.4);
    shareLogit -= step((at * b - a * bt) / det, 0.8);
  }
  return null;
}

const price = (v) => (Number(v) > 1 ? Number(v) : null);

/** @returns {{ GG: number, O15: number, O25: number, O35: number } | null} fractions */
export function impliedGoalMarkets({ home, draw, away, over25, under25 }) {
  const [o, u] = [price(over25), price(under25)];
  if (![home, draw, away].every(price) || !o || !u) return null;
  const book1x2 = 1 / home + 1 / draw + 1 / away;
  const bookOu = 1 / o + 1 / u;
  // At or below 1, or far above it, the quotes do not come from one coherent market.
  if ([book1x2, bookOu].some((b) => b <= 1 || b > MAX_OVERROUND)) return null;
  const fair = shinImpliedProbs(home, draw, away);
  if (!fair) return null;
  const lambdas = solveImpliedLambdas(fair.p1 - fair.p2, 1 / o / bookOu);
  if (!lambdas) return null;
  const p = goalMarkets(lambdas.home, lambdas.away);
  return { GG: p.pGG / 100, O15: p.pO15 / 100, O25: p.pO25 / 100, O35: 1 - p.pU35 / 100 };
}

/** One stored prediction → its paired losses, or the reason it cannot be used. */
export function scoreRow(row) {
  if (!(Date.parse(row.saved_at) >= Date.parse(POPULATION_START))) return { excluded: "before_population" };
  if (!(Date.parse(row.saved_at) < Date.parse(row.kickoff_at))) return { excluded: "saved_after_kickoff" };
  if (row.match_status !== "FT" || row.score_home == null || row.score_away == null) return { excluded: "not_settled_ft" };
  const probs = row.probs || {};
  const served = { GG: probs.pGG, O15: probs.pO15, O25: probs.pO25, O35: probs.pO35 };
  if (MARKETS.some((m) => served[m] == null || !Number.isFinite(Number(served[m])))) return { excluded: "served_missing" };
  const quote = row.goals25 || {};
  if (Number(quote.bookLine ?? quote.line) !== 2.5) return { excluded: "no_over_under_25" };
  const implied = impliedGoalMarkets({
    home: Number(row.odds_home),
    draw: Number(row.odds_draw),
    away: Number(row.odds_away),
    over25: quote.over,
    under25: quote.under
  });
  if (!implied) return { excluded: "unusable_odds" };

  const over = (line) => actualOverFromScore(row.score_home, row.score_away, line);
  const outcome = { GG: actualBttsFromScore(row.score_home, row.score_away), O15: over(1.5), O25: over(2.5), O35: over(3.5) };
  const diff = {};
  for (const m of MARKETS) diff[m] = brierBinary(implied[m], outcome[m]) - brierBinary(Number(served[m]) / 100, outcome[m]);
  diff.all = MARKETS.reduce((sum, m) => sum + diff[m], 0) / MARKETS.length;
  return { fixtureId: Number(row.fixture_id), kickoffAt: row.kickoff_at, diff };
}

/** mulberry32: the interval must be the same for everyone who reruns the script. */
function seededRandom(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mean and 95% interval, resampling whole kickoff dates: matches of one day are not independent. */
export function clusteredMean(items, valueOf, { resamples = 2000, seed = 16 } = {}) {
  const days = new Map();
  for (const item of items) {
    const day = new Date(item.kickoffAt).toISOString().slice(0, 10);
    const d = days.get(day) || { sum: 0, n: 0 };
    d.sum += valueOf(item);
    d.n += 1;
    days.set(day, d);
  }
  const clusters = [...days.values()];
  const meanOf = (list) => list.reduce((s, d) => s + d.sum, 0) / list.reduce((s, d) => s + d.n, 0);
  const random = seededRandom(seed);
  const means = Array.from({ length: resamples }, () =>
    meanOf(clusters.map(() => clusters[Math.floor(random() * clusters.length)]))
  ).sort((x, y) => x - y);
  return {
    mean: meanOf(clusters),
    lo: means[Math.floor(0.025 * resamples)],
    hi: means[Math.ceil(0.975 * resamples) - 1],
    days: clusters.length
  };
}

export function decide(all, markets, isLastLook) {
  if (all.mean >= 0) return "STOP";
  if (all.hi < 0 && MARKETS.every((m) => !(markets[m].lo > 0))) return "ADOPT";
  return isLastLook ? "STOP" : "HOLD";
}

/**
 * Evaluates exactly the first LOOKS[k] fixtures by kickoff. Between looks it keeps
 * returning the earlier look, and before the first one it returns counts only, so
 * running it early or often cannot influence the decision.
 */
export function evaluate(rows) {
  const excluded = {};
  const scored = [];
  for (const row of rows) {
    const r = scoreRow(row);
    if (r.excluded) excluded[r.excluded] = (excluded[r.excluded] || 0) + 1;
    else scored.push(r);
  }
  scored.sort((a, b) => Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt) || a.fixtureId - b.fixtureId);
  const look = LOOKS.filter((n) => scored.length >= n).pop();
  const base = { experiment: EXPERIMENT, usable: scored.length, excluded };
  if (!look) return { ...base, status: "WAITING", nextLook: LOOKS[0] };

  const sample = scored.slice(0, look);
  const all = clusteredMean(sample, (r) => r.diff.all);
  const markets = Object.fromEntries(MARKETS.map((m) => [m, clusteredMean(sample, (r) => r.diff[m])]));
  return { ...base, status: decide(all, markets, look === LOOKS.at(-1)), look, all, markets };
}
