import assert from "node:assert/strict";
import { test } from "node:test";

import { handleOpenToday, pickDayMatches } from "../server-utils/openToday.js";

const NOW = Date.parse("2026-12-26T09:00:00Z"); // 11:00 in Bucharest
const row = (fixture_id, over = {}) => ({ fixture_id, league_id: 39, kickoff_at: "2026-12-26T15:00:00Z", recommended_odd: 1.5, ...over });
const pick = (rows, over = {}) => pickDayMatches({ rows, linkedIds: new Set(), leagueIds: [39], limit: 10, now: NOW, ...over });

test("only today's matches in Romania, not started, from the chosen leagues", () => {
  const rows = [
    row(1),
    row(2, { kickoff_at: "2026-12-26T08:59:00Z" }), // started
    row(3, { league_id: 140 }),
    row(4, { kickoff_at: "2026-12-26T22:30:00Z" }), // 00:30 tomorrow
    row(5, { kickoff_at: "2026-12-26T21:30:00Z" }), // 23:30 today
    row(6, { recommended_odd: 1.1 }) // the board would not show it
  ];
  assert.deepEqual(pick(rows), [1, 5]);
});

test("the plan's daily number of matches holds across openings, soonest first", () => {
  const rows = Array.from({ length: 14 }, (_, i) => row(i + 1, { kickoff_at: new Date(NOW + (14 - i) * 600e3).toISOString() }));
  const first = pick(rows);
  assert.deepEqual(first, [14, 13, 12, 11, 10, 9, 8, 7, 6, 5]);
  assert.deepEqual(pick(rows, { linkedIds: new Set(first) }), []);
  assert.deepEqual(pick(rows, { linkedIds: new Set(first.slice(0, 8)) }), [6, 5]);
});

test("a day ahead is its own day, with its own number of matches", () => {
  const rows = [row(1), row(2, { kickoff_at: "2026-12-26T22:30:00Z" }), row(3, { kickoff_at: "2026-12-27T21:30:00Z" }), row(4, { kickoff_at: "2026-12-27T22:30:00Z" })];
  assert.deepEqual(pick(rows, { day: 1 }), [2, 3]);
  assert.deepEqual(pick(rows, { day: 2 }), [4]);
  assert.deepEqual(pick(rows, { day: 1, limit: 1, linkedIds: new Set([1]) }), [2]);
});

async function call({ tierInfo = { effectiveTier: "free", freeExpired: false }, role = "user", requester = { ok: true, user: { id: "u1" } }, method = "POST", linked = [], linkOk = true, query = { leagueIds: "39" } } = {}) {
  const tables = { predictions_history: Array.from({ length: 12 }, (_, i) => row(i + 1)), user_prediction_fixtures: linked.map((fixture_id) => ({ fixture_id })) };
  const calls = [];
  const from = (table) => {
    const chain = new Proxy({}, {
      get: (_, name) => (name === "then" ? (ok) => ok({ data: tables[table], error: null }) : (...args) => (calls.push([table, name, ...args]), chain))
    });
    return chain;
  };
  const links = [];
  const res = { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  const realFetch = globalThis.fetch;
  globalThis.fetch = () => assert.fail("no outside call is allowed");
  const realError = console.error;
  console.error = () => {};
  try {
    await handleOpenToday({ method, query }, res, {
      now: NOW,
      getRequester: async () => requester,
      getSupabaseAdmin: () => ({ from }),
      loadEntitlement: async () => ({ profile: { role }, tierInfo }),
      linkUserPredictionFixtures: async (user, ids) => (links.push([user, ids]), { ok: linkOk })
    });
  } finally {
    globalThis.fetch = realFetch;
    console.error = realError;
  }
  return { ...res, links, calls };
}

test("a free account gets its ten matches, tied to it, without reading whole documents", async () => {
  const { code, body, links, calls } = await call();
  assert.equal(code, 200);
  assert.equal(body.added.length, 10);
  assert.deepEqual(links, [["u1", body.added]]);
  assert.ok(!JSON.stringify(calls).includes("raw_payload"));
  assert.ok(!calls.some((c) => c[1] === "select" && c[2] === "*"));
});

test("a paid plan and an admin get more; nothing is linked twice", async () => {
  assert.equal((await call({ tierInfo: { effectiveTier: "premium" } })).body.added.length, 12);
  assert.equal((await call({ role: "admin", tierInfo: { effectiveTier: "free", freeExpired: true } })).body.added.length, 12);
  const again = await call({ linked: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] });
  assert.deepEqual([again.body.added, again.links], [[], []]);
});

test("each plan opens only the days it covers", async () => {
  const code = async (effectiveTier, day, role) => (await call({ role, tierInfo: { effectiveTier }, query: { leagueIds: "39", day: String(day) } })).code;
  assert.deepEqual([await code("free", 0), await code("free", 1)], [200, 403]);
  assert.deepEqual([await code("premium", 1), await code("premium", 2)], [200, 403]);
  assert.deepEqual([await code("ultra", 2), await code("ultra", 3), await code("free", 2, "admin")], [200, 403, 200]);
  assert.deepEqual([await code("ultra", -1), await code("ultra", "x")], [400, 400]);
  const { calls } = await call({ tierInfo: { effectiveTier: "ultra" }, query: { leagueIds: "39", day: "2" } });
  assert.deepEqual(calls.filter((c) => c[1] === "gte" || c[1] === "lte").map((c) => c[3]), ["2026-12-27T07:00:00.000Z", "2026-12-29T11:00:00.000Z"]);
});

test("refuses after the free days, without a session, by GET, and without leagues", async () => {
  const expired = await call({ tierInfo: { effectiveTier: "free", freeExpired: true } });
  assert.deepEqual([expired.code, expired.body.reason, expired.links.length], [402, "free_expired", 0]);
  assert.equal((await call({ requester: { ok: false, status: 401 } })).code, 401);
  assert.equal((await call({ method: "GET" })).code, 405);
  assert.equal((await call({ query: { leagueIds: "abc,-1" } })).code, 400);
});

test("a failed link is an error, never a list the board cannot read", async () => {
  assert.equal((await call({ linkOk: false })).code, 500);
});
