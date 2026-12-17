import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { before, beforeEach, test } from "node:test";

/**
 * push_subscriptions — DATABASE integration suite for migration 075.
 *
 * Written only by the server (service role) through /api/alerts?view=push.
 * Proves the browser roles have no access, the shape checks hold even if the
 * API's validation were bypassed, a deleted account takes its subscriptions
 * with it, and notification_dispatch_log now accepts the push channel.
 *
 *   node scripts/run-gsb-integration.mjs tests/integration/pushSubscriptions.db.test.js
 */

const CONTAINER = process.env.GSB_TEST_CONTAINER || "fp-gsb-test";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function psql(sqlText, { expectFailure = false } = {}) {
  const res = spawnSync(
    "docker",
    ["exec", "-i", CONTAINER, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-t", "-A", "-f", "-"],
    { input: sqlText, encoding: "utf8" }
  );
  const out = `${res.stdout || ""}${res.stderr || ""}`;
  if (expectFailure) {
    assert.notEqual(res.status, 0, `expected SQL to fail but it succeeded:\n${sqlText}\n${out}`);
    return out;
  }
  assert.equal(res.status, 0, `SQL failed:\n${sqlText}\n${out}`);
  return (res.stdout || "")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !/^(BEGIN|COMMIT|ROLLBACK|SET|INSERT \d|UPDATE \d|DELETE \d|TRUNCATE TABLE)/.test(line))
    .join("\n");
}

const tx = (body) => `begin;\n${body}\ncommit;`;
function asRole(role, sqlText, opts) {
  const claims = role === "authenticated" ? `set local "request.jwt.claims" = '{"sub":"${USER_A}","role":"authenticated"}';` : "";
  return psql(tx(`set local role ${role}; ${claims} ${sqlText}`), opts);
}

const ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc123";
const sub = (user, endpoint = ENDPOINT, p256dh = "BPk1", auth = "au1") =>
  `insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ('${user}', '${endpoint}', '${p256dh}', '${auth}');`;

before(() => {
  psql("drop schema if exists public cascade; create schema public;");
  psql(fs.readFileSync("tests/integration/bootstrap.auth.sql", "utf8"));
  for (const file of fs.readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql")).sort()) {
    psql(fs.readFileSync(`supabase/migrations/${file}`, "utf8"));
  }
});

beforeEach(() => {
  psql(`truncate public.push_subscriptions;
        insert into auth.users (id, email) values ('${USER_A}', 'a@example.test'), ('${USER_B}', 'b@example.test')
        on conflict (id) do nothing;`);
});

test("the service role stores a subscription; defaults fill the bookkeeping", () => {
  asRole("service_role", sub(USER_A));
  assert.equal(
    psql(`select user_id || '|' || failure_count || '|' || (created_at is not null) from public.push_subscriptions;`),
    `${USER_A}|0|true`
  );
});

test("browser roles have no privilege at all on the table", () => {
  for (const role of ["anon", "authenticated"]) {
    for (const priv of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
      assert.equal(psql(`select has_table_privilege('${role}', 'public.push_subscriptions', '${priv}');`), "f", `${role} ${priv}`);
    }
  }
  asRole("authenticated", sub(USER_A), { expectFailure: true });
});

test("an endpoint belongs to one row; re-subscribing the same browser moves it (upsert)", () => {
  asRole("service_role", sub(USER_A));
  asRole("service_role", sub(USER_A), { expectFailure: true });
  asRole(
    "service_role",
    `insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ('${USER_B}', '${ENDPOINT}', 'BPk2', 'au2')
     on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;`
  );
  assert.equal(psql(`select user_id || ':' || p256dh from public.push_subscriptions;`), `${USER_B}:BPk2`);
});

test("shape checks hold even when the API validation is bypassed", () => {
  for (const bad of [
    sub(USER_A, "http://fcm.googleapis.com/x"),
    sub(USER_A, `https://${"a".repeat(1100)}`),
    sub(USER_A, ENDPOINT, ""),
    sub(USER_A, ENDPOINT, "x".repeat(201)),
    sub(USER_A, ENDPOINT, "BPk1", ""),
    sub(USER_A, ENDPOINT, "BPk1", "y".repeat(65))
  ]) {
    asRole("service_role", bad, { expectFailure: true });
  }
});

test("deleting an account deletes its subscriptions only", () => {
  asRole("service_role", sub(USER_A) + sub(USER_B, "https://fcm.googleapis.com/fcm/send/other"));
  psql(`delete from auth.users where id = '${USER_A}';`);
  assert.equal(psql(`select string_agg(user_id::text, ',') from public.push_subscriptions;`), USER_B);
  psql(`insert into auth.users (id, email) values ('${USER_A}', 'a@example.test') on conflict (id) do nothing;`);
});

test("the dispatch log accepts the push channel and still refuses unknown ones", () => {
  psql(`insert into public.profiles (user_id) values ('${USER_A}') on conflict (user_id) do nothing;`);
  psql(`insert into public.notification_dispatch_log (user_id, fixture_id, notification_type, channel)
        values ('${USER_A}', 1, 'safe', 'push'), ('${USER_A}', 1, 'safe', 'email');`);
  psql(
    `insert into public.notification_dispatch_log (user_id, fixture_id, notification_type, channel) values ('${USER_A}', 2, 'safe', 'sms');`,
    { expectFailure: true }
  );
  assert.equal(psql(`select count(*) from public.notification_dispatch_log where fixture_id = 1;`), "2", "same fixture, two channels");
  psql(`delete from public.notification_dispatch_log;`);
});
