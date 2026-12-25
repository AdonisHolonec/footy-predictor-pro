import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useLocale } from "../context/LocaleContext";
import { StatTile } from "../design-system";
import PickLedgerPanel from "./PickLedgerPanel";
import RecommendedRecordPanel from "./RecommendedRecordPanel";
import { fmtPct } from "../utils/trackRecordFormat";
import { loadPublicTrackRecord, type PublicTrackRecord } from "../services/trackRecordService";

const RANGE_OPTIONS = [30, 45, 90] as const;

function fmtUnits(n: number | null | undefined) {
  if (n == null || !Number.isFinite(n)) return "—";
  const sign = n > 0 ? "+" : "";
  return `${sign}${n.toFixed(2)}u`;
}

function EquitySpark({ points }: { points: Array<{ pnlUnits: number }> }) {
  if (!points.length) return null;
  const vals = points.map((p) => p.pnlUnits);
  const min = Math.min(...vals, 0);
  const max = Math.max(...vals, 0);
  const span = Math.max(max - min, 1e-6);
  const w = 280;
  const h = 56;
  const d = vals
    .map((v, i) => {
      const x = (i / Math.max(vals.length - 1, 1)) * w;
      const y = h - ((v - min) / span) * (h - 4) - 2;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const last = vals[vals.length - 1] ?? 0;
  const stroke = last >= 0 ? "var(--fp-success)" : "var(--fp-danger)";

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-14 w-full max-w-xs" aria-hidden>
      <path d={d} fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

type Props = {
  days?: 30 | 45 | 90;
  showLinkToFull?: boolean;
  compact?: boolean;
  /** UX-E Performance: the zone around it owns the heading and population
      label, so the section renders no eyebrow / title / note of its own —
      only the window selector, the link and the metrics. Default false keeps
      the standalone page (TrackRecordPage) exactly as it was. */
  embedded?: boolean;
};

export default function TrackRecordSection({ days = 45, showLinkToFull = true, compact = false, embedded = false }: Props) {
  const { t } = useLocale();
  const [selectedDays, setSelectedDays] = useState<30 | 45 | 90>(days);
  const [data, setData] = useState<PublicTrackRecord | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    void loadPublicTrackRecord(selectedDays)
      .then((json) => {
        if (alive) setData(json);
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof Error ? e.message : "Eroare track record.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [selectedDays]);

  const s = data?.summary;
  /*
    The API reports hitRate / roi / pnl as 0 when nothing settled in the window.
    Those zeros mean "no data", not a result, so they render as absent and in a
    neutral tone — never as a 0.0% hit rate beside a green 0.0% ROI.
  */
  const hasSettled = (s?.settled ?? 0) > 0;

  return (
    <section
      id="track-record"
      data-testid="track-record-section"
      data-embedded={embedded ? "true" : undefined}
      className={embedded ? "mt-4" : "scroll-mt-28 border-t border-[var(--fp-border)] py-8"}
    >
      <div className={`flex flex-wrap items-end gap-3 ${embedded ? "justify-end" : "justify-between"}`}>
        {!embedded && (
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--fp-accent)]">{t("track.verified")}</p>
            <h2 className="font-display mt-1 text-xl font-semibold text-[var(--fp-text)] sm:text-2xl">
              {t("track.settledPerf", { days: selectedDays })}
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm font-medium text-[var(--fp-text-muted)]">{t("track.metricsNote")}</p>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex gap-1 rounded-[var(--fp-radius-sm)] border border-[var(--fp-border)] bg-[var(--fp-bg-card)] p-1">
            {RANGE_OPTIONS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setSelectedDays(d)}
                className={`rounded-md px-2.5 py-1 font-display text-[11px] font-bold ${
                  selectedDays === d
                    ? "bg-[var(--fp-accent-muted)] text-[var(--fp-accent)]"
                    : "text-[var(--fp-text-muted)] hover:text-[var(--fp-text)]"
                }`}
              >
                {d}d
              </button>
            ))}
          </div>
          {showLinkToFull && (
            <Link
              to="/track-record"
              title={t("track.openPage")}
              className="text-[11px] font-bold uppercase tracking-wider text-[var(--fp-accent)] hover:underline"
            >
              {t("track.openPage")}
            </Link>
          )}
        </div>
      </div>

      {loading && (
        <p className={`${embedded ? "mt-4" : "mt-6"} text-sm font-medium text-[var(--fp-text-muted)]`}>{t("track.loading")}</p>
      )}
      {error && !loading && (
        <p className={`${embedded ? "mt-4" : "mt-8"} rounded-[var(--fp-radius)] border border-fp-danger/30 bg-fp-danger/10 px-4 py-3 text-sm font-medium text-[var(--fp-danger)]`}>
          {error}
        </p>
      )}

      {!loading && !error && s && (
        <>
          {data?.recommended && data.recommended.settled > 0 && (
            <div className={embedded ? "mt-4" : "mt-8"}>
              <RecommendedRecordPanel record={data.recommended} compact={compact} />
              {!compact && <PickLedgerPanel key={selectedDays} days={selectedDays} />}
              {/* The tiles below are another population: say so before the numbers. */}
              <p className="mt-6 font-display text-sm font-semibold text-[var(--fp-text)]">{t("track.valueTitle")}</p>
              <p className="mt-0.5 max-w-2xl text-xs font-medium text-[var(--fp-text-muted)]">{t("track.valueSub")}</p>
            </div>
          )}
          <div className={`${embedded ? "mt-4" : "mt-8"} grid gap-2 ${compact ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"}`}>
            {(
              [
                { label: t("stats.settled"), value: String(s.settled), tone: "neutral" },
                { label: t("tracker.hitRate"), value: hasSettled ? fmtPct(s.hitRate) : "—", tone: hasSettled ? "success" : "neutral" },
                { label: "ROI", value: hasSettled ? fmtPct(s.roi) : "—", tone: hasSettled ? (s.roi >= 0 ? "success" : "danger") : "neutral" },
                { label: "PnL", value: hasSettled ? fmtUnits(s.pnlUnits) : "—", tone: hasSettled ? (s.pnlUnits >= 0 ? "success" : "danger") : "neutral" },
                { label: "Max DD", value: hasSettled ? fmtUnits(s.drawdown) : "—", tone: hasSettled ? "warning" : "neutral" },
                {
                  label: "CLV",
                  value: s.clvAvailable ? fmtPct(s.clv) : "—",
                  tone: s.clvAvailable && s.clv != null ? (s.clv >= 0 ? "success" : "danger") : "neutral"
                }
              ] as const
            )
              .slice(0, compact ? 4 : 6)
              .map((tile) => <StatTile key={tile.label} label={tile.label} value={tile.value} tone={tile.tone} />)}
          </div>

          {(data?.trend?.length || 0) > 1 && (
            <div className="mt-6 flex flex-wrap items-center gap-6 rounded-[var(--fp-radius)] border border-[var(--fp-border)] bg-[var(--fp-bg-card)] px-4 py-3 shadow-fp-sm">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--fp-text-muted)]">Equity spark</p>
                <EquitySpark points={data!.trend} />
              </div>
              <div className="text-xs font-medium text-[var(--fp-text-muted)]">
                <p>
                  As of <span className="font-semibold text-[var(--fp-text)]">{data?.asOf}</span>
                </p>
                <p>
                  Source: <span className="font-semibold text-[var(--fp-accent)]">{data?.source}</span>
                </p>
                <p>
                  W/L: {s.wins}/{s.losses}
                </p>
                {s.clvAvailable ? (
                  <p>
                    CLV sample: <span className="font-semibold text-[var(--fp-text)]">{s.clvCount ?? 0}</span>
                    {s.clvBeatRate != null ? ` · beat close ${fmtPct(s.clvBeatRate)}` : ""}
                  </p>
                ) : (
                  <p>CLV: awaiting closing-line captures</p>
                )}
              </div>
            </div>
          )}

          {!compact && data?.byMarket && data.byMarket.length > 0 && (
            <div className="mt-6 overflow-x-auto">
              <table className="min-w-[420px] w-full text-left text-xs">
                <thead className="text-[10px] font-bold uppercase tracking-wider text-[var(--fp-text-muted)]">
                  <tr>
                    <th className="py-2 pr-4">Market</th>
                    <th className="py-2 pr-4">Settled</th>
                    <th className="py-2 pr-4">Hit</th>
                    <th className="py-2">ROI</th>
                  </tr>
                </thead>
                <tbody className="font-medium text-[var(--fp-text)]">
                  {data.byMarket.map((row) => {
                    const rowSettled = row.settled > 0;
                    const roiTone = !rowSettled
                      ? "text-[var(--fp-text-muted)]"
                      : row.roi >= 0
                        ? "text-[var(--fp-success)]"
                        : "text-[var(--fp-danger)]";
                    return (
                      <tr key={row.key} className="border-t border-[var(--fp-border)]">
                        <td className="py-2 pr-4 font-mono">{row.key}</td>
                        <td className="py-2 pr-4">{row.settled}</td>
                        <td className="py-2 pr-4">{rowSettled ? fmtPct(row.hitRate) : "—"}</td>
                        <td className={`py-2 ${roiTone}`}>{rowSettled ? fmtPct(row.roi) : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <p className="mt-6 max-w-3xl font-mono text-[10px] leading-relaxed text-[var(--fp-text-muted)]">
            {data?.disclaimer}
          </p>
        </>
      )}

      {!loading && !error && s && !hasSettled && (
        <p className="mt-4 text-sm text-[var(--fp-text-muted)]">{t("track.emptyWindow")}</p>
      )}
    </section>
  );
}
