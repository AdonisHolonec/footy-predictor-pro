import assert from "node:assert/strict";
import { test } from "node:test";

import { handleHistoryRead } from "../api/history.js";
import {
  buildMatchSuccessPayload,
  matchHit,
  readShownMatchSuccess,
  runMatchSuccessSafely
} from "../server-utils/push/pushMatchSuccess.js";

/** "We got it right": what counts, what it says, and that it is said once. */

const NOW = Date.parse("2026-12-27T17:05:00Z");
const quote = (line, over, under, probabilityPct) => ({ pick: `Under ${line}`, line, over, under, odd: under, tradable: true, probabilityLine: line, probabilityPct });

/** Coventry – Chelsea 1–3, as the database holds it. */
const dbRow = (over = {}) => ({
  fixture_id: 1557528,
  league_id: 39,
  league_name: "Premier League",
  home_team: "Coventry",
  away_team: "Chelsea",
  kickoff_at: "2026-12-27T14:00:00Z",
  match_status: "FT",
  score_home: 1,
  score_away: 3,
  validation: "win",
  card_market_validations: { recommended: "win", goals: "win", corners: "win", shots: "win" },
  corners_total: 6,
  shots_on_target_total: 8,
  first_half_goals: 1,
  hydration_payload: {
    recommended: { pick: "Peste 2.5", family: "Over/Under", period: "full_match", scope: "match", bookLine: 2.5, odd: 1.67, confidence: 65.8 },
    probs: { pO15: 85, pU15: 15, pO25: 66, pU25: 34, pU35: 60, pGG: 57, firstHalf: { pO15: 41 }, corners: { total: { o12_5: 20.8 } } },
    marketOdds: {
      btts: { odd: 1.66 },
      goals15: { over: 1.2, under: 4.3 },
      goals25: { over: 1.67, under: 2.25 },
      corners: quote(12.5, 3.79, 1.21, 79.2),
      firstHalfGoals: { pick: "Under 1.5", line: 1.5, under: 1.57, over: 2.3, tradable: true }
    }
  },
  ...over
});

function harness(rows, { fail = false, vapid = true } = {}) {
  const store = new Map();
  const sent = [];
  const tables = {
    predictions_history: rows,
    push_subscriptions: [1, 2].map((id) => ({ id, user_id: `u${id}`, endpoint: `https://push/${id}`, p256dh: "k", auth: "a" })),
    profiles: [{ user_id: "u1", is_blocked: false }, { user_id: "u2", is_blocked: true }]
  };
  const from = (table) => {
    const q = { then: (resolve) => resolve(fail ? { error: new Error("db") } : { data: tables[table], error: null }) };
    for (const m of ["select", "gte", "lte", "in", "eq", "limit", "order", "range", "update", "delete"]) q[m] = () => q;
    return q;
  };
  return {
    sent,
    store,
    deps: {
      now: NOW,
      kv: {
        get: async (k) => store.get(k) ?? null,
        set: async (k, v, o = {}) => (o.nx && store.has(k) ? null : (store.set(k, v), "OK")),
        del: async (k) => store.delete(k)
      },
      getVapidConfig: () => (vapid ? { subject: "s", publicKey: "p", privateKey: "q" } : null),
      getSupabaseAdmin: () => ({ from }),
      sendNotification: async (to, body) => void sent.push({ to: to.endpoint, ...JSON.parse(body) })
    }
  };
}

test("the message says what came out, at the odds of the recommendation alone", async () => {
  const h = harness([dbRow()]);
  const result = await runMatchSuccessSafely(h.deps);
  assert.equal(result.fixtureId, 1557528);
  assert.deepEqual(h.sent, [
    {
      to: "https://push/1",
      title: "✅ Peste 2.5 goluri, cota 1.67",
      body: "Am ales inspirat: Coventry – Chelsea 1–3\n🎯 5 predicții reușite la acest meci\n🎟️ Betbuilder din 3 selecții, câștigător",
      url: "/workspace/today?match=1557528",
      tag: "match-success",
      level: "win"
    }
  ]);
});

