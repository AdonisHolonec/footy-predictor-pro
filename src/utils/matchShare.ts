import { CANONICAL_ORIGIN, leagueById, matchPath } from "../../server-utils/publicPages/publicPagePaths.js";
import type { Locale } from "../i18n";
import type { PredictionRow } from "../types";

/**
 * The match's public page, or null when it has none: only some leagues have pages,
 * and a prediction saved at or after kickoff is never published.
 */
export function matchShareUrl(row: PredictionRow & { savedAt?: string }, locale: Locale, now = Date.now()): string | null {
  const savedAt = row.savedAt ? Date.parse(row.savedAt) : now;
  if (!leagueById(row.leagueId) || !(savedAt < Date.parse(row.kickoff))) return null;
  return CANONICAL_ORIGIN + matchPath({ home: row.teams.home, away: row.teams.away, id: row.id }, locale);
}
