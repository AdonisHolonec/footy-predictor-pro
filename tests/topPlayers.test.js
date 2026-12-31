import test from "node:test";
import assert from "node:assert/strict";
import { topPlayers } from "../server-utils/topPlayers.js";

const player = (id, rating, games = {}) => ({ player: { id, name: `P${id}` }, statistics: [{ games: { rating, minutes: 60, substitute: false, ...games } }] });
const goal = (scorer, assist = null, detail = "Normal Goal") => ({ type: "Goal", detail, player: { id: scorer }, assist: { id: assist } });
const row = (home, away, over = {}) => ({
  fixture: { status: { elapsed: 60 } },
  teams: { home: { id: 10 }, away: { id: 20 } },
  // The provider does not promise the home side first.
  players: [{ team: { id: 20 }, players: away }, { team: { id: 10 }, players: home }],
  events: [],
  ...over
});
const names = (players) => players.map((p) => p.name);

test("three from each side, best rating first, and which side has the best one", () => {
  const out = topPlayers(row([player(1, "6.9"), player(2, "8.1"), player(3, "7.0"), player(4, "7.4")], [player(5, "8.6")]));
  assert.deepEqual(names(out.home), ["P2", "P4", "P3"]);
  assert.deepEqual(names(out.away), ["P5"]);
  assert.equal(out.best, "away");
});

test("the bench has a rating too, and is left out until it plays", () => {
  const bench = player(2, "9.9", { minutes: null, substitute: true });
  const cameOn = player(3, "7.5", { minutes: 5, substitute: true });
  const starterWithoutMinutes = player(4, "7.1", { minutes: null });
  assert.deepEqual(names(topPlayers(row([bench, cameOn, starterWithoutMinutes], [player(5, "7")])).home), ["P3", "P4"]);
});

test("goals and assists come from the match's events; own goals, missed penalties and shoot-out kicks are not goals", () => {
  const events = [goal(1, 2), goal(1, null, "Penalty"), goal(1, null, "Own Goal"), goal(1, null, "Missed Penalty"), { ...goal(1, null, "Penalty"), comments: "Penalty Shootout" }, { type: "Card", player: { id: 1 } }];
  const { home } = topPlayers(row([player(1, "8"), player(2, "7")], [player(5, "7")], { events }));
  assert.deepEqual(home.map((p) => [p.goals, p.assists]), [[2, 0], [0, 1]]);
});

test("the same rating is settled by goals, then assists", () => {
  const events = [goal(3, 2)];
  const out = topPlayers(row([player(1, "7.5"), player(2, "7.5"), player(3, "7.5")], [player(5, "7.5")], { events }));
  assert.deepEqual(names(out.home), ["P3", "P2", "P1"]);
  assert.equal(out.best, "home");
});

test("nothing is said early, without ratings on both sides, or from an odd row", () => {
  const full = [[player(1, "7")], [player(5, "7")]];
  assert.equal(topPlayers(row(...full, { fixture: { status: { elapsed: 14 } } })), null);
  assert.equal(topPlayers(row(...full, { fixture: { status: { elapsed: null } } })), null);
  assert.equal(topPlayers(row([player(1, "7")], [])), null);
  assert.equal(topPlayers(row([player(1, null)], [player(5, "0")])), null);
  assert.equal(topPlayers(row(...full, { players: undefined })), null);
  assert.equal(topPlayers(row([null, {}, { player: {} }], [player(5, "7")])), null);
  for (const odd of [null, undefined, {}, []]) assert.equal(topPlayers(odd), null);
});
