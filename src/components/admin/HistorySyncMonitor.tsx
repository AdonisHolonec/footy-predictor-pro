import type { Dispatch, SetStateAction } from "react";
import type { MlAdminStatus } from "../../types";

type HistorySync = NonNullable<MlAdminStatus["historySync"]>;

function syncHealthTone(health?: "ok" | "warn" | "fail") {
  if (health === "ok") return "text-[var(--fp-success)]";
  if (health === "fail") return "text-[var(--fp-danger)]";
  return "text-[var(--fp-warning)]";
}

function syncHintTone(level?: "ok" | "warn" | "fail") {
  if (level === "ok") return "border-fp-success/25 bg-fp-success/5 text-[var(--fp-success)]";
  if (level === "fail") return "border-fp-danger/25 bg-fp-danger/5 text-[var(--fp-danger)]";
  return "border-fp-warning/25 bg-fp-warning/5 text-[var(--fp-warning)]";
}

function reliabilityTone(reliability?: string) {
  if (reliability === "HEALTHY") return "border-fp-success/30 bg-fp-success/10 text-[var(--fp-success)]";
  if (reliability === "CRITICAL") return "border-fp-danger/35 bg-fp-danger/12 text-[var(--fp-danger)]";
  return "border-fp-warning/30 bg-fp-warning/10 text-[var(--fp-warning)]";
}

function callsBudgetTone(level?: string) {
  if (level === "critical") return "text-[var(--fp-danger)]";
  if (level === "warn") return "text-[var(--fp-warning)]";
  return "text-[var(--fp-success)]";
}

const HEALTH_WORDS = { ok: "În regulă", warn: "De urmărit", fail: "Problemă" };
const RELIABILITY_WORDS: Record<string, string> = { HEALTHY: "Merge bine", DEGRADED: "Merge cu probleme", CRITICAL: "Problemă serioasă" };
const BUDGET_WORDS: Record<string, string> = { ok: "în limite", warn: "ridicat", critical: "prea mare" };

type HistorySyncMonitorProps = {
  historySync: HistorySync;
  snoozedAlerts: Record<string, number>;
  setSnoozedAlerts: Dispatch<SetStateAction<Record<string, number>>>;
  snoozeAlert: (code: string, minutes?: number) => void;
  showOnlySyncFailures: boolean;
  setShowOnlySyncFailures: Dispatch<SetStateAction<boolean>>;
};

