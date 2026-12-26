import { StatTile } from "../../design-system";
import Button from "../../design-system/Button";
import { days as dayCount } from "./app/adminView";
import { HistorySyncMonitor } from "./HistorySyncMonitor";
import { useModelMetrics } from "./useModelMetrics";

// =============================================================================
// MODEL METRICS PANEL — vizibil doar pentru admin autentificat.
// Afişează Brier 1X2, log-loss, ECE, defalcări per metodă/ligă/versiune model
// şi status pentru pipeline-ul ML (calibration maps, stacker, Elo).
// =============================================================================

type AdminModelMetricsPanelProps = {
  accessToken: string | null | undefined;
  /** Zile window pentru metrici (default 45). */
  days?: number;
};

type MetricTone = "neutral" | "accent" | "success" | "danger" | "warning";

function healthTone(value: number | null | undefined, good: number, warn: number, lowerIsBetter = true): MetricTone {
  if (value == null || !Number.isFinite(value)) return "neutral";
  const v = Number(value);
  const bad = lowerIsBetter ? v > warn : v < warn;
  const ok = lowerIsBetter ? v <= good : v >= good;
  if (ok) return "success";
  if (bad) return "danger";
  return "warning";
}

export function AdminModelMetricsPanel({ accessToken, days = 45 }: AdminModelMetricsPanelProps) {
  const {
    metrics,
    mlStatus,
    loading,
    err,
    refreshing,
    training,
    syncingHistoryNow,
    snoozedAlerts,
    setSnoozedAlerts,
    showOnlySyncFailures,
    setShowOnlySyncFailures,
    trainReport,
    load,
    snoozeAlert,
    invalidate,
    trainNow,
    runHistorySyncNow
  } = useModelMetrics({ accessToken, days });

  if (!accessToken) return null;

  const brier = metrics?.brier1x2 ?? null;
  const logLoss = metrics?.logLoss1x2 ?? null;
  const ece = metrics?.ece1x2 ?? null;

  return (
    <section className="rounded-[var(--fp-radius)] border border-[var(--fp-border)] bg-[var(--fp-bg-card)] p-4 shadow-fp-sm md:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="mt-1 text-sm text-[var(--fp-text-muted)]">
            Ultimele {dayCount(days)} · {metrics?.nProb ?? 0} pronosticuri verificate
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {mlStatus && (
            <div className="hidden text-sm text-[var(--fp-text)] sm:block">
              Calibrări: {mlStatus.calibrationMaps ?? 0} · echipe urmărite: {mlStatus.eloTeams ?? 0}
            </div>
          )}
          <button
            type="button"
            onClick={trainNow}
            disabled={training}
            className="touch-manipulation min-h-9 rounded-lg border border-fp-success/25 bg-fp-success/10 px-3 py-1.5 text-sm font-semibold text-[var(--fp-success)] hover:bg-fp-success/15 disabled:cursor-not-allowed disabled:opacity-50"
            title="Reface calibrarea modelului pe baza rezultatelor de până acum."
          >
            {training ? "Se antrenează…" : "Antrenează acum"}
          </button>
          <Button
            variant="secondary"
            size="sm"
            loading={refreshing}
            onClick={invalidate}
                        title="Modelul își recitește reglajele la următorul calcul."
          >
            Reîncarcă reglajele
          </Button>
          <button
            type="button"
            onClick={runHistorySyncNow}
            disabled={syncingHistoryNow}
            className="touch-manipulation min-h-9 rounded-lg border border-fp-success/25 bg-fp-success/10 px-3 py-1.5 text-sm font-semibold text-[var(--fp-success)] hover:bg-fp-success/15 disabled:cursor-not-allowed disabled:opacity-50"
            title="Caută acum rezultatele meciurilor terminate. Consumă apeluri API."
          >
            {syncingHistoryNow ? "Se actualizează…" : "Actualizează rezultatele"}
          </button>
          <Button
            variant="secondary"
            size="sm"
            loading={loading}
            onClick={() => void load()}
          >
            Reîncarcă pagina
          </Button>
        </div>
      </div>

      {err && <div className="mb-3 rounded-lg border border-fp-danger/25 bg-fp-danger/5 px-3 py-2 text-sm text-[var(--fp-danger)]">{err}</div>}
      {trainReport && (
        <div className="mb-3 rounded-lg border border-fp-success/35 bg-fp-success/10 px-3 py-2">
          <div className="text-sm font-semibold text-[var(--fp-success)]">Ultima antrenare</div>
          <div className="mt-1 grid grid-cols-1 gap-1 text-sm text-[var(--fp-accent)] sm:grid-cols-2">
            <div>Mod: <span className="text-[var(--fp-text)]">{trainReport.mode || "all"}</span></div>
            <div>Model: <span className="text-[var(--fp-text)]">{trainReport.modelVersion || "—"}</span></div>
            <div>Calibrare: <span className="text-[var(--fp-text)]">{trainReport.calibrationRows || 0} rezultate · {trainReport.calibrationSummary || 0} reglaje</span></div>
            <div>Combinare: <span className="text-[var(--fp-text)]">{trainReport.stackerRows || 0} rezultate · {trainReport.stackerSamples || 0} exemple · {trainReport.stackerTrained || 0} reglaje</span></div>
          </div>
          <div className="mt-1 text-sm text-[var(--fp-text-muted)]">
            terminată la {trainReport.finishedAt ? new Date(trainReport.finishedAt).toLocaleString("ro-RO") : "—"}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Eroare (Brier)" value={brier != null ? brier.toFixed(4) : "—"} hint="mai mic e mai bine" tone={healthTone(brier, 0.185, 0.205)} />
        <StatTile label="Eroare (LogLoss)" value={logLoss != null ? logLoss.toFixed(4) : "—"} hint="mai mic e mai bine" tone={healthTone(logLoss, 0.98, 1.05)} />
        <StatTile label="Abaterea șanselor" value={ece != null ? `${ece.toFixed(2)}%` : "—"} hint="față de ce s-a întâmplat" tone={healthTone(ece, 3, 6)} />
        <StatTile
          label="Ce folosește modelul"
          value={(mlStatus?.calibrationMaps || 0) > 0 ? ((mlStatus?.activeStackerWeights || 0) > 0 ? "Combinat și calibrat" : "Calibrat") : "Doar baza"}
          hint={mlStatus?.modelVersion || "—"}
          tone={(mlStatus?.activeStackerWeights || 0) > 0 ? "success" : (mlStatus?.calibrationMaps || 0) > 0 ? "accent" : "neutral"}
        />
      </div>

      {mlStatus?.seasonInfo && (
        <div className="mt-3 rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] px-3 py-2 text-sm text-[var(--fp-text)]">
          <span className="mr-3">Sezon folosit: <span className="text-[var(--fp-text)]">{mlStatus.seasonInfo.effectiveSeason ?? "—"}</span></span>
          <span className="mr-3">Dedus din dată: <span className="text-[var(--fp-text)]">{mlStatus.seasonInfo.inferredSeason ?? "—"}</span></span>
          <span className={mlStatus.seasonInfo.overrideActive ? "text-[var(--fp-warning)]" : "text-[var(--fp-success)]"}>
            {mlStatus.seasonInfo.overrideActive ? "Setat manual" : "Ales automat"}
          </span>
        </div>
      )}

      {mlStatus?.historySync && (
        <HistorySyncMonitor
          historySync={mlStatus.historySync}
          snoozedAlerts={snoozedAlerts}
          setSnoozedAlerts={setSnoozedAlerts}
          snoozeAlert={snoozeAlert}
          showOnlySyncFailures={showOnlySyncFailures}
          setShowOnlySyncFailures={setShowOnlySyncFailures}
        />
      )}

      {metrics?.calibration1x2 && metrics.calibration1x2.length > 0 && (
        <div className="mt-5 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg)] p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm text-[var(--fp-accent-hover)]">Încrederea și realitatea</span>
            <span className="text-sm text-[var(--fp-text-muted)]">cât am spus și cât a ieșit</span>
          </div>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Încrederea și realitatea">
            <table className="w-full min-w-[380px] text-sm tabular-nums">
              <thead className="text-left text-[var(--fp-text-muted)]">
                <tr>
                  <th className="py-1 pr-2">Interval</th>
                  <th className="py-1 pr-2 text-right">Câte</th>
                  <th className="py-1 pr-2 text-right">Am spus</th>
                  <th className="py-1 pr-2 text-right">A ieșit</th>
                  <th className="py-1 pr-2 text-right">Diferență</th>
                </tr>
              </thead>
              <tbody className="text-[var(--fp-text)]">
                {metrics.calibration1x2.map((b) => {
                  const gap = b.avgConfidence - b.accuracy1x2;
                  const tone = Math.abs(gap) <= 3 ? "text-[var(--fp-success)]" : Math.abs(gap) <= 6 ? "text-[var(--fp-warning)]" : "text-[var(--fp-danger)]";
                  return (
                    <tr key={b.bucket} className="border-t border-[var(--fp-border)]">
                      <td className="py-1 pr-2">{b.bucket}</td>
                      <td className="py-1 pr-2 text-right">{b.n}</td>
                      <td className="py-1 pr-2 text-right">{b.avgConfidence.toFixed(1)}%</td>
                      <td className="py-1 pr-2 text-right">{b.accuracy1x2.toFixed(1)}%</td>
                      <td className={`py-1 pr-2 text-right ${tone}`}>{gap > 0 ? "+" : ""}{gap.toFixed(1)}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {metrics?.byModelVersion && metrics.byModelVersion.length > 0 && (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <BreakdownTable title="Pe versiuni de model" rows={metrics.byModelVersion.slice(0, 6)} />
          {metrics.byMethod && <BreakdownTable title="Pe metode de calcul" rows={metrics.byMethod.slice(0, 6)} />}
        </div>
      )}

      {mlStatus?.helpers?.scripts && (
        <details className="mt-5 rounded-xl border border-dashed border-[var(--fp-border)] bg-[var(--fp-bg)] p-3 text-sm text-[var(--fp-text-muted)]">
          <summary className="cursor-pointer text-[var(--fp-accent-hover)]">Comenzi pentru reantrenare</summary>
          <ul className="mt-2 space-y-1 list-inside">
            {mlStatus.helpers.scripts.map((s) => (
              <li key={s} className="break-all">
                <code className="text-[var(--fp-text)]">{s}</code>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function BreakdownTable({
  title,
  rows
}: {
  title: string;
  rows: Array<{ key: string; n: number; brier: number; logLoss: number }>;
}) {
  return (
    <div className="rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg)] p-3">
      <div className="mb-2 text-sm text-[var(--fp-accent-hover)]">{title}</div>
      <table className="w-full text-sm tabular-nums">
        <thead className="text-left text-[var(--fp-text-muted)]">
          <tr>
            <th className="py-1 pr-2">Nume</th>
            <th className="py-1 pr-2 text-right">Câte</th>
            <th className="py-1 pr-2 text-right">Brier</th>
            <th className="py-1 pr-2 text-right">LogLoss</th>
          </tr>
        </thead>
        <tbody className="text-[var(--fp-text)]">
          {rows.map((r) => (
            <tr key={r.key} className="border-t border-[var(--fp-border)]">
              <td className="py-1 pr-2 max-w-[140px] truncate" title={r.key}>{r.key}</td>
              <td className="py-1 pr-2 text-right">{r.n}</td>
              <td className="py-1 pr-2 text-right">{r.brier.toFixed(4)}</td>
              <td className="py-1 pr-2 text-right">{r.logLoss.toFixed(4)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
