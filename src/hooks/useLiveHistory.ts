import { useEffect, useState } from "react";
import type { MomentumHistoryPoint } from "../types";
import { fetchWithAuth } from "../utils/apiAuth";

/**
 * The readings of this match recorded before this person opened the app, asked for once when
 * the live card opens. A failure only means the wave starts with their own readings.
 */
export function useLiveHistory(fixtureId: number): MomentumHistoryPoint[] {
  const [found, setFound] = useState<{ id: number; points: MomentumHistoryPoint[] } | null>(null);
  useEffect(() => {
    let current = true;
    fetchWithAuth(`/api/fixtures?view=live-history&id=${fixtureId}`)
      .then((res) => res.json())
      .then((body: { points?: MomentumHistoryPoint[] }) => {
        if (current && Array.isArray(body?.points)) setFound({ id: fixtureId, points: body.points });
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [fixtureId]);
  return found?.id === fixtureId ? found.points : NONE;
}

const NONE: MomentumHistoryPoint[] = [];
