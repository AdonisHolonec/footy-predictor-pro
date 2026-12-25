import { useState } from "react";
import { useLocale } from "../../context/LocaleContext";
import Banner from "../../design-system/Banner";
import Button from "../../design-system/Button";
import EmptyState from "../../design-system/EmptyState";
import Skeleton from "../../design-system/Skeleton";
import TicketCard from "./TicketCard";
import { useGlobalSpecialBetHistory } from "../../hooks/useGlobalSpecialBetHistory";
import type { GlobalSpecialBetKind } from "../../types/globalSpecialBet";
import type { FixtureLabel } from "../../utils/globalSpecialBetView";

type Props = {
  /** Which product this list shows. Sent to the server; never used to filter a received page. */
  kind: GlobalSpecialBetKind;
  fixtureIndex?: Map<number, FixtureLabel>;
  /** Empty-state CTA (UX-E): opens the builder. */
  onBuild?: () => void;
};

/** Empty copy is per product: "no combos yet" and "no systems yet" are different facts. */
const EMPTY_KEY: Record<GlobalSpecialBetKind, string> = {
  combo: "gsb.ticketsEmptyCombo",
  system: "gsb.ticketsEmptySystem"
};

/**
 * One product's stored tickets, newest first.
 *
 * The list a tab owns. `kind` goes to the API as a query parameter, so what
 * arrives is already only this product — the array is never filtered after the
 * fact. That matters for more than tidiness: `hasMore` is inferred from a page
 * being full, so filtering a mixed page client-side would leave the Load-more
 * button describing a set that is no longer on screen.
 *
 * Every value shown is the stored snapshot; TicketCard draws it.
 */
export default function GlobalSpecialBetTicketList({ kind, fixtureIndex, onBuild }: Props) {
  const { t, locale } = useLocale();
  const { state, loadMore, retry } = useGlobalSpecialBetHistory({ kind });
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const intlLocale = locale === "ro" ? "ro-RO" : "en-GB";
  const formatDay = (value: string) => {
    const ms = Date.parse(value);
    if (!Number.isFinite(ms)) return value;
    return new Intl.DateTimeFormat(intlLocale, { day: "2-digit", month: "short", year: "numeric" }).format(new Date(ms));
  };
  /** "18 aug · 16:08" — when the ticket was built; falls back to the bet date. */
  const formatBuiltAt = (bet: { created_at?: string | null; bet_date: string }) => {
    const ms = Date.parse(String(bet.created_at || ""));
    if (!Number.isFinite(ms)) return formatDay(bet.bet_date);
    const d = new Date(ms);
    const day = new Intl.DateTimeFormat(intlLocale, { day: "numeric", month: "short" }).format(d);
    const time = new Intl.DateTimeFormat(intlLocale, { hour: "2-digit", minute: "2-digit" }).format(d);
    return `${day} · ${time}`;
  };

  if (state.phase === "loading") {
    return (
      <div role="status" aria-live="polite" className="space-y-2">
        <p className="sr-only">{t("gsb.historyLoading")}</p>
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (state.phase === "error") {
    return (
      <Banner tone="danger" live="alert" className="!px-4 !py-3">
        <p className="font-display text-sm font-semibold text-[var(--fp-danger)]">{t("gsb.historyErrorTitle")}</p>
        <p className="mt-1 text-[length:var(--fp-body)] text-[var(--fp-text-muted)]">
          {state.error.message || t(state.error.messageKey)}
        </p>
        {state.error.retryable && (
          <Button className="mt-3" variant="secondary" onClick={retry}>
            {t("gsb.retry")}
          </Button>
        )}
      </Banner>
    );
  }

  if (state.bets.length === 0) {
    return (
      <EmptyState
        title={t(EMPTY_KEY[kind])}
        description={t("tickets.emptyDesc")}
        actionLabel={onBuild ? t("tickets.emptyCta") : undefined}
        onAction={onBuild}
      />
    );
  }

  return (
    <>
      <ul className="space-y-3">
        {state.bets.map((bet) => (
          <TicketCard
            key={bet.id}
            bet={bet}
            when={formatBuiltAt(bet)}
            betDay={formatDay(bet.bet_date)}
            expanded={expandedId === bet.id}
            onToggle={() => setExpandedId(expandedId === bet.id ? null : bet.id)}
            fixtureIndex={fixtureIndex}
          />
        ))}
      </ul>

      {state.hasMore && (
        <Button variant="secondary" onClick={loadMore}>
          {t("gsb.historyLoadMore")}
        </Button>
      )}
    </>
  );
}
