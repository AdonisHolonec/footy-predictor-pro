import assert from "node:assert/strict";
import { test } from "node:test";

import { DIGEST_MAX_ITEMS, buildDigestPayload, dispatchPushDigests, runMorningDigestSafely, selectDigestPicks } from "../server-utils/push/pushDigest.js";

/**
 * The push digest (`users` = eligible subscribers considered): once per warm-predict run, each subscribed user gets AT MOST
 * one notification listing the strong upcoming picks in their leagues that no
 * earlier push already announced. The text names the matches only — never the
 * pick or a probability — so a lock-screen preview leaks nothing a tier hides.
 */

const NOW = Date.parse("2026-12-17T12:00:00Z");
const inHours = (h) => new Date(NOW + h * 3600e3).toISOString();

const row = (over = {}) => ({
  fixture_id: 1,
  league_id: 39,
  home_team: "Arsenal",
  away_team: "Chelsea",
  kickoff_at: inHours(5),
  recommended_confidence: 78,
  recommended_odd: 1.6,
  saved_at: inHours(-1),
  ...over
});

// ---- selection ----

test("only strong, priced, upcoming picks in the user's leagues are selected, strongest first", () => {
  const rows = [
    row({ fixture_id: 1, recommended_confidence: 72 }),
    row({ fixture_id: 2, recommended_confidence: 90 }),
    row({ fixture_id: 3, recommended_confidence: 69.9 }),
    row({ fixture_id: 4, recommended_odd: 1.1 }),
    row({ fixture_id: 5, kickoff_at: inHours(-1) }),
    row({ fixture_id: 6, league_id: 140 })
  ];
  const picks = selectDigestPicks({ favoriteLeagues: [39], rows, alreadySent: new Set(), now: NOW });
  assert.deepEqual(picks.map((p) => p.fixture_id), [2, 1]);
});

test("a user without favourite leagues gets picks from every league", () => {
  const rows = [row({ fixture_id: 1 }), row({ fixture_id: 2, league_id: 140 })];
  assert.equal(selectDigestPicks({ favoriteLeagues: [], rows, alreadySent: new Set(), now: NOW }).length, 2);
});

test("fixtures already announced by push are skipped; the digest is capped", () => {
  const rows = Array.from({ length: 10 }, (_, i) => row({ fixture_id: i + 1, recommended_confidence: 80 - i }));
  const picks = selectDigestPicks({ favoriteLeagues: [39], rows, alreadySent: new Set([1, 2]), now: NOW });
  assert.equal(picks.length, DIGEST_MAX_ITEMS);
  assert.equal(picks[0].fixture_id, 3);
});

test("a missing odd fails open, as the display gate does", () => {
  const picks = selectDigestPicks({ favoriteLeagues: [39], rows: [row({ recommended_odd: null })], alreadySent: new Set(), now: NOW });
  assert.equal(picks.length, 1);
});

// ---- payload ----

test("the payload names matches only — no pick, no probability", () => {
  const payload = buildDigestPayload([row(), row({ fixture_id: 2, home_team: "Inter", away_team: "Milan" })], NOW);
  assert.match(payload.title, /2/);
  assert.match(payload.body, /Arsenal – Chelsea/);
  assert.match(payload.body, /Inter – Milan/);
  assert.doesNotMatch(JSON.stringify(payload), /78|1\.6|%/);
  assert.equal(payload.url, "/");
  assert.equal(payload.tag, "daily-picks");
});

test("one pick reads in the singular, and long lists are summarised", () => {
  assert.equal(buildDigestPayload([row()], NOW).title, "⚽ Un meci cu încredere ridicată");
  const many = Array.from({ length: 5 }, (_, i) => row({ fixture_id: i, home_team: `H${i}`, away_team: `A${i}`, kickoff_at: inHours(80 - i * 20) }));
  assert.equal(buildDigestPayload(many, NOW).title, "⚽ 5 meciuri cu încredere ridicată");
  assert.equal(
    buildDigestPayload(many, NOW).body,
    "Azi 14:00, H4 – A4\nMâine 10:00, H3 – A3\nPoimâine 06:00, H2 – A2\nși încă 2",
    "each match says when it is played, soonest first"
  );
  assert.match(buildDigestPayload([row({ kickoff_at: inHours(80) })], NOW).body, /^20 decembrie 22:00, /);
  assert.match(buildDigestPayload([row({ kickoff_at: inHours(10.5) })], NOW).body, /^Mâine 00:30, /, "the day in Romania, not in UTC");
});

// ---- dispatch ----

