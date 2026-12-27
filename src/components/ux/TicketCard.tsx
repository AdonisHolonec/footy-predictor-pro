import type { ReactNode } from "react";
import { useLocale } from "../../context/LocaleContext";
import Badge from "../../design-system/Badge";
import StatusIcon, { normalizeStatus, statusA11yKey } from "../icons/StatusIcon";
import OutcomeMarks from "../match/OutcomeMarks";
import TicketLegs from "./TicketLegs";
import type { GlobalSpecialBet } from "../../types/globalSpecialBet";
import {
  describeTicketOdds,
  describeTicketOutcome,
  describeTicketShape,
  formatConfidencePercent,
  formatProbabilityPercent,
  isDecidingSelection,
  legOutcome,
  readGlobalSpecialBet,
  type FixtureLabel
} from "../../utils/globalSpecialBetView";

type Props = {
  bet: GlobalSpecialBet;
  /** When it was built or published, ready to print. */
  when: string;
  /** The day the ticket is for, ready to print. */
  betDay: string;
  expanded: boolean;
  onToggle: () => void;
  fixtureIndex?: Map<number, FixtureLabel>;
  /** Shown in place of the matches when the ticket has none stored. */
  noLegs?: ReactNode;
  testId?: string;
};

/** Short, stable ticket number from the stored id: the first block of the UUID. */
const ticketNumber = (id: string) => String(id).split("-")[0].slice(0, 8).toUpperCase();

/**
 * One stored ticket, the user's own or a published one.
 *
 * Closed, it answers three things: what it is and at what price, how each match
 * went (one mark per match) and how the ticket stands. Open, it holds the rest.
 * Nothing is graded here; the odds follow the matches (describeTicketOdds).
 */
export default function TicketCard({ bet, when, betDay, expanded, onToggle, fixtureIndex, noLegs, testId }: Props) {
  const { t } = useLocale();
  const shape = describeTicketShape(bet);
  const isSystem = bet.bet_kind === "system";
  const odds = describeTicketOdds(bet);
  // One helper answers for both products what came back and whether it beat the
  // stake, so a System that won under its stake is not reported like a Combo win.
  const outcome = describeTicketOutcome(bet);
  const reading = readGlobalSpecialBet(bet);
  // The STORED ticket chance (migration 050), never recomputed from the legs.
  // Null on legacy rows, which keep the confidence line instead of a dash.
  const chance = formatProbabilityPercent(bet.ticket_probability);
  const confidence = formatConfidencePercent(bet.average_confidence);
  const statusKind = normalizeStatus(bet.status);
  const statusLabel = t(outcome.labelKey);
  const legsLabel = t("tickets.legs", { n: bet.selections.length });
  const numberLabel = t("tickets.ticketNumber", { id: ticketNumber(bet.id) });
  const name = isSystem ? `${t(shape.key, shape.vars)} · ${legsLabel}` : t(shape.key, shape.vars);
  const oddsLabel = t(odds.labelKey);
  const startLabel = `${t("gsb.oddsStart")} ${odds.start ?? "—"}`;
  const oddsSpoken = odds.value === null ? startLabel : [`${oddsLabel} ${odds.value}`, odds.changed && startLabel].filter(Boolean).join(", ");
  const chanceShort = chance ? t("tickets.chanceShort", { value: chance }) : null;
  const accessibleName = [name, statusLabel, oddsSpoken, chanceShort, when, numberLabel].filter(Boolean).join(", ");

  return (
    <li className="overflow-hidden rounded-[var(--fp-radius-lg)] bg-[var(--fp-bg-card)] shadow-fp-sm" data-ticket={bet.status}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        aria-label={accessibleName}
        data-slot="ticket-row"
        data-testid={testId}
        className="block w-full space-y-2.5 px-4 py-4 text-left transition-colors duration-fp ease-fp hover-fine:bg-[var(--fp-bg-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--fp-accent)]"
      >
        <span className="flex items-baseline justify-between gap-3" data-slot="ticket-line-1">
          <span className="font-display text-lg font-bold leading-tight text-[var(--fp-text)]" data-slot="ticket-name">{name}</span>
          <span className="flex shrink-0 items-baseline gap-2 tabular-nums" data-slot="ticket-odds">
            {odds.changed && <s className="text-base text-[var(--fp-text-muted)]">{odds.start}</s>}
            {odds.value !== null && <span className="text-2xl font-extrabold leading-none text-[var(--fp-text)]">{odds.value}</span>}
          </span>
        </span>
        <span className="flex items-center justify-between gap-3" data-slot="ticket-line-2">
          <OutcomeMarks outcomes={bet.selections.map((leg) => legOutcome(leg.status))} />
          <span className="shrink-0 whitespace-nowrap" data-slot="ticket-status">
            <Badge tone={outcome.tone}>
              {statusKind && (
                <span aria-hidden="true" className="inline-flex">
                  <StatusIcon kind={statusKind} label={t(statusA11yKey(statusKind))} />
                </span>
              )}
              <span data-slot="ticket-status-text">{statusLabel}</span>
            </Badge>
          </span>
        </span>
        <span className="flex items-center justify-between gap-3 text-sm text-[var(--fp-text-muted)]" data-slot="ticket-line-3">
          <span className="tabular-nums">
            <span data-slot="ticket-date">{when}</span>
            {chanceShort && <span data-slot="ticket-chance"> · {chanceShort}</span>}
          </span>
          <span aria-hidden className={`text-xl leading-none transition-transform duration-fp ease-fp ${expanded ? "rotate-180" : ""}`}>⌄</span>
        </span>
      </button>

      {expanded && (
        <div className="space-y-4 border-t border-[var(--fp-border)] px-4 py-4" data-slot="ticket-detail">
          <div className="text-sm text-[var(--fp-text-muted)]">
            <div data-slot="ticket-reading">
              <p className="text-base font-semibold text-[var(--fp-text)]">{t(reading.key, reading.vars)}</p>
              <p className="tabular-nums">
                {t(outcome.detailKey, outcome.vars)}
                {outcome.warningKey ? <span className="font-semibold text-[var(--fp-warning)]"> · {t(outcome.warningKey)}</span> : null}
              </p>
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
              <span data-slot="ticket-shape">
                {isSystem && shape.combinationCount ? `${name} · ${t("gsb.summaryCombinations")} ${shape.combinationCount}` : name}
              </span>
              <span data-slot="ticket-total-odds">
                {oddsLabel} <strong className="font-bold text-[var(--fp-text)]">{odds.value ?? odds.start ?? "—"}</strong>
              </span>
              {odds.changed && odds.value !== null && <span>{startLabel}</span>}
              {chance ? (
                <span aria-label={t("gsb.ticketChanceAria", { value: chance.replace("%", "") })}>{`${t("gsb.ticketChance")}: ${chance}`}</span>
              ) : (
                <span>{`${t("gsb.summaryAvgConfidence")} ${confidence ?? "—"}`}</span>
              )}
              <span data-slot="ticket-bet-date">{betDay}</span>
              <span data-slot="ticket-number">{numberLabel}</span>
            </div>
          </div>
          {bet.selections.length === 0 ? (
            noLegs
          ) : (
            <TicketLegs
              selections={bet.selections}
              fixtureIndex={fixtureIndex}
              isDeciding={(selection) => isDecidingSelection(bet.status, selection)}
              className="border-t border-[var(--fp-border)]"
            />
          )}
        </div>
      )}
    </li>
  );
}
