import type { MatchLiveEvent, PredictionRow } from "../types";

/**
 * Deterministic, rule-based "Match Story" — every observation is a direct read of
 * already-computed live data (no AI, no extra requests). Rules are evaluated in a
 * fixed priority order and capped at 3; a rule only fires when its own threshold is
 * clearly met, so a quiet match legitimately yields zero observations.
 */
export function buildMatchStory(
  t: (key: string, params?: Record<string, string | number>) => string,
  momentum: NonNullable<PredictionRow["momentum"]>,
  events: MatchLiveEvent[],
  homeTeam: string,
  awayTeam: string
): string[] {
  const observations: string[] = [];
  const raw = momentum.raw;

  const redCardHappened = events.some((ev) => ev.type === "red");
  if (redCardHappened && momentum.trend !== "stable") {
    observations.push(t("match.storyRedCardShift"));
  }

  const subCount = events.filter((ev) => ev.type === "substitution").length;
  if (subCount >= 2 && momentum.trend !== "stable") {
    observations.push(t("match.storySubsOpened"));
  }

  if (raw) {
    const possHome = raw.home.possession;
    const possAway = raw.away.possession;
    const sotHome = raw.home.shotsOnTarget;
    const sotAway = raw.away.shotsOnTarget;
    const possessionBalanced = possHome != null && possAway != null && Math.abs(possHome - possAway) <= 10;
    const sotGap = sotHome != null && sotAway != null ? Math.abs(sotHome - sotAway) : null;

    if (sotGap != null && sotGap >= 2) {
      const leadingTeam = sotHome! > sotAway! ? homeTeam : awayTeam;
      observations.push(
        possessionBalanced
          ? t("match.storyBalancedShots", { team: leadingTeam })
          : t("match.storyDangerousChances", { team: leadingTeam })
      );
    }
  }

  if (momentum.dominantTeam !== "balanced" && momentum.confidence >= 50) {
    const team = momentum.dominantTeam === "home" ? homeTeam : awayTeam;
    observations.push(t("match.storyDominance", { team }));
  }

  return observations.slice(0, 3);
}
