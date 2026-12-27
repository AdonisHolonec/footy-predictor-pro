/**
 * The season facts behind a match, kept small enough to travel with the prediction.
 *
 * Everything here is read from what the pipeline has already fetched to predict the
 * match: /teams/statistics, head-to-head, injuries and our own rolling averages. It
 * makes no request and feeds nothing back: these numbers are for reading, never for
 * the model. The words are written in the browser (src/utils/matchInsights.ts), so
 * one stored row serves both languages.
 *
 * A number the provider did not send is left out, never written as zero.
 */

/** Below this a season is too young for "in 2 of 3 matches" to mean anything. */
const MIN_PLAYED = 5;
/** Below this our own per-match averages are not shown. */
const MIN_SAMPLES = 5;
const MIN_MEETINGS = 3;
const NAMES_SHOWN = 4;

const FIRST_HALF = ["0-15", "16-30", "31-45"];
const SECOND_HALF = ["46-60", "61-75", "76-90", "91-105", "106-120"];

const count = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 ? n : null;
};
const average = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Number(n.toFixed(1)) : null;
};
/** The object when every value is known, otherwise null: a record with a hole in it is no record. */
const whole = (o) => (Object.values(o).every((v) => v !== null) ? o : null);
/** Without the keys that hold nothing. */
const compact = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined));

function record(r, venue) {
  return whole({
    played: count(r.fixtures?.played?.[venue]),
    won: count(r.fixtures?.wins?.[venue]),
    drawn: count(r.fixtures?.draws?.[venue]),
    lost: count(r.fixtures?.loses?.[venue]),
    scored: count(r.goals?.for?.total?.[venue]),
    conceded: count(r.goals?.against?.total?.[venue])
  });
}

/** Goals before the break out of all those with a known minute. */
function beforeBreak(minutes) {
  if (!minutes) return null;
  const sum = (keys) => keys.reduce((n, k) => n + (count(minutes[k]?.total) ?? 0), 0);
  const first = sum(FIRST_HALF);
  const all = first + sum(SECOND_HALF);
  return all > 0 ? { first, all } : null;
}

/** The run a team is on, from its season form (oldest result first). */
export function currentRun(form) {
  const letters = String(form || "").toUpperCase().replace(/[^WDL]/g, "").split("").reverse();
  const run = (ok) => {
    const end = letters.findIndex((l) => !ok(l));
    return end === -1 ? letters.length : end;
  };
  const wins = run((l) => l === "W");
  const losses = run((l) => l === "L");
  const unbeaten = run((l) => l !== "L");
  const winless = run((l) => l !== "W");
  if (wins >= 3) return { kind: "wins", n: wins };
  if (losses >= 3) return { kind: "losses", n: losses };
  if (unbeaten >= 4) return { kind: "unbeaten", n: unbeaten };
  if (winless >= 4) return { kind: "winless", n: winless };
  return null;
}

function perMatch(rolling, market, forKey, againstKey) {
  const n = Number(rolling?.samples_by_market?.[market]);
  if (!(n >= MIN_SAMPLES)) return null;
  return whole({ n, for: average(rolling[forKey]), against: average(rolling[againstKey]) });
}

function teamStats(statistics, venue, rolling) {
  const r = statistics?.response;
  const total = r ? record(r, "total") : null;
  const season =
    total && total.played >= MIN_PLAYED
      ? {
          total,
          venue: record(r, venue),
          cleanSheets: count(r.clean_sheet?.total),
          blanks: count(r.failed_to_score?.total),
          twoPlus: count(r.goals?.for?.under_over?.["1.5"]?.over),
          run: currentRun(r.form),
          firstHalf: compact({ scored: beforeBreak(r.goals?.for?.minute), conceded: beforeBreak(r.goals?.against?.minute) })
        }
      : {};
  const onTarget = perMatch(rolling, "sot", "sot_for_avg", "sot_against_avg");
  const shots = perMatch(rolling, "shots_total", "shots_total_for_avg", "shots_total_against_avg");
  const out = compact({
    ...season,
    corners: perMatch(rolling, "corners", "corners_for_avg", "corners_against_avg"),
    shots: shots && compact({ ...shots, onTarget: onTarget?.for }),
    cards: perMatch(rolling, "cards", "cards_for_avg", "cards_against_avg")
  });
  if (out.firstHalf && !Object.keys(out.firstHalf).length) delete out.firstHalf;
  return Object.keys(out).length ? out : null;
}

/** Past meetings, counted for today's home and away teams whichever ground they were on. */
function headToHead(fixtures, homeId) {
  const played = (fixtures || []).filter((f) => count(f?.goals?.home) !== null && count(f?.goals?.away) !== null);
  if (played.length < MIN_MEETINGS) return null;
  const out = { n: played.length, home: 0, draw: 0, away: 0, goals: 0, bothScored: 0 };
  for (const { goals, teams } of played) {
    const gap = goals.home - goals.away;
    const hostIsHome = String(teams?.home?.id) === String(homeId);
    if (gap === 0) out.draw += 1;
    else out[gap > 0 === hostIsHome ? "home" : "away"] += 1;
    out.goals += goals.home + goals.away;
    if (goals.home > 0 && goals.away > 0) out.bothScored += 1;
  }
  return out;
}

/** Players announced as missing. "Questionable" is not missing, so it is left out. */
function missing(injuries, teamId) {
  const names = [
    ...new Set(
      (injuries || [])
        .filter((i) => String(i.teamId) === String(teamId) && i.player && /missing/i.test(String(i.type || "")))
        .map((i) => i.player)
    )
  ];
  return names.length ? { n: names.length, names: names.slice(0, NAMES_SHOWN) } : null;
}

/**
 * @param {{ homeId: string|number, awayId: string|number,
 *   home?: { statistics?: object, current?: boolean, rolling?: object },
 *   away?: { statistics?: object, current?: boolean, rolling?: object },
 *   h2hFixtures?: object[], injuries?: object[] }} input
 *   `current`: the statistics are this season's, in this competition. Anything older is not shown as "this season".
 * @returns {object|undefined} undefined when there is nothing worth keeping
 */
export function buildMatchStats({ homeId, awayId, home, away, h2hFixtures, injuries }) {
  const side = (s, venue) => teamStats(s?.current ? s.statistics : null, venue, s?.rolling);
  const out = compact({
    home: side(home, "home"),
    away: side(away, "away"),
    h2h: headToHead(h2hFixtures, homeId),
    missing: compact({ home: missing(injuries, homeId), away: missing(injuries, awayId) })
  });
  if (!Object.keys(out.missing).length) delete out.missing;
  return Object.keys(out).length ? out : undefined;
}