export function HistorySyncMonitor({
  historySync,
  snoozedAlerts,
  setSnoozedAlerts,
  snoozeAlert,
  showOnlySyncFailures,
  setShowOnlySyncFailures
}: HistorySyncMonitorProps) {
  const visibleSyncAlerts = (historySync.alerts || []).filter((alert) => {
    const code = String(alert.code || "");
    if (!code) return true;
    const until = snoozedAlerts[code];
    return !(Number.isFinite(until) && until > Date.now());
  });
  const syncRecentRows = (historySync.recent || [])
    .slice()
    .sort((a, b) => {
      if (a.ok !== b.ok) return a.ok ? 1 : -1;
      const ta = a.ranAt ? new Date(a.ranAt).getTime() : 0;
      const tb = b.ranAt ? new Date(b.ranAt).getTime() : 0;
      return tb - ta;
    })
    .filter((row) => (showOnlySyncFailures ? !row.ok : true));

  return (
    <div className="mt-4 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg)] p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-sm text-[var(--fp-accent-hover)]">Actualizarea rezultatelor</span>
        <span className={`text-sm ${syncHealthTone(historySync.health)}`}>
          {HEALTH_WORDS[historySync.health || "warn"]}
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] p-2 sm:col-span-3">
          <div className="text-sm text-[var(--fp-text-muted)]">Cât de sigur merge</div>
          <div className="mt-1">
            <span className={`inline-flex rounded px-2 py-1 text-sm font-semibold ${reliabilityTone(historySync.summary?.reliability)}`}>
              {RELIABILITY_WORDS[historySync.summary?.reliability || "DEGRADED"] ?? historySync.summary?.reliability}
            </span>
          </div>
        </div>
        <div className="rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] p-2">
          <div className="text-sm text-[var(--fp-text-muted)]">Ultima rulare</div>
          <div className="mt-1 text-sm text-[var(--fp-text)]">
            {historySync.last?.ranAt ? new Date(historySync.last.ranAt).toLocaleString("ro-RO") : "—"}
          </div>
        </div>
        <div className="rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] p-2">
          <div className="text-sm text-[var(--fp-text-muted)]">Meciuri actualizate</div>
          <div className="mt-1 text-sm text-[var(--fp-text)]">{historySync.last?.updated ?? 0}</div>
        </div>
        <div className="rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] p-2">
          <div className="text-sm text-[var(--fp-text-muted)]">Apeluri folosite</div>
          <div className="mt-1 text-sm text-[var(--fp-text)]">{historySync.last?.estimatedCalls ?? 0}</div>
        </div>
        <div className="rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] p-2">
          <div className="text-sm text-[var(--fp-text-muted)]">Rulări eșuate</div>
          <div className="mt-1 text-sm text-[var(--fp-text)]">
            {historySync.summary?.failures ?? 0} din {historySync.summary?.runs ?? 0}
          </div>
        </div>
        <div className="rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] p-2 sm:col-span-3">
          <div className="text-sm text-[var(--fp-text-muted)]">Ore de la ultima rulare</div>
          <div
            className={`mt-1 text-sm ${
 (historySync.summary?.hoursSinceLastRun ?? 999) > 8 ? "text-[var(--fp-danger)]" : "text-[var(--fp-text)]"
            }`}
          >
            {historySync.summary?.hoursSinceLastRun != null ? historySync.summary.hoursSinceLastRun.toFixed(1) : "—"}
          </div>
        </div>
        <div className="rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] p-2 sm:col-span-3">
          <div className="text-sm text-[var(--fp-text-muted)]">Ultima rulare reușită</div>
          <div className="mt-1 text-sm text-[var(--fp-text)]">
            {historySync.lastSuccessfulRun?.ranAt
              ? new Date(historySync.lastSuccessfulRun.ranAt).toLocaleString("ro-RO")
              : "Nicio rulare reușită în ultima vreme"}
          </div>
          <div
            className={`mt-1 text-sm ${
 (historySync.summary?.hoursSinceLastSuccess ?? 999) > 8 ? "text-[var(--fp-danger)]" : "text-[var(--fp-text-muted)]"
            }`}
          >
            acum{" "}
            {historySync.summary?.hoursSinceLastSuccess != null
              ? `${historySync.summary.hoursSinceLastSuccess.toFixed(1)} ore`
              : "—"}
          </div>
        </div>
      </div>
      {historySync.last?.error && (
        <div className="mt-2 rounded-lg border border-fp-danger/25 bg-fp-danger/5 px-3 py-2 text-sm text-[var(--fp-danger)]">
          {historySync.last.error}
        </div>
      )}
      {historySync.hint && (
        <div className={`mt-2 rounded-lg border px-3 py-2 text-sm ${syncHintTone(historySync.hint.level)}`}>
          <div className="font-semibold">{historySync.hint.title || "Sfat"}</div>
          <div className="mt-1">{historySync.hint.message || "—"}</div>
        </div>
      )}
      {Array.isArray(historySync.alerts) && visibleSyncAlerts.length > 0 && (
        <div className="mt-2 space-y-1">
          {Object.keys(snoozedAlerts).length > 0 && (
            <div className="mb-1 flex justify-end">
              <button
                type="button"
                onClick={() => setSnoozedAlerts({})}
                className="rounded border border-[var(--fp-border)] px-2 py-0.5 text-sm text-[var(--fp-text)] hover:bg-[var(--fp-bg-muted)]"
                title="Reafișează toate alertele ascunse local."
              >
                Arată din nou avertismentele ascunse
              </button>
            </div>
          )}
          {visibleSyncAlerts.map((alert, idx) => (
            <div
              key={`${alert.code || "alert"}-${idx}`}
              className={`rounded-lg border px-3 py-2 text-sm ${
 alert.level === "fail"
                  ? "border-fp-danger/35 bg-fp-danger/10 text-[var(--fp-danger)]"
                  : "border-fp-warning/30 bg-fp-warning/10 text-[var(--fp-warning)]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span>{alert.message || "Atenție operațională."}</span>
                <button
                  type="button"
                  onClick={() => snoozeAlert(String(alert.code || ""), 60)}
                  className="rounded border border-[var(--fp-border)] px-2 py-0.5 text-sm text-[var(--fp-text)] hover:bg-[var(--fp-bg-muted)]"
                  title="Ascunde avertismentul o oră, doar pe acest dispozitiv."
                >
                  Ascunde o oră
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        <div className="rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] px-3 py-2 text-sm text-[var(--fp-text)]">
          Rulări în 24 h: <span className="text-[var(--fp-text)]">{historySync.summary?.runs24h ?? 0}</span>
        </div>
        <div className="rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] px-3 py-2 text-sm text-[var(--fp-text)]">
          Reușite în 24 h: <span className={(historySync.summary?.successRate24h ?? 0) >= 90 ? "text-[var(--fp-success)]" : "text-[var(--fp-warning)]"}>
            {historySync.summary?.successRate24h != null ? `${historySync.summary.successRate24h.toFixed(1)}%` : "—"}
          </span>
        </div>
        <div className="rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] px-3 py-2 text-sm text-[var(--fp-text)]">
          Actualizate în 24 h: <span className="text-[var(--fp-text)]">{historySync.summary?.updated24h ?? 0}</span>
        </div>
        <div className="rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] px-3 py-2 text-sm text-[var(--fp-text)] sm:col-span-3">
          Verificate în 24 h: <span className="text-[var(--fp-text)]">{historySync.summary?.scanned24h ?? 0}</span>
        </div>
        <div className="rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] px-3 py-2 text-sm text-[var(--fp-text)]">
          Apeluri în 24 h: <span className="text-[var(--fp-text)]">{historySync.summary?.estimatedCalls24h ?? 0}</span>
        </div>
        <div className="rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] px-3 py-2 text-sm text-[var(--fp-text)] sm:col-span-2">
          Apeluri pe rulare, în medie: <span className="text-[var(--fp-text)]">
            {historySync.summary?.avgEstimatedCallsPerRun != null
              ? historySync.summary.avgEstimatedCallsPerRun.toFixed(1)
              : "—"}
          </span>
        </div>
        <div className="rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] px-3 py-2 text-sm text-[var(--fp-text)] sm:col-span-3">
          Consum:
          {" "}
          <span className={callsBudgetTone(historySync.summary?.callsBudgetLevel)}>
            {BUDGET_WORDS[String(historySync.summary?.callsBudgetLevel || "ok")] ?? "în limite"}
          </span>
          {" "}
          <span className="text-[var(--fp-text-muted)]">
            ({historySync.summary?.estimatedCalls24h ?? 0} apeluri, atenție de la {historySync.summary?.callsBudgetWarn24h ?? 500}, prea mult de la {historySync.summary?.callsBudgetCritical24h ?? 1000})
          </span>
        </div>
      </div>
      {Array.isArray(historySync.recent) && historySync.recent.length > 0 && (
        <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Rulările recente">
          <div className="mb-2 flex justify-end">
            <button
              type="button"
              onClick={() => setShowOnlySyncFailures((prev) => !prev)}
              className={`rounded border px-2 py-0.5 text-sm ${
 showOnlySyncFailures
 ? "border-fp-danger/35 bg-fp-danger/10 text-[var(--fp-danger)]"
                  : "border-[var(--fp-border)] text-[var(--fp-text)] hover:bg-[var(--fp-bg-muted)]"
              }`}
              title="Afișează doar rulările eșuate."
            >
              {showOnlySyncFailures ? "Arată toate rulările" : "Arată doar eșecurile"}
            </button>
          </div>
          <table className="w-full min-w-[420px] text-sm tabular-nums">
            <thead className="text-left text-[var(--fp-text-muted)]">
              <tr>
                <th className="py-1 pr-2">Când</th>
                <th className="py-1 pr-2">Pornită de</th>
                <th className="py-1 pr-2 text-right">Apeluri</th>
                <th className="py-1 pr-2 text-right">Actualizate</th>
                <th className="py-1 pr-2 text-right">Reușită</th>
              </tr>
            </thead>
            <tbody className="text-[var(--fp-text)]">
              {syncRecentRows.slice(0, 6).map((row, idx) => (
                <tr key={`${row.ranAt || "na"}-${idx}`} className="border-t border-[var(--fp-border)]">
                  <td className="py-1 pr-2">{row.ranAt ? new Date(row.ranAt).toLocaleString("ro-RO") : "—"}</td>
                  <td className="py-1 pr-2">{row.source || "—"}</td>
                  <td className="py-1 pr-2 text-right">{row.estimatedCalls ?? 0}</td>
                  <td className="py-1 pr-2 text-right">{row.updated ?? 0}</td>
                  <td className={`py-1 pr-2 text-right ${row.ok ? "text-[var(--fp-success)]" : "text-[var(--fp-danger)]"}`}>{row.ok ? "da" : "nu"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {historySync.persist && (
        <div className="mt-3 rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] p-2">
          <div className="mb-1 text-sm text-[var(--fp-text-muted)]">Salvarea pronosticurilor</div>
          <div className="grid grid-cols-2 gap-2 text-sm text-[var(--fp-text)] sm:grid-cols-3">
            <div>rulări: {historySync.persist.runs ?? 0}</div>
            <div>salvate noi: {historySync.persist.inserted ?? 0}</div>
            <div>actualizate: {historySync.persist.updated ?? 0}</div>
            <div>sărite, meci terminat: {historySync.persist.skippedFinal ?? 0}</div>
            <div>sărite, date vechi: {historySync.persist.skippedStale ?? 0}</div>
            <div>sărite, înainte de start: {historySync.persist.skippedPrekickoff ?? 0}</div>
          </div>
        </div>
      )}
    </div>
  );
}
