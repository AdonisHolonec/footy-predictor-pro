import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { before, beforeEach, test } from "node:test";

/**
 * product_events — DATABASE integration suite for migration 073.
 *
 * Written only by the server (service role) through /api/alerts?view=events.
 * This suite proves that nothing reaches the table from the browser roles, that
 * the shape constraints hold even if the API's sanitiser were bypassed, that a
 * deleted account takes its events with it, and that the retention sweep is
 * bounded and never touches recent rows.
 *
 *   node scripts/run-gsb-integration.mjs tests/integration/productEventsSchema.db.test.js
 */

const CONTAINER = process.env.GSB_TEST_CONTAINER || "fp-gsb-test";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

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

const tx = (body) => `begin;
${body}
commit;`;

function asRole(role, sqlText, opts) {
  const claims = role === "authenticated" ? `set local "request.jwt.claims" = '{"sub":"${USER_A}","role":"authenticated"}';` : "";
  return psql(tx(`set local role ${role}; ${claims} ${sqlText}`), opts);
}

const insert = (values) =>
  `insert into public.product_events (event, user_id, visitor_key, props) values ${values};`;

before(() => {
  psql("drop schema if exists public cascade; create schema public;");
  psql(fs.readFileSync("tests/integration/bootstrap.auth.sql", "utf8"));
  const migrations = fs
    .readdirSync("supabase/migrations")
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of migrations) {
    psql(fs.readFileSync(`supabase/migrations/${file}`, "utf8"));
  }
});

beforeEach(() => {
  psql(`truncate public.product_events;
        insert into auth.users (id, email) values ('${USER_A}', 'a@example.test') on conflict (id) do nothing;`);
});

test("the service role writes an event; defaults fill id and created_at", () => {
  asRole("service_role", insert(`('match_open', '${USER_A}', 'u:${USER_A}', '{"fixtureId": 9}')`));
  assert.equal(psql(`select event || ':' || (props->>'fixtureId') from public.product_events;`), "match_open:9");
  assert.equal(psql(`select count(*) from public.product_events where created_at > now() - interval '1 minute';`), "1");
});

test("browser roles have no privilege at all on the table", () => {
  for (const role of ["anon", "authenticated"]) {
    for (const p of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
      assert.equal(
        psql(`select has_table_privilege('${role}', 'public.product_events', '${p}');`),
        "f",
        `${role} ${p}`
      );
    }
  }
  asRole("anon", insert(`('pricing_view', null, 'a:0123456789abcdef0123456789abcdef', '{}')`), { expectFailure: true });
  asRole("authenticated", `select count(*) from public.product_events;`, { expectFailure: true });
});

test("shape constraints hold even when the API sanitiser is bypassed", () => {
  const bad = [
    `('Match Open', null, 'a:x', '{}')`,
    `('match_open', null, '', '{}')`,
    `('match_open', null, '${"k".repeat(80)}', '{}')`,
    `('match_open', null, 'a:x', '[1,2]')`,
    `('match_open', null, 'a:x', '{"blob": "${"z".repeat(3000)}"}')`
  ];
  for (const values of bad) asRole("service_role", insert(values), { expectFailure: true });
  assert.equal(psql(`select count(*) from public.product_events;`), "0");
});

test("deleting an account deletes its events; anonymous events are untouched", () => {
  asRole(
    "service_role",
    insert(`('pricing_view', '${USER_A}', 'u:${USER_A}', '{}'), ('pricing_view', null, 'a:anon', '{}')`)
  );
  psql(`delete from auth.users where id = '${USER_A}';`);
  assert.equal(psql(`select string_agg(visitor_key, ',') from public.product_events;`), "a:anon");
});

test("retention sweep deletes only rows older than the window, bounded per call", () => {
  psql(`insert into public.product_events (event, visitor_key, props, created_at)
        select 'pricing_view', 'a:old', '{}', now() - interval '100 days' from generate_series(1, 5);
        insert into public.product_events (event, visitor_key, props, created_at)
        values ('pricing_view', 'a:new', '{}', now() - interval '89 days');`);
  assert.equal(psql(`select public.cleanup_product_events(90, 3);`), "3");
  assert.equal(psql(`select public.cleanup_product_events(90, 100);`), "2");
  assert.equal(psql(`select string_agg(visitor_key, ',') from public.product_events;`), "a:new");
  psql(`truncate public.product_events;
        insert into public.product_events (event, visitor_key, props, created_at)
        values ('pricing_view', 'a:today', '{}', now() - interval '12 hours');`);
  assert.equal(psql(`select public.cleanup_product_events(0, 100);`), "0", "0 days never means delete everything");
  psql(`insert into public.product_events (event, visitor_key, props, created_at)
        values ('pricing_view', 'a:recent', '{}', now() - interval '2 days');`);
  assert.equal(psql(`select public.cleanup_product_events(null, null);`), "0", "null falls back to 90 days, not 1");
});

test("the sweep runs with the caller's rights and a pinned, empty search_path", () => {
  assert.equal(psql(`select prosecdef from pg_proc where oid = 'public.cleanup_product_events(integer, integer)'::regprocedure;`), "f");
  assert.equal(
    psql(`select array_to_string(proconfig, ',') from pg_proc where oid = 'public.cleanup_product_events(integer, integer)'::regprocedure;`),
    'search_path=""'
  );
});

test("the sweep is service-role only", () => {
  for (const role of ["anon", "authenticated"]) {
    assert.equal(
      psql(`select has_function_privilege('${role}', 'public.cleanup_product_events(integer, integer)', 'EXECUTE');`),
      "f",
      role
    );
  }
});
