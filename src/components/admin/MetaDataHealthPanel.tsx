import { useCallback, useEffect, useState } from "react";
import { days as dayCount } from "./app/adminView";
import { Card, StatTile, EmptyState, ErrorState, Skeleton } from "../../design-system";
import {
  loadMetaDataHealth,
  type MetaDataHealthResponse,
  type MetaFamilyRow,
  type MetaReadiness
} from "../../services/metaLearningService";

/**
 * Meta Learning — Data Health.
 *
 * Sprint 1 of the Meta Learning & Benchmark Intelligence layer. Reports COVERAGE and
 * STATISTICAL POWER, and deliberately reports no performance verdict: with roughly a
 * one-in-ten comparability ceiling against API-Football, this panel exists to tell an
 * operator whether any future "who is better" claim is answerable yet.
 *
 * Read-only. Nothing shown here affects PredictorV3, the pipeline, the Recommendation
 * Engine or ValueEngine. Layout follows BenchmarkPanel.tsx's conventions.
 */

const READINESS_LABEL: Record<MetaReadiness, string> = {
  insufficient_data: "Prea puține date",
  leaning_possible: "Se vede o tendință",
  dominant_possible: "Se poate trage o concluzie",
  no_external_counterpart: "Nu are cu ce fi comparat"
};

const READINESS_TONE: Record<MetaReadiness, "success" | "accent" | "neutral" | "danger"> = {
  insufficient_data: "neutral",
  leaning_possible: "accent",
  dominant_possible: "success",
  no_external_counterpart: "neutral"
};

