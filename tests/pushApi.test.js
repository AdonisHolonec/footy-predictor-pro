import assert from "node:assert/strict";
import { test } from "node:test";

import { MAX_SUBSCRIPTIONS_PER_USER, handlePushApi, parseSubscription } from "../server-utils/push/pushApi.js";
import { sendToSubscriptions } from "../server-utils/push/pushSender.js";

/**
 * Web Push (migration 075). Subscriptions are written only by the server, for
 * the user the session proves, and only for allow-listed push services (the
 * endpoint is a URL the server will later POST to: an open host list would be
 * an SSRF primitive). Dead endpoints are deleted by the sender.
 */

const P256DH = "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM";
const AUTH = "tBHItJI5svbpez7KI4CCXg";
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/dXJsOmV4YW1wbGU";
const SUB = { endpoint: ENDPOINT, keys: { p256dh: P256DH, auth: AUTH } };

function fakeRes() {
  return {
    statusCode: 0,
    body: undefined,
    headers: {},
    setHeader(k, v) {
      this.headers[k.toLowerCase()] = v;
    },
    status(c) {
      this.statusCode = c;
      return this;
    },
    json(b) {
      this.body = b;
      return this;
    },
    end() {
      return this;
    }
  };
}

/** A tiny in-memory push_subscriptions with the PostgREST calls the API uses. */
function fakeDb(rows = []) {
  const table = rows.map((r, i) => ({ id: i + 1, created_at: new Date(Date.UTC(2026, 0, i + 1)).toISOString(), ...r }));
  let nextId = table.length + 1;
  const api = {
    table,
    from(name) {
      assert.equal(name, "push_subscriptions");
      const filters = [];
      const q = {
        select() {
          return q;
        },
        eq(col, val) {
          filters.push((r) => r[col] === val);
          return q;
        },
        neq(col, val) {
          filters.push((r) => r[col] !== val);
          return q;
        },
        in(col, vals) {
          filters.push((r) => vals.includes(r[col]));
          return q;
        },
        order() {
          return q;
        },
        then(resolve) {
          const data = table.filter((r) => filters.every((f) => f(r))).sort((a, b) => a.created_at.localeCompare(b.created_at));
          return Promise.resolve({ data, error: null }).then(resolve);
        },
        upsert(row) {
          const existing = table.find((r) => r.endpoint === row.endpoint);
          if (existing) Object.assign(existing, row);
          else table.push({ id: nextId++, created_at: new Date().toISOString(), failure_count: 0, ...row });
          return Promise.resolve({ error: null });
        },
        update(patch) {
          return {
            eq(col, val) {
              for (const r of table) if (r[col] === val) Object.assign(r, patch);
              return Promise.resolve({ error: null });
            }
          };
        },
        delete() {
          const del = [];
          const d = {
            eq(col, val) {
              del.push((r) => r[col] === val);
              return d;
            },
            in(col, vals) {
              del.push((r) => vals.includes(r[col]));
              return d;
            },
            then(resolve) {
              for (let i = table.length - 1; i >= 0; i -= 1) if (del.every((f) => f(table[i]))) table.splice(i, 1);
              return Promise.resolve({ error: null }).then(resolve);
            }
          };
          return d;
        }
      };
      return q;
    }
  };
  return api;
}

function deps(overrides = {}) {
  const db = overrides.db ?? fakeDb();
  return {
    db,
    getRequester: async () => ({ ok: true, user: { id: "user-1" } }),
    getSupabaseAdmin: () => db,
    checkUserRateLimit: async () => ({ ok: true }),
    getVapidConfig: () => ({ publicKey: "PUBKEY", privateKey: "PRIV", subject: "https://example.test" }),
    sendNotification: async () => ({ statusCode: 201 }),
    ...overrides
  };
}

const req = (method, { body, query = {}, headers = {} } = {}) => ({ method, query: { view: "push", ...query }, headers, body });

// ---- validation ----

