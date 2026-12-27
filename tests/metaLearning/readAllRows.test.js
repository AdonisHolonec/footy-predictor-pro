/**
 * The ETL's history read: short statements, and no silent end at 1000 rows.
 *
 * It failed on 63 of 142 nightly runs because one statement unpacked 1000 payloads
 * and brushed the database's 8 s limit; the runs that passed had read 1000 of 2588.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readAllRows } from "../../server-utils/readAllRows.js";
import { ETL } from "../../server-utils/metaLearning/metaLearningConfig.js";

/** Answers like the API: ordered, filtered, and never more than 1000 rows. */
function fakeTable(rows, { failOnPage = 0 } = {}) {
  const asked = [];
  const build = () => {
    let below = Infinity;
    return {
      lt(_key, value) {
        below = value;
        return this;
      },
      order(key, { ascending }) {
        assert.equal(ascending, false);
        this.key = key;
        return this;
      },
      async limit(n) {
        asked.push(n);
        if (failOnPage === asked.length) return { data: null, error: { message: "statement timeout" } };
        const data = rows
          .filter((r) => r[this.key] < below)
          .sort((a, b) => b[this.key] - a[this.key])
          .slice(0, Math.min(n, 1000));
        return { data, error: null };
      }
    };
  };
  return { build, asked };
}

const matches = (n) => Array.from({ length: n }, (_, i) => ({ fixture_id: i + 1 }));

test("reads every row past the API's 1000, each once, in pages of the asked size", async () => {
  const { build, asked } = fakeTable(matches(2588));
  const out = await readAllRows(build, { key: "fixture_id", pageSize: 200 });
  assert.equal(out.length, 2588);
  assert.equal(new Set(out.map((r) => r.fixture_id)).size, 2588);
  assert.equal(asked.length, 13);
  assert.ok(asked.every((n) => n === 200));
});

test("ends cleanly when the last page is exactly full, and on an empty table", async () => {
  assert.equal((await readAllRows(fakeTable(matches(400)).build, { key: "fixture_id", pageSize: 200 })).length, 400);
  assert.deepEqual(await readAllRows(fakeTable([]).build, { key: "fixture_id" }), []);
});

test("maxRows keeps the newest rows", async () => {
  const out = await readAllRows(fakeTable(matches(500)).build, { key: "fixture_id", pageSize: 200, maxRows: 250 });
  assert.equal(out.length, 250);
  assert.equal(out[249].fixture_id, 251);
});

test("a failed page fails the read: half a history must never replace a whole one", async () => {
  await assert.rejects(
    readAllRows(fakeTable(matches(500), { failOnPage: 2 }).build, { key: "fixture_id", pageSize: 200 }),
    /statement timeout/
  );
});

test("a select that forgot the key stops instead of asking for the same page forever", async () => {
  const build = () => ({ lt() { return this; }, order() { return this; }, limit: async (n) => ({ data: Array(n).fill({}), error: null }) });
  await assert.rejects(readAllRows(build, { key: "id", pageSize: 5 }), /missing from the selected columns/);
});

test("the refresh reads history in small pages and only for the version it writes", () => {
  assert.ok(ETL.historyPageSize <= 250, "a page must stay far below the 8 s statement limit");
  const source = readFileSync(new URL("../../server-utils/metaLearning/runMetaLearningRefresh.js", import.meta.url), "utf8");
  const read = source.slice(source.indexOf(".select(HISTORY_COLUMNS)"), source.indexOf("pageSize: ETL.historyPageSize"));
  assert.match(read, /\.eq\("model_version", modelVersion\)/);
  assert.doesNotMatch(source, /\.limit\(ETL\.rowLimit\)/, "one oversized select is cut at 1000 rows without an error");
});
