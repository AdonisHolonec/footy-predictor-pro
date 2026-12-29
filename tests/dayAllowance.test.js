import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { pickDayFixtures, tierAllowance } from "../server-utils/dayAllowance.js";

const fx = (id, leagueId = 39) => ({ fixture: { id }, league: { id: leagueId } });
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const pick = (over) => pickDayFixtures({ leagueIds: [39], fixtures: [], linkedIds: new Set(), limit: 50, ...over });

test("matches the account already has take no new place, so they can always be calculated again", () => {
  const { allowed, full } = pick({ fixtures: range(1, 50).map((id) => fx(id)), linkedIds: new Set(range(1, 50)) });
  assert.equal(allowed.size, 50);
  assert.equal(full, false);
});

test("new matches fill the places left in that day, and the rest stay out", () => {
  const { allowed, full } = pick({ fixtures: range(1, 53).map((id) => fx(id)), linkedIds: new Set(range(1, 48)) });
  assert.deepEqual([allowed.has("49"), allowed.has("50"), allowed.has("51")], [true, true, false]);
  assert.equal(allowed.size, 50);
  assert.equal(full, true);
});

test("a match of another day takes no place in this one", () => {
  // Fifty matches for today and tomorrow: the day after still has all of its places.
  const { allowed, full } = pick({ fixtures: range(101, 130).map((id) => fx(id)), linkedIds: new Set(range(1, 50)) });
  assert.equal(allowed.size, 30);
  assert.equal(full, false);
});

test("a match of the day counts even when its league is not chosen now", () => {
  const fixtures = [...range(1, 25).map((id) => fx(id, 140)), fx(99)];
  const { allowed, full } = pick({ fixtures, linkedIds: new Set(range(1, 25)), limit: 25 });
  assert.equal(allowed.size, 0);
  assert.equal(full, true);
});

test("nothing chosen from a day without matches is not a full day", () => {
  assert.deepEqual(pick({ fixtures: [fx(1, 140)] }), { allowed: new Set(), full: false });
});

test("opening a day and generating it count the same matches", () => {
  const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
  for (const file of ["../server-utils/openToday.js", "../server-utils/pipeline/stages/Stage01DataCollection.js"]) {
    assert.match(read(file), /await matchesAround\(/);
    assert.match(read(file), /tierDailyLimit\(/);
  }
});

test("the button counts runs, never matches: Free has none to spend and an administrator no limit", async () => {
  assert.deepEqual(await tierAllowance({ userId: "u1", day: "2026-12-29", tier: "free", quotaExempt: false }), { predictCount: 0, dailyLimit: 10, dayMatchLimit: 10 });
  assert.deepEqual(await tierAllowance({ userId: "u1", day: "2026-12-29", tier: "ultra", quotaExempt: true }), { predictCount: 0, dailyLimit: Infinity, dayMatchLimit: null });
  const ultra = await tierAllowance({ userId: "u1", day: "2026-12-29", tier: "ultra", quotaExempt: false });
  assert.equal(ultra.dailyLimit, 50);
  assert.equal(ultra.dayMatchLimit, 50);
});