test("parseSubscription accepts the allow-listed push services", () => {
  for (const endpoint of [
    ENDPOINT,
    "https://updates.push.services.mozilla.com/wpush/v2/gAAAAA",
    "https://wns2-db5p.notify.windows.com/w/?token=BQYAAA",
    "https://web.push.apple.com/QGuQyavXutnMs",
    "https://api.push.apple.com/3/device/abc"
  ]) {
    assert.equal(parseSubscription({ endpoint, keys: { p256dh: P256DH, auth: AUTH } }).ok, true, endpoint);
  }
});

test("parseSubscription refuses anything that could point the server elsewhere", () => {
  for (const endpoint of [
    "http://fcm.googleapis.com/fcm/send/x",
    "https://evil.example/fcm.googleapis.com",
    "https://fcm.googleapis.com.evil.example/x",
    "https://user:pw@fcm.googleapis.com/x",
    "https://fcm.googleapis.com:8443/x",
    "https://169.254.169.254/latest",
    "https://localhost/x",
    `https://fcm.googleapis.com/${"a".repeat(1100)}`,
    "not a url",
    42
  ]) {
    assert.equal(parseSubscription({ endpoint, keys: { p256dh: P256DH, auth: AUTH } }).ok, false, String(endpoint));
  }
});

test("parseSubscription refuses malformed keys", () => {
  for (const keys of [
    null,
    { p256dh: P256DH },
    { p256dh: "short", auth: AUTH },
    { p256dh: P256DH, auth: "x" },
    { p256dh: P256DH + "!", auth: AUTH },
    { p256dh: "A".repeat(300), auth: AUTH }
  ]) {
    assert.equal(parseSubscription({ endpoint: ENDPOINT, keys }).ok, false, JSON.stringify(keys));
  }
});

// ---- API ----

test("GET returns the public key only, and says when push is not configured", async () => {
  const res = fakeRes();
  await handlePushApi(req("GET"), res, deps());
  assert.deepEqual(res.body, { ok: true, configured: true, publicKey: "PUBKEY" });
  assert.ok(!JSON.stringify(res.body).includes("PRIV"));

  const off = fakeRes();
  await handlePushApi(req("GET"), off, deps({ getVapidConfig: () => null }));
  assert.deepEqual(off.body, { ok: true, configured: false, publicKey: null });
});

test("subscribing requires a session; the user comes from it, never from the body", async () => {
  const anon = fakeRes();
  await handlePushApi(req("POST", { body: { subscription: SUB } }), anon, deps({ getRequester: async () => ({ ok: false, status: 401, error: "x" }) }));
  assert.equal(anon.statusCode, 401);

  const d = deps();
  const res = fakeRes();
  await handlePushApi(req("POST", { body: { subscription: SUB, userId: "someone-else" } }), res, d);
  assert.equal(res.statusCode, 200);
  assert.equal(d.db.table.length, 1);
  assert.equal(d.db.table[0].user_id, "user-1");
  assert.equal(d.db.table[0].endpoint, ENDPOINT);
});

test("an invalid subscription is a 400 and nothing is written", async () => {
  const d = deps();
  const res = fakeRes();
  await handlePushApi(req("POST", { body: { subscription: { ...SUB, endpoint: "https://evil.example/x" } } }), res, d);
  assert.equal(res.statusCode, 400);
  assert.equal(d.db.table.length, 0);
});

test("subscribing when push is not configured is a 503, not a silent success", async () => {
  const res = fakeRes();
  await handlePushApi(req("POST", { body: { subscription: SUB } }), res, deps({ getVapidConfig: () => null }));
  assert.equal(res.statusCode, 503);
});

test("re-subscribing the same browser (same keys) under another account moves it", async () => {
  const db = fakeDb([{ user_id: "user-0", endpoint: ENDPOINT, p256dh: P256DH, auth: AUTH }]);
  await handlePushApi(req("POST", { body: { subscription: SUB } }), fakeRes(), deps({ db }));
  assert.equal(db.table.length, 1);
  assert.equal(db.table[0].user_id, "user-1");
  assert.equal(db.table[0].p256dh, P256DH);
});

