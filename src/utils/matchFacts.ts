import { shinImpliedProbs } from "../../server-utils/advancedMath.js";
import type { TranslateFn } from "../i18n/types";
import type { PredictionRow, TeamStandingsFormSnapshot } from "../types";
import { countOf, decimal } from "./countWords";
import { favouriteSide, readChances, type MatchChances } from "./matchChances";
import { chanceWords } from "./todayDeck";

/** Points between the two sides below which the favourite is only a slight one. */
const SLIGHT_GAP = 20;
/** From this chance on, the favourite is a clear one. */
const CLEAR_CHANCE = 60;
/** Largest difference, in points, still called "the same view" as the market. */
const SAME_VIEW = 5;

/** The match in one line, from the three chances. */
export function matchHeadline(match: PredictionRow, chances: MatchChances, t: TranslateFn): string {
  const words = chanceWords(chances);
  if (words.kind === "level") return t("detail.headLevel");
  if (words.kind === "draw") return t("detail.headDraw");
  const other = words.side === "home" ? "away" : "home";
  const team = match.teams[words.side];
  if (chances[words.side] >= CLEAR_CHANCE) return t("detail.headClear", { team });
  return t(chances[words.side] - chances[other] < SLIGHT_GAP ? "detail.headSlight" : "detail.headFavourite", { team });
}

/** The market's chances without its margin, read the way the public pages do; null when a price is missing. */
export function marketChances(odds: PredictionRow["odds"]): MatchChances | null {
  const fair = odds ? shinImpliedProbs(odds.home, odds.draw, odds.away) : null;
  return fair && { home: fair.p1 * 100, draw: fair.pX * 100, away: fair.p2 * 100 };
}

/** "Chelsea are 10th and score 1.9 goals per match": per match, so teams with different fixtures compare. */
function standing(team: string, snap: TeamStandingsFormSnapshot | null | undefined, side: "scored" | "conceded", t: TranslateFn, locale: string) {
  const count = side === "scored" ? snap?.goalsFor : snap?.goalsAgainst;
  if (snap?.rank == null || count == null || !snap.played) return null;
  return t(side === "scored" ? "detail.factScored" : "detail.factConceded", { team, rank: snap.rank, avg: decimal(count / snap.played, locale) });
}

/** The latest results counted, for when there is no run worth naming. */
function recentForm(form: string | null | undefined, t: TranslateFn) {
  const letters = String(form ?? "").toUpperCase().replace(/[^WDL]/g, "");
  if (letters.length < 5) return null;
  const n = (letter: string) => letters.split(letter).length - 1;
  return t("insights.form", {
    matches: countOf(letters.length, "matches", t),
    wins: countOf(n("W"), "wins", t),
    draws: countOf(n("D"), "draws", t),
    losses: countOf(n("L"), "losses", t)
  });
}

/** One team in plain sentences: its place, its record on this ground, the run it is on. */
function teamStory(match: PredictionRow, side: "home" | "away", standingOf: "scored" | "conceded", t: TranslateFn, locale: string): string {
  const team = match.teams[side];
  const stats = match.matchStats?.[side];
  const venue = stats?.venue;
  const run = stats?.run;
  const place = standing(team, match.teamContext?.[side], standingOf, t, locale);
  const record = [
    venue && venue.played > 0
      ? t(`insights.venue.${side}`, {
          wins: countOf(venue.won, "wins", t),
          draws: countOf(venue.drawn, "draws", t),
          losses: countOf(venue.lost, "losses", t)
        })
      : null,
    run ? t(`insights.run.${run.kind}`, { team, matches: countOf(run.n, "matches", t) }) : recentForm(match.teamContext?.[side]?.form, t)
  ]
    .filter(Boolean)
    .join(" ");
  if (place) return [place, record].filter(Boolean).join(" ");
  // Without its place in the table nothing has named the team yet.
  return record && `${team}: ${record[0].toLowerCase()}${record.slice(1)}`;
}

/**
 * The match in up to three short paragraphs: the favourite, the other side, then what
 * we expect and how the market sees it. A sentence is left out when its data is missing.
 */
export function matchStory(match: PredictionRow, t: TranslateFn, locale: string): string[] {
  const chances = readChances(match.probs);
  const top = favouriteSide(chances);
  const other = top === "home" ? "away" : "home";
  const total = match.explanation?.expectedGoals;
  const market = marketChances(match.odds);

  let view: string | null = null;
  if (chances && market) {
    const gaps = { home: market.home - chances.home, draw: market.draw - chances.draw, away: market.away - chances.away };
    if (Object.values(gaps).every((g) => Math.abs(g) <= SAME_VIEW)) view = t("detail.marketSame");
    else if (Math.abs(gaps[top]) > SAME_VIEW) view = t(gaps[top] > 0 ? "detail.marketMore" : "detail.marketLess", { team: match.teams[top] });
  }
  const expected = total != null && Number.isFinite(Number(total)) ? t("detail.factGoals", { n: decimal(Number(total), locale) }) : null;

  return [
    teamStory(match, top, "scored", t, locale),
    teamStory(match, other, "conceded", t, locale),
    [expected, view].filter(Boolean).join(" ")
  ].filter(Boolean);
}
