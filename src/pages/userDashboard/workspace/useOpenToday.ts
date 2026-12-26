import { useEffect, useRef, useState } from "react";
import { openToday } from "../../../services/openTodayService";
import type { PredictionRow } from "../../../types";

type Args = {
  userId: string | null;
  accessToken: string | null | undefined;
  /** The plan is known, still valid, onboarding is done and today is the day on screen. */
  ready: boolean;
  today: string;
  leagueIds: number[];
  /** Reloads the board from the account. */
  reload: () => Promise<PredictionRow[]>;
};

/**
 * Today's matches appear by themselves: once per person, day and choice of leagues.
 * Silent on purpose: when nothing is ready yet, the page keeps its own empty state.
 * Returns true while the first answer is on its way.
 */
export function useOpenToday({ userId, accessToken, ready, today, leagueIds, reload }: Args): boolean {
  const [opening, setOpening] = useState(false);
  const doneRef = useRef("");
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  const key = ready && userId && accessToken && leagueIds.length ? `${userId}|${today}|${[...leagueIds].sort((a, b) => a - b).join(",")}` : "";

  useEffect(() => {
    if (!key || !accessToken || doneRef.current === key) return;
    doneRef.current = key;
    setOpening(true);
    void (async () => {
      try {
        const added = await openToday(accessToken, leagueIds);
        if (!added.length) return;
        // A reload already in flight may have started before the matches were added.
        const shown = new Set((await reloadRef.current()).map((row) => Number(row.id)));
        if (!added.some((id) => shown.has(id))) await reloadRef.current();
      } catch {
        // The button stays the way in.
      } finally {
        if (doneRef.current === key) setOpening(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` carries the leagues; a refreshed token must not ask again
  }, [key]);

  return opening;
}
