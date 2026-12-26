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
mock.module("../server-utils/supabaseAdmin.js", {
  namedExports: {
    getSupabaseAdmin: () => ({ from: (table) => ({ insert: async (row) => (logged.push([table, row]), { error: null }) }) }),
    assertSupabaseConfigured: () => ({ ok: true })
  }
});
const pushes = [];
mock.module("../server-utils/push/pushDigest.js", { namedExports: { runPushDigestSafely: async () => (pushes.push(1), { ok: true }) } });

const { withRequestTtlCap } = await import("../server-utils/cacheTtlCap.js");
const { getWithCache } = await import("../server-utils/fetcher.js");
const { default: cron } = await import("../api/cron/warm-predict.js");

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

async function run(query) {
  pushes.length = logged.length = 0;
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push([new URL(url).pathname, init.headers["x-cache-ttl-cap"]]);
    return answer(String(url).includes("/api/predict") ? [{ id: 1 }, { id: 2 }] : { ok: true, warmed: [] });
  };
  const res = { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  try {
    await cron({ method: "GET", headers: auth, query }, res);
  } finally {
    globalThis.fetch = realFetch;
  }
  return { ...res, calls };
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
  const morning = hours.find((h) => h.morning);
  const next = Math.min(...hours.filter((h) => !h.morning).map((h) => h.at));
  assert.ok(morning.at + 1 + 5 < next, "an hour late, plus five hours of memory");
});
