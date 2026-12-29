import { useEffect, useState } from "react";

/** One prediction run in flight: when it started and the longest it should take. */
export type PredictRun = { startedAt: number; estimateMs: number; matches: number };

/*
  Measured in production on 29 Dec 2026 (predict.timing): 3 matches 8.6 s, 18 matches
  49 s, 32 matches 89 s, so about 2.7 s a match. Rounded up, with room for preparing the
  day, because the countdown promises the longest wait and not the average one.
*/
const DAY_MS = 8_000;
const MATCH_MS = 3_000;
/** The server never calculates more than this many matches for a day (`limit` in usePredictFlow). */
export const MATCHES_PER_DAY = 50;
/** Reading what is already calculated, with nothing to compute. */
const SAVED_ONLY_MS = 6_000;

export function estimatePredictMs({ matches, days, savedOnly }: { matches: number; days: number; savedOnly: boolean }): number {
  if (savedOnly) return SAVED_ONLY_MS;
  return days * DAY_MS + Math.min(matches, days * MATCHES_PER_DAY) * MATCH_MS;
}

/** "1:24" */
export function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/**
 * The time left in a run, ticking on the run's own seconds so every surface shows the
 * same number. `time` is null once the estimate is used up and the run still goes on:
 * the surface then says "almost done" instead of sitting on 0:00.
 */
export function usePredictCountdown(run: PredictRun | null): { time: string | null; share: number } {
  const [, tick] = useState(0);
  const startedAt = run?.startedAt ?? null;

  useEffect(() => {
    if (startedAt === null) return;
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      timer = setTimeout(() => {
        tick((n) => n + 1);
        next();
      }, 1000 - ((Date.now() - startedAt) % 1000));
    };
    next();
    return () => clearTimeout(timer);
  }, [startedAt]);

  if (!run) return { time: null, share: 0 };
  const total = Math.ceil(run.estimateMs / 1000);
  const seconds = total - Math.floor((Date.now() - run.startedAt) / 1000);
  return seconds > 0 ? { time: clock(seconds), share: seconds / total } : { time: null, share: 0 };
}
