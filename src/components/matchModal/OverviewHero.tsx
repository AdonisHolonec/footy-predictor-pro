/**
 * OverviewHero — moved verbatim from MatchModal.tsx (Sprint 7, step c). The tab()
 * visibility helper arrives as a prop so CSS-hidden tab behavior is unchanged.
 */

import CollapsiblePanel from "../../design-system/CollapsiblePanel";
import LiveWinProbabilityStrip from "../ux/LiveWinProbabilityStrip";
import MatchMomentumTimeline from "../ux/MatchMomentumTimeline";
import { EdgeCompass, FormRibbon, SignalLens } from "../SignalLab";
import { LeagueStandingEntry, PredictionRow } from "../../types";
import { isFixtureInPlay } from "../../utils/appUtils";
import type { MatchModalProps } from "../MatchModal";
import type { DetailPart } from "./detailParts";
import type { TranslateFn } from "../../i18n";
import type { formatRecommendedPick } from "../../utils/formatRecommendation";
import TeamSnapshotCard from "./TeamSnapshotCard";
import LeagueStandingsTable from "./LeagueStandingsTable";

type OverviewHeroProps = {
  match: PredictionRow;
  tr: TranslateFn;
  tab: (ids: DetailPart[]) => string;
  /** The Live layer renders the compact strip itself; the full one here would repeat it. */
  hideLiveStrip?: boolean;
  homeColor: string;
  awayColor: string;
  hasLiveScore: boolean;
  hasExactConfidence: boolean;
  isFreeLike: boolean;
  isPremiumLike: boolean;
  confPct: number | null;
  confidenceCategory: string;
  dq: number;
  edgeScore: number;
  recommendedLabel: ReturnType<typeof formatRecommendedPick>;
  showStandingsBlock: boolean;
  standingsRows: LeagueStandingEntry[];
  onUpgradeRequired: MatchModalProps["onUpgradeRequired"];
};

