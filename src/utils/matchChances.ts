import { wholePercents } from "../../server-utils/publicPages/publicPageFormat.js";
import type { TranslateFn } from "../i18n/types";
import type { PredictionRow } from "../types";

export type MatchChances = { home: number; draw: number; away: number };

/** The model's three match chances, or null when any is missing: a gap is never drawn as zero. */
export function readChances(probs: PredictionRow["probs"] | null | undefined): MatchChances | null {
  if (probs?.p1 == null || probs.pX == null || probs.p2 == null) return null;
  const chances = { home: Number(probs.p1), draw: Number(probs.pX), away: Number(probs.p2) };
  const values = Object.values(chances);
  return values.every((v) => Number.isFinite(v) && v >= 0) && values.some((v) => v > 0) ? chances : null;
}

/** "Hull City 19%, Egal 21%, Liverpool 60%": what every drawing of the chances says aloud. */
export function chancesSpoken(teams: PredictionRow["teams"], chances: MatchChances, t: TranslateFn): string {
  const shown = wholePercents(chances);
  return `${teams.home} ${shown.home}%, ${t("match.liveWinDraw")} ${shown.draw}%, ${teams.away} ${shown.away}%`;
}

/** The side with the better chance; the hosts when nothing separates them. */
export const favouriteSide = (chances: MatchChances | null): "home" | "away" =>
  chances && chances.away > chances.home ? "away" : "home";