test("a long pick puts the odds first, where the screen still shows them", () => {
  const teams = { home: "Manchester United", away: "Wolverhampton Wanderers" };
  const recommended = { pick: "2", family: "1X2" };
  const { title } = buildMatchSuccessPayload({ fixtureId: 1, teams, score: { home: 0, away: 1 }, recommended, odd: 2.1, legs: 3, won: 20 });
  assert.equal(title, "✅ Cota 2.10: Câștigă Wolverhampton Wanderers");
});

test("a match that did not earn it says nothing", async () => {
  const withRecommended = (over) => {
    const row = dbRow();
    return { ...row, hydration_payload: { ...row.hydration_payload, recommended: { ...row.hydration_payload.recommended, ...over } } };
  };
  const cases = {
    "a ticket leg missed": dbRow({ corners_total: 14 }),
    "both a ticket leg and the first half missed": dbRow({ score_home: 0, first_half_goals: 3 }),
    "a leg still waits for its statistics": dbRow({ corners_total: null, card_market_validations: { recommended: "win" } }),
    "the pick was too likely": withRecommended({ odd: 1.28 }),
    "the recommendation is excluded from the record": dbRow({ recommended_market_valid: false })
  };
  for (const [name, row] of Object.entries(cases)) {
    const h = harness([row]);
    assert.equal((await runMatchSuccessSafely(h.deps)).fixtureId, null, name);
    assert.equal(h.sent.length + h.store.size, 0, name);
  }
});

test("one pick off the ticket may miss, and only the right ones are counted", async () => {
  const h = harness([dbRow({ first_half_goals: 3 })]);
  await runMatchSuccessSafely(h.deps);
  assert.match(h.sent[0].body, /🎯 4 predicții reușite la acest meci/);
});

test("the best match goes first, the next one waits for the gap, none is told twice", async () => {
  const better = dbRow({ fixture_id: 7 });
  better.hydration_payload = { ...better.hydration_payload, recommended: { ...better.hydration_payload.recommended, odd: 1.9 } };
  const h = harness([dbRow(), better]);
  assert.equal((await runMatchSuccessSafely(h.deps)).fixtureId, 7);
  assert.equal((await runMatchSuccessSafely(h.deps)).waiting, true);
  h.store.delete("footy_match_success:gap");
  assert.equal((await runMatchSuccessSafely(h.deps)).fixtureId, 1557528);
  h.store.delete("footy_match_success:gap");
  assert.equal((await runMatchSuccessSafely(h.deps)).fixtureId, null);
  assert.equal(h.store.has("footy_match_success:gap"), false, "nothing told, nothing to wait for");
  assert.equal(h.sent.length, 2);
});

test("the app shows it even without push, and no failure reaches the cron or the history", async () => {
  const h = harness([dbRow()], { vapid: false });
  await runMatchSuccessSafely(h.deps);
  const shown = await readShownMatchSuccess(h.deps.kv);
  assert.deepEqual([shown.fixtureId, shown.legs, shown.won], [1557528, 3, 5]);
  assert.equal((await runMatchSuccessSafely(harness([], { fail: true }).deps)).ok, false);
  assert.equal(await readShownMatchSuccess({ get: async () => { throw new Error("kv"); } }), null);
});

test("only the list Today loads carries it", async () => {
  const read = async (query) => {
    let body;
    const res = { setHeader() {}, status: () => ({ json: (b) => (body = b) }) };
    const rows = async () => ({ items: [], stats: {} });
    await handleHistoryRead({ method: "GET", query: { mine: "1", ...query } }, res, {
      assertSupabaseConfigured: () => ({ ok: true }),
      getRequester: async () => ({ ok: true, user: { id: "u1" } }),
      readPredictionsHistoryListForUser: rows,
      readPredictionsHistoryForUser: rows,
      loadEntitlement: async () => ({}),
      readShownMatchSuccess: async () => ({ fixtureId: 9 })
    });
    return body;
  };
  assert.deepEqual((await read({ view: "list" })).matchSuccess, { fixtureId: 9 });
  assert.equal("matchSuccess" in (await read({})), false);
});

