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
 * English literals, like every other admin surface.
 */

const WINDOWS: { value: `${FunnelWindow}`; label: string }[] = [
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" }
];

const EVENT_LABELS: Record<string, string> = {
  match_open: "Match opened",
  predict_run: "Predict run",
  value_engine_view: "Value Engine viewed",
  watchlist_add: "Added to watchlist",
  watchlist_remove: "Removed from watchlist",
  ticket_build: "Ticket built",
  pricing_view: "Pricing viewed",
  upgrade_click: "Upgrade clicked",
  referral_share: "Referral shared"
};

const FUNNEL_LABELS: Record<string, string> = {
  discovery: "Discovery",
  monetization: "Monetization"
};

const labelFor = (event: string) => EVENT_LABELS[event] ?? event;
const fmt = (n: number) => n.toLocaleString("en-US");

function describeError(err: unknown): string {
  if (err instanceof ProductFunnelError) {
    if (err.status === 403) return "You do not have admin access.";
    if (err.status === 401) return "Your session expired. Sign in again.";
  }
  return "The funnel could not be loaded. Try again.";
}

function FunnelCard({ id, steps }: ProductFunnelSummary["funnels"][number]) {
  const name = FUNNEL_LABELS[id] ?? id;
  const rows = conversionSteps(steps);
  const top = Math.max(1, rows[0]?.visitors ?? 0);
  return (
    <Card padding="md">
      <h3 className="text-sm font-semibold text-[var(--fp-text)]">{name}</h3>
      <ol aria-label={`${name} funnel`} className="mt-3 space-y-3">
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
              <p className="mt-1 text-[11px] tabular-nums text-[var(--fp-text-muted)]">
                {step.fromPrevious === null ? "—" : `${step.fromPrevious}% of previous`}
                {" · "}
                {step.fromFirst === null ? "—" : `${step.fromFirst}% of first`}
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
        title="Product funnel"
        description="What people do in the app. Counts only; visitors are accounts or anonymous browser sessions."
        action={
          <SegmentedControl
            mode="toggle"
            aria-label="Time window"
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

      {!loading && error && <ErrorState message={error} onRetry={() => void load(days)} />}

      {!loading && !error && isEmpty && (
        <EmptyState
          title="No events recorded in this window yet"
          description="Events appear as people use the app. Try a longer window."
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
                All events · last {summary.days} days
              </caption>
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide text-[var(--fp-text-muted)]">
                  <th scope="col" className="py-1.5 font-medium">Event</th>
                  <th scope="col" className="py-1.5 text-right font-medium">Events</th>
                  <th scope="col" className="py-1.5 text-right font-medium">Visitors</th>
                  <th scope="col" className="py-1.5 text-right font-medium">Signed in</th>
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
