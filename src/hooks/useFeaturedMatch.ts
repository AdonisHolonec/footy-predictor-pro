import { useEffect, useState } from "react";
import type { Locale } from "../i18n";
import type { MatchChances } from "../utils/matchChances";

export type FeaturedMatch = {
  id: number;
  home: string;
  away: string;
  kickoffAt: string;
  league: string;
  ours: MatchChances;
  /** The match's public page. */
  path: string;
  /** The public page of the match's day. */
  dayPath: string;
};

/** The front page's real match: undefined while loading, null when there is none or it failed. */
export function useFeaturedMatch(locale: Locale): FeaturedMatch | null | undefined {
  const [match, setMatch] = useState<FeaturedMatch | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    fetch(`/api/backtest?view=public-page&kind=featured&lang=${locale}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (alive) setMatch(json?.match?.ours ? json.match : null);
      })
      .catch(() => {
        if (alive) setMatch(null);
      });
    return () => {
      alive = false;
    };
  }, [locale]);
  return match;
}
