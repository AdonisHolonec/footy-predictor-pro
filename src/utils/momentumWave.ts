import type { MomentumHistoryPoint, MomentumRawStats } from "../types";

/**
 * MOMENTUM AS A WAVE: who is pressing, minute by minute.
 *
 * The provider sends totals, never a per-minute pressure. Two readings a few minutes apart
 * still say what each side did in between, so every shot and corner lifts its side's level and
 * the level then fades, the way pressure does on the pitch. The curve above the line is the
 * home side, below it the away side.
 *
 * Nothing is drawn where nothing was observed: a long gap between readings says how much
 * happened, not when, so those minutes stay empty.
 */

/** What an action is worth. Each is counted on top of the ones it is part of: a shot on target from the box is 1 + 1.5 + 1. */
const ACTIONS: ReadonlyArray<[keyof MomentumRawStats, number]> = [
  ["shotsTotal", 1],
  ["shotsOnTarget", 1.5],
  ["shotsInsideBox", 1],
  ["corners", 0.75]
];
/** Minutes in which a lift falls to about a third. */
const FADE_MINUTES = 4;
/** Readings further apart than this say what happened, but not when. */
const MAX_GAP_MINUTES = 10;
/** The level that fills three quarters of a half: one good chance and a corner. */
const FULL_LEVEL = 4;
/** A reading older than this says nothing about now. */
const FRESH_MINUTES = 5;
/** Below this the match is level, whoever is a hair ahead. */
export const LEVEL_BAND = 0.15;

/** One minute of the wave: -1 (away camped in their half) to 1 (home). */
export type WavePoint = { minute: number; value: number };

const count = (stats: MomentumRawStats | undefined, key: keyof MomentumRawStats) => {
  const value = stats?.[key];
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
};

/** What one side did between two readings. Never negative: the provider sometimes revises a total down. */
const lift = (before: MomentumRawStats | undefined, after: MomentumRawStats) =>
  ACTIONS.reduce((sum, [key, worth]) => sum + Math.max(0, count(after, key) - count(before, key)) * worth, 0);

/** Every reading known about the match, one per minute; the first list wins a tie. */
export function mergeReadings(...lists: Array<MomentumHistoryPoint[] | undefined>): MomentumHistoryPoint[] {
  const byMinute = new Map<number, MomentumHistoryPoint>();
  for (const point of lists.flatMap((list) => list ?? [])) {
    if (Number.isFinite(point?.minute) && point.raw?.home && point.raw?.away && !byMinute.has(point.minute)) {
      byMinute.set(point.minute, point);
    }
  }
  return [...byMinute.values()].sort((a, b) => a.minute - b.minute);
}

/** The last one, or undefined. */
export const lastOf = <T,>(items: readonly T[] | undefined): T | undefined => items?.[items.length - 1];

/** The average of each minute with its two neighbours on either side: readings come minutes apart, the match does not. */
const soften = (run: WavePoint[]): WavePoint[] =>
  run.map(({ minute }, i) => {
    const near = run.slice(Math.max(0, i - 2), i + 3);
    return { minute, value: near.reduce((sum, p) => sum + p.value, 0) / near.length };
  });

/** The observed stretches of the wave, each an unbroken run of minutes. */
export function momentumWave(readings: MomentumHistoryPoint[]): WavePoint[][] {
  const runs: WavePoint[][] = [];
  const fade = Math.exp(-1 / FADE_MINUTES);
  let level = 0;
  // Every counter stands at zero at kickoff, so the first reading has a predecessor too.
  let before: { minute: number; raw?: MomentumHistoryPoint["raw"] } = { minute: 0 };
  let run: WavePoint[] | null = [{ minute: 0, value: 0 }];
  for (const reading of readings) {
    const minutes = reading.minute - before.minute;
    if (minutes > MAX_GAP_MINUTES) {
      if (run && run.length > 1) runs.push(run);
      level = 0;
      run = [{ minute: reading.minute, value: 0 }];
    } else if (minutes > 0) {
      const perMinute = (lift(before.raw?.home, reading.raw.home) - lift(before.raw?.away, reading.raw.away)) / minutes;
      for (let minute = before.minute + 1; minute <= reading.minute; minute += 1) {
        level = level * fade + perMinute;
        run?.push({ minute, value: Math.tanh(level / FULL_LEVEL) });
      }
    }
    before = reading;
  }
  if (run && run.length > 1) runs.push(run);
  return runs.map(soften);
}

export type Pressing = { side: "home" | "away" | "level"; since: number | null };

/** The wave's last point, when it still speaks about the present of a match in this minute. */
export function waveNow(runs: WavePoint[][], minute: number): WavePoint | null {
  const last = lastOf(lastOf(runs));
  return last && minute - last.minute <= FRESH_MINUTES ? last : null;
}

/** Who is pressing now, and since when. Null when the wave does not reach the present. */
export function pressingNow(runs: WavePoint[][], minute: number): Pressing | null {
  const run = lastOf(runs);
  const now = waveNow(runs, minute);
  if (!run || !now) return null;
  if (Math.abs(now.value) < LEVEL_BAND) return { side: "level", since: null };
  const sign = Math.sign(now.value);
  let since = now.minute;
  for (let i = run.length - 1; i >= 0 && run[i].value * sign >= LEVEL_BAND; i -= 1) since = run[i].minute;
  return { side: sign > 0 ? "home" : "away", since };
}

/**
 * A smooth SVG path through the points (monotone cubic): the slope at a point is shared by the
 * two pieces that meet there, and it is flat at a peak, so the line never overshoots a point.
 */
export function smoothPath(points: ReadonlyArray<readonly [number, number]>): string {
  const slope = (i: number) => (points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]);
  const tangent = points.map((_, i) => {
    if (i === 0 || i === points.length - 1) return points.length > 1 ? slope(Math.max(0, i - 1)) : 0;
    const [before, after] = [slope(i - 1), slope(i)];
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
  return points
    .map(([x, y], i) => {
      if (i === 0) return `M${x.toFixed(1)},${y.toFixed(1)}`;
      const [px, py] = points[i - 1];
      const third = (x - px) / 3;
      const near = (n: number) => n.toFixed(1);
      return `C${near(px + third)},${near(py + tangent[i - 1] * third)} ${near(x - third)},${near(y - tangent[i] * third)} ${near(x)},${near(y)}`;
    })
    .join(" ");
}