test("a match without a recommendation or a ticket is not a success", () => {
  assert.equal(matchHit(null), null);
  assert.equal(matchHit({ validation: "win", recommended: { pick: "1", odd: 2 }, teams: {}, score: {} }), null);
  assert.ok(buildMatchSuccessPayload({ fixtureId: 1, teams: { home: "A", away: "B" }, score: { home: 2, away: 0 }, recommended: { pick: "1", family: "1X2" }, odd: 2, legs: 3, won: 4 }).title.includes("Câștigă A, cota 2.00"));
});

// ---- the morning after ----

const MORNING = Date.parse("2026-12-28T07:10:00Z"); // 09:10 in Bucharest
const withOdd = (fixture_id, odd, over = {}) => {
  const row = dbRow({ fixture_id, ...over });
  return { ...row, hydration_payload: { ...row.hydration_payload, recommended: { ...row.hydration_payload.recommended, odd } } };
};
/** Right, but at odds the daytime message leaves alone. */
const quietDay = () => [withOdd(1, 1.25), withOdd(2, 1.42), withOdd(3, 1.37)];

test("every morning the best of yesterday is told, at any odds, with how many more there were", async () => {
  const h = harness(quietDay());
  assert.equal((await runMatchSuccessSafely(h.deps)).fixtureId, null, "not worth a message during the day");
  const result = await runMatchSuccessSafely({ ...h.deps, now: MORNING });
  assert.deepEqual([result.morning, result.fixtureId, h.sent.length], [true, 2, 1]);
  assert.equal(h.sent[0].title, "✅ Peste 2.5 goluri, cota 1.42");
  assert.equal(
    h.sent[0].body,
    "Am ales inspirat ieri: Coventry – Chelsea 1–3\n🎟️ Betbuilder din 3 selecții, câștigător\n🔥 Încă 2 meciuri cu aceeași reușită"
  );
  assert.equal((await readShownMatchSuccess(h.deps.kv)).fixtureId, 2, "Today shows the same match");
  for (const hour of [1, 2, 3]) await runMatchSuccessSafely({ ...h.deps, now: MORNING + hour * 3_600_000 });
  assert.equal(h.sent.length, 1, "once a morning");
});

test("a lone success does not count others, and a missed bet builder leg is not one of them", async () => {
  const h = harness([withOdd(1, 1.3), withOdd(2, 1.9, { corners_total: 14 })]);
  await runMatchSuccessSafely({ ...h.deps, now: MORNING });
  assert.doesNotMatch(h.sent[0].body, /🔥/);
  assert.match(h.sent[0].title, /1\.30/);
});

test("a match already told last night gives its place to the next best, and is still counted", async () => {
  const h = harness([withOdd(9, 1.9), ...quietDay()]);
  assert.equal((await runMatchSuccessSafely(h.deps)).fixtureId, 9);
  assert.equal((await runMatchSuccessSafely({ ...h.deps, now: MORNING })).fixtureId, 2);
  assert.match(h.sent[1].body, /Încă 3 meciuri/);
});

test("it speaks only in the morning, and only about yesterday in local time", async () => {
  const run = async (rows, iso) => (await runMatchSuccessSafely({ ...harness(rows).deps, now: Date.parse(iso) })).fixtureId;
  assert.equal(await run(quietDay(), "2026-12-28T06:10:00Z"), null, "08:10");
  assert.equal(await run(quietDay(), "2026-12-28T10:10:00Z"), 2, "12:10, when the results were late");
  assert.equal(await run(quietDay(), "2026-12-28T11:10:00Z"), null, "13:10");
  assert.equal(await run([withOdd(1, 1.3, { kickoff_at: "2026-12-27T22:30:00Z" })], "2026-12-28T07:10:00Z"), null, "00:30 is already today");
  assert.equal(await run([withOdd(1, 1.3, { kickoff_at: "2026-12-26T22:30:00Z" })], "2026-12-28T10:10:00Z"), 1, "00:30 yesterday");
});
