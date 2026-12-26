/**
 * Matches the settlement sync used to lose, driven through the real handler.
 *
 * Two failures met here on 2026-12-26: 61 matches played during a provider outage had
 * left the 45-day window without a final status, so no run ever looked at them again;
 * and picks on statistics nobody publishes were requested again on every single run.
 */
import test, { mock } from "node:test";
import assert from "node:assert/strict";

const DAY = 86_400_000;
const ago = (days) => new Date(Date.now() - days * DAY).toISOString();

let rows = [];
let calls = [];

/** The few PostgREST filters the sync uses on predictions_history, applied for real. */
function query(table) {
  const filters = [];
  let limit = Infinity;
  let from = 0;
  const list = (text) => text.replace(/[()]/g, "").split(",");
  const run = () => {
    if (table !== "predictions_history") return { data: [], error: null };
    return { data: rows.filter((r) => filters.every((f) => f(r))).slice(from, from + limit), error: null };
  };
  const builder = {
    select: () => builder,
    order: () => builder,
    gte: (c, v) => (filters.push((r) => r[c] >= v), builder),
    lt: (c, v) => (filters.push((r) => r[c] < v), builder),
    eq: (c, v) => (filters.push((r) => r[c] === v), builder),
    in: (c, v) => (filters.push((r) => v.includes(r[c])), builder),
    not: (c, _op, v) => (filters.push((r) => !list(v).includes(r[c])), builder),
    or: () => (filters.push((r) => r.validation === "pending" || !["FT", "AET", "PEN"].includes(r.match_status)), builder),
    limit: (n) => ((limit = n), builder),
    range: (a, b) => ((from = a), (limit = b - a + 1), builder),
    upsert: (batch) => {
      if (table === "predictions_history") {
        for (const patch of [].concat(batch)) {
          const row = rows.find((r) => r.fixture_id === patch.fixture_id);
          if (row) Object.assign(row, patch);
        }
      }
      return Promise.resolve({ data: null, error: null });
    },
    then: (ok, fail) => Promise.resolve().then(run).then(ok, fail)
  };
  return new Proxy(builder, { get: (t, k) => (k in t ? t[k] : typeof k === "symbol" ? undefined : () => builder) });
}

const answer = (path, params) => {
  calls.push({ path, ...params });
  if (path !== "/fixtures") return { ok: true, data: { response: [] } };
  const response = String(params.ids || "")
    .split("-")
    .filter(Boolean)
    .map((id) => ({ fixture: { id: Number(id), status: { short: "FT" } }, goals: { home: 2, away: 1 } }));
  return { ok: true, data: { response } };
};

mock.module("../server-utils/cronRequestAuth.js", { namedExports: { isAuthorizedCronOrInternalRequest: () => true } });
mock.module("../server-utils/supabaseAdmin.js", {
  namedExports: { assertSupabaseConfigured: () => ({ ok: true }), getSupabaseAdmin: () => ({ from: query }) }
});
const fetcher = await import("../server-utils/fetcher.js");
mock.module("../server-utils/fetcher.js", {
  namedExports: {
    ...Object.fromEntries(Object.entries(fetcher).filter(([k]) => k !== "default")),
    getWithCache: async (path, params) => answer(path, params)
  }
});

const { handleHistorySync } = await import("../api/history.js");
const { createHistoryTiming } = await import("../server-utils/observability/historyTiming.js");

async function sync(userAgent = "vercel-cron/1.0") {
  calls = [];
  const req = { method: "GET", headers: { "user-agent": userAgent }, query: { sync: "1", days: "45" } };
  const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await handleHistorySync(req, res, createHistoryTiming(req.query, req.method));
  assert.equal(res.code, 200, JSON.stringify(res.body));
}

const row = (over) => ({
  fixture_id: 1,
  league_id: 39,
  kickoff_at: ago(70),
  updated_at: ago(70),
  match_status: "NS",
  score_home: 0,
  score_away: 0,
  validation: "pending",
  value_bet_validation: null,
  recommended_pick: "1",
  recommended_family: "1X2",
  card_markets: { recommended: { pick: "1", family: "1X2" } },
  card_market_validations: { recommended: "pending" },
  raw_payload: { recommended: { pick: "1", family: "1X2" }, cardMarkets: { recommended: { pick: "1", family: "1X2" } } },
  ...over
});
const corners = { recommended: { pick: "Corners Peste 8.5", family: "Corners" } };
const cornersRow = (over) =>
  row({
    recommended_pick: "Corners Peste 8.5",
    recommended_family: "Corners",
    card_markets: corners,
    raw_payload: { ...corners, cardMarkets: corners, cardMarketValidations: { recommended: "pending" } },
    ...over
  });
const statsCalls = () => calls.filter((c) => c.path === "/fixtures/statistics").length;

test("a match older than the window that never got a final status is recovered and graded", async () => {
  rows = [row()];
  await sync();
  assert.equal(rows[0].match_status, "FT");
  assert.equal(rows[0].score_home, 2);
  assert.equal(rows[0].validation, "win");
});

test("a recovered match whose pick needs statistics gets them asked for in the same run", async () => {
  rows = [cornersRow()];
  await sync();
  assert.equal(rows[0].match_status, "FT");
  assert.equal(statsCalls(), 1);
});

test("a finished match older than the window, already waited for, is left alone", async () => {
  rows = [cornersRow({ match_status: "FT" })];
  await sync();
  assert.equal(calls.length, 0);
});

test("the scheduled run stops asking for statistics after the wait; a run started by hand does not", async () => {
  rows = [cornersRow({ match_status: "FT", score_home: 2, score_away: 1, kickoff_at: ago(10), updated_at: ago(9) })];
  await sync();
  assert.equal(statsCalls(), 0);
  await sync("admin-panel");
  assert.equal(statsCalls(), 1);
});

test("inside the wait the scheduled run keeps asking", async () => {
  rows = [cornersRow({ match_status: "FT", kickoff_at: ago(1), updated_at: ago(1) })];
  await sync();
  assert.equal(statsCalls(), 1);
});
