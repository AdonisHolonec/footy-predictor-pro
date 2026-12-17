import type { HistoryEntry, HistoryStats } from "../types";
import { historyStatsFromRows } from "./historyStats";

/**
 * "Since your last visit" (UX redesign, decided 2026-12-17: Home summary,
 * stored in the browser). Pure logic; useLastVisit owns the storage.
 *
 * A VISIT is a run of activity with no gap longer than VISIT_GAP_MS. Coming
 * back after the gap starts a new visit, and its marker (`since`) is the last
 * activity of the previous one. The marker stays fixed for the whole visit, so
 * the summary does not shrink while the user is reading it.
 */

/** Longer than this without activity and the next open is a new visit. */
export const VISIT_GAP_MS = 30 * 60 * 1000;

/**
 * History rows carry no settlement time, only kickoff. A match counts as
 * "finished since the visit" when kickoff + this duration is after the marker
 * and it is already graded: regulation plus stoppage and half-time, rounded up.
 */
export const MATCH_DURATION_MS = 2 * 60 * 60 * 1000;

export type VisitState = {
  /** Last moment the app was active in this browser. */
  lastActiveAt: string;
  /** Marker for the current visit: the previous visit's last activity, or null on the first visit. */
  since: string | null;
  /** The user closed the summary for this visit. */
  dismissed: boolean;
};

const toMs = (value: unknown): number | null => {
  if (typeof value !== "string") return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
};

/** Storage is user-controlled input: anything malformed means "no record". */
export function parseVisitState(raw: string | null): VisitState | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (toMs(record.lastActiveAt) === null) return null;
  return {
    lastActiveAt: String(record.lastActiveAt),
    since: toMs(record.since) === null ? null : String(record.since),
    dismissed: record.dismissed === true
  };
}

export function nextVisitState(prev: VisitState | null, nowMs: number): VisitState {
  const now = new Date(nowMs).toISOString();
  const lastMs = prev ? toMs(prev.lastActiveAt) : null;
  if (prev && lastMs !== null && nowMs - lastMs <= VISIT_GAP_MS) {
    return { lastActiveAt: now, since: prev.since, dismissed: prev.dismissed };
  }
  // New visit. A last activity in the future (clock moved back) is not a marker.
  const since = lastMs !== null && lastMs < nowMs ? prev!.lastActiveAt : null;
  return { lastActiveAt: now, since, dismissed: false };
}

export type SinceVisitSummary = {
  /** Graded matches that ended after the marker. */
  finished: number;
  /** Their outcomes, counted exactly as the Results page counts them. */
  stats: HistoryStats;
};

export function summarizeSinceVisit(history: HistoryEntry[], sinceMs: number, nowMs: number): SinceVisitSummary {
  const rows = (history || []).filter((entry) => {
    const kickoffMs = toMs(entry?.kickoff);
    if (kickoffMs === null) return false;
    const graded = typeof entry.validation === "string" && entry.validation !== "pending";
    return graded && kickoffMs + MATCH_DURATION_MS > sinceMs && kickoffMs <= nowMs;
  });
  return { finished: rows.length, stats: historyStatsFromRows(rows) };
}
