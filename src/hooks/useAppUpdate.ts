import { useCallback, useEffect, useState } from "react";
import { newerBuildOnline, runningBuild } from "../utils/appVersion";

export const CHECK_EVERY_MS = 30 * 60 * 1000;
/** Coming back twice within a minute is one return. */
const RETURN_GAP_MS = 60 * 1000;
/** Several releases can go out in one day; a person is told about them once. */
export const QUIET_AFTER_ANSWER_MS = 24 * 60 * 60 * 1000;
const ANSWERED_KEY = "footy:update-answered";

function answeredRecently(now: number): boolean {
  try {
    return now - Number(localStorage.getItem(ANSWERED_KEY) ?? 0) < QUIET_AFTER_ANSWER_MS;
  } catch {
    return false;
  }
}

/**
 * Looks for a newer build when the app comes back to the screen and every half hour in view.
 * Never reloads by itself: a ticket being built would be lost. Closed or not, the newer build
 * loads at the next start anyway.
 */
export function useAppUpdate(reload: () => void = () => window.location.reload()) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const running = runningBuild();
    if (!running.length || ready) return undefined;
    let current = true;
    let checkedAt = Date.now();
    const check = async (gap: number) => {
      const now = Date.now();
      if (document.hidden || now - checkedAt < gap || answeredRecently(now)) return;
      checkedAt = now;
      if ((await newerBuildOnline(running)) && current) setReady(true);
    };
    const onReturn = () => void check(RETURN_GAP_MS);
    document.addEventListener("visibilitychange", onReturn);
    const timer = setInterval(() => void check(0), CHECK_EVERY_MS);
    return () => {
      current = false;
      document.removeEventListener("visibilitychange", onReturn);
      clearInterval(timer);
    };
  }, [ready]);

  const answer = useCallback(() => {
    try {
      localStorage.setItem(ANSWERED_KEY, String(Date.now()));
    } catch {
      /* Without storage the card may come back sooner. */
    }
  }, []);
  const update = useCallback(() => {
    answer();
    reload();
  }, [answer, reload]);
  const later = useCallback(() => {
    answer();
    setReady(false);
  }, [answer]);

  return { ready, update, later };
}
