import { useMemo, useState, type CSSProperties } from "react";
import type { HistoryEntry } from "../../types";
import EmptyState from "../../design-system/EmptyState";
import SegmentedControl from "../../design-system/SegmentedControl";
import Button from "../../design-system/Button";
import IconButton from "../../design-system/IconButton";
import { useLocale } from "../../context/LocaleContext";
import MatchList from "./MatchList";
import MatchListRow from "./MatchListRow";
import { pickOutcome, pickStatsFromRows } from "../../utils/historyStats";
import { kickoffLocalDateKey, localCalendarDateKey } from "../../utils/appUtils";

/**
 * Results — "what happened to the picks?", one day at a time, in direction D.
 *
 *   1. DATE    — previous / next around a large day label.
 *   2. SUMMARY — how many picks won, and the day drawn as one mark per match.
 *   3. FILTER  — one scrolling row; the rare outcomes only on days that have them.
 *   4. LIST    — the day's rows (MatchListRow), earliest kick-off first.
 *   5. One quiet link to the ticket results.
 *
 * Summary, marks, filter and list all read the same thing: the pick of each match.
 */

type OutcomeFilter = "all" | "win" | "loss" | "pending" | "push" | "half_win" | "half_loss";
/** The statuses the settlement model actually emits for a per-match pick (no "void" exists here). */
const OUTCOME_FILTERS: { id: OutcomeFilter; key: string; rare?: boolean }[] = [
  { id: "all", key: "dash.filterAll" },
  { id: "win", key: "history.win" },
  { id: "loss", key: "history.loss" },
  { id: "pending", key: "history.pendingBadge" },
  { id: "push", key: "history.outcomePush", rare: true },
  { id: "half_win", key: "history.outcomeHalfWin", rare: true },
  { id: "half_loss", key: "history.outcomeHalfLoss", rare: true }
];

/** One match of the day: a glyph and a tone, never the tone alone. */
const MARK: Record<Exclude<OutcomeFilter, "all">, { glyph: string; tone: string }> = {
  win: { glyph: "✓", tone: "bg-fp-success/15 text-[var(--fp-success)]" },
  half_win: { glyph: "½", tone: "bg-fp-success/15 text-[var(--fp-success)]" },
  loss: { glyph: "✕", tone: "bg-fp-danger/10 text-[var(--fp-danger)]" },
  half_loss: { glyph: "½", tone: "bg-fp-danger/10 text-[var(--fp-danger)]" },
  push: { glyph: "=", tone: "bg-[var(--fp-bg-muted)] text-[var(--fp-text-muted)]" },
  pending: { glyph: "·", tone: "bg-[var(--fp-bg-muted)] text-[var(--fp-text-muted)]" }
};
/** Marks past this one arrive together, so a full Saturday does not take seconds to draw. */
const LAST_STAGGER = 14;

type Props = {
  history: HistoryEntry[];
  /** Open full match analysis (MatchModal) — where the per-match ticket builder lives. */
  onOpenMatch?: (row: HistoryEntry) => void;
  /** Opens the Tickets destination, where accumulator results live. */
  onGoTickets?: () => void;
  /** Injected for tests; defaults to the local calendar day. */
  today?: string;
};

function shiftDay(iso: string, delta: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return localCalendarDateKey(new Date(y, m - 1, d + delta));
}

/** Kick-off as a comparable instant; unparseable values sort last, deterministically. */
function kickoffMs(kickoff?: string | null): number {
  const ms = Date.parse(String(kickoff || ""));
  return Number.isFinite(ms) ? ms : Number.MAX_SAFE_INTEGER;
}

function rowKey(row: HistoryEntry): string {
  return String(row.id ?? `${row.teams?.home}-${row.teams?.away}-${row.kickoff}`);
}

