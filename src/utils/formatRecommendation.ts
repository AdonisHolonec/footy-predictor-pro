import type { TranslateFn } from "../i18n";
import { pickFamily, pickWords } from "../../server-utils/pickWords.js";

/** Market family of a recommended pick: drives the icon and Special Bet diversity. */
export type MarketFamilyKey =
  | "1X2"
  | "DOUBLE_CHANCE"
  | "BTTS"
  | "GOALS"
  | "CORNERS"
  | "CARDS"
  | "SHOTS"
  | "CORRECT_SCORE"
  | "OTHER";

export type FormattedRecommendation = { label: string; familyKey: MarketFamilyKey };

/** A pick with the server's Market Identity Contract. The UI renders it, it never invents a period or a line. */
export type NamedPick = {
  pick?: string | null;
  family?: string | null;
  period?: string | null;
  scope?: string | null;
  bookLine?: number | null;
  line?: number | null;
};

/** Lossless line: 10 → "10", 10.25 → "10.25". `toFixed(1)` once showed 10.25 as the nonexistent "10.3". */
export function formatLineLabel(line: number | null | undefined): string {
  const n = Number(line);
  return Number.isFinite(n) ? String(n) : String(line ?? "");
}

export function resolveMarketFamilyKey(pick: string | null | undefined, family?: string | null): MarketFamilyKey {
  return pickFamily(pick, family);
}

/**
 * The pick in plain words ("Genoa nu pierde") and its family. Every card, dialog and
 * notification calls this; the words live in server-utils/pickWords.js.
 */
export function formatRecommendedPick(
  pick: NamedPick | null | undefined,
  teams: { home: string; away: string } | null,
  t: TranslateFn
): FormattedRecommendation {
  return {
    label: pickWords(pick ?? {}, teams, (key, values) => t(`recommendation.${key}`, values), formatLineLabel),
    familyKey: pickFamily(pick?.pick, pick?.family)
  };
}
