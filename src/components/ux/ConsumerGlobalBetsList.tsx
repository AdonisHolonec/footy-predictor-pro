import { useCallback, useEffect, useState } from "react";
import { useLocale } from "../../context/LocaleContext";
import EmptyState from "../../design-system/EmptyState";
import ErrorState from "../../design-system/ErrorState";
import Skeleton from "../../design-system/Skeleton";
import TicketCard from "./TicketCard";
import { fetchPublishedGlobalBets } from "../../services/globalSpecialBetService";
import type { GlobalSpecialBet } from "../../types/globalSpecialBet";
import { formatDateTime, type FixtureLabel } from "../../utils/globalSpecialBetView";

/**
 * Tickets → Global Bets, for consumers. READ-ONLY by construction, not by
 * hiding controls.
 *
 * ── WHY A NEW COMPONENT AND NOT GlobalSpecialBetTicketList ───────────────────
 * That list looks like the obvious reuse and is not: it sources its data from
 * `useGlobalSpecialBetHistory({ kind })`, which calls the USER endpoint and
 * returns the caller's OWN tickets. It cannot render a GLOBAL ticket, because
 * the query behind it filters on `user_id` and a GLOBAL row has none.
 *
 * The ticket itself is ownership-agnostic, so both lists draw it with TicketCard.
 * Only the data source differs.
 *
 * ── NAMING ───────────────────────────────────────────────────────────────────
 * "GlobalSpecialBet" in this codebase is the historical name of the USER
 * multi-leg ticket product. It is NOT `bet_type = 'GLOBAL'`. This component is
 * the only consumer surface that renders the latter, which is why it does not
 * carry that prefix.
 *
 * ── WHAT A CONSUMER CANNOT DO ────────────────────────────────────────────────
 * There is no generate, publish, edit or delete control here, and none is
 * suppressed conditionally — the component has no mutating call to make. The
 * service it uses exposes a single read with no owner or publication-state
 * parameter, so a draft or another user's ticket cannot be requested even by a
 * modified client. RLS (migration 068) is the backstop.
 *
 * Rendered identically on desktop and mobile: one column of cards, no viewport
 * branch and no breakpoint that hides content.
 */

type Props = {
  fixtureIndex?: Map<number, FixtureLabel>;
};

export default function ConsumerGlobalBetsList({ fixtureIndex }: Props) {
  const { t, locale } = useLocale();
  const [bets, setBets] = useState<GlobalSpecialBet[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      setBets(await fetchPublishedGlobalBets());
    } catch {
      // The reason is never rendered: a server message can name a column or a
      // constraint, and a reader has no use for either.
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="space-y-3" data-testid="global-bets-loading">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  if (failed) {
    return (
      <ErrorState
        title={t("tickets.globalBetsTitle")}
        message={t("tickets.globalBetsError")}
        onRetry={() => void load()}
      />
    );
  }

  if (bets.length === 0) {
    // Says nothing about drafts: an unpublished ticket is not something a
    // consumer is waiting for, and mentioning one would leak that it exists.
    return <EmptyState title={t("tickets.globalBetsEmpty")} description={t("tickets.globalBetsEmptyDesc")} />;
  }

  const day = (value: string) => {
    const ms = Date.parse(value);
    if (!Number.isFinite(ms)) return value;
    return new Intl.DateTimeFormat(locale === "ro" ? "ro-RO" : "en-GB", { day: "numeric", month: "long", year: "numeric" }).format(ms);
  };

  return (
    <ul className="space-y-3" data-testid="global-bets-list">
      {bets.map((bet) => {
        const shown = { ...bet, selections: bet.selections || [] };
        return (
          <TicketCard
            key={bet.id}
            bet={shown}
            when={day(bet.bet_date)}
            betDay={bet.published_at ? t("tickets.publishedAt", { when: formatDateTime(bet.published_at, locale) ?? "" }) : day(bet.bet_date)}
            expanded={openId === bet.id}
            onToggle={() => setOpenId(openId === bet.id ? null : bet.id)}
            fixtureIndex={fixtureIndex}
            testId={`global-bet-toggle-${bet.id}`}
            noLegs={
              // A published ticket with no stored legs is malformed legacy data. It is
              // shown as itself: a silently missing ticket is harder to explain.
              <p className="text-sm text-[var(--fp-text-muted)]" data-testid="global-bet-no-legs">
                {t("tickets.globalBetsEmptyDesc")}
              </p>
            }
          />
        );
      })}
    </ul>
  );
}
