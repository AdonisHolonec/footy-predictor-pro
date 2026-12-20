import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createProviderFetchTally } from "../server-utils/observability/providerFetchTally.js";

// 2026-10-18 → 2026-12-16: every /fixtures call failed, each failure was
// `continue`d, and 290 cron syncs logged ok:true, updated:0 for 8 weeks.

test("no calls is healthy (nothing pending to fetch)", () => {
  const tally = createProviderFetchTally();
  assert.deepEqual(tally.summary(), { ok: true, calls: 0, failures: 0, error: null });
});

test("partial failures stay ok but are counted", () => {
  const tally = createProviderFetchTally();
  tally.record({ ok: true });
  tally.record({ ok: false, error: "timeout" });
  assert.deepEqual(tally.summary(), { ok: true, calls: 2, failures: 1, error: null });
});

test("every call failing is a provider outage, with the first provider message", () => {
  const tally = createProviderFetchTally();
  tally.record({ ok: false, status: 200, error: { access: "Your subscription has expired" } });
  tally.record({ ok: false, status: 499, error: "aborted" });
  const s = tally.summary();
  assert.equal(s.ok, false);
  assert.equal(s.calls, 2);
  assert.equal(s.failures, 2);
  assert.match(s.error, /^provider_unavailable: 2\/2 fixture calls failed/);
  assert.match(s.error, /Your subscription has expired/);
});

test("the error text is bounded so a provider body cannot bloat the log row", () => {
  const tally = createProviderFetchTally();
  tally.record({ ok: false, error: "x".repeat(5000) });
  assert.ok(tally.summary().error.length <= 300);
});

test("api/history.js routes every provider fixture fetch through the tally and persists its verdict", () => {
  const src = readFileSync(new URL("../api/history.js", import.meta.url), "utf8");
  assert.equal((src.match(/if \(!resp\.ok\) continue;/g) || []).length, 0, "no silently skipped provider failure");
  assert.ok((src.match(/providerTally\.record\(resp\)/g) || []).length >= 3, "all three /fixtures loops record");
  assert.match(src, /ok:\s*providerHealth\.ok/);
});
