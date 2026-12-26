import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type { BacktestAnalyticsResponse, BacktestFilters, BacktestMetrics } from "../../types";
import { fetchAnalyticsExport, loadAnalytics } from "../../services/backtestService";
import { StatTile, Button, FilterChip } from "../../design-system";
import {
  BreakdownBarChart,
  DailyPnlChart,
  DrawdownChart,
  EquityChart,
  KellyGrowthChart,
  ReturnsHistogramChart
} from "./BacktestCharts";

type PeriodKey = "7d" | "30d" | "season";

const EMPTY_METRICS: BacktestMetrics = {
  settled: 0,
  wins: 0,
  losses: 0,
  hitRate: 0,
  roi: 0,
  yield: 0,
  profit: 0,
  loss: 0,
  pnlUnits: 0,
  totalStake: 0,
  averageOdds: 0,
  averageConfidence: 0,
  expectedValue: 0,
  maxDrawdown: 0,
  winningStreak: 0,
  losingStreak: 0
};

function downloadBlob(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function BacktestAnalyticsPanel() {
  const [period, setPeriod] = useState<PeriodKey>("30d");
  const [leagueId, setLeagueId] = useState<string>("");
  const [competition, setCompetition] = useState("");
  const [market, setMarket] = useState("all");
  const [side, setSide] = useState<"all" | "home" | "away" | "draw">("all");
  const [minConfidence, setMinConfidence] = useState("");
  const [maxConfidence, setMaxConfidence] = useState("");
  const [minOdds, setMinOdds] = useState("");
  const [maxOdds, setMaxOdds] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<BacktestAnalyticsResponse | null>(null);

  const filters: LoadableFilters = useMemo(
    () => ({
      period,
      leagueId: leagueId ? Number(leagueId) : null,
      competition: competition.trim() || null,
      market,
      side,
      minConfidence: minConfidence === "" ? null : Number(minConfidence),
      maxConfidence: maxConfidence === "" ? null : Number(maxConfidence),
      minOdds: minOdds === "" ? null : Number(minOdds),
      maxOdds: maxOdds === "" ? null : Number(maxOdds)
    }),
    [period, leagueId, competition, market, side, minConfidence, maxConfidence, minOdds, maxOdds]
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await loadAnalytics({ ...filters, includeBets: true });
      setReport(data);
    } catch (err) {
      setReport(null);
      setError(err instanceof Error ? err.message : "Nu am putut încărca testul.");
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const metrics = report?.metrics || EMPTY_METRICS;
  const facets = report?.facets;

  async function exportJson() {
    const payload = report || (await loadAnalytics({ ...filters, includeBets: true }));
    downloadBlob(
      `backtest-${period}.json`,
      JSON.stringify(payload, null, 2),
      "application/json;charset=utf-8"
    );
  }

  async function exportCsv() {
    const res = await fetchAnalyticsExport(filters, "csv");
    const text = await res.text();
    if (!res.ok) {
      let message = "Nu am putut descărca fișierul.";
      try {
        message = (JSON.parse(text) as { error?: string })?.error || message;
      } catch {
        /* plain text error */
      }
      setError(message);
      return;
    }
    downloadBlob(`backtest-${period}.csv`, text, "text/csv;charset=utf-8");
  }

  return (
    <div className="mt-4 overflow-hidden rounded-[var(--fp-radius)] border border-[var(--fp-border)] bg-[var(--fp-bg-card)] shadow-fp-sm sm:mt-5">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--fp-border)] px-3.5 py-3 sm:px-5">
        <p className="text-base font-semibold text-[var(--fp-text)]">Doar pronosticurile cu cotă bună</p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void exportCsv()}
            className="rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] px-3 py-1.5 text-sm font-semibold text-[var(--fp-text)] hover:bg-[var(--fp-bg-card)]"
          >
            Descarcă CSV
          </button>
          <button
            type="button"
            onClick={() => void exportJson()}
            className="rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] px-3 py-1.5 text-sm font-semibold text-[var(--fp-text)] hover:bg-[var(--fp-bg-card)]"
          >
            Descarcă JSON
          </button>
          <Button variant="primary" size="sm" loading={loading} onClick={() => void refresh()}>
            Reîncarcă
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-3 border-b border-[var(--fp-border)] px-4 py-3 sm:px-5">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { key: "7d" as const, label: "7 zile" },
              { key: "30d" as const, label: "30 de zile" },
              { key: "season" as const, label: "Tot sezonul" }
            ] as const
          ).map((p) => (
            <FilterChip
              key={p.key}
              selected={period === p.key}
              onClick={() => setPeriod(p.key)}
              >
                {p.label}
              </FilterChip>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <FilterField label="Ligă">
            <select
              value={leagueId}
              onChange={(e) => setLeagueId(e.target.value)}
              className="w-full rounded-md border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] px-2 py-1.5 text-sm text-[var(--fp-text)]"
            >
              <option value="">Toate ligile</option>
              {(facets?.leagues || []).map((l) => (
                <option key={`${l.id}-${l.name}`} value={String(l.id)}>
                  {l.name || `Liga ${l.id}`}
                </option>
              ))}
            </select>
          </FilterField>
          <FilterField label="Competiție">
            <input
              list="bt-competitions"
              value={competition}
              onChange={(e) => setCompetition(e.target.value)}
              placeholder="Numele conține…"
              className="w-full rounded-md border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] px-2 py-1.5 text-sm text-[var(--fp-text)] placeholder:text-[var(--fp-text-muted)]"
            />
            <datalist id="bt-competitions">
              {(facets?.competitions || []).map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </FilterField>
          <FilterField label="Tip">
            <select
              value={market}
              onChange={(e) => setMarket(e.target.value)}
              className="w-full rounded-md border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] px-2 py-1.5 text-sm text-[var(--fp-text)]"
            >
              <option value="all">Toate tipurile</option>
              <option value="1">1 (gazde)</option>
              <option value="X">X (egal)</option>
              <option value="2">2 (oaspeți)</option>
              {(facets?.markets || [])
                .filter((m) => !["1", "X", "2"].includes(m))
                .map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
            </select>
          </FilterField>
          <FilterField label="Gazde sau oaspeți">
            <select
              value={side}
              onChange={(e) => setSide(e.target.value as typeof side)}
              className="w-full rounded-md border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] px-2 py-1.5 text-sm text-[var(--fp-text)]"
            >
              <option value="all">Oricare</option>
              <option value="home">Gazde</option>
              <option value="away">Oaspeți</option>
              <option value="draw">Egal</option>
            </select>
          </FilterField>
          <FilterField label="Încredere (%)">
            <div className="flex gap-1">
              <input
                type="number"
                min={0}
                max={100}
                placeholder="de la"
                value={minConfidence}
                onChange={(e) => setMinConfidence(e.target.value)}
                className="w-full rounded-md border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] px-2 py-1.5 text-sm text-[var(--fp-text)]"
              />
              <input
                type="number"
                min={0}
                max={100}
                placeholder="până la"
                value={maxConfidence}
                onChange={(e) => setMaxConfidence(e.target.value)}
                className="w-full rounded-md border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] px-2 py-1.5 text-sm text-[var(--fp-text)]"
              />
            </div>
          </FilterField>
          <FilterField label="Cotă">
            <div className="flex gap-1">
              <input
                type="number"
                min={1}
                step={0.05}
                placeholder="de la"
                value={minOdds}
                onChange={(e) => setMinOdds(e.target.value)}
                className="w-full rounded-md border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] px-2 py-1.5 text-sm text-[var(--fp-text)]"
              />
              <input
                type="number"
                min={1}
                step={0.05}
                placeholder="până la"
                value={maxOdds}
                onChange={(e) => setMaxOdds(e.target.value)}
                className="w-full rounded-md border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] px-2 py-1.5 text-sm text-[var(--fp-text)]"
              />
            </div>
          </FilterField>
        </div>
      </div>

      {error ? (
        <div className="mx-4 mt-3 rounded-lg border border-fp-danger/30 bg-fp-danger/10 px-3 py-2 text-sm text-[var(--fp-danger)] sm:mx-5">
          {error}
        </div>
      ) : null}

      {/* Metrics grid — Settled kept as first-class tile (do not remove) */}
      <div className="px-4 py-4 sm:px-5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="text-sm text-[var(--fp-text-muted)]">Rezultate</div>
          <div className="text-sm text-[var(--fp-text-muted)]">
            {loading ? "…" : `${report?.totalsUnfiltered?.filtered ?? 0} din ${report?.totalsUnfiltered?.settled ?? 0} pariuri`}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          <StatTile label="Verificate" value={String(metrics.settled)} />
          <StatTile
            label="Randament"
            value={`${metrics.roi.toFixed(2)}%`}
            tone={metrics.roi >= 0 ? "success" : "danger"}
          />
          <StatTile
            label="Câștig pe miză"
            value={`${metrics.yield.toFixed(2)}%`}
            tone={metrics.yield >= 0 ? "success" : "danger"}
          />
          <StatTile label="Câștigat" value={`+${metrics.profit.toFixed(2)} unități`} tone="success" />
          <StatTile label="Pierdut" value={`−${metrics.loss.toFixed(2)} unități`} tone="danger" />
          <StatTile
            label="Rămas"
            value={`${metrics.pnlUnits >= 0 ? "+" : ""}${metrics.pnlUnits.toFixed(2)} unități`}
            tone={metrics.pnlUnits >= 0 ? "success" : "danger"}
          />
          <StatTile label="Cât nimerim" value={`${metrics.hitRate.toFixed(2)}%`} />
          <StatTile label="Avantaj estimat" value={`${metrics.expectedValue.toFixed(2)}%`} />
          <StatTile label="Cotă medie" value={metrics.averageOdds.toFixed(2)} />
          <StatTile label="Încredere medie" value={`${metrics.averageConfidence.toFixed(1)}%`} />
          <StatTile label="Cea mai mare scădere" value={`${metrics.maxDrawdown.toFixed(2)} unități`} tone="warning" />
          <StatTile
            label="Serii"
            value={`${metrics.winningStreak} / ${metrics.losingStreak}`}
            hint="câștigate la rând / pierdute la rând"
          />
        </div>

        {/* Professional quant metrics */}
        <div className="mb-2 mt-4 text-sm text-[var(--fp-text-muted)]">
          Pentru analiză
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          <StatTile
            label="Creșterea bugetului"
            value={`${(metrics.kellyGrowthPct ?? 0) >= 0 ? "+" : ""}${(metrics.kellyGrowthPct ?? 0).toFixed(1)}%`}
            hint={`buget ×${(metrics.kellyFinalBankroll ?? 1).toFixed(2)}`}
            tone={(metrics.kellyGrowthPct ?? 0) >= 0 ? "success" : "danger"}
          />
          <StatTile
            label="Câștig față de risc (Sharpe)"
            value={(metrics.sharpe ?? 0).toFixed(2)}
            hint={`pe an ${(metrics.sharpeAnnualized ?? 0).toFixed(2)}`}
            tone={(metrics.sharpe ?? 0) >= 0 ? "success" : "danger"}
          />
          <StatTile
            label="Eroare (LogLoss)"
            value={metrics.logLoss != null ? metrics.logLoss.toFixed(3) : "—"}
            hint="mai mic e mai bine"
          />
          <StatTile
            label="Eroare (Brier)"
            value={metrics.brier != null ? metrics.brier.toFixed(3) : "—"}
            hint="mai mic e mai bine"
          />
          <StatTile
            label="Față de cota finală"
            value={metrics.clvAvailable && metrics.clv != null ? `${metrics.clv >= 0 ? "+" : ""}${metrics.clv.toFixed(2)}%` : "—"}
            hint={metrics.clvAvailable ? `${metrics.clvCount ?? 0} pariuri · mai bune ${metrics.clvBeatRate ?? 0}%` : "fără cote finale"}
            tone={metrics.clvAvailable && (metrics.clv ?? 0) >= 0 ? "success" : "neutral"}
          />
          <StatTile
            label="Scăderea bugetului"
            value={`${(metrics.kellyMaxDrawdownPct ?? 0).toFixed(1)}%`}
            hint="cea mai mare"
            tone="warning"
          />
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 border-t border-[var(--fp-border)] px-4 py-4 lg:grid-cols-2 sm:px-5">
        <ChartCard title="Evoluția câștigului" subtitle="Unități adunate">
          <EquityChart data={report?.series?.equity || []} />
        </ChartCard>
        <ChartCard title="Creșterea bugetului">
          <KellyGrowthChart data={report?.series?.kelly || []} />
        </ChartCard>
        <ChartCard title="Scăderi">
          <DrawdownChart data={report?.series?.equity || []} />
        </ChartCard>
        <ChartCard title="Câștig pe pariu">
          <ReturnsHistogramChart data={report?.series?.returnsHistogram || []} />
        </ChartCard>
        <ChartCard title="Pe zile" subtitle="Verde câștig, roșu pierdere">
          <DailyPnlChart data={report?.series?.daily || []} />
        </ChartCard>
        <ChartCard title="Randament pe tipuri">
          <BreakdownBarChart data={report?.series?.byMarket || []} valueKey="roi" name="Randament %" />
        </ChartCard>
        <ChartCard title="Randament pe ligi">
          <BreakdownBarChart data={report?.series?.byLeague || []} valueKey="roi" name="Randament %" />
        </ChartCard>
      </div>

      {/* Recent bets table */}
      <div className="border-t border-[var(--fp-border)] px-4 py-4 sm:px-5">
        <div className="mb-2 text-sm text-[var(--fp-text-muted)]">
          Pariuri verificate
        </div>
        <div className="max-h-64 overflow-auto rounded-xl border border-[var(--fp-border)]" tabIndex={0} role="region" aria-label="Pariuri verificate">
          <table className="min-w-full text-left text-sm">
            <thead className="sticky top-0 bg-fp-bg-card/95 text-[var(--fp-text-muted)]">
              <tr>
                <th className="px-2 py-1.5 font-semibold">Data</th>
                <th className="px-2 py-1.5 font-semibold">Meci</th>
                <th className="px-2 py-1.5 font-semibold">Tip</th>
                <th className="px-2 py-1.5 font-semibold">Cotă</th>
                <th className="px-2 py-1.5 font-semibold">Încredere</th>
                <th className="px-2 py-1.5 font-semibold">Avantaj</th>
                <th className="px-2 py-1.5 font-semibold">Rezultat</th>
              </tr>
            </thead>
            <tbody>
              {(report?.bets || []).slice(-80).reverse().map((b, i) => (
                <tr key={`${b.fixtureId}-${i}`} className="border-t border-[var(--fp-border)] text-[var(--fp-text)]">
                  <td className="whitespace-nowrap px-2 py-1 tabular-nums">{String(b.kickoffAt || "").slice(0, 10)}</td>
                  <td className="max-w-[180px] truncate px-2 py-1" title={`${b.homeTeam} vs ${b.awayTeam}`}>
                    {b.homeTeam} · {b.awayTeam}
                  </td>
                  <td className="px-2 py-1">{b.market}</td>
                  <td className="px-2 py-1 tabular-nums">{Number(b.odd || 0).toFixed(2)}</td>
                  <td className="px-2 py-1 tabular-nums">{b.confidence != null ? `${b.confidence}%` : "—"}</td>
                  <td className="px-2 py-1 tabular-nums">{b.ev != null ? `${b.ev}%` : "—"}</td>
                  <td className={`px-2 py-1 tabular-nums ${b.won ? "text-[var(--fp-success)]" : "text-[var(--fp-danger)]"}`}>
                    {b.won ? "+" : ""}
                    {Number(b.pnl || 0).toFixed(3)}
                  </td>
                </tr>
              ))}
              {!loading && !(report?.bets || []).length ? (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-[var(--fp-text-muted)]">
                    Niciun pariu verificat pentru aceste filtre.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

type LoadableFilters = Partial<BacktestFilters>;

function FilterField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-[var(--fp-text-muted)]">
        {label}
      </span>
      {children}
    </label>
  );
}

function ChartCard({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-card)] p-3">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <div className="text-sm font-semibold text-[var(--fp-text)]">{title}</div>
        {subtitle ? <div className="text-sm text-[var(--fp-text-muted)]">{subtitle}</div> : null}
      </div>
      {children}
    </div>
  );
}
