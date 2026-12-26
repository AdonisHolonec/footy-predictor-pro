import assert from "node:assert/strict";
import { mock, test } from "node:test";

import { MAX_MATCHES, buildAlertEmail, pickWords, selectAlerts } from "../server-utils/alertEmail.js";

const NOW = Date.parse("2026-12-26T10:00:00Z");
const row = (over = {}) => ({
  fixture_id: 1, league_id: 135, league_name: "Serie A", home_team: "Genoa", away_team: "Udinese",
  kickoff_at: "2026-12-26T17:30:00Z", recommended_pick: "Peste 1.5", recommended_family: "Over/Under",
  recommended_period: "full_match", recommended_book_line: 1.5, recommended_confidence: 78.018, recommended_odd: 1.42,
  prob_1: 40.2, prob_x: 29.9, prob_2: 29.9, bookmakers_used: 5, ...over
});
const profile = { favorite_leagues: [135], notify_safe: true, notify_value: true };
const select = (rows, over = {}) => selectAlerts({ profile, rows, sent: new Set(), now: NOW, ...over });
const typesOf = (rows, over) => select(rows, over).map((i) => i.types);

test("a value alert follows the app's price rule, never the stored valueBet flag", () => {
  assert.deepEqual(typesOf([row()]), [["value", "safe"]]);
  assert.deepEqual(typesOf([row({ recommended_odd: 1.27, raw_payload: { valueBet: { detected: true } } })]), [["safe"]]);
  for (const family of ["Corners", "Shots", "Double Chance"]) assert.deepEqual(typesOf([row({ recommended_family: family })]), [["safe"]]);
  assert.deepEqual(typesOf([row({ bookmakers_used: 1 })]), [["safe"]]);
  assert.deepEqual(typesOf([row({ recommended_confidence: 60, recommended_odd: 1.8 })]), [["value"]]);
});

test("only upcoming matches, from the person's leagues, above the odds floor", () => {
  assert.equal(select([row({ kickoff_at: "2026-12-26T10:00:00Z" })]).length, 0);
  assert.equal(select([row({ league_id: 39 })]).length, 0);
  assert.equal(select([row({ recommended_odd: 1.2, recommended_confidence: 95 })]).length, 0);
});

test("each switch and each earlier email is respected on its own", () => {
  assert.deepEqual(typesOf([row()], { profile: { ...profile, notify_value: false } }), [["safe"]]);
  assert.deepEqual(typesOf([row()], { sent: new Set(["1:safe"]) }), [["value"]]);
  assert.equal(select([row()], { sent: new Set(["1:safe", "1:value"]) }).length, 0);
});

test("good prices come first, then confidence, and the list is capped", () => {
  const rows = Array.from({ length: 9 }, (_, i) => row({ fixture_id: i + 1, recommended_family: "Corners", recommended_confidence: 75 + i }));
  const picked = select([...rows, row({ fixture_id: 50 })]);
  assert.equal(picked.length, MAX_MATCHES);
  assert.deepEqual(picked.slice(0, 3).map((i) => i.row.fixture_id), [50, 9, 8]);
});

test("the email is Romanian, in Romanian time, with our minimum beside the odds", () => {
  const { subject, html, text } = buildAlertEmail(select([row()]));
  assert.equal(subject, "Preț bun: Genoa – Udinese");
  for (const part of [html, text]) {
    assert.match(part, /sâmbătă, 26 decembrie/);
    assert.match(part, /19:30/);
    assert.match(part, /Peste 1\.5 goluri/);
    assert.match(part, /Încredere 78%, cota 1\.42, merită de la 1\.29/);
    assert.match(part, /workspace\/notifications/);
    assert.match(part, /18\+/);
    assert.doesNotMatch(part, /Confidence|Value Bets|Safe Picks|undefined|NaN/);
  }
});

test("the subject says how many matches are inside", () => {
  const corners = (fixture_id) => row({ fixture_id, recommended_family: "Corners" });
  assert.equal(buildAlertEmail(select([row(), corners(2), corners(3)])).subject, "Preț bun: Genoa – Udinese și încă 2 meciuri");
  assert.equal(buildAlertEmail(select([corners(2), corners(3)])).subject, "2 meciuri cu încredere ridicată");
});

test("a market under test gets no price claim, and the email says why", () => {
  const { subject, html } = buildAlertEmail(select([row({ recommended_family: "Corners", recommended_pick: "Under 11.5", recommended_book_line: 11.5 })]));
  assert.equal(subject, "Încredere ridicată: Genoa – Udinese");
  assert.match(html, /Sub 11\.5 cornere/);
  assert.match(html, /încă testăm/);
  assert.doesNotMatch(html, /merită de la|Preț bun/);
});

test("names from the feed cannot inject markup or header lines", () => {
  const { subject, html } = buildAlertEmail(select([row({ home_team: "<img src=x>\r\nBcc: a@b.c" })]));
  assert.doesNotMatch(html, /<img/);
  assert.doesNotMatch(subject, /[\r\n]/);
});

