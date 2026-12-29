/** The plan's matches are counted for each day of matches: Stage01, run for a paid account. */
import test, { beforeEach, mock } from "node:test";
import assert from "node:assert/strict";

process.env.CRON_SECRET = "test-only";

const day = (n) => ({ date: `2026-12-${n}`, kickoff_at: `2026-12-${n}T15:00:00Z` });
const fixtures = {};
const state = { tier: "ultra", linked: [], calculated: [], runs: 0, linkedNow: [] };

const usage = await import("../server-utils/userDailyWarmPredictUsage.js");
const fetcher = await import("../server-utils/fetcher.js");

mock.module("../server-utils/fetcher.js", {
  namedExports: { ...fetcher, getWithCache: async (path, { date }) => ({ ok: true, data: { response: fixtures[date] || [] } }) }
});
mock.module("../server-utils/userDailyWarmPredictUsage.js", {
  namedExports: {
    ...usage,
    resolveAuthenticatedUsageContext: async () => ({ anonymous: false, userId: "u1", usageDay: "2026-12-29", userEmail: "a@example.com" }),
    isWarmPredictQuotaExempt: async () => false,
    commitWarmPredictIncrement: async () => ((state.runs += 1), { ok: true })
  }
});
mock.module("../server-utils/entitlement.js", {
  namedExports: { loadEntitlement: async () => ({ profile: { role: "user" }, tierInfo: { effectiveTier: state.tier, freeExpired: false } }) }
});
mock.module("../server-utils/apiBudgetCircuit.js", { namedExports: { evaluateApiBudget: async () => ({}) } });
mock.module("../server-utils/oddsPrefetch.js", { namedExports: { prefetchOddsByDate: async () => ({ byFixtureId: new Map() }) } });
mock.module("../server-utils/linkUserPredictionFixtures.js", {
  namedExports: { linkUserPredictionFixtures: async (_user, ids) => ((state.linkedNow = ids), { ok: true, linked: ids.length }) }
});
mock.module("../server-utils/supabaseAdmin.js", {
  namedExports: {
    assertSupabaseConfigured: () => ({ ok: true }),
    getSupabaseAdmin: () => ({
      from(table) {
        let rows = table === "predictions_history" ? state.calculated : table === "user_prediction_fixtures" ? state.linked.map((fixture_id) => ({ fixture_id })) : [];
        const chain = new Proxy({}, {
          get: (_, name) => {
            if (name === "then") return (ok) => ok({ data: rows, error: null });
            return (column, value) => {
              if (name === "gte") rows = rows.filter((r) => r[column] >= value);
              if (name === "lte") rows = rows.filter((r) => r[column] <= value);
              if (name === "in") rows = rows.filter((r) => value.includes(r[column]));
              return chain;
            };
          }
        });
        return chain;
      }
    })
  }
});

const { run } = await import("../server-utils/pipeline/stages/Stage01DataCollection.js");

function matches(n, from, count) {
  const { date, kickoff_at } = day(n);
  const ids = Array.from({ length: count }, (_, i) => from + i);
  fixtures[date] = ids.map((id) => ({ fixture: { id, date: kickoff_at }, league: { id: 39, season: 2026 } }));
  return ids.map((fixture_id) => ({ fixture_id, league_id: 39, kickoff_at, recommended_odd: 1.8, raw_payload: {} }));
}

const generate = (n, limit = 50) =>
  run({ req: { method: "GET", headers: {}, query: {} }, date: day(n).date, leagueIds: [39], effectiveLimit: limit });

beforeEach(() => {
  const today = matches(29, 100, 32);
  const tomorrow = matches(30, 200, 18);
  matches(31, 300, 20);
  matches(28, 400, 60);
  Object.assign(state, { tier: "ultra", calculated: [...today, ...tomorrow], linked: [...today, ...tomorrow].map((r) => r.fixture_id), runs: 0, linkedNow: [] });
});

test("fifty matches for today and tomorrow leave the day after untouched", async () => {
  const context = await generate(31);
  assert.notEqual(context.halted, true);
  assert.equal(context.allowedFixtureIds.size, 20);
  assert.equal(context.tierContext.dayFull, false);
  assert.equal(state.runs, 1);
});

test("a day already on the account is served again without spending a run", async () => {
  const context = await generate(29);
  assert.equal(context.halted, true);
  assert.equal(state.runs, 0);
  assert.equal(state.linkedNow.length, 32);
  assert.equal(context.responseHeaders["X-Day-Full"], "0");
});

test("a day with more matches than the plan stops at the plan's number and says so", async () => {
  for (const [tier, limit] of [["ultra", 50], ["premium", 25]]) {
    state.tier = tier;
    const context = await generate(28);
    assert.equal(context.allowedFixtureIds.size, limit, tier);
    assert.equal(context.tierContext.dayFull, true, tier);
  }
});

test("a full day refuses other leagues before spending a run, and names the day", async () => {
  state.tier = "premium";
  fixtures["2026-12-29"].push({ fixture: { id: 900 }, league: { id: 140 } });
  const context = await run({ req: { method: "GET", headers: {}, query: {} }, date: "2026-12-29", leagueIds: [140], effectiveLimit: 50 });
  assert.equal(context.haltStatus, 429);
  assert.match(context.haltBody.error, /25 de meciuri .* pentru ziua aleasă/);
  assert.equal(state.runs, 0);
});
