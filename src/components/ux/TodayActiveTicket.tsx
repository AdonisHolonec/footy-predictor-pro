import { useMemo } from "react";
import Card from "../../design-system/Card";
import Button from "../../design-system/Button";
import { useLocale } from "../../context/LocaleContext";
import { useGlobalSpecialBetHistory } from "../../hooks/useGlobalSpecialBetHistory";
import OutcomeMarks from "../match/OutcomeMarks";
import { describeTicketOdds, describeTicketShape, legOutcome, readBetProgress } from "../../utils/globalSpecialBetView";
import type { GlobalSpecialBet } from "../../types/globalSpecialBet";
import { NavIcon } from "./navIcons";

/** The first still-open ticket in API order (newest first), or null. */
export function pickActiveTicket(bets: readonly GlobalSpecialBet[]): GlobalSpecialBet | null {
  return bets.find((bet) => bet.status === "pending") ?? null;
}

/**
 * "Your active ticket" on Today: shape, progress and one way into Tickets.
 * Presentational; every number comes from the shared ticket helpers, so this
 * card and the Tickets page cannot disagree about what a ticket is.
 */
export function ActiveTicketCard({ bet, nowMs, onOpen }: { bet: GlobalSpecialBet; nowMs: number; onOpen: () => void }) {
  const { t } = useLocale();
  const shape = describeTicketShape(bet);
  const progress = readBetProgress(bet, nowMs);
  const odds = describeTicketOdds(bet).value;

  return (
    <Card padding="sm" data-testid="today-ticket" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-[length:var(--fp-section)] font-semibold text-[var(--fp-text)]">
          <NavIcon id="tickets" />
          {t("dash.activeTicketTitle")}
        </h2>
        <Button variant="ghost" size="sm" onClick={onOpen}>
          {t("dash.showAll")}
        </Button>
      </div>
      <OutcomeMarks outcomes={bet.selections.map((leg) => legOutcome(leg.status))} />
      <p className="text-base font-semibold text-[var(--fp-text)]">
        {t(shape.key, shape.vars)}
        {odds ? <span className="ml-2 text-base font-normal tabular-nums text-[var(--fp-text-muted)]">@{odds}</span> : null}
      </p>
      <p className="text-sm text-[var(--fp-text-muted)]">
        <span className="font-semibold tabular-nums text-[var(--fp-text)]">
          {progress.settled}/{progress.total}
        </span>{" "}
        {t("dash.activeTicketSettled")}
        {progress.underway > 0 ? (
          <>
            <span aria-hidden> · </span>
            <span className="font-semibold text-[var(--fp-live)]">{t("dash.activeTicketUnderway", { n: progress.underway })}</span>
          </>
        ) : null}
      </p>
    </Card>
  );
}

/**
 * Container: reads the user's stored tickets (the same hook the Tickets page
 * uses) and renders the card only when one is still open. Loading, errors and
 * "no open ticket" all render nothing: Today shows what is happening, and an
 * empty slot is the honest picture when nothing is.
 */
export default function TodayActiveTicket({ enabled, onOpen }: { enabled: boolean; onOpen: () => void }) {
  const { state } = useGlobalSpecialBetHistory({ enabled });
  const active = useMemo(() => (state.phase === "ready" ? pickActiveTicket(state.bets) : null), [state]);
  if (!enabled || !active) return null;
  return <ActiveTicketCard bet={active} nowMs={Date.now()} onOpen={onOpen} />;
}
