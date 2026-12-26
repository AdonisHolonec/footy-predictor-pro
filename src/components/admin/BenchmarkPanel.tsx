import { useCallback, useEffect, useState } from "react";
import { Card, StatTile, EmptyState, ErrorState, Skeleton } from "../../design-system";
import {
  loadBenchmarkByMarket,
  loadBenchmarkSummary,
  type BenchmarkAgreement,
  type BenchmarkHeadToHead,
  type BenchmarkPerformance
} from "../../services/predictionBenchmarkService";

/**
 * Admin Benchmark Dashboard — API-Football vs our own recommendation.
 * Comparison-only, read-only analytics; never renders API-Football's pick as
 * a recommendation, and this panel has no effect on PredictorV3 or any
 * recommendation shown elsewhere in the app.
 *
 * Layout follows BacktestAnalyticsPanel.tsx's conventions (StatTile grid +
 * Card sections); visual polish beyond this scaffold is deferred to a
 * follow-up pass, per the "architecture only" scope of this dashboard.
 */
export default function BenchmarkPanel() {
  const [days, setDays] = useState(45);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [performance, setPerformance] = useState<BenchmarkPerformance | null>(null);
  const [agreement, setAgreement] = useState<BenchmarkAgreement | null>(null);
  const [headToHead, setHeadToHead] = useState<BenchmarkHeadToHead | null>(null);
  const [byMarketFamily, setByMarketFamily] = useState<BenchmarkAgreement["byMarketFamily"]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [summary, byMarket] = await Promise.all([loadBenchmarkSummary(days), loadBenchmarkByMarket(days)]);
      setPerformance(summary.performance);
      setAgreement(summary.agreement);
      setHeadToHead(summary.headToHead);
      setByMarketFamily(byMarket.agreementByMarketFamily);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Nu am putut încărca comparația.");
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) {
    return <ErrorState title="Eroare" message={error} onRetry={load} retryLabel="Încearcă din nou" />;
  }

  if (!loading && agreement && agreement.comparableCount === 0) {
    return (
      <EmptyState
        title="Nicio comparație încă"
        description="Comparațiile apar pe măsură ce se termină meciurile. Dacă pagina rămâne goală, comparația automată este oprită."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-lg font-semibold text-[var(--fp-text)]">Noi și API-Football</h2>
        <select
          aria-label="Perioada"
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          className="rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-card)] px-2 py-1 text-sm text-[var(--fp-text)]"
        >
          <option value={7}>Ultimele 7 zile</option>
          <option value={30}>Ultimele 30 de zile</option>
          <option value={45}>Ultimele 45 de zile</option>
          <option value={90}>Ultimele 90 de zile</option>
        </select>
      </div>

      {loading && !performance ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-[var(--fp-radius)]" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatTile label="Cât nimerim noi" value={performance ? `${performance.hitRate}%` : "—"} loading={loading} />
            <StatTile label="Randamentul nostru" value={performance ? `${performance.roi}%` : "—"} loading={loading} />
            <StatTile
              label="Suntem de acord"
              value={agreement?.agreementRate != null ? `${agreement.agreementRate}%` : "—"}
              loading={loading}
            />
            <StatTile
              label="Nu suntem de acord"
              value={agreement?.disagreementRate != null ? `${agreement.disagreementRate}%` : "—"}
              loading={loading}
            />
            <StatTile
              label="Față în față, noi"
              value={headToHead?.ourWinRate != null ? `${headToHead.ourWinRate}%` : "—"}
              loading={loading}
            />
            <StatTile
              label="Față în față, ei"
              value={headToHead?.apiWinRate != null ? `${headToHead.apiWinRate}%` : "—"}
              loading={loading}
              tone="neutral"
            />
            <StatTile label="Meciuri comparate" value={String(agreement?.comparableCount ?? 0)} loading={loading} />
          </div>

          <Card>
            <h3 className="font-display text-sm font-semibold text-[var(--fp-text)]">Față în față</h3>
            <p className="mt-1 text-sm text-[var(--fp-text-muted)]">
              Din {headToHead?.n ?? 0} meciuri terminate în care amândoi am dat un pronostic.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatTile label="Amândoi corect" value={String(headToHead?.bothCorrect ?? 0)} tone="success" />
              <StatTile label="Amândoi greșit" value={String(headToHead?.bothWrong ?? 0)} tone="danger" />
              <StatTile label="Doar noi corect" value={String(headToHead?.onlyOurCorrect ?? 0)} tone="accent" />
              <StatTile label="Doar ei corect" value={String(headToHead?.onlyApiCorrect ?? 0)} />
            </div>
          </Card>

          <Card>
            <h3 className="font-display text-sm font-semibold text-[var(--fp-text)]">Pe tipuri de pronostic</h3>
            <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Pe tipuri de pronostic">
              <table className="w-full min-w-[420px] text-left text-sm">
                <thead>
                  <tr className="text-[var(--fp-text-muted)]">
                    <th className="pb-2 pr-4 font-semibold">Tip</th>
                    <th className="pb-2 pr-4 font-semibold">Comparate</th>
                    <th className="pb-2 pr-4 font-semibold">De acord</th>
                    <th className="pb-2 font-semibold">Cât de des</th>
                  </tr>
                </thead>
                <tbody>
                  {byMarketFamily.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-3 text-[var(--fp-text-muted)]">
                        Niciun meci de comparat în această perioadă.
                      </td>
                    </tr>
                  ) : (
                    byMarketFamily.map((row) => (
                      <tr key={row.family} className="border-t border-[var(--fp-border)]">
                        <td className="py-2 pr-4 font-medium text-[var(--fp-text)]">{row.family}</td>
                        <td className="py-2 pr-4 tabular-nums">{row.comparable}</td>
                        <td className="py-2 pr-4 tabular-nums">{row.agree}</td>
                        <td className="py-2 tabular-nums">{row.agreementRate != null ? `${row.agreementRate}%` : "—"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
