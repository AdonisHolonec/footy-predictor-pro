import test from "node:test";
import assert from "node:assert/strict";

import { logFixtureDetails, surveyFixtureDetails } from "../server-utils/fixtureDetailSurvey.js";

const event = (type, detail, extra = {}) => ({ type, detail, comments: null, player: { name: "P. Player" }, assist: { name: null }, ...extra });
const team = (types) => ({ team: { id: 1 }, statistics: types.map((type) => ({ type, value: type === "Fouls" ? null : 3 })) });
const row = (leagueId, over = {}) => ({
  fixture: { id: 1, status: { short: "FT", elapsed: 90 } },
  league: { id: leagueId },
  events: [
    event("Goal", "Normal Goal", { assist: { name: "A. Assist" } }),
    event("Card", "Yellow Card", { comments: "Foul" }),
    event("Card", "Yellow Card"),
    event("Var", "Goal cancelled", { comments: "Offside" })
  ],
  statistics: [team(["Total Shots", "Fouls", "expected_goals"]), team(["Total Shots"])],
  lineups: [{}, {}],
  players: [{ players: [{ statistics: [{ games: { rating: "7.1" } }] }, { statistics: [{ games: { rating: null } }] }] }, { players: [] }],
  ...over
});

function logged(run) {
  const lines = [];
  const original = console.log;
  console.log = (text) => lines.push(JSON.parse(text));
  try {
    run();
  } finally {
    console.log = original;
  }
  return lines;
}

test("detail survey: counts per league what the rows carried, and never names a player", () => {
  const [survey] = surveyFixtureDetails([row(39), row(39, { events: [], statistics: [], lineups: undefined, players: null })]);
  assert.deepEqual(survey, {
    leagueId: 39,
    matches: 2,
    statuses: { FT: 2 },
    withEvents: 1,
    withStats: 1,
    withLineups: 1,
    withPlayers: 1,
    ratedPlayers: 1,
    goals: 1,
    assists: 1,
    cards: 2,
    cardReasons: { Foul: 1 },
    varDetails: { "Goal cancelled": 1 },
    varComments: { Offside: 1 },
    statTypes: ["Total Shots", "expected_goals"]
  });
  assert.doesNotMatch(JSON.stringify(survey), /P\. Player|A\. Assist/);
});

test("detail survey: a match that has not started says nothing about its league", () => {
  assert.deepEqual(surveyFixtureDetails([row(39, { fixture: { id: 1, status: { short: "NS", elapsed: null } } })]), []);
});

test("detail survey: one line per league, repeated only after ten minutes, and no input can break it", () => {
  const rows = [row(701), row(702)];
  const t0 = 1_000_000;
  assert.deepEqual(logged(() => logFixtureDetails("live", rows, t0)).map((l) => [l.event, l.source, l.leagueId]), [
    ["fixture.details_survey", "live", 701],
    ["fixture.details_survey", "live", 702]
  ]);
  assert.equal(logged(() => logFixtureDetails("live", rows, t0 + 60_000)).length, 0);
  assert.equal(logged(() => logFixtureDetails("live", rows, t0 + 600_000)).length, 2);
  for (const odd of [null, undefined, "x", [null], [{}], [{ league: { id: 1 }, fixture: { status: { elapsed: 5 } }, events: [null], players: [null] }]]) {
    assert.doesNotThrow(() => logged(() => logFixtureDetails("odd", odd, t0)));
  }
});
