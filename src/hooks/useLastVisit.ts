import { useCallback, useEffect, useState } from "react";
import { nextVisitState, parseVisitState, type VisitState } from "../utils/lastVisit";

/**
 * The "since your last visit" marker, kept in this browser only (decided
 * 2026-12-17: no account sync). One record per account, "anon" when signed out,
 * so two people sharing a browser never see each other's marker.
 *
 * Activity is recorded on open, every few minutes while visible, and whenever
 * the page is hidden. Becoming visible again after the gap starts a new visit.
 * Storage failures (private mode, quota) degrade to "no marker", never an error.
 */

const ACTIVE_TICK_MS = 5 * 60 * 1000;

const storageKey = (userId?: string | null) => `fp:lastVisit:${userId || "anon"}`;

function read(key: string): VisitState | null {
  try {
    return parseVisitState(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function write(key: string, state: VisitState) {
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // Not persisted: the marker simply resets next time.
  }
}

export function useLastVisit(userId?: string | null) {
  const key = storageKey(userId);
  const [state, setState] = useState<VisitState | null>(null);

  useEffect(() => {
    const touch = () => {
      const next = nextVisitState(read(key), Date.now());
      write(key, next);
      return next;
    };
    setState(touch());

    const onVisibility = () => {
      const next = touch();
      if (document.visibilityState === "visible") setState(next);
    };
    const onPageHide = () => void touch();
    const tick = setInterval(() => {
      if (document.visibilityState !== "hidden") touch();
    }, ACTIVE_TICK_MS);

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [key]);

  const dismiss = useCallback(() => {
    const current = read(key) ?? nextVisitState(null, Date.now());
    const next = { ...current, dismissed: true };
    write(key, next);
    setState(next);
  }, [key]);

  return { since: state?.since ?? null, dismissed: state?.dismissed ?? false, dismiss };
}
