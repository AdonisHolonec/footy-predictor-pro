import { useCallback, useEffect, useState } from "react";
import Card from "../../design-system/Card";
import EmptyState from "../../design-system/EmptyState";
import ErrorState from "../../design-system/ErrorState";
import SectionHeader from "../../design-system/SectionHeader";
import SegmentedControl from "../../design-system/SegmentedControl";
import Skeleton from "../../design-system/Skeleton";
import {
  ProductFunnelError,
  conversionSteps,
  fetchProductFunnel,
  type FunnelWindow,
  type ProductFunnelSummary
} from "../../services/productFunnelService";

/**
 * Product funnel (migration 074). Self-contained like the other admin panels: it
 * fetches its own data. Everything here is a COUNT computed in SQL; no visitor
 * or user identity reaches this screen.
 *
 * Funnels are strict: a step counts the visitors who also did every earlier step
 * in the window. A visitor is a signed-in account or one anonymous browser
 * session, so someone who signs in midway is counted as two visitors.
 *
 * Romanian literals, like the rest of the admin panel.
 */

const WINDOWS: { value: `${FunnelWindow}`; label: string }[] = [
  { value: "7", label: "7 zile" },
  { value: "30", label: "30 de zile" },
  { value: "90", label: "90 de zile" }
];

const EVENT_LABELS: Record<string, string> = {
  match_open: "Au deschis un meci",
  predict_run: "Au cerut pronosticuri",
  value_engine_view: "Au văzut analiza cotelor",
  watchlist_add: "Au urmărit un meci",
  watchlist_remove: "Au renunțat la un meci urmărit",
  ticket_build: "Au făcut un bilet",
  pricing_view: "S-au uitat la abonamente",
  upgrade_click: "Au apăsat pe abonare",
  referral_share: "Au trimis o invitație"
};

const FUNNEL_LABELS: Record<string, string> = {
  discovery: "De la meci la urmărire",
  monetization: "Spre abonament"
};

const labelFor = (event: string) => EVENT_LABELS[event] ?? event;
const fmt = (n: number) => n.toLocaleString("ro-RO");

function describeError(err: unknown): string {
  if (err instanceof ProductFunnelError) {
    if (err.status === 403) return "Este necesar acces de administrator.";
    if (err.status === 401) return "Sesiunea a expirat. Intră din nou în cont.";
  }
  return "Nu am putut încărca datele. Încearcă din nou.";
}

function FunnelCard({ id, steps }: ProductFunnelSummary["funnels"][number]) {
  const name = FUNNEL_LABELS[id] ?? id;
  const rows = conversionSteps(steps);
  const top = Math.max(1, rows[0]?.visitors ?? 0);
  return (
    <Card padding="md">
      <h3 className="text-sm font-semibold text-[var(--fp-text)]">{name}</h3>
      <ol aria-label={name} className="mt-3 space-y-3">
        {rows.map((step, i) => (
          <li key={step.event}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="text-[var(--fp-text)]">
                <span className="mr-1.5 tabular-nums text-[var(--fp-text-muted)]">{i + 1}.</span>
                {labelFor(step.event)}
              </span>
              <span className="font-semibold tabular-nums text-[var(--fp-text)]">{fmt(step.visitors)}</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--fp-bg-muted)]" aria-hidden="true">
              <div
                className="h-full rounded-full bg-[var(--fp-accent)]"
                style={{ width: `${Math.round((step.visitors / top) * 100)}%` }}
              />
            </div>
            {i > 0 && (
              <p className="mt-1 text-sm tabular-nums text-[var(--fp-text-muted)]">
                {step.fromPrevious === null ? "—" : `${step.fromPrevious}% din pasul anterior`}
                {" · "}
                {step.fromFirst === null ? "—" : `${step.fromFirst}% din primul pas`}
              </p>
            )}
          </li>
        ))}
      </ol>
    </Card>
  );
}

export default function AdminProductFunnelPanel() {
  const [days, setDays] = useState<FunnelWindow>(30);
  const [summary, setSummary] = useState<ProductFunnelSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (window: FunnelWindow) => {
    setLoading(true);
    setError(null);
    try {
      setSummary(await fetchProductFunnel(window));
    } catch (err) {
      setSummary(null);
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  // On mount and on window change only; a funnel needs no polling.
  useEffect(() => {
    void load(days);
  }, [days, load]);

  const isEmpty = summary !== null && summary.totals.every((t) => t.events === 0);

  return (
    <section aria-labelledby="product-funnel-heading" className="space-y-4">
      <SectionHeader
        id="product-funnel-heading"
        title="Pas cu pas"
        description="Doar numere. Un vizitator este un cont sau cineva neintrat în cont."
        action={
          <SegmentedControl
            mode="toggle"
            aria-label="Perioada"
            options={WINDOWS}
            value={`${days}` as `${FunnelWindow}`}
            onChange={(v) => setDays(Number(v) as FunnelWindow)}
            disabled={loading}
          />
        }
      />

      {loading && (
        <div className="space-y-2">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      )}

      {!loading && error && <ErrorState title="Eroare" message={error} onRetry={() => void load(days)} retryLabel="Încearcă din nou" />}

      {!loading && !error && isEmpty && (
        <EmptyState
          title="Nimic înregistrat în această perioadă"
          description="Datele apar pe măsură ce oamenii folosesc aplicația. Alege o perioadă mai lungă."
        />
      )}

      {!loading && !error && summary && !isEmpty && (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {summary.funnels.map((f) => (
              <FunnelCard key={f.id} {...f} />
            ))}
          </div>

          <Card padding="md">
            <table className="w-full text-sm">
              <caption className="pb-2 text-left text-sm font-semibold text-[var(--fp-text)]">
                Toate acțiunile, ultimele {summary.days === 7 ? "7 zile" : `${summary.days} de zile`}
              </caption>
              <thead>
                <tr className="text-left text-[var(--fp-text-muted)]">
                  <th scope="col" className="py-1.5 font-medium">Ce au făcut</th>
                  <th scope="col" className="py-1.5 text-right font-medium">De câte ori</th>
                  <th scope="col" className="py-1.5 text-right font-medium">Vizitatori</th>
                  <th scope="col" className="py-1.5 text-right font-medium">Cu cont</th>
                </tr>
              </thead>
              <tbody>
                {summary.totals.map((t) => (
                  <tr key={t.event} className="border-t border-[var(--fp-border)]">
                    <th scope="row" className="py-1.5 text-left font-normal text-[var(--fp-text)]">
                      {labelFor(t.event)}
                    </th>
                    <td className="py-1.5 text-right tabular-nums">{fmt(t.events)}</td>
                    <td className="py-1.5 text-right tabular-nums">{fmt(t.visitors)}</td>
                    <td className="py-1.5 text-right tabular-nums">{fmt(t.signedInVisitors)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </section>
  );
}
