import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, mock } from "node:test";

/** The morning run must leave the later runs, and the experiments that read them, as they were. */
const SECRET = "test-secret";
process.env.CRON_SECRET = SECRET;
process.env.APISPORTS_KEY = "k";
process.env.KV_REST_API_URL = "https://morning.upstash.io";
process.env.KV_REST_API_TOKEN = "t";
process.env.API_UPSTREAM_MIN_INTERVAL_MS = "1";
process.env.CRON_WARM_PREDICT_BASE_URL = "https://app.test";

const ttls = new Map();
const store = new Map();
const kv = new Proxy({}, {
  get: (_, name) =>
    name === "get" ? async (key) => store.get(key) ?? null
    : name === "set" ? async (key, value, options) => (ttls.set(key, options?.ex), store.set(key, value), "OK")
    : async () => 1
});
mock.module("@vercel/kv", { namedExports: { createClient: () => kv, kv } });
const logged = [];
let covered = [];
let profiles = [];
mock.module("../server-utils/supabaseAdmin.js", {
  namedExports: {
    getSupabaseAdmin: () => ({
      auth: { getUser: async (token) => ({ data: { user: { id: token, email: "" } }, error: null }) },
      from: (table) => {
        const q = {
          insert: async (row) => (logged.push([table, row]), { error: null }),
          maybeSingle: async () => ({ data: { role: q.id === "admin-token" ? "admin" : "user" }, error: null }),
          eq: (_, id) => ((q.id = id), q),
          then: (done) => done({ data: { predictions_history: covered, profiles }[table] ?? [], error: null })
        };
        for (const name of ["select", "gte", "lte", "limit"]) q[name] = () => q;
        return q;
      }
    }),
    assertSupabaseConfigured: () => ({ ok: true })
  }
});
const pushes = [];
mock.module("../server-utils/push/pushDigest.js", { namedExports: { runPushDigestSafely: async () => (pushes.push(1), { ok: true }) } });

const { withRequestTtlCap } = await import("../server-utils/cacheTtlCap.js");
const { getWithCache } = await import("../server-utils/fetcher.js");
const { default: cron } = await import("../api/cron/warm-predict.js");
const { morningLeagueIds, planBatches, predictDay } = await import("../server-utils/morningRun.js");
const { shiftCalendarDate, todayCalendarEuropeBucharest } = await import("../server-utils/fixtureCalendarDateKey.js");

const auth = { authorization: `Bearer ${SECRET}` };
const DAY = 86400;
const answer = (body) => ({ ok: true, status: 200, headers: new Map(), json: async () => body, text: async () => JSON.stringify(body) });

async function ttlOf(endpoint, headers, league) {
  ttls.clear();
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => answer({ response: [], errors: [] });
  try {
    await withRequestTtlCap({ headers }, () => getWithCache(endpoint, { league }, DAY));
  } finally {
    globalThis.fetch = realFetch;
  }
  return [...ttls].find(([key]) => key.includes(endpoint.slice(1)))?.[1];
}

test("odds read under the cap expire early; season statistics and ordinary runs keep their day", async () => {
  assert.equal(await ttlOf("/odds", { ...auth, "x-cache-ttl-cap": "18000" }, 1), 18000);
  assert.equal(await ttlOf("/teams/statistics", { ...auth, "x-cache-ttl-cap": "18000" }, 2), DAY);
  assert.equal(await ttlOf("/odds", auth, 3), DAY);
});

test("a visitor cannot set the cap", async () => {
  process.env.VERCEL_ENV = "production";
  assert.equal(await ttlOf("/odds", { "x-cache-ttl-cap": "30" }, 4), DAY);
  delete process.env.VERCEL_ENV;
});

async function run(query, { headers = auth, method = "GET", warmed = [{ leagueId: 39, fixtures: 2 }] } = {}) {
  pushes.length = logged.length = 0;
  const calls = [];
  const urls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    urls.push(new URL(url));
    calls.push([new URL(url).pathname, init.headers["x-cache-ttl-cap"]]);
    return answer(String(url).includes("/api/predict") ? [{ id: 1 }, { id: 2 }] : { ok: true, warmed });
  };
  const res = { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  try {
    await cron({ method, headers, query }, res);
  } finally {
    globalThis.fetch = realFetch;
  }
  return { ...res, calls, urls };
}

test("the morning run caps both steps, wakes nobody and logs its cost", async () => {
  const { code, body, calls } = await run({ run: "morning" });
  assert.equal(code, 200);
  assert.deepEqual(calls, [["/api/warm", "18000"], ["/api/predict", "18000"]]);
  assert.equal(pushes.length, 0);
  assert.equal(body.marketRefresh.reason, "morning_run");
  assert.equal(logged[0][0], "history_sync_log");
  assert.equal(logged[0][1].source, "morning_run");
  assert.equal(logged[0][1].scanned, 2);
});

test("each run covers its own day; a day out of range is refused", async () => {
  const today = todayCalendarEuropeBucharest();
  for (const day of [0, 1, 2]) {
    const { urls } = await run({ run: "morning", day: String(day) });
    assert.deepEqual(urls.map((u) => u.searchParams.get("date")), [shiftCalendarDate(today, day), shiftCalendarDate(today, day)]);
  }
  for (const day of ["3", "-1", "x"]) assert.equal((await run({ run: "morning", day })).code, 400);
  assert.equal(shiftCalendarDate("2026-12-30", 2), "2027-01-01");
  const { crons } = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.deepEqual(crons.map((c) => c.path).filter((p) => p.includes("run=morning")).map((p) => p.split("morning")[1]), ["", "&day=1", "&day=2"]);
});

