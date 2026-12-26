import type { PredictionRow, XGData } from "../../types";
import type { TranslateFn } from "../../i18n";

/**
 * Expected goals: what each team's chances should be worth.
 *
 * Nothing here recomputes xG: `xgData` arrives already built by useMatchModalModel,
 * its only source. A component of its own because Match Detail shows it outside the
 * analysis panels, which evaluate every one of their blocks when mounted.
 */
export default function XgCard({
  match,
  tr,
  xgData,
  className = ""
}: {
  match: PredictionRow;
  tr: TranslateFn;
  xgData: XGData | null;
  className?: string;
}) {
  // Nothing to show: the endpoint answers with nulls until it has match statistics.
  if (xgData?.homeXG == null || xgData.awayXG == null) return null;
  const rows = [
    { team: match.teams.home, xg: Number(xgData.homeXG) },
    { team: match.teams.away, xg: Number(xgData.awayXG) }
  ];
  if (rows.some((r) => !Number.isFinite(r.xg))) return null;
  // Both bars share one scale, never under two goals, so a small lead does not look like a big one.
  const scale = Math.max(2, ...rows.map((r) => r.xg));

  return (
    <section
      data-slot="xg-card"
      aria-labelledby="detail-xg-title"
      className={`rounded-[var(--fp-radius)] border border-[var(--fp-border)] bg-[var(--fp-bg-card)] p-4 shadow-fp-sm ${className}`}
    >
      <h2 id="detail-xg-title" className="text-base font-bold text-[var(--fp-text)]">{tr("match.xgTitle")}</h2>
      <p className="mt-0.5 text-sm text-[var(--fp-text-muted)]">{tr("match.xgHint")}</p>
      <ul className="mt-3 space-y-3">
        {rows.map((r, i) => (
          <li key={i}>
            <p className="flex justify-between gap-3 text-base text-[var(--fp-text)]">
              <span className="min-w-0 truncate">{r.team}</span>
              <strong className="tabular-nums">{r.xg.toFixed(2)}</strong>
            </p>
            <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-[var(--fp-bg-muted)]" aria-hidden>
              <div className="h-full rounded-full bg-[var(--fp-accent)]" style={{ width: `${(r.xg / scale) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