function ReadinessChip({ readiness }: { readiness: MetaReadiness }) {
  const tone = READINESS_TONE[readiness] ?? "neutral";
  const toneClass =
    tone === "success"
      ? "bg-[color-mix(in_srgb,var(--fp-success)_18%,transparent)] text-[var(--fp-success)]"
      : tone === "accent"
        ? "bg-[color-mix(in_srgb,var(--fp-accent)_18%,transparent)] text-[var(--fp-accent)]"
        : "bg-[color-mix(in_srgb,var(--fp-text-muted)_16%,transparent)] text-[var(--fp-text-muted)]";
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-sm font-medium ${toneClass}`}>
      {READINESS_LABEL[readiness] ?? readiness}
    </span>
  );
}

/** null projection means "unknown" (no accrual observed yet) — never render it as "soon". */
function formatDays(days: number | null): string {
  if (days === 0) return "atins";
  if (days == null) return "necunoscut";
  if (days > 3650) return "peste 10 ani";
  return `cam ${dayCount(days)}`;
}

function formatPct(value: number | null): string {
  return value == null ? "—" : `${value}%`;
}

export default function MetaDataHealthPanel() {
  const [days, setDays] = useState(90);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<MetaDataHealthResponse | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await loadMetaDataHealth(days));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Nu am putut încărca datele.");
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <ErrorState title="Eroare" message={error} onRetry={load} retryLabel="Încearcă din nou" />;

  const health = data?.health;
  const coverage = health?.coverage;
  const power = health?.power;

  if (!loading && health && coverage && coverage.ourSelections === 0) {
    return (
      <EmptyState
        title="Încă nu sunt date"
        description="Pagina se completează după prima actualizare automată de noapte. Nu consumă apeluri API."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-[var(--fp-text)]">Avem destule date?</h2>
          <p className="mt-0.5 text-sm text-[var(--fp-text-muted)]">
            Aici se vede doar dacă datele ajung pentru o concluzie, nu cine este mai bun.
            {data ? ` Model: ${data.modelVersion} · ${data.contextVersion}` : ""}
          </p>
        </div>
        <select
          aria-label="Perioada"
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          className="rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-card)] px-2 py-1 text-sm text-[var(--fp-text)]"
        >
          <option value={30}>Ultimele 30 de zile</option>
          <option value={90}>Ultimele 90 de zile</option>
          <option value={180}>Ultimele 180 de zile</option>
          <option value={365}>Ultimele 365 de zile</option>
        </select>
      </div>

      {loading && !health ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-[var(--fp-radius)]" />
          ))}
        </div>
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-[var(--fp-text)]">
                Putem spune deja cine este mai bun?
              </h3>
              {power ? <ReadinessChip readiness={power.readiness} /> : null}
            </div>
            <p className="mt-1 text-sm text-[var(--fp-text-muted)]">
              Contează doar meciurile în care <strong>unul singur</strong> a nimerit. Când amândoi nimeresc sau
              amândoi greșesc, nu aflăm nimic despre cine este mai bun.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatTile
                label="Unul singur a nimerit"
                value={power ? String(power.discordantN) : "—"}
                hint={
                  power
                    ? `Trebuie ${power.minDiscordantLeaning} pentru o tendință, ${power.minDiscordantDominant} pentru o concluzie`
                    : undefined
                }
                loading={loading}
              />
              <StatTile label="Meciuri comparate" value={power ? String(power.pairedSettled) : "—"} loading={loading} />
              <StatTile
                label="Până la o tendință"
                value={power ? formatDays(power.projectedDaysToLeaning) : "—"}
                hint="Estimat după ritmul din această perioadă"
                loading={loading}
              />
              <StatTile
                label="Până la o concluzie"
                value={power ? formatDays(power.projectedDaysToDominant) : "—"}
                hint="Estimat după ritmul din această perioadă"
                loading={loading}
              />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatTile label="Amândoi corect" value={power ? String(power.bothCorrect) : "—"} tone="success" />
              <StatTile label="Amândoi greșit" value={power ? String(power.bothWrong) : "—"} tone="danger" />
              <StatTile label="Doar noi corect" value={power ? String(power.onlyOursCorrect) : "—"} tone="accent" />
              <StatTile label="Doar ei corect" value={power ? String(power.onlyTheirsCorrect) : "—"} />
            </div>
          </Card>

          <Card>
            <h3 className="font-display text-sm font-semibold text-[var(--fp-text)]">Cât se poate compara</h3>
            <p className="mt-1 text-sm text-[var(--fp-text-muted)]">
              API-Football dă pronosticuri pentru rezultat și goluri și, mai rar, pentru „ambele marchează” și șansă
              dublă. Pentru cornere, cartonașe, șuturi și scor exact nu avem cu cine ne compara.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatTile
                label="Se pot compara"
                value={formatPct(coverage?.comparabilityPct ?? null)}
                hint="Din pronosticurile noastre verificate"
                loading={loading}
              />
              <StatTile
                label="Fără corespondent"
                value={formatPct(coverage?.noExternalCounterpartPct ?? null)}
                hint="Tipuri pe care ei nu le acoperă"
                loading={loading}
              />
              <StatTile
                label="Ei nu s-au pronunțat"
                value={formatPct(coverage?.providerAbstentionPct ?? null)}
                hint="Meciuri fără o părere clară din partea lor"
                loading={loading}
              />
              <StatTile
                label="Luate din text"
                value={formatPct(coverage?.adviceSourcedPct ?? null)}
                hint="Pronosticuri deduse din comentariile lor, nefolosite la concluzii"
                loading={loading}
              />
              <StatTile
                label="Nu se pot compara"
                value={formatPct(coverage?.agreeNullPct ?? null)}
                hint="Alt tip de pronostic sau altă limită de goluri"
                loading={loading}
              />
              <StatTile
                label="Au o cotă atașată"
                value={formatPct(coverage?.providerPricedCoveragePct ?? null)}
                hint="Ei nu publică cote, folosim cotele salvate de noi"
                loading={loading}
              />
              <StatTile
                label="Pronosticuri verificate"
                value={coverage ? String(coverage.ourSettled) : "—"}
                loading={loading}
              />
              <StatTile
                label="Scoase pentru nepotriviri"
                value={coverage ? String(coverage.settlementDisagreementsDropped) : "—"}
                hint="Rezultatul salvat și reverificarea nu s-au potrivit"
                loading={loading}
                tone={coverage && coverage.settlementDisagreementsDropped > 0 ? "danger" : "neutral"}
              />
            </div>
          </Card>

          <Card>
            <h3 className="font-display text-sm font-semibold text-[var(--fp-text)]">Pe tipuri de pronostic</h3>
            <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Pe tipuri de pronostic">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="text-[var(--fp-text-muted)]">
                    <th className="pb-2 pr-4 font-semibold">Tip</th>
                    <th className="pb-2 pr-4 font-semibold">Ale noastre</th>
                    <th className="pb-2 pr-4 font-semibold">Verificate</th>
                    <th className="pb-2 pr-4 font-semibold">Comparate</th>
                    <th className="pb-2 pr-4 font-semibold">Unul a nimerit</th>
                    <th className="pb-2 pr-4 font-semibold">Până la concluzie</th>
                    <th className="pb-2 font-semibold">Stare</th>
                  </tr>
                </thead>
                <tbody>
                  {!health?.byFamily?.length ? (
                    <tr>
                      <td colSpan={7} className="py-3 text-[var(--fp-text-muted)]">
                        Niciun pronostic în această perioadă.
                      </td>
                    </tr>
                  ) : (
                    health.byFamily.map((row: MetaFamilyRow) => (
                      <tr
                        key={row.family}
                        className={`border-t border-[var(--fp-border)] ${
 row.externallyComparable ? "" : "text-[var(--fp-text-muted)]"
                        }`}
                      >
                        <td className="py-2 pr-4 font-medium text-[var(--fp-text)]">{row.family}</td>
                        <td className="py-2 pr-4 tabular-nums">{row.ourSelections}</td>
                        <td className="py-2 pr-4 tabular-nums">{row.ourSettled}</td>
                        <td className="py-2 pr-4 tabular-nums">{row.pairedSettled}</td>
                        <td className="py-2 pr-4 tabular-nums">{row.discordantN}</td>
                        <td className="py-2 pr-4 tabular-nums">
                          {row.externallyComparable ? formatDays(row.projectedDaysToDominant) : "—"}
                        </td>
                        <td className="py-2">
                          <ReadinessChip readiness={row.readiness} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          {data?.lastRun ? (
            <Card>
              <h3 className="font-display text-sm font-semibold text-[var(--fp-text)]">Ultima actualizare</h3>
              <p className="mt-1 text-sm text-[var(--fp-text-muted)]">
                {data.lastRun.ok ? "Reușită" : "Eșuată"} · începută la {new Date(data.lastRun.startedAt).toLocaleString("ro-RO")}
                {data.lastRun.finishedAt
                  ? ` · terminată la ${new Date(data.lastRun.finishedAt).toLocaleTimeString("ro-RO")}`
                  : ""}
                {data.lastRun.error ? ` · ${data.lastRun.error}` : ""}
              </p>
            </Card>
          ) : null}
        </>
      )}
    </div>
  );
}