test("a busy day is predicted whole, the leagues without predictions first", async () => {
  covered = [{ league_id: 39 }];
  const warmed = [{ leagueId: 39, fixtures: 10 }, { leagueId: 40, fixtures: 12 }, { leagueId: 61, fixtures: 0 }, { leagueId: 78, fixtures: 9 }, { leagueId: 140, fixtures: 30 }];
  const { urls, body } = await run({ run: "morning" }, { warmed });
  covered = [];
  assert.deepEqual(urls.slice(1).map((u) => u.searchParams.get("leagueIds")), ["40,78", "140", "39"]);
  assert.equal(body.predict.summary.count, 6);
  assert.equal(logged[0][1].scanned, 6);
  assert.deepEqual(planBatches([{ leagueId: 1, fixtures: 0 }]), []);
});

test("the first run of a fresh day is not held back; a day that is nearly spent keeps to today", async () => {
  const { classifyApiBudget } = await import("../server-utils/apiBudgetCircuit.js");
  assert.equal(classifyApiBudget({ count: 0, limit: 100, updatedAt: null }).softStop, false);
  assert.equal(classifyApiBudget({ count: 6500, limit: 7500, updatedAt: "2026-12-29T04:00:00Z" }).softStop, true);
  const real = store.get.bind(store);
  store.get = (key) => (String(key).startsWith("footy_api_usage:") ? { count: 6500, limit: 7500, updatedAt: "2026-12-29T04:00:00Z" } : real(key));
  try {
    const ahead = await run({ run: "morning", day: "1" });
    assert.equal(ahead.body.reason, "daily_api_budget_soft_stop");
    assert.equal(ahead.calls.length, 0);
    assert.equal((await run({ run: "morning" })).calls.length, 2);
  } finally {
    store.get = real;
  }
});

test("the leagues people chose are predicted too, the most chosen first", async () => {
  const { cronLeagueIds } = await import("../server-utils/cronLeagueIds.js");
  const main = cronLeagueIds();
  profiles = [
    { favorite_leagues: [39, 144], is_blocked: false },
    { favorite_leagues: [94, 144], is_blocked: null },
    { favorite_leagues: [999], is_blocked: true },
    { favorite_leagues: null, is_blocked: false }
  ];
  const asked = async (query) => (await run(query)).urls[0].searchParams.get("leagueIds").split(",").map(Number);
  assert.deepEqual(await asked({ run: "morning" }), [...main, 144, 94]);
  assert.deepEqual(await asked({}), main, "the later runs keep to the main leagues");
  profiles = [{ favorite_leagues: Array.from({ length: 300 }, (_, i) => 1000 + i), is_blocked: false }];
  assert.equal((await asked({ run: "morning" })).length, 40);
  profiles = [];
  assert.deepEqual(await morningLeagueIds(null), main, "an unreadable list costs only the extra leagues");
});

test("no batch starts too late to finish, and one failing batch does not lose the others", async () => {
  const warmed = [1, 2, 3].map((leagueId) => ({ leagueId, fixtures: 20 }));
  let clock = 0;
  const late = await predictDay({ date: "2026-12-29", warmed, supabase: null, startedAtMs: 0, now: () => clock, predict: async () => ((clock += 100_000), { ok: true, status: 200, body: [{}] }) });
  assert.deepEqual([late.ok, late.body.length, late.leaguesLeft], [true, 2, 1]);
  let n = 0;
  const partial = await predictDay({ date: "2026-12-29", warmed, supabase: null, startedAtMs: 0, now: () => 0, predict: async () => (++n === 1 ? { ok: false, status: 502, body: { error: "x" } } : { ok: true, status: 200, body: [{}] }) });
  assert.deepEqual([partial.ok, partial.status, partial.error, partial.body.length], [false, 502, "x", 2]);
});

test("an admin can start the morning run, and only that one; nobody else can", async () => {
  process.env.VERCEL_ENV = "production";
  const as = (token) => ({ headers: { authorization: `Bearer ${token}` }, method: "POST" });
  const mine = await run({ run: "morning", day: "1" }, as("admin-token"));
  assert.equal(mine.code, 200);
  assert.equal(logged[0][1].source, "admin_run");
  assert.equal((await run({}, as("admin-token"))).code, 401);
  assert.equal((await run({ run: "morning" }, { ...as("admin-token"), method: "GET" })).code, 401);
  assert.equal((await run({ run: "morning" }, as("user-token"))).code, 403);
  assert.equal((await run({ run: "morning" }, { headers: {}, method: "POST" })).code, 401);
  delete process.env.VERCEL_ENV;
});

test("the other runs are unchanged", async () => {
  const { calls } = await run({});
  assert.deepEqual(calls, [["/api/warm", undefined], ["/api/predict", undefined]]);
  assert.equal(pushes.length, 1);
  assert.equal(logged.length, 0);
});

test("whatever the morning run read has expired before the next run can start", () => {
  const { crons } = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  const hours = crons.filter((c) => c.path.startsWith("/api/cron/warm-predict")).map((c) => {
    const [minute, hour] = c.schedule.split(" ").map(Number);
    return { morning: c.path.includes("run=morning"), at: hour + minute / 60 };
  });
  const morning = { at: Math.max(...hours.filter((h) => h.morning).map((h) => h.at)) };
  const next = Math.min(...hours.filter((h) => !h.morning).map((h) => h.at));
  assert.ok(morning.at + 1 + 5 < next, "an hour late, plus five hours of memory");
});
