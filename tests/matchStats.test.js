import assert from "node:assert/strict";
import { test } from "node:test";
import { USER_TIERS, maskPredictionForTier } from "../server-utils/accessTier.js";
import { buildMatchStats, currentRun } from "../server-utils/matchStats.js";

const split = (home, away) => ({ home, away, total: home + away });
const statistics = (extra = {}) => ({
  response: {
    form: "LWDWWW",
    fixtures: { played: split(10, 10), wins: split(8, 9), draws: split(2, 0), loses: split(0, 1) },
    goals: {
      for: {
        total: split(20, 21),
        minute: { "0-15": { total: 5 }, "16-30": { total: 5 }, "31-45": { total: 6 }, "46-60": { total: null }, "76-90": { total: 25 } },
        under_over: { "1.5": { over: 14, under: 6 } }
      },
      against: { total: split(4, 6) }
    },
    clean_sheet: split(6, 5),
    failed_to_score: split(1, 0),
    ...extra
  }
});
const rolling = { samples_by_market: { corners: 9, cards: 3 }, corners_for_avg: 6.27, corners_against_avg: 3.5, cards_for_avg: 2, cards_against_avg: 2 };
const build = (extra = {}) =>
  buildMatchStats({ homeId: 1, awayId: 2, home: { statistics: statistics(), current: true, rolling }, away: { statistics: statistics(), current: true }, ...extra });

test("each team keeps its season and its record on the ground it plays on today", () => {
  const { home, away } = build();
  assert.deepEqual(home.total, { played: 20, won: 17, drawn: 2, lost: 1, scored: 41, conceded: 10 });
  assert.equal(home.venue.won, 8);
  assert.equal(away.venue.won, 9);
  assert.deepEqual([home.cleanSheets, home.blanks, home.twoPlus], [11, 1, 14]);
  assert.deepEqual(home.firstHalf, { scored: { first: 16, all: 41 } });
  assert.deepEqual(home.corners, { n: 9, for: 6.3, against: 3.5 });
  assert.equal("cards" in home, false, "three matches are too few for an average");
});

test("a missing number is left out, never zero", () => {
  const noFixtures = build({ home: { statistics: statistics({ fixtures: {} }), current: true } });
  assert.equal("home" in noFixtures, false);
  assert.equal("blanks" in build({ home: { statistics: statistics({ failed_to_score: null }), current: true } }).home, false);
});

test("last season's or another competition's numbers are not this season's", () => {
  assert.equal(build({ home: { statistics: statistics(), current: false } }).home, undefined);
  assert.equal(buildMatchStats({ homeId: 1, awayId: 2 }), undefined);
});

test("the run is read from the latest result back", () => {
  assert.deepEqual(currentRun("LWWW"), { kind: "wins", n: 3 });
  assert.deepEqual(currentRun("WLLL"), { kind: "losses", n: 3 });
  assert.deepEqual(currentRun("LWDWD"), { kind: "unbeaten", n: 4 });
  assert.deepEqual(currentRun("WLDLD"), { kind: "winless", n: 4 });
  assert.equal(currentRun("WLW"), null);
  assert.equal(currentRun(null), null);
});

test("past meetings count for today's teams, whichever ground they were on", () => {
  const f = (hostId, home, away) => ({ teams: { home: { id: hostId } }, goals: { home, away } });
  const h2hFixtures = [f(1, 2, 0), f(2, 3, 1), f(2, 0, 1), f(1, 1, 1), f(1, null, null)];
  assert.deepEqual(build({ h2hFixtures }).h2h, { n: 4, home: 2, draw: 1, away: 1, goals: 9, bothScored: 2 });
  assert.equal(build({ h2hFixtures: h2hFixtures.slice(0, 2) }).h2h, undefined);
});

test("only players announced as missing are listed, once each", () => {
  const i = (player, type = "Missing Fixture", teamId = 1) => ({ player, type, teamId });
  const injuries = [i("A"), i("A"), i("B", "Questionable"), i("C"), i("D"), i("E"), i("F")];
  assert.deepEqual(build({ injuries }).missing, { home: { n: 5, names: ["A", "C", "D", "E"] } });
});

test("a plan sees the season facts of the markets it includes, and Premium never less than Free", () => {
  const market = { n: 9, for: 5, against: 4 };
  const side = { total: { played: 20 }, corners: market, shots: market, cards: market, firstHalf: { scored: { first: 5, all: 20 } } };
  const row = () => ({ id: 1, probs: { p1: 50 }, recommended: { pick: "1" }, matchStats: { home: side, away: side, h2h: { n: 4 } } });
  const seen = (tier) => Object.keys(maskPredictionForTier(row(), tier).matchStats.home).sort();
  assert.deepEqual(seen(USER_TIERS.FREE), ["total"]);
  assert.deepEqual(seen(USER_TIERS.PREMIUM), ["corners", "total"]);
  assert.deepEqual(seen(USER_TIERS.ULTRA), Object.keys(side).sort());
  assert.deepEqual(maskPredictionForTier(row(), USER_TIERS.FREE).matchStats.h2h, { n: 4 });
});
