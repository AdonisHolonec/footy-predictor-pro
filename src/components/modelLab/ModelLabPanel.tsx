import { useCallback, useEffect, useState } from "react";
import type { ModelLabBundle, ModelLabResult, ModelSelectionBundle } from "../../types";
import { loadModelLab, loadModelSelection } from "../../services/backtestService";
import { Button, FilterChip } from "../../design-system";
import { counted, days as dayCount } from "../admin/app/adminView";

function metricTone(value: number, kind: "roi" | "ev"): string {
  if (kind === "roi" || kind === "ev") {
    if (value > 0) return "text-[var(--fp-success)]";
    if (value < 0) return "text-[var(--fp-danger)]";
  }
  return "text-[var(--fp-text-muted)]";
}

function Cell({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <td className={`px-2.5 py-2 text-sm tabular-nums ${className}`}>{children}</td>;
}

export default function ModelLabPanel() {
  const [days, setDays] = useState(90);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lab, setLab] = useState<ModelLabBundle | null>(null);
  const [selection, setSelection] = useState<ModelSelectionBundle | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [labRes, selRes] = await Promise.allSettled([loadModelLab(days), loadModelSelection()]);
      setLab(labRes.status === "fulfilled" ? labRes.value : null);
      setSelection(selRes.status === "fulfilled" ? selRes.value : null);
      if (labRes.status === "rejected" && selRes.status === "rejected") {
        throw labRes.reason instanceof Error ? labRes.reason : new Error("Nu am putut încărca variantele.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nu am putut încărca variantele.");
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const models: ModelLabResult[] = lab?.models || [];

  return (
    <div className="mt-4 overflow-hidden rounded-[var(--fp-radius)] border border-[var(--fp-border)] bg-[var(--fp-bg-card)] shadow-fp-sm sm:mt-5">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--fp-border)] px-3.5 py-3 sm:px-5">
        <p className="text-base font-semibold text-[var(--fp-text)]">Ultimele {dayCount(days)}</p>
        <div className="flex flex-wrap items-center gap-1.5">
          {[30, 90, 180].map((d) => (
            <FilterChip
              key={d}
              selected={days === d}
              onClick={() => setDays(d)}
              >
                {dayCount(d)}
              </FilterChip>
          ))}
          <Button variant="primary" size="sm" loading={loading} onClick={() => void refresh()}>
            Reîncarcă
          </Button>
        </div>
      </div>

      {error ? (
        <div className="mx-4 mt-3 rounded-lg border border-fp-danger/30 bg-fp-danger/10 px-3 py-2 text-sm text-[var(--fp-danger)] sm:mx-5">
          {error}
        </div>
      ) : null}

      {selection ? (
        <div className="mx-4 mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border border-fp-accent/30 bg-[var(--fp-accent-muted)] px-3 py-2.5 sm:mx-5">
          <span className="text-sm text-[var(--fp-text-muted)]">
            Varianta folosită acum
          </span>
          <span className="text-sm font-bold text-[var(--fp-accent)]">
            {selection.active?.id || selection.selected?.id || "E"} · {selection.active?.name || selection.selected?.name || "Totul pornit"}
          </span>
          {selection.active?.promotedAt ? (
            <span className="text-sm text-[var(--fp-text-muted)]">
              aleasă pe {new Date(selection.active.promotedAt).toLocaleDateString("ro-RO")}
            </span>
          ) : (
            <span className="text-sm text-[var(--fp-text-muted)]">aleasă implicit</span>
          )}
          <span className="ml-auto flex flex-wrap gap-2">
            {(selection.windows || []).map((w) => (
              <span key={w.key} className="text-sm text-[var(--fp-text-muted)]">
                {w.key}: <span className="text-[var(--fp-text)]">{w.winner?.id || "—"}</span>
              </span>
            ))}
          </span>
        </div>
      ) : null}

      <div className="px-2 py-3 sm:px-4">
        {lab ? (
          <div className="mb-2 flex flex-wrap items-center gap-3 px-1 text-sm text-[var(--fp-text-muted)]">
            <span>{counted(lab.totalSettled, "Un pronostic verificat", "pronosticuri verificate")}</span>
            {lab.best ? (
              <span className="text-[var(--fp-success)]">
                Cel mai bun randament: {lab.best.name} ({lab.best.roi >= 0 ? "+" : ""}
                {lab.best.roi}%)
              </span>
            ) : null}
          </div>
        ) : null}

        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Variantele">
          <table className="w-full min-w-[640px] border-collapse">
            <thead>
              <tr className="border-b border-[var(--fp-border)] text-left text-sm text-[var(--fp-text-muted)]">
                <th className="px-2.5 py-2">Variantă</th>
                <th className="px-2.5 py-2 text-right">Câte</th>
                <th className="px-2.5 py-2 text-right">Cât nimerește</th>
                <th className="px-2.5 py-2 text-right">Randament</th>
                <th className="px-2.5 py-2 text-right">Câștig pe miză</th>
                <th className="px-2.5 py-2 text-right">Eroare (LogLoss)</th>
                <th className="px-2.5 py-2 text-right">Eroare (Brier)</th>
                <th className="px-2.5 py-2 text-right">Avantaj estimat</th>
              </tr>
            </thead>
            <tbody>
              {models.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-6 text-center text-sm text-[var(--fp-text-muted)]">
                    {loading ? "Se calculează…" : "Nimic verificat încă"}
                  </td>
                </tr>
              ) : (
                models.map((m) => (
                  <tr key={m.id} className="border-b border-[var(--fp-border)] hover:bg-[var(--fp-bg-muted)]">
                    <td className="px-2.5 py-2">
                      <div className="text-sm font-semibold text-[var(--fp-text)]">
                        <span className="mr-1.5 text-[var(--fp-accent)]">{m.id}</span>
                        {m.name}
                      </div>
                    </td>
                    <Cell className="text-right text-[var(--fp-text-muted)]">{m.samples}</Cell>
                    <Cell className="text-right text-[var(--fp-text)]">{m.accuracy.toFixed(1)}%</Cell>
                    <Cell className={`text-right ${metricTone(m.roi, "roi")}`}>
                      {m.roi >= 0 ? "+" : ""}
                      {m.roi.toFixed(1)}%
                    </Cell>
                    <Cell className={`text-right ${metricTone(m.yield, "roi")}`}>
                      {m.yield >= 0 ? "+" : ""}
                      {m.yield.toFixed(1)}%
                    </Cell>
                    <Cell className="text-right text-[var(--fp-text-muted)]">{m.logLoss ?? "—"}</Cell>
                    <Cell className="text-right text-[var(--fp-text-muted)]">{m.brier ?? "—"}</Cell>
                    <Cell className={`text-right ${metricTone(m.expectedValue, "ev")}`}>
                      {m.expectedValue >= 0 ? "+" : ""}
                      {m.expectedValue.toFixed(1)}%
                    </Cell>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
