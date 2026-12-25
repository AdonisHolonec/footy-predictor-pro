import type { PredictionRow } from "../types";
import { isFinalStatus } from "../components/matchCard/derivations";
import { isFixtureInPlay } from "./appUtils";
import { readChances, type MatchChances } from "./matchChances";
import { beatsMinimumPrice, comparePrice } from "./priceComparison";

const DECK_SIZE = 6;
const LIST_SIZE = 8;

const isUpcoming = (row: PredictionRow) => !isFixtureInPlay(row.status) && !isFinalStatus(row.status);
const topChance = (row: PredictionRow) => {
  const chances = readChances(row.probs);
  return chances ? Math.max(...Object.values(chances)) : 0;
};

/** Cards to flick through: picks at a good price first, then the clearest favourites. */
export function todayDeck(rows: PredictionRow[]): PredictionRow[] {
  return rows
    .filter((row) => isUpcoming(row) && !row.insufficientData && topChance(row) > 0)
    .sort((a, b) => Number(beatsMinimumPrice(b)) - Number(beatsMinimumPrice(a)) || topChance(b) - topChance(a))
    .slice(0, DECK_SIZE);
}

export type PriceNews = { status: "found"; row: PredictionRow; odd: number; minOdd: number } | { status: "none" };

/**
 * What the day's prices say. Null when nothing could be checked (all kicked off,
 * no odds, or a plan that hides the exact confidence): silence is not "none".
 */
export function priceNews(rows: PredictionRow[]): PriceNews | null {
  const checked = rows.filter(isUpcoming).flatMap((row) => {
    const price = comparePrice(row);
    return price ? [{ row, price }] : [];
  });
  if (!checked.length) return null;
  for (const { row, price } of checked) {
    if (price.status === "edge") return { status: "found", row, odd: price.odd, minOdd: price.minOdd };
  }
  return { status: "none" };
}

export type LeagueGroup = { league: string; rows: PredictionRow[] };

/** What is still to come, by league, in kickoff order. */
export const upcomingByLeague = (rows: PredictionRow[]) => groupByLeague(rows.filter(isUpcoming).slice(0, LIST_SIZE));

/** The rows by league, keeping their order within a league and between leagues. */
export function groupByLeague(rows: PredictionRow[]): LeagueGroup[] {
  const groups = new Map<string, LeagueGroup>();
  for (const row of rows) {
    const key = String(row.leagueId ?? row.league);
    const group = groups.get(key) ?? { league: row.league, rows: [] };
    group.rows.push(row);
    groups.set(key, group);
  }
  return [...groups.values()];
}

/** Finished matches, once the upcoming ones no longer fill the list. */
export function finishedToday(rows: PredictionRow[]): PredictionRow[] {
  const free = LIST_SIZE - rows.filter(isUpcoming).length;
  return free > 0 ? rows.filter((r) => isFinalStatus(r.status)).slice(0, free) : [];
}

/** Simple shares people say out loud, as [wins, matches]. */
const SHARES: [number, number][] = [[1, 3], [2, 5], [1, 2], [3, 5], [2, 3], [3, 4], [4, 5], [9, 10]];
/** Closer than this, in points, neither team is called the favourite. */
const LEVEL_GAP = 5;

export type ChanceWords = { kind: "level" } | { kind: "draw" } | { kind: "side"; side: "home" | "away"; wins: number; of: number };

export function chanceWords(chances: MatchChances): ChanceWords {
  const total = chances.home + chances.draw + chances.away;
  const pct = (v: number) => (v / total) * 100;
  if (chances.draw > Math.max(chances.home, chances.away)) return { kind: "draw" };
  if (Math.abs(pct(chances.home) - pct(chances.away)) < LEVEL_GAP) return { kind: "level" };
  const side = chances.home > chances.away ? "home" : "away";
  const share = pct(chances[side]) / 100;
  const [wins, of] = SHARES.reduce((a, b) => (Math.abs(b[0] / b[1] - share) < Math.abs(a[0] / a[1] - share) ? b : a));
  return { kind: "side", side, wins, of };
}
