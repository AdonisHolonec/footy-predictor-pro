/**
 * OverviewHero — moved verbatim from MatchModal.tsx (Sprint 7, step c). The tab()
 * visibility helper arrives as a prop so CSS-hidden tab behavior is unchanged.
 */

import CollapsiblePanel from "../../design-system/CollapsiblePanel";
import LiveWinProbabilityStrip from "../ux/LiveWinProbabilityStrip";
import { EdgeCompass, FormRibbon, SignalLens } from "../SignalLab";
import { LeagueStandingEntry, PredictionRow } from "../../types";
import type { MatchModalProps } from "../MatchModal";
import type { DetailPart } from "./detailParts";
import type { TranslateFn } from "../../i18n";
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
  dq: number;
  edgeScore: number;
  showStandingsBlock: boolean;
  standingsRows: LeagueStandingEntry[];
  onUpgradeRequired: MatchModalProps["onUpgradeRequired"];
};

export default function OverviewHero(props: OverviewHeroProps) {
  const {
    match, tr, tab, homeColor, awayColor, hasLiveScore, hasExactConfidence,
    isFreeLike, isPremiumLike, confPct, dq, edgeScore,
    showStandingsBlock, standingsRows, onUpgradeRequired, hideLiveStrip = false
  } = props;
  return (
    <>
          {hasLiveScore && !hideLiveStrip && <LiveWinProbabilityStrip match={match} className={`w-full ${tab(["live"])}`} />}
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