test("the bar disappears when a chance is missing", () => {
  const { html } = buildAlertEmail(select([row({ prob_x: null })]));
  assert.doesNotMatch(html, /Bara arată/);
});

test("picks read as sentences; an unknown one stays as stored", () => {
  const words = (recommended_pick, recommended_family, over = {}) =>
    pickWords(row({ recommended_pick, recommended_family, recommended_book_line: null, ...over }));
  assert.equal(words("1", "1X2"), "Câștigă Genoa");
  assert.equal(words("12", "Double Chance"), "Nu se termină egal");
  assert.equal(words("X2", "Double Chance"), "Udinese nu pierde");
  assert.equal(words("SOT Under 9.5", "Shots on Target"), "Sub 9.5 șuturi pe poartă");
  assert.equal(words("Shots Under 27.5", "Shots"), "Sub 27.5 șuturi în total");
  assert.equal(words("Over 0.5", "Over/Under", { recommended_period: "first_half" }), "Peste 0.5 goluri în prima repriză");
  assert.equal(words("2-1", "Correct Score"), "2-1");
});

/** The endpoint, against an in-memory database and a recorded mail provider. */
async function dispatch({ account = {}, mailOk = true, logs = [], profiles } = {}) {
  const queries = [];
  const written = [];
  const mails = [];
  const tables = {
    profiles: profiles ?? [{ user_id: "u1", ...profile }],
    predictions_history: [{ ...row({ kickoff_at: new Date(Date.now() + 5 * 3600e3).toISOString() }), books: 5 }],
    notification_dispatch_log: logs
  };
  const from = (table) => {
    const query = { table, calls: [] };
    queries.push(query);
    const chain = new Proxy({}, {
      get(_, name) {
        if (name === "then") return (resolve) => resolve({ data: tables[table], error: null });
        return (...args) => {
          query.calls.push([name, ...args]);
          if (name === "upsert") written.push(...args[0]);
          return chain;
        };
      }
    });
    return chain;
  };
  const supabase = { from, auth: { admin: { getUserById: async () => ({ data: { user: { email: "test@example.com" } }, error: null }) } } };
  const mocks = [
    mock.module("../server-utils/supabaseAdmin.js", { namedExports: { getSupabaseAdmin: () => supabase, assertSupabaseConfigured: () => ({ ok: true }) } }),
    mock.module("../server-utils/cronRequestAuth.js", { namedExports: { isAuthorizedCronOrInternalRequest: () => true } }),
    mock.module("../server-utils/entitlement.js", { namedExports: { loadEntitlement: async () => ({ profile: { role: "user" }, tierInfo: { freeExpired: false }, ...account }) } })
  ];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    mails.push(JSON.parse(init.body));
    return { ok: mailOk, status: mailOk ? 200 : 500, text: async () => "down" };
  };
  process.env.RESEND_API_KEY = "test";
  process.env.NOTIFY_FROM_EMAIL = "alerte@example.com";
  let body;
  try {
    const { default: handler } = await import(`../api/notifications/dispatch.js?case=${Math.random()}`);
    const res = { status() { return this; }, json(value) { body = value; return this; } };
    await handler({ method: "POST", query: {} }, res);
  } finally {
    globalThis.fetch = realFetch;
    mocks.forEach((m) => m.restore());
  }
  return { body, mails, written, queries };
}

test("one email per person, logged once per reason", async () => {
  const { body, mails, written } = await dispatch();
  assert.equal(body.ok, true, JSON.stringify(body));
  assert.equal(mails.length, 1);
  assert.equal(mails[0].reply_to, "holonec@yahoo.ro");
  assert.deepEqual(written.map((w) => [w.notification_type, w.channel, w.status]), [["value", "email", "sent"], ["safe", "email", "sent"]]);
});

test("a failed send is logged as an error and only a sent one counts as announced", async () => {
  const { body, written, queries } = await dispatch({ mailOk: false });
  assert.equal(body.notificationsSent, 0);
  assert.ok(written.every((w) => w.status === "error"));
  const log = queries.find((q) => q.table === "notification_dispatch_log");
  assert.ok(log.calls.some((c) => c[0] === "eq" && c[1] === "status" && c[2] === "sent"));
});

test("nothing goes out twice, without consent, or after the free days", async () => {
  const seen = ["safe", "value"].map((notification_type) => ({ user_id: "u1", fixture_id: 1, notification_type }));
  assert.equal((await dispatch({ logs: seen })).mails.length, 0);
  assert.equal((await dispatch({ account: { tierInfo: { freeExpired: true } } })).mails.length, 0);
  const { queries } = await dispatch({ profiles: [] });
  assert.ok(queries[0].calls.some((c) => c[0] === "not" && c[1] === "notify_email_consent_at"));
  assert.equal(queries.length, 1);
});

test("raw_payload is never read in bulk", async () => {
  const { queries } = await dispatch();
  for (const q of queries.filter((x) => x.table === "predictions_history" && JSON.stringify(x.calls).includes("raw_payload"))) {
    assert.ok(q.calls.some((c) => c[0] === "in" && c[1] === "fixture_id"));
  }
});
