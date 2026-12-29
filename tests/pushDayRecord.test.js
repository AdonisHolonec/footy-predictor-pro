import assert from "node:assert/strict";
import { test } from "node:test";

import { DAY_RECORD_MIN_RATE, dayRecord, runDayRecordSafely } from "../server-utils/push/pushDayRecord.js";

/** The morning after a day with over 82% won predictions: what counts, when it leaves, once. */

const TEN = Date.parse("2026-12-28T08:00:00Z"); // 10:00 in Bucharest, winter
const KICKOFF = "2026-12-27T18:00:00Z";

/** `count` finished matches, four predictions each, `losses` of them lost in total. */
const day = (count, losses, over = {}) =>
  Array.from({ length: count }, (_, i) => {
    const out = (slot) => (i * 4 + slot < losses ? "loss" : "win");
    return {
      kickoff_at: KICKOFF,
      match_status: "FT",
      score_home: 1,
      score_away: 1,
      validation: out(0),
      recommended_pick: "1X",
      recommended_odd: 1.4,
      card_markets: { recommended: { pick: "1X" }, goals: { pick: "over 1.5" }, corners: { pick: "over 7.5" }, shots: { pick: "over 6.5" } },
      card_market_validations: { recommended: out(0), goals: out(1), corners: out(2), shots: out(3) },
      ...over
    };
  });

function harness(rows, { fail = false } = {}) {
  const store = new Map();
  const sent = [];
  const tables = {
    predictions_history: rows,
    push_subscriptions: [1, 2].map((id) => ({ id, user_id: `u${id}`, endpoint: `https://push/${id}`, p256dh: "k", auth: "a" })),
    profiles: [{ user_id: "u1", is_blocked: false }, { user_id: "u2", is_blocked: true }]
  };
  const from = (table) => {
    const q = { then: (resolve) => resolve({ data: tables[table], error: null }) };
    for (const m of ["select", "gte", "lte", "in", "eq", "limit", "order", "range", "update", "delete"]) q[m] = () => q;
    return q;
  };
  return {
    sent,
    store,
    deps: {
      now: TEN,
      kv: { set: async (k, v, o) => (o.nx && store.has(k) ? null : (store.set(k, v), "OK")), del: async (k) => store.delete(k) },
      getVapidConfig: () => ({ subject: "s", publicKey: "p", privateKey: "q" }),
      getSupabaseAdmin: () => ({ from }),
      sendNotification: async (to, body) => {
        if (fail) throw Object.assign(new Error("down"), { statusCode: 500 });
        sent.push({ to: to.endpoint, ...JSON.parse(body) });
      }
    }
  };
}

test("a day above the bar is told at 10:00, once, with its share and what was won", async () => {
  const h = harness(day(10, 5)); // 35 of 40
  assert.equal((await runDayRecordSafely(h.deps)).told, true);
  assert.equal((await runDayRecordSafely({ ...h.deps, now: TEN + 3_600_000 })).told, false);
  assert.deepEqual(h.sent, [
    {
      to: "https://push/1",
      title: "🔥 87.5% reușită ieri",
      body: "✅ 35 de predicții câștigate în toate ligile\nAm ales inspirat duminică, 27 decembrie. Vezi-le în Statistici.",
      url: "/workspace/performance",
      tag: "day-record",
      level: "top"
    }
  ]);
});

test("exactly at the bar, below it, or on too few predictions nothing is said", async () => {
  assert.equal(dayRecord(day(25, 18), "2026-12-27").winRate, DAY_RECORD_MIN_RATE);
  for (const rows of [day(25, 18), day(10, 12), day(4, 0), []]) {
    const h = harness(rows);
    assert.equal((await runDayRecordSafely(h.deps)).told, false);
    assert.equal(h.sent.length + h.store.size, 0);
  }
});

test("it leaves between 10:00 and 13:00 Bucharest time, in winter and in summer", async () => {
  const at = async (iso) => (await runDayRecordSafely({ ...harness([]).deps, now: Date.parse(iso) })).skipped === true;
  assert.equal(await at("2026-12-28T07:00:00Z"), true, "09:00");
  assert.equal(await at("2026-12-28T08:00:00Z"), false, "10:00");
  assert.equal(await at("2026-12-28T11:00:00Z"), true, "13:00");
  assert.equal(await at("2027-07-10T07:00:00Z"), false, "10:00 in summer");
});

test("it waits for the evening's results, and counts only yesterday, in local time", async () => {
  const open = harness([...day(10, 0), ...day(3, 0, { match_status: "2H" })]);
  assert.equal((await runDayRecordSafely(open.deps)).waiting, true);
  assert.equal(open.sent.length, 0);

  const other = [...day(5, 20, { kickoff_at: "2026-12-26T21:30:00Z" }), ...day(5, 20, { kickoff_at: "2026-12-27T22:30:00Z" })];
  assert.equal(dayRecord([...day(10, 0), ...other], "2026-12-27").settled, 40);
});

test("when no phone could be reached it is left for the next hour, and nothing throws", async () => {
  const h = harness(day(10, 0), { fail: true });
  assert.equal((await runDayRecordSafely(h.deps)).told, false);
  assert.equal(h.store.size, 0);
  assert.equal((await runDayRecordSafely({ ...h.deps, getSupabaseAdmin: () => { throw new Error("db"); } })).ok, false);
});