export default function OverviewHero(props: OverviewHeroProps) {
  const {
    match, tr, tab, homeColor, awayColor, hasLiveScore, hasExactConfidence,
    isFreeLike, isPremiumLike, confPct, confidenceCategory, dq, edgeScore,
    recommendedLabel, showStandingsBlock, standingsRows, onUpgradeRequired, hideLiveStrip = false
  } = props;
  return (
    <>
          {hasLiveScore && !hideLiveStrip && <LiveWinProbabilityStrip match={match} className={`w-full ${tab(["live"])}`} />}
          {/* Momentum is gated on real in-play status, NOT on hasLiveScore. hasLiveScore
              stays deliberately loose — it also covers a fixture still reported NS/TBD past
              kickoff, so the score strip above keeps working while upstream status lags.
              That looseness must not leak here: it let PST/CANC/ABD/AWD/WO fixtures (none of
              which isFinalStatus recognises) render a live Momentum block. */}
          {isFixtureInPlay(match.status) && match.momentum && (
            <div className={`w-full ${tab(["live"])}`}>
              <MatchMomentumTimeline
                fixtureId={Number(match.id)}
                status={match.status}
                score={match.score}
                momentum={match.momentum}
                homeTeam={match.teams.home}
                awayTeam={match.teams.away}
                liveEvents={match.liveEvents}
                recommendedPick={recommendedLabel.label}
                confidenceLabel={hasExactConfidence ? `${confPct}%` : confidenceCategory || tr("match.locked")}
                momentumNarrative={match.momentumNarrative ?? null}
              />
            </div>
          )}
          {isFixtureInPlay(match.status) && !match.momentum && (
            <div className={`flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--fp-border)] bg-[var(--fp-bg-muted)] px-3 py-3 text-center ${tab(["live"])}`}>
              <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4 shrink-0 text-[var(--fp-text-muted)]">
                <path
                  fill="currentColor"
                  d="M3 14.5a.75.75 0 0 1 .75-.75h.5v-3a.75.75 0 0 1 1.5 0v3h1.5v-6a.75.75 0 0 1 1.5 0v6h1.5v-9a.75.75 0 0 1 1.5 0v9h1.5v-4.5a.75.75 0 0 1 1.5 0v4.5h.5a.75.75 0 0 1 0 1.5H3.75a.75.75 0 0 1-.75-.75Z"
                />
              </svg>
              <p className="text-sm text-[var(--fp-text-muted)]">{tr("match.momentumUnavailable")}</p>
            </div>
          )}
          {/* Desktop-only today (unchanged behaviour) — see follow-ups for surfacing
              these signals on mobile, which needs its own responsive pass. Explicit
              ternary rather than tab(): "hidden" alone would lose to `sm:block`. */}
          <div className={`mx-auto max-w-2xl ${tab(["signals"])}`}>
            {hasExactConfidence ? (
              <CollapsiblePanel compact title={tr("panels.advancedSignals")} lazy={false}>
                <div className="rounded-[var(--fp-radius)] border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] p-4">
                  <SignalLens confidence={confPct} edge={edgeScore} />
                  <div className="mt-5 grid gap-5 sm:grid-cols-2">
                    <FormRibbon p1={match.probs.p1} pX={match.probs.pX} p2={match.probs.p2} homeTint={homeColor} awayTint={awayColor} />
                    <EdgeCompass dataQuality={dq} valueDetected={Boolean(match.valueBet?.detected)} />
                  </div>
                </div>
              </CollapsiblePanel>
            ) : (
              <CollapsiblePanel
                compact
                title={tr("panels.advancedSignals")}
                badge={<span className="text-sm font-bold text-[var(--fp-warning)]">🔒</span>}
              >
                <div className="rounded-[var(--fp-radius-sm)] border border-[var(--fp-border)] bg-[var(--fp-bg-card)] p-3 text-center text-sm font-medium text-[var(--fp-text)]">
                  {isPremiumLike ? tr("match.advancedNeedUltra") : tr("match.advancedHigher")}
                </div>
                <div className="mt-2 flex flex-wrap justify-center gap-1">
                  {(isFreeLike
                    ? [
                        { label: tr("match.featConfidence"), tier: "premium" as const },
                        { label: tr("match.featSignalLens"), tier: "ultra" as const },
                        { label: tr("match.featEdgeCompass"), tier: "ultra" as const }
                      ]
                    : [
                        { label: tr("match.featConfidence"), tier: "ultra" as const },
                        { label: tr("match.featEdgeCompass"), tier: "ultra" as const }
                      ]
                  ).map(({ label, tier }) => (
                    <button
                      key={label}
                      type="button"
                      title={tr("match.upgradeTo", { label, tier })}
                      onClick={() => onUpgradeRequired?.(label, tier)}
                      className="inline-flex h-9 items-center rounded-md border border-fp-warning/40 bg-fp-warning/10 px-2.5 text-sm font-bold text-[var(--fp-text)] hover:bg-fp-warning/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--fp-accent)]"
                    >
                      🔒 {label}
                    </button>
                  ))}
                </div>
                <div className="mt-4">
                  <FormRibbon p1={match.probs.p1} pX={match.probs.pX} p2={match.probs.p2} homeTint={homeColor} awayTint={awayColor} />
                </div>
              </CollapsiblePanel>
            )}
          </div>

          <section
            className={`mx-auto max-w-2xl ${tab(["standings"])}`}
          >
            {showStandingsBlock ? (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <TeamSnapshotCard title={match.teams.home} snap={match.teamContext?.home} />
                  <TeamSnapshotCard title={match.teams.away} snap={match.teamContext?.away} />
                </div>
                {standingsRows && standingsRows.length > 0 ? (
                  <div className="mt-4">
                    <h4 className="mb-2 tabular-nums text-sm text-[var(--fp-text-muted)]">
                      {tr("match.fullStandings", { league: match.league })}
                    </h4>
                    <LeagueStandingsTable
                      rows={standingsRows}
                      highlightHomeId={match.fixtureTeamIds?.home}
                      highlightAwayId={match.fixtureTeamIds?.away}
                    />
                  </div>
                ) : null}
              </>
            ) : (
              <p className="text-sm leading-relaxed text-[var(--fp-text-muted)]">
                {tr("match.noStandingsBody")}
              </p>
            )}
          </section>
    </>
  );
}