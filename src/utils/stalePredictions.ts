import type { PredictionRow } from "../types";

const savedMs = (row: { savedAt?: string | null }) => {
  const ms = Date.parse(String(row.savedAt ?? ""));
  return Number.isFinite(ms) ? ms : null;
};

/** The server holds a later prediction of the same match than this one. */
export const isNewerPrediction = (server: { savedAt?: string | null }, local: { savedAt?: string | null }): boolean => {
  const theirs = savedMs(server);
  return theirs !== null && theirs > (savedMs(local) ?? 0);
};

/**
 * Names the matches on screen whose prediction was recalculated since this device kept
 * it, as one string; empty when the list is up to date. The list is kept locally and the
 * match detail is read from the server, so without this the two show different picks.
 */
export function outdatedPredictionsKey(
  shown: readonly PredictionRow[],
  history: ReadonlyArray<{ id: number; savedAt?: string | null }>
): string {
  const latest = new Map(history.map((row) => [Number(row.id), row]));
  return shown
    .filter((row) => {
      const server = latest.get(Number(row.id));
      return server !== undefined && isNewerPrediction(server, row);
    })
    .map((row) => `${row.id}@${latest.get(Number(row.id))!.savedAt}`)
    .sort()
    .join("|");
}
