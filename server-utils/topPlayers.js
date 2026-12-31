/**
 * The best players of a match being played, from the ratings that come in the `/fixtures?ids=`
 * row. No provider call of its own.
 *
 * A rating says little in the first minutes, when everyone still holds the starting value, and
 * the bench carries one too: so nothing is said before a quarter of an hour, and only of players
 * who are or have been on the pitch. Goals and assists are counted from the match's own events,
 * the ones shown beside this list, so the two can never disagree.
 */

const FROM_MINUTE = 15;
const PER_TEAM = 3;
const COUNTED_GOALS = new Set(["normal goal", "penalty"]);

const list = (value) => (Array.isArray(value) ? value : []);
const lower = (value) => String(value ?? "").toLowerCase();
/** Kicks of a penalty shoot-out arrive as goals too, but decide the winner, not the score. */
const isScoredGoal = (event) => lower(event?.type) === "goal" && COUNTED_GOALS.has(lower(event.detail)) && !lower(event.comments).includes("shootout");
const better = (a, b) => b.rating - a.rating || b.goals - a.goals || b.assists - a.assists || a.name.localeCompare(b.name);

/** @returns {{best: "home"|"away", home: object[], away: object[]} | null} null when either side has no ratings */
export function topPlayers(row) {
  if (!(Number(row?.fixture?.status?.elapsed) >= FROM_MINUTE)) return null;
  const goals = list(row.events).filter(isScoredGoal);
  const timesIn = (role, id) => goals.filter((e) => id != null && e?.[role]?.id === id).length;

  const teamOf = (teamId) =>
    list(list(row.players).find((team) => team?.team?.id != null && team.team.id === teamId)?.players)
      .map((entry) => {
        const player = entry?.player;
        const games = entry?.statistics?.[0]?.games;
        const rating = Number(games?.rating);
        const played = Number(games?.minutes) > 0 || games?.substitute === false;
        if (!player?.name || !played || !(rating > 0 && rating <= 10)) return null;
        return { name: player.name, rating, goals: timesIn("player", player.id), assists: timesIn("assist", player.id) };
      })
      .filter(Boolean)
      .sort(better)
      .slice(0, PER_TEAM);

  const home = teamOf(row.teams?.home?.id);
  const away = teamOf(row.teams?.away?.id);
  if (!home.length || !away.length) return null;
  return { best: better(home[0], away[0]) <= 0 ? "home" : "away", home, away };
}
