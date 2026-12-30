/**
 * TEMPORARY MEASUREMENT: which match details the provider really sends, league by league.
 *
 * `/fixtures?ids=` carries events, team statistics, lineups and player statistics in the row,
 * but its documentation does not say what fills an event's `comments` (the reason for a card?),
 * nor which leagues get what. One log line per league answers that, from answers already in
 * hand: no provider call, nothing stored, no player named. Remove it once the details are shown.
 */

import { logInfo } from "./observability/logger.js";

const REPEAT_AFTER_MS = 10 * 60 * 1000;
const MAX_VALUES = 12;
const MAX_TEXT = 40;
const lastLoggedAt = new Map();

const list = (value) => (Array.isArray(value) ? value : []);
const typeOf = (event) => String(event?.type ?? "").toLowerCase();

/** The different texts seen, with how often: `{"Foul": 3}`. */
function tally(values) {
  const counts = {};
  for (const value of values) {
    const text = String(value ?? "").trim().slice(0, MAX_TEXT);
    if (!text || (!(text in counts) && Object.keys(counts).length >= MAX_VALUES)) continue;
    counts[text] = (counts[text] ?? 0) + 1;
  }
  return counts;
}

/** What one league's rows carried. Matches not started yet are left out: they have no details to miss. */
export function surveyFixtureDetails(rows) {
  const byLeague = new Map();
  for (const row of list(rows)) {
    if (!row?.league?.id || !Number.isFinite(row?.fixture?.status?.elapsed)) continue;
    if (!byLeague.has(row.league.id)) byLeague.set(row.league.id, []);
    byLeague.get(row.league.id).push(row);
  }
  return [...byLeague].map(([leagueId, matches]) => {
    const events = matches.flatMap((m) => list(m.events));
    const cards = events.filter((e) => typeOf(e) === "card");
    const goals = events.filter((e) => typeOf(e) === "goal");
    const vars = events.filter((e) => typeOf(e) === "var");
    const teamStats = matches.flatMap((m) => list(m.statistics).slice(0, 1)).flatMap((team) => list(team?.statistics));
    const players = matches.flatMap((m) => list(m.players)).flatMap((team) => list(team?.players));
    return {
      leagueId,
      matches: matches.length,
      statuses: tally(matches.map((m) => m.fixture.status.short)),
      withEvents: matches.filter((m) => list(m.events).length > 0).length,
      withStats: matches.filter((m) => list(m.statistics).length >= 2).length,
      withLineups: matches.filter((m) => list(m.lineups).length >= 2).length,
      withPlayers: matches.filter((m) => list(m.players).length >= 2).length,
      ratedPlayers: players.filter((p) => p?.statistics?.[0]?.games?.rating != null).length,
      goals: goals.length,
      assists: goals.filter((e) => e?.assist?.name).length,
      cards: cards.length,
      cardReasons: tally(cards.map((e) => e.comments)),
      varDetails: tally(vars.map((e) => e.detail)),
      varComments: tally(vars.map((e) => e.comments)),
      statTypes: [...new Set(teamStats.filter((s) => s?.value != null).map((s) => s.type))]
    };
  });
}

/** Logs the survey, at most once in ten minutes per league and source. Never throws. */
export function logFixtureDetails(source, rows, now = Date.now()) {
  try {
    for (const league of surveyFixtureDetails(rows)) {
      const key = `${source}:${league.leagueId}`;
      if (now - (lastLoggedAt.get(key) ?? -Infinity) < REPEAT_AFTER_MS) continue;
      lastLoggedAt.set(key, now);
      logInfo("fixture.details_survey", { source, ...league });
    }
  } catch {
    // A measurement never costs anyone an answer.
  }
}
