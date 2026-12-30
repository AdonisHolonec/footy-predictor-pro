import { describe, expect, it } from "vitest";
import type { MomentumHistoryPoint, MomentumRawStats } from "../types";
import { mergeReadings, momentumWave, pressingNow, smoothPath } from "./momentumWave";

const side = (over: Partial<MomentumRawStats> = {}): MomentumRawStats => ({
  possession: 50, shotsTotal: 0, shotsOnTarget: 0, corners: 0, yellowCards: 0, redCards: 0, ...over
});
const at = (minute: number, home: Partial<MomentumRawStats> = {}, away: Partial<MomentumRawStats> = {}): MomentumHistoryPoint => ({
  minute,
  raw: { home: side(home), away: side(away) }
});
const valueAt = (runs: ReturnType<typeof momentumWave>, minute: number) => runs.flat().find((p) => p.minute === minute)?.value;

describe("the momentum wave", () => {
  it("rises for the side that attacked between two readings, then fades when nothing happens", () => {
    const runs = momentumWave([at(3), at(6, { shotsTotal: 2, shotsOnTarget: 1 }), at(9, { shotsTotal: 2, shotsOnTarget: 1 }), at(15, { shotsTotal: 2, shotsOnTarget: 1 })]);
    expect(runs).toHaveLength(1);
    expect(valueAt(runs, 1)).toBe(0);
    expect(valueAt(runs, 6)!).toBeGreaterThan(0.3);
    expect(valueAt(runs, 9)!).toBeLessThan(valueAt(runs, 6)!);
    expect(valueAt(runs, 15)!).toBeLessThan(0.15);
  });

  it("follows the initiative, not the totals: a side far ahead on shots can still be under pressure", () => {
    const runs = momentumWave([
      at(5, { shotsTotal: 6, shotsOnTarget: 3 }),
      at(15, { shotsTotal: 6, shotsOnTarget: 3 }),
      at(18, { shotsTotal: 6, shotsOnTarget: 3 }, { shotsTotal: 3, shotsOnTarget: 2, corners: 1 })
    ]);
    expect(valueAt(runs, 5)!).toBeGreaterThan(0);
    expect(valueAt(runs, 18)!).toBeLessThan(-0.5);
    expect(pressingNow(runs, 18)).toMatchObject({ side: "away" });
  });

  it("is symmetric, and stays between -1 and 1 however much happens", () => {
    const home = momentumWave([at(3, { shotsTotal: 40, shotsOnTarget: 40, corners: 20 })]);
    const away = momentumWave([at(3, {}, { shotsTotal: 40, shotsOnTarget: 40, corners: 20 })]);
    expect(valueAt(home, 3)).toBeCloseTo(-valueAt(away, 3)!);
    expect(valueAt(home, 3)!).toBeLessThanOrEqual(1);
  });

  it("draws nothing over minutes nobody observed", () => {
    expect(momentumWave([at(60, { shotsTotal: 9 })])).toEqual([]);
    const runs = momentumWave([at(3), at(6), at(40, { shotsTotal: 9 }), at(43, { shotsTotal: 10 })]);
    expect(runs.map((run) => [run[0].minute, run[run.length - 1].minute])).toEqual([[0, 6], [40, 43]]);
    expect(momentumWave([])).toEqual([]);
    expect(pressingNow([], 10)).toBeNull();
  });

  it("a total revised down is not an attack by the other side", () => {
    expect(valueAt(momentumWave([at(3, { shotsTotal: 2 }), at(6, { shotsTotal: 1 })]), 6)!).toBeGreaterThan(0);
  });

  it("says since when one side presses, and calls a level match level", () => {
    const quiet = [at(3), at(6), at(9)];
    expect(pressingNow(momentumWave(quiet), 9)).toEqual({ side: "level", since: null });
    const now = pressingNow(momentumWave([...quiet, at(12, { shotsTotal: 2, shotsOnTarget: 2 }), at(15, { shotsTotal: 5, shotsOnTarget: 4 })]), 16);
    expect(now?.side).toBe("home");
    expect(now!.since!).toBeGreaterThanOrEqual(9);
    expect(now!.since!).toBeLessThanOrEqual(12);
  });

  it("old readings never speak about now", () => {
    const runs = momentumWave([at(3), at(6, { shotsTotal: 4, shotsOnTarget: 3 })]);
    expect(pressingNow(runs, 8)).toMatchObject({ side: "home" });
    expect(pressingNow(runs, 40)).toBeNull();
  });

  it("joins recorded and own readings by minute, in order, dropping unreadable ones", () => {
    const broken = { minute: 7 } as unknown as MomentumHistoryPoint;
    const merged = mergeReadings([at(9, { shotsTotal: 1 }), at(3)], [at(9, { shotsTotal: 5 }), broken, at(12)], undefined);
    expect(merged.map((p) => [p.minute, p.raw.home.shotsTotal])).toEqual([[3, 0], [9, 1], [12, 0]]);
  });

  it("the drawn line passes through every point and never beyond one", () => {
    const path = smoothPath([[0, 50], [10, 20], [20, 60]]);
    expect(path).toBe("M0.0,50.0 C3.3,40.0 6.7,20.0 10.0,20.0 C13.3,20.0 16.7,46.7 20.0,60.0");
    expect(smoothPath([[5, 5]])).toBe("M5.0,5.0");
  });
});
