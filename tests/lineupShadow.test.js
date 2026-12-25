import assert from "node:assert/strict";
import { test } from "node:test";
import { confirmedLineups, runLineupShadow, SHADOW_TABLE } from "../server-utils/lineupShadow/runLineupShadow.js";
import { takeUpstreamCall } from "../server-utils/upstreamBudget.js";

const NOW = Date.parse("2026-12-27T15:00:00Z");
const at = (min) => new Date(NOW + min * 60_000).toISOString();
const xi = (teamId, n = 11) => ({
  team: { id: teamId },
  formation: "4-3-3",
  startXI: Array.from({ length: n }, (_, i) => ({ player: { id: teamId * 100 + i + 1 } }))
});
const served = (id, min) => ({
  fixture_id: id, kickoff_at: at(min), saved_at: at(-300), model_version: "v3", blend_weight: 0.1,
  prob_1: 50, prob_x: 28, prob_2: 22, recommended_pick: "1", recommended_family: "1X2", recommended_odd: 1.9
});
const fixture = (id, min, lineups, status = "NS") => ({
  fixture: { id, date: at(min), status: { short: status } },
  league: { id: 39 },
  teams: { home: { id: 1 }, away: { id: 2 } },
  lineups
});
const ODDS = { response: [{ bookmakers: [{ name: "b", bets: [{ name: "Match Winner", values: [
  { value: "Home", odd: "1.80" }, { value: "Draw", odd: "3.60" }, { value: "Away", odd: "4.50" }] }] }] }] };
const ROW = {
  modelVersion: "v3", probs: { p1: 54, pX: 26, p2: 20 }, evaluation: { marketBlendWeight: 0.1 },
  recommended: { pick: "Under 3.5", family: "Goals", odd: 1.4 }
};

function harness({ due = [], captured = [], fixtures = [], single = {}, injuries = [], account = 1000, env = {}, kvInit = {}, callsPerPredict = 0, captureError = null, fail = () => false } = {}) {
  const store = new Map(Object.entries(kvInit));
  const calls = [];
  const writes = [];
  const kv = {
    async get(k) { return store.get(k) ?? null; },
    async set(k, v, o) { if (o?.nx && store.has(k)) return null; store.set(k, v); return "OK"; },
    async incrby(k, n) { store.set(k, (Number(store.get(k)) || 0) + n); },
    async expire() {},
    async del(k) { store.delete(k); }
  };
  const supabase = {
    from(table) {
      const q = {
        select: () => q, gte: () => q, lte: () => q, order: () => q, eq: () => q,
        limit: async () => ({ data: due, error: null }),
        in: async () => ({ data: captured.map((fixture_id) => ({ fixture_id })), error: captureError }),
        upsert: async (row, options) => { writes.push({ table, row, options }); return { error: null }; }
      };
      return q;
    }
  };
  const getWithCache = async (endpoint, params, _ttl, options) => {
    if (!takeUpstreamCall()) return { ok: false };
    calls.push({ endpoint, params, fresh: options?.fresh === true });
    if (fail(endpoint)) return { ok: false };
    if (endpoint === "/fixtures") {
      const ids = params.ids.split("-").map(Number);
      return { ok: true, data: { response: fixtures.filter((f) => ids.includes(f.fixture.id)) } };
    }
    if (endpoint === "/fixtures/lineups") return { ok: true, data: { response: single[params.fixture] || [] } };
    if (endpoint === "/injuries") return { ok: true, data: { response: injuries } };
    return { ok: true, data: ODDS };
  };
  const predicted = [];
  return {
    store, calls, writes, predicted,
    run: () => runLineupShadow({
      supabase, kv, getWithCache, clock: () => NOW,
      getApiUsage: async () => ({ count: account, limit: 7500 }),
      createPredictor: async () => async (input) => {
        predicted.push(input);
        for (let i = 0; i < callsPerPredict; i += 1) takeUpstreamCall();
        return ROW;
      },
      env: { LINEUP_SHADOW_ENABLED: "1", ...env }
    })
  };
}
const COUNTER = "footy_lineup_shadow:2026-12-27";
const LOCK = "footy_lineup_shadow:lock";

test("off by default: no lock, no query, no provider call", async () => {
  const h = harness({ due: [served(10, 30)], env: { LINEUP_SHADOW_ENABLED: undefined } });
  assert.deepEqual(await h.run(), { ok: true, skipped: "flag_disabled" });
  assert.equal(h.calls.length + h.store.size, 0);
});

