/**
 * What the live capture already knows about one match, as readings a chart can use.
 *
 * Read-only and cheap: one HGETALL, asked for when somebody opens a match's live card. The
 * snapshots were written by whoever had the app open (liveCaptureStore), so a person who
 * opens at 60' sees the readings others brought in, not a match that starts at 60'.
 */
import { liveCaptureFixtureKey } from "./liveCaptureStore.js";

const COUNTERS = ["possession", "shotsTotal", "shotsOnTarget", "corners", "yellowCards", "redCards", "shotsInsideBox", "expectedGoals"];

const side = (snapshot, suffix) => Object.fromEntries(COUNTERS.map((name) => [name, snapshot[`${name}${suffix}`] ?? null]));

/** One reading per minute, in order; the first one of a minute wins. */
export function historyFromSnapshots(hash) {
  const byMinute = new Map();
  const snapshots = Object.entries(hash ?? {})
    // `M:` = time slots, `C:` = the reading right after a goal or a red card.
    .filter(([field, value]) => /^[MC]:/.test(field) && value && typeof value === "object")
    .map(([, value]) => value)
    .filter((s) => Number.isFinite(s.elapsedMinute) && Number.isFinite(s.shotsTotalHome) && Number.isFinite(s.shotsTotalAway))
    .sort((a, b) => a.elapsedMinute - b.elapsedMinute || a.capturedAtMs - b.capturedAtMs);
  for (const s of snapshots) {
    if (!byMinute.has(s.elapsedMinute)) {
      byMinute.set(s.elapsedMinute, { minute: s.elapsedMinute, raw: { home: side(s, "Home"), away: side(s, "Away") } });
    }
  }
  return [...byMinute.values()];
}

export async function readLiveHistory(kv, fixtureId) {
  return historyFromSnapshots(await kv.hgetall(liveCaptureFixtureKey(fixtureId)));
}
