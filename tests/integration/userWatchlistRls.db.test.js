import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { before, beforeEach, test } from "node:test";

/**
 * user_watchlist — DATABASE integration suite for migration 072.
 *
 * The browser writes this table directly with the user's JWT (no API route: the
 * Hobby plan is at its 12-function ceiling), so RLS IS the access control. This
 * suite proves, against real Postgres, that a user can only see, add and remove
 * their own rows, that the per-user cap holds, and that ids are validated.
 *
 *   node scripts/run-gsb-integration.mjs tests/integration/userWatchlistRls.db.test.js
 */

const CONTAINER = process.env.GSB_TEST_CONTAINER || "fp-gsb-test";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const USER_C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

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

/** Transaction so `set local` is scoped; without it RLS denials would pass as superuser. */
const tx = (body) => `begin;
${body}
commit;`;

/** Run as an authenticated end user, so RLS actually applies. */
function asUser(userId, sqlText, opts) {
  return psql(
    tx(
      `set local role authenticated;
       set local "request.jwt.claims" = '{"sub":"${userId}","role":"authenticated"}';
       ${sqlText}`
    ),
    opts
  );
}

function asAnon(sqlText, opts) {
  return psql(tx(`set local role anon; ${sqlText}`), opts);
}

const add = (userId, fixtureId) =>
  `insert into public.user_watchlist (user_id, fixture_id) values ('${userId}', ${fixtureId});`;

before(() => {
  // Same ownership as the other .db suites: reset the throwaway schema, install the
  // Supabase auth compatibility layer, then apply the WHOLE migration chain in order.
  psql("drop schema if exists public cascade; create schema public;");
  psql(fs.readFileSync("tests/integration/bootstrap.auth.sql", "utf8"));
  const migrations = fs
    .readdirSync("supabase/migrations")
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of migrations) {
    psql(fs.readFileSync(`supabase/migrations/${file}`, "utf8"));
  }
  psql(`insert into auth.users (id, email) values
          ('${USER_A}', 'a@example.test'),
          ('${USER_B}', 'b@example.test')
        on conflict (id) do nothing;`);
});

beforeEach(() => {
  psql(`truncate public.user_watchlist;`);
});

test("a user adds, reads and removes their own watchlist rows", () => {
  asUser(USER_A, add(USER_A, 1001) + add(USER_A, 1002));
  assert.equal(asUser(USER_A, `select count(*) from public.user_watchlist;`), "2");
  asUser(USER_A, `delete from public.user_watchlist where fixture_id = 1001;`);
  assert.equal(asUser(USER_A, `select string_agg(fixture_id::text, ',') from public.user_watchlist;`), "1002");
});

test("a user can neither see nor remove another user's rows", () => {
  asUser(USER_B, add(USER_B, 2001));
  assert.equal(asUser(USER_A, `select count(*) from public.user_watchlist;`), "0");
  asUser(USER_A, `delete from public.user_watchlist where fixture_id = 2001;`);
  assert.equal(asUser(USER_B, `select count(*) from public.user_watchlist;`), "1", "B's row survives A's delete");
});

test("a user cannot add a row on behalf of someone else (RLS, not some other error)", () => {
  const out = asUser(USER_A, add(USER_B, 3001), { expectFailure: true });
  assert.match(out, /row-level security/);
});

test("grants: authenticated has select/insert/delete only; anon has nothing", () => {
  const priv = (role, p) => psql(`select has_table_privilege('${role}', 'public.user_watchlist', '${p}');`);
  assert.equal(priv("authenticated", "SELECT"), "t");
  assert.equal(priv("authenticated", "INSERT"), "t");
  assert.equal(priv("authenticated", "DELETE"), "t");
  assert.equal(priv("authenticated", "UPDATE"), "f");
  assert.equal(priv("authenticated", "TRUNCATE"), "f");
  for (const p of ["SELECT", "INSERT", "UPDATE", "DELETE"]) assert.equal(priv("anon", p), "f");
});

test("rows cannot be updated: add and remove only", () => {
  asUser(USER_A, add(USER_A, 4001));
  asUser(USER_A, `update public.user_watchlist set fixture_id = 4002 where fixture_id = 4001;`, { expectFailure: true });
});

test("anonymous callers have no access", () => {
  asAnon(`select count(*) from public.user_watchlist;`, { expectFailure: true });
  asAnon(add(USER_A, 5001), { expectFailure: true });
});

test("a repeated add is idempotent with ON CONFLICT DO NOTHING", () => {
  asUser(USER_A, add(USER_A, 6001));
  asUser(
    USER_A,
    `insert into public.user_watchlist (user_id, fixture_id) values ('${USER_A}', 6001)
     on conflict (user_id, fixture_id) do nothing;`
  );
  assert.equal(asUser(USER_A, `select count(*) from public.user_watchlist;`), "1");
});

test("fixture ids must be positive", () => {
  asUser(USER_A, add(USER_A, 0), { expectFailure: true });
  asUser(USER_A, add(USER_A, -7), { expectFailure: true });
});

test("the per-user cap (200) holds; other users are unaffected", () => {
  asUser(
    USER_A,
    `insert into public.user_watchlist (user_id, fixture_id) select '${USER_A}', g from generate_series(1, 200) g;`
  );
  asUser(USER_A, add(USER_A, 999999), { expectFailure: true });
  asUser(USER_B, add(USER_B, 999999));
  assert.equal(asUser(USER_A, `select count(*) from public.user_watchlist;`), "200");
});

test("at the cap, re-adding an id already saved is a no-op, not an error (the app's upsert)", () => {
  asUser(
    USER_A,
    `insert into public.user_watchlist (user_id, fixture_id) select '${USER_A}', g from generate_series(1, 200) g;`
  );
  asUser(
    USER_A,
    `insert into public.user_watchlist (user_id, fixture_id) values ('${USER_A}', 5), ('${USER_A}', 150)
     on conflict (user_id, fixture_id) do nothing;`
  );
  assert.equal(asUser(USER_A, `select count(*) from public.user_watchlist;`), "200");
});

test("a multi-row upload that crosses the cap is refused as a whole", () => {
  asUser(
    USER_A,
    `insert into public.user_watchlist (user_id, fixture_id) select '${USER_A}', g from generate_series(1, 199) g;`
  );
  asUser(
    USER_A,
    `insert into public.user_watchlist (user_id, fixture_id) values ('${USER_A}', 500), ('${USER_A}', 501)
     on conflict (user_id, fixture_id) do nothing;`,
    { expectFailure: true }
  );
  assert.equal(asUser(USER_A, `select count(*) from public.user_watchlist;`), "199");
});

test("removing the auth user removes their watchlist (cascade)", () => {
  psql(`insert into auth.users (id, email) values ('${USER_C}', 'c@example.test');`);
  psql(add(USER_C, 7001));
  psql(`delete from auth.users where id = '${USER_C}';`);
  assert.equal(psql(`select count(*) from public.user_watchlist where fixture_id = 7001;`), "0");
});