test("at the per-account cap the oldest other subscription is dropped", async () => {
  const rows = Array.from({ length: MAX_SUBSCRIPTIONS_PER_USER }, (_, i) => ({
    user_id: "user-1",
    endpoint: `https://fcm.googleapis.com/fcm/send/old${i}`,
    p256dh: P256DH,
    auth: AUTH
  }));
  const db = fakeDb(rows);
  await handlePushApi(req("POST", { body: { subscription: SUB } }), fakeRes(), deps({ db }));
  const mine = db.table.filter((r) => r.user_id === "user-1");
  assert.equal(mine.length, MAX_SUBSCRIPTIONS_PER_USER);
  assert.ok(!mine.some((r) => r.endpoint.endsWith("/old0")), "the oldest went");
  assert.ok(mine.some((r) => r.endpoint === ENDPOINT));
});

test("subscribing is rate-limited per account", async () => {
  const d = deps({ checkUserRateLimit: async () => ({ ok: false, retryAfterSec: 60 }) });
  const res = fakeRes();
  await handlePushApi(req("POST", { body: { subscription: SUB } }), res, d);
  assert.equal(res.statusCode, 429);
  assert.equal(d.db.table.length, 0);
});

test("unsubscribing removes only the caller's own row", async () => {
  const db = fakeDb([
    { user_id: "user-1", endpoint: ENDPOINT, p256dh: P256DH, auth: AUTH },
    { user_id: "user-2", endpoint: "https://fcm.googleapis.com/fcm/send/theirs", p256dh: P256DH, auth: AUTH }
  ]);
  await handlePushApi(req("DELETE", { body: { endpoint: "https://fcm.googleapis.com/fcm/send/theirs" } }), fakeRes(), deps({ db }));
  assert.equal(db.table.length, 2, "someone else's endpoint is untouched");
  const res = fakeRes();
  await handlePushApi(req("DELETE", { body: { endpoint: ENDPOINT } }), res, deps({ db }));
  assert.equal(res.statusCode, 200);
  assert.deepEqual(db.table.map((r) => r.user_id), ["user-2"]);
});

test("a test notification goes to the caller's subscriptions only, and is rate-limited", async () => {
  const db = fakeDb([
    { user_id: "user-1", endpoint: ENDPOINT, p256dh: P256DH, auth: AUTH },
    { user_id: "user-2", endpoint: "https://fcm.googleapis.com/fcm/send/theirs", p256dh: P256DH, auth: AUTH }
  ]);
  const sent = [];
  const d = deps({ db, sendNotification: async (sub, payload) => sent.push({ sub, payload: JSON.parse(payload) }) });
  const res = fakeRes();
  await handlePushApi(req("POST", { query: { action: "test" } }), res, d);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.sent, 1);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].sub.endpoint, ENDPOINT);
  assert.equal(typeof sent[0].payload.title, "string");

  const limited = fakeRes();
  await handlePushApi(req("POST", { query: { action: "test" } }), limited, deps({ db, checkUserRateLimit: async () => ({ ok: false }) }));
  assert.equal(limited.statusCode, 429);
});

test("other methods are refused", async () => {
  const res = fakeRes();
  await handlePushApi(req("PUT"), res, deps());
  assert.equal(res.statusCode, 405);
});

// ---- sender ----

test("the sender deletes gone endpoints, counts other failures, records success", async () => {
  const db = fakeDb([
    { user_id: "u", endpoint: "https://fcm.googleapis.com/fcm/send/ok", p256dh: P256DH, auth: AUTH, failure_count: 2 },
    { user_id: "u", endpoint: "https://fcm.googleapis.com/fcm/send/gone", p256dh: P256DH, auth: AUTH, failure_count: 0 },
    { user_id: "u", endpoint: "https://fcm.googleapis.com/fcm/send/flaky", p256dh: P256DH, auth: AUTH, failure_count: 0 }
  ]);
  const sendNotification = async (sub) => {
    if (sub.endpoint.endsWith("/gone")) throw Object.assign(new Error("gone"), { statusCode: 410 });
    if (sub.endpoint.endsWith("/flaky")) throw Object.assign(new Error("boom"), { statusCode: 500 });
    return { statusCode: 201 };
  };
  const result = await sendToSubscriptions({
    supabase: db,
    subscriptions: db.table.slice(),
    payload: { title: "t", body: "b", url: "/" },
    vapid: { publicKey: "P", privateKey: "K", subject: "https://example.test" },
    sendNotification
  });
  assert.deepEqual(result, { sent: 1, removed: 1, failed: 1 });
  assert.ok(!db.table.some((r) => r.endpoint.endsWith("/gone")));
  const ok = db.table.find((r) => r.endpoint.endsWith("/ok"));
  assert.equal(ok.failure_count, 0);
  assert.ok(ok.last_success_at);
  assert.equal(db.table.find((r) => r.endpoint.endsWith("/flaky")).failure_count, 1);
});

