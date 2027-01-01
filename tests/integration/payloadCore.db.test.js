import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { before, test } from "node:test";

/**
 * predictions_history.payload_core — DATABASE integration suite for migrations 079 and 080.
 *
 * Proves that existing rows are filled without moving updated_at, that every way the app
 * writes keeps the copy right, and that a partial write leaves it alone.
 *
 *   node scripts/run-gsb-integration.mjs tests/integration/payloadCore.db.test.js
 */

const CONTAINER = process.env.GSB_TEST_CONTAINER || "fp-gsb-test";
const MIGRATION = "079_predictions_history_payload_core.sql";
const TRIM = "080_payload_core_without_dead_arrays.sql";
const file = (name) => fs.readFileSync(`supabase/migrations/${name}`, "utf8");

function psql(sqlText) {
  const res = spawnSync(
    "docker",
    ["exec", "-i", CONTAINER, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-q", "-t", "-A", "-f", "-"],
    { input: sqlText, encoding: "utf8" }
  );
  assert.equal(res.status, 0, `SQL failed:\n${sqlText.slice(0, 400)}\n${res.stdout}${res.stderr}`);
  return res.stdout.trim();
}

const doc = (over = {}) => ({
  evaluation: { modelProbs: { p1: 50 } },
  valueEngine: { type: "1", bestMarket: { type: "1", odds: 1.8 }, markets: [{ a: 1 }, { b: 2 }], positiveMarkets: [{ a: 1 }], negativeMarkets: [{ b: 2 }] },
  ...over
});
const json = (value) => `'${JSON.stringify(value)}'::jsonb`;
const core = (id) => JSON.parse(psql(`select coalesce(payload_core, 'null') from public.predictions_history where fixture_id = ${id};`));
const withoutMarkets = (value) => {
  const copy = structuredClone(value);
  for (const key of ["markets", "positiveMarkets", "negativeMarkets"]) delete copy.valueEngine[key];
  return copy;
};
let locks;
const OLD = "2026-08-01 10:00:00+00";

before(() => {
  psql("drop schema if exists public cascade; create schema public;");
  psql(fs.readFileSync("tests/integration/bootstrap.auth.sql", "utf8"));
  const files = fs.readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql")).sort();
  for (const name of files.filter((f) => f < MIGRATION)) psql(file(name));
  // More rows than one page of the fill, all from before the migration.
  psql(`insert into public.predictions_history (fixture_id, league_id, league_name, home_team, away_team, kickoff_at, raw_payload, updated_at)
        select n, 39, 'PL', 'A', 'B', now(), ${json(doc())} || jsonb_build_object('n', n), '${OLD}' from generate_series(1, 250) n;
        update public.predictions_history set raw_payload = '[]' where fixture_id = 250;
        alter table public.predictions_history disable trigger trg_predictions_history_updated_at;
        update public.predictions_history set updated_at = '${OLD}';
        alter table public.predictions_history enable trigger trg_predictions_history_updated_at;`);
  psql(file(MIGRATION));
  // Reading must go on while the old rows are trimmed: 079 held it back for 80 seconds.
  locks = psql(`begin; ${file(TRIM)} select string_agg(distinct mode, ',') from pg_locks where relation = 'public.predictions_history'::regclass and pid = pg_backend_pid(); commit;`);
});

test("trimming the old rows never blocks a reader", () => {
  assert.ok(locks.includes("ShareRowExclusiveLock"), locks);
  assert.ok(!locks.includes("AccessExclusiveLock"), locks);
});

test("every existing row is filled, and keeps its updated_at", () => {
  assert.equal(psql("select count(*) from public.predictions_history where payload_core is not null;"), "249");
  assert.equal(psql("select count(*) from public.predictions_history where payload_core is distinct from raw_payload #- '{valueEngine,markets}' #- '{valueEngine,positiveMarkets}' #- '{valueEngine,negativeMarkets}' and fixture_id < 250;"), "0");
  assert.equal(psql(`select count(*) from public.predictions_history where updated_at <> '${OLD}';`), "0");
  assert.deepEqual(core(7), withoutMarkets(doc({ n: 7 })));
});

test("the updated_at trigger works again afterwards", () => {
  psql("update public.predictions_history set league_name = 'Premier League' where fixture_id = 1;");
  assert.equal(psql(`select updated_at > '${OLD}' from public.predictions_history where fixture_id = 1;`), "t");
});

test("a new match, an upsert and an update all carry the copy", () => {
  const upsert = (value) => `insert into public.predictions_history (fixture_id, league_id, league_name, home_team, away_team, kickoff_at, raw_payload)
    values (900, 39, 'PL', 'A', 'B', now(), ${json(value)}) on conflict (fixture_id) do update set raw_payload = excluded.raw_payload;`;
  psql(upsert(doc({ v: 1 })));
  assert.deepEqual(core(900), withoutMarkets(doc({ v: 1 })));
  psql(upsert(doc({ v: 2 })));
  assert.deepEqual(core(900), withoutMarkets(doc({ v: 2 })));
  psql(`update public.predictions_history set raw_payload = ${json(doc({ v: 3 }))} where fixture_id = 900;`);
  assert.deepEqual(core(900), withoutMarkets(doc({ v: 3 })));
});

test("a partial upsert, like the settlement one, leaves the copy as it was", () => {
  psql(`insert into public.predictions_history (fixture_id, league_id, league_name, home_team, away_team, kickoff_at, validation)
        values (8, 39, 'PL', 'A', 'B', now(), 'win') on conflict (fixture_id) do update set validation = excluded.validation;`);
  assert.deepEqual(core(8), withoutMarkets(doc({ n: 8 })));
});

test("a document that is not an object never blocks the write", () => {
  for (const odd of ["'[]'", "'3'", "'null'"]) {
    psql(`update public.predictions_history set raw_payload = ${odd}::jsonb where fixture_id = 9;`);
    assert.equal(core(9), null);
  }
});

test("running the trim again changes nothing", () => {
  const before = psql("select md5(string_agg(fixture_id || coalesce(payload_core::text, '') || updated_at, '|' order by fixture_id)) from public.predictions_history;");
  psql(file(TRIM));
  assert.equal(psql("select md5(string_agg(fixture_id || coalesce(payload_core::text, '') || updated_at, '|' order by fixture_id)) from public.predictions_history;"), before);
});
