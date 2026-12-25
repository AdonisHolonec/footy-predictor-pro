import type { TranslateFn } from "../i18n/types";
import type { PredictionRow, TeamStandingsFormSnapshot } from "../types";
import { readChances, type MatchChances } from "./matchChances";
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

/** The market's chances without its margin, or null when a price is missing. */
export function marketChances(odds: PredictionRow["odds"]): MatchChances | null {
  const prices = [odds?.home, odds?.draw, odds?.away].map(Number);
  if (!prices.every((p) => Number.isFinite(p) && p > 1)) return null;
  const [home, draw, away] = prices.map((p) => 1 / p);
  const sum = home + draw + away;
  return { home: (home / sum) * 100, draw: (draw / sum) * 100, away: (away / sum) * 100 };
}

/** Romanian puts "de" between a number and its noun from 20 up, except after 01–19. */
const goals = (n: number, t: TranslateFn) => {
  const tail = n % 100;
  if (n === 1) return t("detail.goalsOne");
  return t(n >= 20 && (tail === 0 || tail >= 20) ? "detail.goalsDe" : "detail.goalsMany", { n });
};

function standing(team: string, snap: TeamStandingsFormSnapshot | null | undefined, side: "scored" | "conceded", t: TranslateFn) {
  const count = side === "scored" ? snap?.goalsFor : snap?.goalsAgainst;
  if (snap?.rank == null || count == null) return null;
  return t(side === "scored" ? "detail.factScored" : "detail.factConceded", { team, rank: snap.rank, goals: goals(count, t) });
}

/** Up to four short facts behind the chances. Each one is left out when its data is missing. */
export function matchFacts(match: PredictionRow, t: TranslateFn, locale: string): string[] {
  const chances = readChances(match.probs);
  const top = chances && chances.away > chances.home ? "away" : "home";
  const other = top === "home" ? "away" : "home";
  const total = match.explanation?.expectedGoals;
  const market = marketChances(match.odds);

  let view: string | null = null;
  if (chances && market) {
    const gaps = { home: market.home - chances.home, draw: market.draw - chances.draw, away: market.away - chances.away };
    if (Object.values(gaps).every((g) => Math.abs(g) <= SAME_VIEW)) view = t("detail.marketSame");
    else if (Math.abs(gaps[top]) > SAME_VIEW) view = t(gaps[top] > 0 ? "detail.marketMore" : "detail.marketLess", { team: match.teams[top] });
  }

  return [
    total != null && Number.isFinite(Number(total))
      ? t("detail.factGoals", { n: Number(total).toLocaleString(locale === "ro" ? "ro-RO" : "en-GB", { maximumFractionDigits: 1 }) })
      : null,
    standing(match.teams[top], match.teamContext?.[top], "scored", t),
    standing(match.teams[other], match.teamContext?.[other], "conceded", t),
    view
  ].filter((fact): fact is string => fact != null);
}
