/**
 * PoissonMarketSection — moved verbatim from MatchModal.tsx (Sprint 7). Behavior unchanged.
 */

import { useLocale } from "../../context/LocaleContext";
import type { PoissonMarketProbs } from "../../types";
import { deriveBestOverUnderPick, formatLineKey, marketResultBadge } from "./helpers";

export default function PoissonMarketSection({
  data,
  homeLabel,
  awayLabel,
  actualTotal,
  quotedOdd,
  showInternals = false }: {
  data: PoissonMarketProbs;
  /** Account › Model internals. Off: λ, expected-total and sample lines are not rendered. */
  showInternals?: boolean;
  homeLabel: string;
  awayLabel: string;
  actualTotal?: number | null;
  quotedOdd?: number | null;
}) {
  const { t: tr } = useLocale();
  const totalKeys = Object.keys(data.total || {});
  const homeKeys = Object.keys(data.home || {});
  const awayKeys = Object.keys(data.away || {});
  const hasTeamLines = homeKeys.length > 0 || awayKeys.length > 0;
  const bestPick = deriveBestOverUnderPick(data.total);
  const settled =
    bestPick && actualTotal != null
      ? bestPick.pick.startsWith("Over")
        ? actualTotal > bestPick.line
        : actualTotal < bestPick.line
      : null;

  const toneClass = (pct: number) => {
    if (pct >= 60) return "text-[var(--fp-success)]";
    if (pct >= 40) return "text-[var(--fp-warning)]";
    return "text-[var(--fp-text-muted)]";
  };

  return (
    <section>
      {showInternals ? (
        <div className="mb-3 text-right text-sm tabular-nums text-[var(--fp-text-muted)]">
          λ · {data.lambdaHome.toFixed(1)} vs {data.lambdaAway.toFixed(1)} · ≈ {data.expectedTotal.toFixed(1)}
          {data.usedFallback ? " · fallback" : ""}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* TOTAL */}
        <div>
          <div className="mb-2 text-sm font-semibold text-[var(--fp-text)]">{tr("match.poissonTotal")}</div>
          <table className="w-full text-sm tabular-nums">
            <tbody>
              {totalKeys.map((k) => {
                const pct = data.total[k];
                return (
                  <tr key={k} className="border-t border-[var(--fp-border)]">
                    <td className="py-1 pr-2 text-[var(--fp-text-muted)]">{formatLineKey(k, tr)}</td>
                    <td className={`py-1 pl-2 text-right ${toneClass(pct)}`}>{pct.toFixed(0)}%</td>
                  </tr>
                );
              })}
              <tr className="border-t border-[var(--fp-border)]">
                <td className="py-1 pr-2 text-[var(--fp-text-muted)]">{tr("match.mostLikely")}</td>
                <td className="py-1 pl-2 text-right font-semibold text-[var(--fp-text)]">{data.mostProbableTotal}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* TEAM LINES */}
        {hasTeamLines ? (
          <div>
            <div className="mb-2 text-sm font-semibold text-[var(--fp-text)]">{tr("match.perTeamOver")}</div>
            <table className="w-full text-sm tabular-nums">
              <tbody>
                <tr>
                  <td />
                  <th scope="col" className="py-1 pl-2 text-right align-bottom font-semibold leading-tight text-[var(--fp-text)]" title={homeLabel}>
                    {homeLabel}
                  </th>
                  <th scope="col" className="py-1 pl-2 text-right align-bottom font-semibold leading-tight text-[var(--fp-text)]" title={awayLabel}>
                    {awayLabel}
                  </th>
                </tr>
                {homeKeys.map((k) => {
                  const hp = data.home[k];
                  const ap = data.away[k] ?? 0;
                  return (
                    <tr key={k} className="border-t border-[var(--fp-border)]">
                      <td className="py-1 pr-2 text-[var(--fp-text-muted)]">{formatLineKey(k, tr)}</td>
                      <td className={`py-1 pl-2 text-right ${toneClass(hp)}`}>{hp.toFixed(0)}%</td>
                      <td className={`py-1 pl-2 text-right ${toneClass(ap)}`}>{ap.toFixed(0)}%</td>
                    </tr>
                  );
                })}
                <tr className="border-t border-[var(--fp-border)]">
                  <td className="py-1 pr-2 text-[var(--fp-text-muted)]">{tr("match.mostLikely")}</td>
                  <td className="py-1 pl-2 text-right font-semibold text-[var(--fp-text)]">{data.mostProbableHome}</td>
                  <td className="py-1 pl-2 text-right font-semibold text-[var(--fp-text)]">{data.mostProbableAway}</td>
                </tr>
              </tbody>
            </table>
          </div>
        ) : null}
      </div>

      {showInternals && (data.sampleHome != null || data.sampleAway != null || data.leagueBaseline != null) && (
        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 border-t border-[var(--fp-border)] pt-2 tabular-nums text-sm text-[var(--fp-text-muted)]">
          {data.sampleHome != null && <span>{tr("match.sampleHome", { n: data.sampleHome })}</span>}
          {data.sampleAway != null && <span>{tr("match.sampleAway", { n: data.sampleAway })}</span>}
          {data.leagueBaseline != null && (
            <span>{tr("match.leagueAverage", { n: data.leagueBaseline.toFixed(1) })}</span>
          )}
          {data.usedFallback && <span className="text-[var(--fp-warning)]">{tr("match.sampleFallback")}</span>}
        </div>
      )}
      <p className="mt-3 text-sm text-[var(--fp-text-muted)]" data-slot="raw-note">{tr("match.rawChancesNote")}</p>
      {bestPick && (
        <div
          className={`mt-3 border-t pt-2 ${
            settled === true
              ? "border-fp-success/35"
              : settled === false
                ? "border-fp-danger/35"
                : "border-[var(--fp-border)]"
          }`}
        >
          {marketResultBadge(
            bestPick.pick,
            bestPick.probability,
            settled,
            quotedOdd,
            tr
          )}
          {actualTotal != null && (
            <span
              className={`ml-2 text-sm font-semibold tabular-nums ${
                settled === true
                  ? "text-[var(--fp-success)]"
                  : settled === false
                    ? "text-[var(--fp-danger)]"
                    : "text-[var(--fp-text-muted)]"
              }`}
            >
              {tr("match.finalTotal")} {actualTotal}
            </span>
          )}
        </div>
      )}
    </section>
  );
}

/** Mini-card pentru un pick în secţiunea „Pieţe & scor" — afişează probabilitatea + badge încredere. */
