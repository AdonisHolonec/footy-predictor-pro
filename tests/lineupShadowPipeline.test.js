import assert from "node:assert/strict";
import test, { mock } from "node:test";

/** The REAL getWithCache and the REAL PredictorV3 stages, over a scripted provider. */
const kvStore = new Map();
const kvWrites = [];
const fakeKv = {
  async get(k) { return kvStore.get(k) ?? null; },
  async set(k, v) { kvWrites.push(k); kvStore.set(k, v); return "OK"; },
  async hincrby() { return 1; }, async hgetall() { return {}; }, async incr() { return 1; }, async expire() { return 1; }
};
mock.module("@vercel/kv", { namedExports: { createClient: () => fakeKv } });
Object.assign(process.env, {
  APISPORTS_KEY: "test-provider-key", KV_REST_API_URL: "https://t.upstash.io", KV_REST_API_TOKEN: "t",
  API_UPSTREAM_MIN_INTERVAL_MS: "0", API_UPSTREAM_GATE_DISABLED: "1"
});
for (const k of ["SUPABASE_URL", "VITE_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]) delete process.env[k];

const split = (h, a) => ({ home: h, away: a, total: h + a });
const avg = (h, a) => ({ home: String(h), away: String(a), total: String((h + a) / 2) });
const teamStats = {
  form: "WDLWWDLWDW",
  fixtures: { played: split(9, 9), wins: split(5, 3), draws: split(2, 3), loses: split(2, 3) },
  goals: { for: { total: split(16, 11), average: avg(1.8, 1.2) }, against: { total: split(9, 12), average: avg(1.0, 1.3) } }
};
const requested = [];
globalThis.fetch = async (url) => {
  const u = new URL(String(url));
  requested.push(u.pathname + u.search);
  const response = u.pathname.endsWith("/teams/statistics") ? teamStats : [];
  return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ errors: [], response }) };
};

const { getWithCache } = await import("../server-utils/fetcher.js");
const { withUpstreamBudget } = await import("../server-utils/upstreamBudget.js");
const { createShadowPredictor } = await import("../server-utils/lineupShadow/shadowPredict.js");

const fixture = {
  fixture: { id: 777, date: "2026-12-27T15:35:00+00:00", referee: null, status: { short: "NS" } },
  league: { id: 39, name: "Premier League", season: 2026, country: "England" },
  teams: { home: { id: 33, name: "Home" }, away: { id: 34, name: "Away" } },
  goals: { home: null, away: null }
};
const odds = (h, d, a) => ({ response: [{ bookmakers: [1, 2, 3].map((n) => ({ name: `b${n}`, bets: [{ name: "Match Winner", values: [
  { value: "Home", odd: String(h) }, { value: "Draw", odd: String(d) }, { value: "Away", odd: String(a) }] }] })) }] });
const xi = (id, first = id * 100) => ({ team: { id }, formation: "4-4-2", startXI: Array.from({ length: 11 }, (_, i) => ({ player: { id: first + i } })) });
const triple = (row) => [row.probs.p1, row.probs.pX, row.probs.p2];

test("supplied odds drive the refresh; supplied inputs are not fetched again", async () => {
  const predict = await createShadowPredictor();
  requested.length = 0;
  const base = { fixture, lineups: [xi(33), xi(34)], injuries: [] };
  const fav = await predict({ ...base, odds: odds(1.5, 4.2, 6.5) });
  const dog = await predict({ ...base, odds: odds(6.5, 4.2, 1.5) });
  assert.ok(fav && dog, "expected real prediction rows");
  assert.ok(fav.probs.p1 > dog.probs.p1 + 20);
  assert.ok(!requested.some((r) => /lineups|injuries|\/odds/.test(r)), requested.join("\n"));
});

test("PredictorV3 ignores WHO starts; a confirmed lineup only nudges the probabilities", async () => {
  // Why CH-015 cannot say whether lineups help: it measures a later refresh. If this
  // ever fails, the model started using lineups and CH-015's question has changed.
  const predict = await createShadowPredictor();
  const base = { fixture, odds: odds(1.9, 3.5, 4.1), injuries: [] };
  const none = triple(await predict({ ...base, lineups: [] }));
  const regulars = triple(await predict({ ...base, lineups: [xi(33), xi(34)] }));
  const reserves = triple(await predict({ ...base, lineups: [xi(33, 90_000), xi(34, 95_000)] }));
  assert.deepEqual(regulars, reserves);
  // SquadContext raises its own confidence once lineups are confirmed (percentage points).
  regulars.forEach((p, i) => assert.ok(Math.abs(p - none[i]) < 0.1, `${p} vs ${none[i]}`));
});

test("a fresh read ignores the cached value and does not replace it", async () => {
  const params = { fixture: 1 };
  const first = await getWithCache("/odds", params, 60);
  kvStore.set(first.cacheKey, { response: ["cached"] });
  kvWrites.length = 0;
  const fresh = await getWithCache("/odds", params, 60, { fresh: true });
  assert.equal(fresh.fromCache, false);
  assert.deepEqual((await getWithCache("/odds", params, 60)).data.response, ["cached"]);
  assert.ok(!kvWrites.includes(first.cacheKey));
});

test("a budget scope caps parallel provider calls exactly, and cache hits are free", async () => {
  requested.length = 0;
  const { used, refused, value } = await withUpstreamBudget(2, () =>
    Promise.all([1, 11, 12, 13].map((id) => getWithCache("/odds", { fixture: id }, 60))));
  assert.deepEqual([used, refused, requested.length], [2, 1, 2]);
  assert.equal(value.filter((r) => r.reason === "scope_budget_exhausted").length, 1);
  assert.equal((await getWithCache("/odds", { fixture: 14 }, 60)).ok, true, "no scope, no limit");
});
