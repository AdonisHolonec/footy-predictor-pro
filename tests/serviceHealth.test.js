import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { MIN_MATCHES, checkServiceHealth, handleServiceHealth } from "../server-utils/observability/serviceHealth.js";

const NOW = Date.parse("2026-12-27T07:17:00Z");
const hoursAgo = (h) => new Date(NOW - h * 3_600_000).toISOString();
const fixtures = (n, { league = 39, status = "FT" } = {}) =>
  Array.from({ length: n }, (_, i) => ({ fixture: { id: 100 + i, status: { short: status } }, league: { id: league } }));

function setup({ syncs = [{ ran_at: hoursAgo(2), ok: true }, { ran_at: hoursAgo(10), ok: true }], played = fixtures(8), predicted = [100], provider = true, dbError = null } = {}) {
  const calls = [];
  const supabase = {
    from(table) {
      let ids = [];
      const q = {
        select: () => q, eq: () => q, order: () => q, limit: () => q,
        in(_c, list) { ids = list; return q; },
        then(ok, bad) {
          const data = table === "history_sync_log" ? syncs : predicted.filter((id) => ids.includes(id)).map((fixture_id) => ({ fixture_id }));
          return Promise.resolve(dbError ? { data: null, error: { message: dbError } } : { data, error: null }).then(ok, bad);
        }
      };
      return q;
    }
  };
  const getWithCache = async (path, params) => {
    calls.push([path, params]);
    return provider ? { ok: true, data: { response: played } } : { ok: false, error: "account suspended: key 123" };
  };
  return { deps: { supabase, getWithCache, leagueIds: [39, 283], now: NOW }, calls };
}
const problems = async (o) => (await checkServiceHealth(setup(o).deps)).problems;

test("healthy: asks about yesterday in Romania, with a single provider call", async () => {
  const { deps, calls } = setup();
  assert.deepEqual(await checkServiceHealth(deps), { ok: true, day: "2026-12-26", problems: [] });
  assert.deepEqual(calls, [["/fixtures", { date: "2026-12-26" }]]);
});

test("matches played without any prediction is a problem", async () => {
  assert.deepEqual(await problems({ predicted: [] }), ["no_predictions"]);
});

test("quiet days are not a problem: no matches, other leagues, postponed, or too few", async () => {
  for (const played of [[], fixtures(30, { league: 999 }), fixtures(30, { status: "PST" }), fixtures(MIN_MATCHES - 1)]) {
    assert.deepEqual(await problems({ played, predicted: [] }), []);
  }
});

test("a provider outage is reported from the sync log even while a cached listing still answers", async () => {
  assert.deepEqual(await problems({ provider: false }), ["provider_unavailable"]);
  const failed = (h) => ({ ran_at: hoursAgo(h), ok: false });
  assert.deepEqual(await problems({ syncs: [failed(2), failed(10)] }), ["provider_unavailable"]);
  assert.deepEqual(await problems({ syncs: [failed(2), { ran_at: hoursAgo(10), ok: true }] }), []);
});

test("a sync that stopped running is a problem", async () => {
  assert.deepEqual(await problems({ syncs: [{ ran_at: hoursAgo(20), ok: true }] }), ["sync_stopped"]);
  assert.deepEqual(await problems({ syncs: [] }), ["sync_stopped"]);
});

test("HTTP: 200 when healthy, 503 otherwise, and no internal message leaks", async () => {
  const run = async (o, over = {}) => {
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
    await handleServiceHealth(res, { ...setup(o).deps, ...over });
    return res;
  };
  assert.equal((await run()).code, 200);
  const outage = await run({ provider: false });
  assert.equal(outage.code, 503);
  assert.equal(outage.headers["Cache-Control"], "no-store");
  assert.ok(!JSON.stringify(outage.body).includes("suspended"));
  const db = await run({ dbError: "secret host" });
  assert.deepEqual([db.code, db.body.problems], [503, ["database_unavailable"]]);
  assert.ok(!JSON.stringify(db.body).includes("secret host"));
  assert.deepEqual((await run({}, { supabase: null })).body.problems, ["database_unavailable"]);
});

test("the workflow explains every problem code", () => {
  const source = fs.readFileSync("server-utils/observability/serviceHealth.js", "utf8");
  const workflow = fs.readFileSync(".github/workflows/daily-health.yml", "utf8");
  const codes = [...source.matchAll(/(?:problems\.add\(|problems: \[)"(\w+)"/g)].map((m) => m[1]);
  assert.equal(new Set(codes).size, 4);
  for (const code of codes) assert.ok(workflow.includes(`${code})`), code);
});
