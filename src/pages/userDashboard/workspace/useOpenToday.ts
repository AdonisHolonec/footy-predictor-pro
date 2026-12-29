import { useEffect, useRef, useState } from "react";
import { openToday } from "../../../services/openTodayService";
import type { PredictionRow } from "../../../types";

type Args = {
  userId: string | null;
  accessToken: string | null | undefined;
  /** The plan is known, still valid and onboarding is done. */
  ready: boolean;
  today: string;
  /** The days on screen that the plan covers, counted from today (0). */
  days: number[];
  leagueIds: number[];
  /** Reloads the board from the account. */
  reload: () => Promise<PredictionRow[]>;
};

/**
 * The matches of the day on screen appear by themselves: once per person, day and choice of leagues.
 * Silent on purpose: when nothing is ready yet, the page keeps its own empty state.
 * Returns true while the first answer is on its way.
 */
export function useOpenToday({ userId, accessToken, ready, today, days, leagueIds, reload }: Args): boolean {
  const [opening, setOpening] = useState(false);
  const askedRef = useRef(new Set<string>());
  const latestRef = useRef("");
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  const key = ready && userId && accessToken && leagueIds.length && days.length ? `${userId}|${today}|${days.join(",")}|${[...leagueIds].sort((a, b) => a - b).join(",")}` : "";

  useEffect(() => {
    latestRef.current = key;
    if (!key || !accessToken || askedRef.current.has(key)) {
      // Whatever another day is still waiting for is not what is on screen.
      setOpening(false);
      return;
    }
    askedRef.current.add(key);
    setOpening(true);
    void (async () => {
      try {
        const added = (await Promise.all(days.map((day) => openToday(accessToken, leagueIds, day)))).flat();
        if (!added.length) return;
        // A reload already in flight may have started before the matches were added.
        const shown = new Set((await reloadRef.current()).map((row) => Number(row.id)));
        if (!added.some((id) => shown.has(id))) await reloadRef.current();
      } catch {
        // The button stays the way in.
      } finally {
        if (latestRef.current === key) setOpening(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` carries the days and the leagues; a refreshed token must not ask again
  }, [key]);

  return opening;
}