// ---- security review regressions ----

test("parser-differential hosts are refused (WHATWG and url.parse must agree)", () => {
  for (const endpoint of [
    "https://evil.com;.push.apple.com/x",
    "https://169.254.169.254;.push.apple.com/latest",
    "https://127.0.0.1;.notify.windows.com/",
    "https://localhost;.push.apple.com/",
    "https://evil.com`.push.apple.com/x",
    "https://evil.com{.push.apple.com/x",
    "https://FCM.googleapis.com/fcm/send/x",
    "https://fcm.googleapis.com/a b"
  ]) {
    assert.equal(parseSubscription({ endpoint, keys: { p256dh: P256DH, auth: AUTH } }).ok, false, endpoint);
  }
});

test("keys must decode to a P-256 point (65 bytes, 0x04) and a 16-byte secret", () => {
  const bad = [
    { p256dh: "A".repeat(87), auth: AUTH },
    { p256dh: P256DH.slice(0, 86), auth: AUTH },
    { p256dh: P256DH, auth: "A".repeat(24) }
  ];
  for (const keys of bad) assert.equal(parseSubscription({ endpoint: ENDPOINT, keys }).ok, false, JSON.stringify(keys));
  assert.equal(parseSubscription({ endpoint: ENDPOINT, keys: { p256dh: P256DH, auth: AUTH } }).ok, true);
});

test("someone else's endpoint cannot be taken over with different keys", async () => {
  const OTHER_AUTH = "AAAAAAAAAAAAAAAAAAAAAA";
  const db = fakeDb([{ user_id: "victim", endpoint: ENDPOINT, p256dh: P256DH, auth: OTHER_AUTH }]);
  const res = fakeRes();
  await handlePushApi(req("POST", { body: { subscription: SUB } }), res, deps({ db }));
  assert.equal(res.statusCode, 409);
  assert.equal(db.table[0].user_id, "victim");
  assert.equal(db.table[0].auth, OTHER_AUTH);
});

test("the sender passes a request timeout and drops endpoints that keep failing", async () => {
  const db = fakeDb([{ user_id: "u", endpoint: "https://fcm.googleapis.com/fcm/send/dead", p256dh: P256DH, auth: AUTH, failure_count: 4 }]);
  let seenOptions;
  const result = await sendToSubscriptions({
    supabase: db,
    subscriptions: db.table.slice(),
    payload: { title: "t" },
    vapid: { publicKey: "P", privateKey: "K", subject: "https://example.test" },
    sendNotification: async (_s, _b, options) => {
      seenOptions = options;
      throw Object.assign(new Error("hang"), { statusCode: 500 });
    }
  });
  assert.ok(seenOptions.timeout > 0 && seenOptions.timeout <= 15000);
  assert.equal(seenOptions.urgency, "high", "a phone may hold anything less back to save power");
  assert.deepEqual(result, { sent: 0, removed: 1, failed: 1 });
  assert.equal(db.table.length, 0, "the fifth consecutive failure deletes the row");
});

test("the sender sends concurrently, not one blocking request after another", async () => {
  const subs = Array.from({ length: 6 }, (_, i) => ({ user_id: "u", endpoint: `https://fcm.googleapis.com/fcm/send/${i}`, p256dh: P256DH, auth: AUTH, failure_count: 0 }));
  const db = fakeDb(subs);
  let inFlight = 0;
  let peak = 0;
  await sendToSubscriptions({
    supabase: db,
    subscriptions: subs,
    payload: { title: "t" },
    vapid: { publicKey: "P", privateKey: "K", subject: "https://example.test" },
    sendNotification: async () => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight -= 1;
    }
  });
  assert.ok(peak > 1, `peak concurrency ${peak}`);
});