function fakeSupabase({ subs, profiles, predictions, logs = [] }) {
  const written = [];
  const query = (data) => {
    const q = {
      select: () => q,
      eq: () => q,
      in: () => q,
      gte: () => q,
      gt: () => q,
      order: () => q,
      limit: () => q,
      range: () => q,
      then: (resolve) => Promise.resolve({ data, error: null }).then(resolve)
    };
    return q;
  };
  return {
    written,
    from(name) {
      if (name === "push_subscriptions") {
        const q = query(subs);
        q.update = () => ({ eq: async () => ({ error: null }) });
        q.delete = () => ({ eq: async () => ({ error: null }) });
        return q;
      }
      if (name === "profiles") return query(profiles);
      if (name === "predictions_history") return query(predictions);
      if (name === "notification_dispatch_log") {
        const q = query(logs);
        q.upsert = async (rows, opts) => {
          written.push({ rows, opts });
          return { error: null };
        };
        return q;
      }
      throw new Error(`unexpected table ${name}`);
    }
  };
}

const VAPID = { publicKey: "P", privateKey: "K", subject: "https://example.test" };
const sub = (user, n = 1) => ({ user_id: user, endpoint: `https://fcm.googleapis.com/fcm/send/${user}-${n}`, p256dh: "k", auth: "a", failure_count: 0 });

test("one notification per user (to every device), logged per fixture on the push channel", async () => {
  const supabase = fakeSupabase({
    subs: [sub("u1", 1), sub("u1", 2), sub("u2")],
    profiles: [
      { user_id: "u1", favorite_leagues: [39], notify_safe: true, is_blocked: false },
      { user_id: "u2", favorite_leagues: [140], notify_safe: true, is_blocked: false }
    ],
    predictions: [row({ fixture_id: 1 }), row({ fixture_id: 2, recommended_confidence: 85 })]
  });
  const sent = [];
  const result = await dispatchPushDigests({
    supabase,
    vapid: VAPID,
    now: NOW,
    sendNotification: async (s, body) => sent.push({ endpoint: s.endpoint, body: JSON.parse(body) })
  });
  assert.equal(sent.length, 2, "both of u1's devices, nothing for u2 (no picks in league 140)");
  assert.ok(sent.every((s) => s.endpoint.includes("u1-")));
  assert.deepEqual(result, { users: 2, notified: 1, devices: 2, removed: 0, failed: 0 });
  assert.equal(supabase.written.length, 1);
  const logged = supabase.written[0].rows;
  assert.deepEqual(logged.map((r) => r.fixture_id).sort(), [1, 2]);
  assert.ok(logged.every((r) => r.channel === "push" && r.notification_type === "safe" && r.status === "sent" && r.user_id === "u1"));
  assert.equal(supabase.written[0].opts.onConflict, "user_id,fixture_id,notification_type,channel");
});

test("blocked users and users who turned safe alerts off get nothing", async () => {
  const supabase = fakeSupabase({
    subs: [sub("u1"), sub("u2")],
    profiles: [
      { user_id: "u1", favorite_leagues: [], notify_safe: false, is_blocked: false },
      { user_id: "u2", favorite_leagues: [], notify_safe: true, is_blocked: true }
    ],
    predictions: [row()]
  });
  let calls = 0;
  const result = await dispatchPushDigests({ supabase, vapid: VAPID, now: NOW, sendNotification: async () => (calls += 1) });
  assert.equal(calls, 0);
  assert.equal(result.notified, 0);
});

test("when every device fails, the fixtures are logged as error and not pushed again", async () => {
  const supabase = fakeSupabase({
    subs: [sub("u1")],
    profiles: [{ user_id: "u1", favorite_leagues: [], notify_safe: true, is_blocked: false }],
    predictions: [row()]
  });
  await dispatchPushDigests({
    supabase,
    vapid: VAPID,
    now: NOW,
    sendNotification: async () => {
      throw Object.assign(new Error("x"), { statusCode: 500 });
    }
  });
  assert.equal(supabase.written[0].rows[0].status, "error");
});

test("no subscriptions means no other table is read", async () => {
  const touched = [];
  const supabase = {
    from(name) {
      touched.push(name);
      const q = { select: () => q, order: () => q, range: () => q, then: (r) => Promise.resolve({ data: [], error: null }).then(r) };
      return q;
    }
  };
  const result = await dispatchPushDigests({ supabase, vapid: VAPID, now: NOW, sendNotification: async () => {} });
  assert.deepEqual(touched, ["push_subscriptions"]);
  assert.equal(result.users, 0);
});

// ---- cron wrapper ----

import { runPushDigestSafely } from "../server-utils/push/pushDigest.js";

test("the cron wrapper skips cleanly when push is not configured", async () => {
  const out = await runPushDigestSafely({ getVapidConfig: () => null, getSupabaseAdmin: () => ({}) });
  assert.deepEqual(out, { skipped: true, reason: "push_not_configured" });
});

test("the cron wrapper never throws: a failure becomes a reported error", async () => {
  const failing = { select: () => failing, order: () => failing, range: () => Promise.resolve({ data: null, error: { message: "boom" } }) };
  const supabase = { from: () => failing };
  const out = await runPushDigestSafely({ getVapidConfig: () => VAPID, getSupabaseAdmin: () => supabase });
  assert.equal(out.ok, false);
  assert.match(out.error, /boom/);
});

// ---- scale (security review MEDIUM-1) ----