test("captures the served prediction beside the refreshed one, only in its own table", async () => {
  const h = harness({
    due: [served(10, 35)],
    fixtures: [fixture(10, 35, [xi(1), xi(2)])],
    injuries: [{ fixture: { id: 10 }, team: { id: 1 } }, { fixture: { id: 99 }, team: { id: 5 } }]
  });
  const summary = await h.run();
  assert.equal(summary.captured, 1);
  assert.equal(h.writes.length, 1);
  const { table, row, options } = h.writes[0];
  assert.equal(table, SHADOW_TABLE);
  assert.deepEqual(options, { onConflict: "experiment,fixture_id", ignoreDuplicates: true });
  assert.deepEqual([row.served_p1, row.refreshed_p1, row.market_home], [50, 54, 1.8]);
  assert.deepEqual([row.served_pick, row.refreshed_pick, row.refreshed_displayable], ["1", "Under 3.5", true]);
  assert.equal(row.injuries_count, 1, "another fixture's injuries must not leak in");
  assert.equal(row.complete, true);
  assert.equal(row.lineups.home.start.length, 11);
  assert.ok(h.calls.every((c) => c.fresh), "the observer must bypass and never fill the production cache");
  assert.equal(h.store.get(COUNTER), h.calls.length);
  assert.equal(h.store.has(LOCK), false);
});

test("waits until BOTH elevens are complete", async () => {
  assert.equal(confirmedLineups([xi(1), xi(2, 10)], 1, 2), null);
  const h = harness({ due: [served(10, 40)], fixtures: [fixture(10, 40, [xi(1)])] });
  const summary = await h.run();
  assert.deepEqual([summary.waiting, summary.captured], [1, 0]);
  assert.deepEqual(h.calls.map((c) => c.endpoint), ["/fixtures"]);
});

test("near kickoff, asks directly when the batch shows no lineups, and records which source answered", async () => {
  const h = harness({ due: [served(10, 25)], fixtures: [fixture(10, 25, undefined)], single: { 10: [xi(1), xi(2)] } });
  assert.equal((await h.run()).captured, 1);
  assert.equal(h.writes[0].row.lineups.source, "single");
});

test("the fresh fixture decides: started, postponed or moved matches are left alone", async () => {
  const both = [xi(1), xi(2)];
  const h = harness({
    due: [served(1, 20), served(2, 20), served(3, 20)],
    fixtures: [fixture(1, 20, both, "1H"), fixture(2, 20, both, "PST"), fixture(3, 2, both)]
  });
  assert.equal((await h.run()).ready, 0);
  assert.equal(h.writes.length, 0);
});

test("batches ids by 20 and skips fixtures already captured", async () => {
  const due = Array.from({ length: 26 }, (_, i) => served(i + 1, 40));
  const h = harness({ due, captured: [1] });
  await h.run();
  assert.deepEqual(h.calls.map((c) => c.params.ids.split("-").length), [20, 5]);
});

test("the daily ceiling is hard, and the environment cannot raise it", async () => {
  const due = Array.from({ length: 30 }, (_, i) => served(i + 1, 35));
  const fixtures = due.map((d) => fixture(d.fixture_id, 35, [xi(1), xi(2)]));
  const h = harness({ due, fixtures, callsPerPredict: 9, kvInit: { [COUNTER]: 200 }, env: { LINEUP_SHADOW_DAILY_CALLS: "9999" } });
  const summary = await h.run();
  assert.ok(h.store.get(COUNTER) <= 300, `spent ${h.store.get(COUNTER)}`);
  assert.ok(summary.notCaptured.budget > 0);
  assert.ok(h.writes.every((w) => w.row.complete), "a fixture is not started without room to finish it");
});

test("pauses when the account has used 5,000 calls", async () => {
  const h = harness({ due: [served(10, 35)], account: 5000 });
  assert.equal((await h.run()).skipped, "budget");
  assert.equal(h.calls.length, 0);
});

test("overlapping or duplicate runs do nothing and leave the first run's lock in place", async () => {
  const h = harness({ due: [served(10, 35)], kvInit: { [LOCK]: "1" } });
  assert.equal((await h.run()).skipped, "locked");
  assert.equal(h.store.has(LOCK), true);
});

test("if the capture table cannot be read, nothing is spent and the lock is released", async () => {
  const h = harness({ due: [served(10, 35)], captureError: { message: "relation does not exist" } });
  await assert.rejects(h.run(), /relation does not exist/);
  assert.equal(h.calls.length, 0);
  assert.equal(h.store.has(LOCK), false);
});

test("unread injuries mark the row incomplete; missing odds leave the fixture for the next run", async () => {
  const base = { due: [served(10, 35)], fixtures: [fixture(10, 35, [xi(1), xi(2)])] };
  const noInjuries = harness({ ...base, fail: (e) => e === "/injuries" });
  await noInjuries.run();
  assert.deepEqual([noInjuries.writes[0].row.complete, noInjuries.writes[0].row.injuries_count], [false, null]);
  const noOdds = harness({ ...base, fail: (e) => e === "/odds" });
  assert.deepEqual((await noOdds.run()).notCaptured, { odds_unavailable: 1 });
  assert.equal(noOdds.writes.length, 0);
});
