import test from "node:test";
import assert from "node:assert/strict";
import {
  countFirstHalfGoalsFromEvents,
  parseHalftimeGoalsFromFixture,
  resolveFixtureFirstHalfGoals
} from "../server-utils/fixtureHalftimeGoals.js";

test("parseHalftimeGoalsFromFixture ignores null (does not become 0)", () => {
  assert.equal(parseHalftimeGoalsFromFixture({ score: { halftime: { home: null, away: null } } }), null);
  assert.equal(parseHalftimeGoalsFromFixture({ score: { halftime: { home: 0, away: 0 } } }), 0);
  assert.equal(parseHalftimeGoalsFromFixture({ score: { halftime: { home: 1, away: 0 } } }), 1);
  assert.equal(parseHalftimeGoalsFromFixture({ score: { halftime: { home: "2", away: "1" } } }), 3);
});

test("countFirstHalfGoalsFromEvents counts only FH goals", () => {
  const events = [
    { type: "Goal", detail: "Normal Goal", time: { elapsed: 12 } },
    { type: "Goal", detail: "Normal Goal", time: { elapsed: 45, extra: 2 } },
    { type: "Goal", detail: "Normal Goal", time: { elapsed: 67 } },
    { type: "Goal", detail: "Missed Penalty", time: { elapsed: 30 } },
    { type: "Card", detail: "Yellow Card", time: { elapsed: 20 } }
  ];
  assert.equal(countFirstHalfGoalsFromEvents(events), 2);
  assert.equal(countFirstHalfGoalsFromEvents([]), null);
});

test("the resolver also says whether the match is still being played", async () => {
  const fixture = (short, halftime) => ({ ok: true, data: { response: [{ fixture: { status: { short } }, score: { halftime } }] } });
  const live = await resolveFixtureFirstHalfGoals(1, async (path) => (path === "/fixtures" ? fixture("2H", { home: 1, away: 0 }) : { ok: false }));
  assert.equal(live.status, "2H");
  const unknown = await resolveFixtureFirstHalfGoals(1, async () => ({ ok: false }));
  assert.equal(unknown.status, null);
});