test("subscriptions are paged and id lists are chunked so URLs stay short", async () => {
  const users = Array.from({ length: 250 }, (_, i) => `u${i}`);
  const inSizes = [];
  const ranges = [];
  const supabase = {
    from(name) {
      const state = { name, from: 0, to: Infinity };
      const q = {
        select: () => q,
        eq: () => q,
        gte: () => q,
        gt: () => q,
        order: () => q,
        limit: () => q,
        in: (_c, vals) => {
          inSizes.push(vals.length);
          state.ids = vals;
          return q;
        },
        range: (from, to) => {
          ranges.push([from, to]);
          state.from = from;
          state.to = to;
          return q;
        },
        upsert: async () => ({ error: null }),
        update: () => ({ eq: async () => ({ error: null }) }),
        delete: () => ({ eq: async () => ({ error: null }) }),
        then(resolve) {
          let data = [];
          if (name === "push_subscriptions") data = users.map((u) => sub(u)).slice(state.from, state.to + 1);
          if (name === "profiles") data = state.ids.map((id) => ({ user_id: id, favorite_leagues: [], notify_safe: true, is_blocked: false }));
          if (name === "predictions_history") data = [row()];
          return Promise.resolve({ data, error: null }).then(resolve);
        }
      };
      return q;
    }
  };
  const result = await dispatchPushDigests({ supabase, vapid: VAPID, now: NOW, sendNotification: async () => {}, subscriptionPageSize: 100 });
  assert.equal(result.users, 250, "nobody past the first page is dropped");
  assert.ok(ranges.length >= 3);
  assert.ok(inSizes.every((n) => n <= 100), `in() sizes ${inSizes}`);
});

test("the digest stops starting new users once its deadline passes", async () => {
  const supabase = fakeSupabase({
    subs: [sub("u1"), sub("u2")],
    profiles: [
      { user_id: "u1", favorite_leagues: [], notify_safe: true, is_blocked: false },
      { user_id: "u2", favorite_leagues: [], notify_safe: true, is_blocked: false }
    ],
    predictions: [row()]
  });
  let sends = 0;
  const result = await dispatchPushDigests({
    supabase,
    vapid: VAPID,
    now: NOW,
    deadlineAt: Date.now() - 1,
    sendNotification: async () => (sends += 1)
  });
  assert.equal(sends, 0);
  assert.equal(result.truncated, true);
});

// ---- the morning ----

test("the morning digest carries today's matches only, once, from 10:00", async () => {
  const TEN = Date.parse("2026-12-28T08:10:00Z"); // 10:10 in Bucharest
  const at = (fixture_id, kickoff_at) => row({ fixture_id, kickoff_at });
  const predictions = [at(1, "2026-12-28T11:30:00Z"), at(2, "2026-12-28T20:00:00Z"), at(3, "2026-12-29T14:00:00Z")];
  const store = new Map();
  const sent = [];
  const supabase = fakeSupabase({
    subs: [sub("u1")],
    profiles: [{ user_id: "u1", favorite_leagues: [], notify_safe: true, is_blocked: false }],
    predictions
  });
  const run = (now) =>
    runMorningDigestSafely({
      now,
      kv: { set: async (k, v, o) => (o.nx && store.has(k) ? null : (store.set(k, v), "OK")), del: async (k) => store.delete(k) },
      getVapidConfig: () => VAPID,
      getSupabaseAdmin: () => supabase,
      sendNotification: async (_to, body) => void sent.push(JSON.parse(body))
    });
  const hour = 3_600_000;
  assert.equal((await run(TEN - hour)).skipped, true, "09:10");
  assert.equal((await run(TEN + 3 * hour)).skipped, true, "13:10");
  assert.equal((await run(TEN)).notified, 1);
  assert.equal(sent[0].title, "⚽ 2 meciuri cu încredere ridicată");
  assert.doesNotMatch(sent[0].body, /Mâine/);
  assert.deepEqual(supabase.written[0].rows.map((r) => r.fixture_id).sort(), [1, 2], "logged, so the later digests leave them out");
  assert.equal((await run(TEN + hour)).skipped, true, "once a day");
  assert.equal(sent.length, 1);
});

test("a morning with nothing to say yet is looked at again the next hour", async () => {
  const store = new Map();
  const kv = { set: async (k, v, o) => (o.nx && store.has(k) ? null : (store.set(k, v), "OK")), del: async (k) => store.delete(k) };
  const supabase = fakeSupabase({ subs: [sub("u1")], profiles: [{ user_id: "u1", favorite_leagues: [] }], predictions: [] });
  await runMorningDigestSafely({ now: Date.parse("2026-12-28T08:10:00Z"), kv, getVapidConfig: () => VAPID, getSupabaseAdmin: () => supabase });
  assert.equal(store.size, 0);
  assert.equal((await runMorningDigestSafely({ now: Date.parse("2026-12-28T08:10:00Z"), kv: { set: async () => { throw new Error("kv"); } } })).ok, false);
});