export default function HistorySection({ history, onOpenMatch, onGoTickets, today = localCalendarDateKey() }: Props) {
  const { t, locale } = useLocale();
  const [day, setDay] = useState(today);
  const [outcome, setOutcome] = useState<OutcomeFilter>("all");

  /** Every day that has at least one row — bounds the navigation to real data. */
  const days = useMemo(() => {
    const set = new Set<string>();
    for (const row of history) set.add(kickoffLocalDateKey(row.kickoff));
    return [...set].sort();
  }, [history]);
  const earliest = days[0] ?? today;
  const canGoBack = day > earliest;
  const canGoForward = day < today;

  const dayRows = useMemo(
    () =>
      history
        .filter((row) => kickoffLocalDateKey(row.kickoff) === day)
        // Earliest kick-off first, top to bottom, on the normalised instant —
        // never on a formatted or localised string. Array.prototype.sort is
        // stable, so equal kick-offs keep their incoming order.
        .sort((a, b) => kickoffMs(a.kickoff) - kickoffMs(b.kickoff)),
    [history, day]
  );
  const summary = useMemo(() => pickStatsFromRows(dayRows), [dayRows]);
  const outcomes = useMemo(() => dayRows.map(pickOutcome), [dayRows]);
  const rows = outcome === "all" ? dayRows : dayRows.filter((_, i) => outcomes[i] === outcome);
  const filters = OUTCOME_FILTERS.filter(({ id, rare }) => !rare || id === outcome || outcomes.some((o) => o === id));

  const [weekday, dateLabel] = useMemo(() => {
    const [y, m, d] = day.split("-").map(Number);
    const date = new Date(y, m - 1, d);
    const tag = locale === "ro" ? "ro-RO" : "en-GB";
    return [
      new Intl.DateTimeFormat(tag, { weekday: "long" }).format(date),
      new Intl.DateTimeFormat(tag, { day: "numeric", month: "long" }).format(date)
    ];
  }, [day, locale]);
  const relative =
    day === today ? t("history.dayToday") : day === shiftDay(today, -1) ? t("history.dayYesterday") : null;

  return (
    <section className="space-y-4" data-surface="results">
      <h2 className="sr-only">{t("nav.results")}</h2>

      {/* 1 · DATE — the primary interaction; stronger than every control below. */}
      <nav
        aria-label={t("history.dayNav")}
        className="flex items-center justify-between gap-2 rounded-[var(--fp-radius-lg)] border border-[var(--fp-border)] bg-[var(--fp-bg-card)] px-2 py-2 shadow-fp-sm"
        data-testid="results-day-nav"
      >
        <IconButton onClick={() => setDay(shiftDay(day, -1))} disabled={!canGoBack} aria-label={t("history.dayPrev")}>
          <span aria-hidden className="text-2xl leading-none">‹</span>
        </IconButton>
        <div className="min-w-0 flex-1 text-center">
          <p className="font-display text-xl font-extrabold leading-tight text-[var(--fp-text)]" aria-current="date" data-testid="results-day-label">
            <span className="inline-block first-letter:uppercase">{weekday}</span>, {dateLabel}
          </p>
          {relative && <p className="mt-0.5 text-sm text-[var(--fp-text-muted)]">{relative}</p>}
          {day !== today && (
            <button
              type="button"
              onClick={() => setDay(today)}
              className="min-h-11 px-3 text-sm font-semibold text-[var(--fp-accent)] underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--fp-accent)]"
              data-testid="results-day-today"
            >
              {t("history.backToToday")}
            </button>
          )}
        </div>
        <IconButton onClick={() => setDay(shiftDay(day, 1))} disabled={!canGoForward} aria-label={t("history.dayNext")}>
          <span aria-hidden className="text-2xl leading-none">›</span>
        </IconButton>
      </nav>

      {/* 2 · SUMMARY — the count, then the day as one mark per match, in list order. */}
      {dayRows.length > 0 && (
        <div className="px-1" data-testid="results-summary">
          <p className="flex flex-wrap items-baseline gap-x-4 text-lg font-bold text-[var(--fp-text)]">
            {summary.settled > 0 && <span>{t("history.picksWon", { won: summary.wins, settled: summary.settled })}</span>}
            {summary.pending > 0 && (
              <span className="text-base font-normal text-[var(--fp-text-muted)]" data-testid="results-pending">
                {t("history.dayPending", { n: summary.pending })}
              </span>
            )}
          </p>
          <div key={day} className="mt-2 flex flex-wrap gap-1.5" aria-hidden="true" data-testid="results-marks">
            {outcomes.map((o, i) => (
              <span
                key={rowKey(dayRows[i])}
                data-mark={o}
                className={`fp-pop flex h-7 w-7 items-center justify-center rounded-full text-sm font-extrabold ${MARK[o].tone}`}
                style={{ "--i": Math.min(i, LAST_STAGGER) } as CSSProperties}
              >
                {MARK[o].glyph}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* 3 · FILTER — one row that scrolls, never wraps into a second row on a phone. */}
      <div className="-mx-1 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]" data-testid="results-controls">
        <SegmentedControl
          mode="toggle"
          className="w-max !flex-nowrap"
          size="touch"
          optionClassName="px-3 text-sm"
          options={filters.map(({ id, key }) => ({
            value: id,
            label: t(key),
            title: t("dash.filterTitle", { label: t(key) })
          }))}
          value={outcome}
          onChange={(next) => setOutcome(next as OutcomeFilter)}
        />
      </div>

      {/* 4 · LIST — dominant. */}
      {!rows.length ? (
        <EmptyState
          title={dayRows.length ? t("history.emptyFilteredTitle") : t("history.emptyDayTitle")}
          description={dayRows.length ? t("history.emptyFilteredDesc") : t("history.emptyDayDesc")}
          actionLabel={outcome !== "all" ? t("dash.showAll") : canGoBack ? t("history.dayPrev") : undefined}
          onAction={outcome !== "all" ? () => setOutcome("all") : canGoBack ? () => setDay(shiftDay(day, -1)) : undefined}
        />
      ) : (
        <MatchList label={`${t("nav.results")} · ${weekday} ${dateLabel}`}>
          {rows.map((row) => (
            <MatchListRow
              key={rowKey(row)}
              row={row}
              marketValidations={row.cardMarketValidations ?? { recommended: row.validation }}
              onOpen={() => onOpenMatch?.(row)}
            />
          ))}
        </MatchList>
      )}

      {/* 5 · SECONDARY — accumulators are a different product; one link, after the record. */}
      {onGoTickets && (
        <div className="flex justify-end">
          <Button variant="ghost" onClick={onGoTickets} data-testid="results-tickets-link">
            {t("history.ticketResults")} ›
          </Button>
        </div>
      )}
    </section>
  );
}
