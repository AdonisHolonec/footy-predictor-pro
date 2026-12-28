import { useMemo, type ReactNode } from "react";
import type { CardMarketValidations, HistoryStats, MatchSuccess, PredictionRow } from "../../types";
import { useLocale } from "../../context/LocaleContext";
import { predictSurfaceProps, type PredictAction } from "./predictState";
import type { UpgradeTier } from "../../design-system/UpgradePrompt";
import Button from "../../design-system/Button";
import EmptyState from "../../design-system/EmptyState";
import ChanceRow from "../match/ChanceRow";
import DeckCard from "../match/DeckCard";
import IconButton from "../../design-system/IconButton";
import PriceNewsStrip from "./PriceNewsStrip";
import MatchList from "./MatchList";
import MatchListSkeleton from "./MatchListSkeleton";
import MatchListRow from "./MatchListRow";
import MatchSuccessStrip from "./MatchSuccessStrip";
import SinceLastVisitStrip from "./SinceLastVisitStrip";
import type { SinceVisitSummary } from "../../utils/lastVisit";
import TodayResultsSummary from "./TodayResultsSummary";
import { isFixtureInPlay, localCalendarDateKey } from "../../utils/appUtils";
import { finishedToday, priceNews, todayDeck, upcomingByLeague } from "../../utils/todayDeck";

type AccessTier = UpgradeTier | "free" | string;

/** The live ticker shows this many in-play rows; the rest are one tap away in Matches › Live. */
const HOME_LIVE_ROWS = 3;

export type HomeCounts = {
  total: number;
};

type Props = {
  matches: PredictionRow[];
  counts: HomeCounts;
  liveCount: number;
  accessTier: AccessTier;
  marketValidationsByFixtureId: Map<number, CardMarketValidations>;
  isWatched: (fixtureId: number) => boolean;
  onToggleWatch: (fixtureId: number) => void;
  onOpenMatch: (row: PredictionRow) => void;
  onUpgradeRequired: (feature: string, requiredTier: UpgradeTier) => void;
  onGoMatches: () => void;
  /** Opens Matches on its Live segment — a filter, not a destination. */
  onGoLive: () => void;
  onGoHistory: () => void;
  /**
   * The user's open ticket, rendered by the page (it owns the data fetch).
   * A slot so this section stays presentational; null/empty renders nothing.
   */
  ticketSlot?: ReactNode;
  /** The shared Predict contract. Never call onPredict directly — use action.onActivate. */
  /** Matches are on their way: show their shape instead of "nothing yet". */
  loading?: boolean;
  predictAction?: PredictAction;
  trackerStats: HistoryStats;
  /** ISO `YYYY-MM-DD` the feed is browsed for — drives the context line. */
  selectedDate: string;
  /** "Since your last visit": null on a first visit, after dismissal, or when nothing finished. */
  /** The week strip under the bar, opened from the calendar button. */
  dayStripOpen?: boolean;
  onToggleDayStrip?: () => void;
  sinceLastVisit?: { since: string; nowMs: number; summary: SinceVisitSummary; onDismiss: () => void } | null;
  /** News about the account itself, first under the title. */
  accountNews?: ReactNode;
  /** The latest match we got right, for a day; `onOpen` only when the user has the match. */
  success?: { match: MatchSuccess; ticket: boolean; onOpen?: () => void } | null;
};

function CalendarIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <rect x="2.5" y="4" width="15" height="13" rx="3" />
      <path d="M2.5 8h15M6.5 2v4M13.5 2v4" />
    </svg>
  );
}

/**
 * Today (direction D) answers "who has the better chance today?"
 *
 *   1. title: the day and how many matches, with the calendar beside it; under it,
 *      for a day, the latest match we got right
 *   2. cards to flick through: good odds first, then the clearest favourites
 *   3. what the day's prices say, in one strip
 *   4. live now, then the open ticket, only when there is one
 *   5. the day by league: shirts and a split bar; may repeat a card on purpose,
 *      so a match is always where its league is; finished ones follow with
 *      their score and the result of the pick
 *   6. your results, one line
 *
 * The recommended pick, its confidence and the reasons live in the match itself.
 */
export default function HomeSection({
  matches,
  counts,
  liveCount,
  marketValidationsByFixtureId,
  isWatched,
  onToggleWatch,
  onOpenMatch,
  onGoMatches,
  onGoLive,
  onGoHistory,
  ticketSlot = null,
  loading = false,
  predictAction,
  trackerStats,
  selectedDate,
  dayStripOpen = false,
  onToggleDayStrip,
  sinceLastVisit = null,
  accountNews = null,
  success = null
}: Props) {
  const { t, locale } = useLocale();

  const liveMatches = useMemo(() => matches.filter((m) => isFixtureInPlay(m.status)), [matches]);
  const deck = useMemo(() => todayDeck(matches), [matches]);
  const news = useMemo(() => priceNews(matches), [matches]);
  const leagues = useMemo(() => upcomingByLeague(matches), [matches]);
  const finished = useMemo(() => finishedToday(matches), [matches]);
  const isToday = selectedDate === localCalendarDateKey();

  // The browsed date, not the wall clock: the list below follows `selectedDate`,
  // so the line above it must too. Parsed at local midnight so a "YYYY-MM-DD"
  // key never shifts a day across time zones.
  const dateLabel = useMemo(() => {
    const [y, m, d] = selectedDate.split("-").map(Number);
    const when = y && m && d ? new Date(y, m - 1, d) : new Date(selectedDate);
    return new Intl.DateTimeFormat(locale === "ro" ? "ro-RO" : "en-US", {
      weekday: "long",
      day: "numeric",
      month: "long"
    }).format(when);
  }, [locale, selectedDate]);

  const renderRow = (row: PredictionRow) => (
    <MatchListRow
      key={row.id}
      row={row}
      marketValidations={marketValidationsByFixtureId.get(Number(row.id)) ?? row.cardMarketValidations ?? null}
      watched={isWatched(Number(row.id))}
      onToggleWatch={() => onToggleWatch(Number(row.id))}
      onOpen={() => onOpenMatch(row)}
    />
  );


  return (
    <section className="space-y-5">
      <header className="flex items-center justify-between gap-3" data-testid="today-context">
        <h1 className="font-display text-[2rem] font-extrabold leading-none tracking-tight text-[var(--fp-text)] first-letter:uppercase">
          {isToday ? t("nav.today") : dateLabel}
          {counts.total > 0 && `, ${t(counts.total === 1 ? "dash.matchCountOne" : "dash.matchCount", { n: counts.total })}`}
        </h1>
        {onToggleDayStrip && (
          <IconButton
            shape="round"
            onClick={onToggleDayStrip}
            aria-expanded={dayStripOpen}
            aria-label={t("shell.chooseDay")}
            title={t("shell.chooseDay")}
            className="shrink-0 bg-[var(--fp-bg-muted)] text-[var(--fp-text)]"
          >
            <CalendarIcon />
          </IconButton>
        )}
      </header>

      {accountNews}

      {sinceLastVisit && (
        <SinceLastVisitStrip
          since={sinceLastVisit.since}
          nowMs={sinceLastVisit.nowMs}
          summary={sinceLastVisit.summary}
          onViewResults={onGoHistory}
          onDismiss={sinceLastVisit.onDismiss}
        />
      )}

      {success && <MatchSuccessStrip success={success.match} ticket={success.ticket} onOpen={success.onOpen} />}

      {!matches.length && loading ? (
        <MatchListSkeleton />
      ) : !matches.length ? (
        <EmptyState
          title={t("dash.emptyPredsTitle")}
          /* Never instruct an action the system will refuse: when Predict is
             unavailable the description states why instead. */
          description={predictAction?.reason ?? t("dash.emptyPredsDesc")}
          actionLabel={t("shell.predict")}
          onAction={predictAction?.onActivate}
          /*
            The state arrives WHOLE, through the surface. This used to pass
            `actionDisabled` alongside it, which set the native attribute and
            took the button out of the tab order — silencing the very reason the
            surface was carrying. One model: aria-disabled, focusable, and the
            description above says the same thing in visible words.
          */
          actionProps={predictAction ? predictSurfaceProps(predictAction) : undefined}
        />
      ) : null}
      {/* An open ticket matters even on a day with no predictions yet. */}
      {!matches.length ? ticketSlot : null}
      {matches.length ? (
        <>
          {deck.length > 0 && (
            <ul
              aria-label={t("dash.deckLabel")}
              data-testid="today-deck"
              className="scrollbar-none -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto overscroll-x-contain px-4 pb-1 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8"
            >
              {deck.map((row) => (
                <DeckCard key={row.id} match={row} onOpen={() => onOpenMatch(row)} />
              ))}
            </ul>
          )}

          {news && <PriceNewsStrip news={news} onOpen={onOpenMatch} />}

          {/* live ticker: compact rows, only while something is in play */}
          {liveMatches.length > 0 && (
            <div className="space-y-2" data-testid="today-live">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-display text-[length:var(--fp-section)] font-semibold text-[var(--fp-text)]">
                  <span aria-hidden className="h-2 w-2 rounded-full bg-[var(--fp-live)] motion-safe:animate-pulse" />
                  {t("dash.homeLiveTitle")}
                </h2>
                <Button variant="ghost" size="sm" onClick={onGoLive}>
                  {t("dash.showAll")} · {liveCount}
                </Button>
              </div>
              <MatchList label={t("dash.homeLiveTitle")}>{liveMatches.slice(0, HOME_LIVE_ROWS).map(renderRow)}</MatchList>
            </div>
          )}

          {ticketSlot}

          {leagues.map((group, i) => (
            <div key={group.rows[0].id} className="space-y-1" data-testid="today-league">
              <div className="flex items-center justify-between gap-3">
                <h2 className="min-w-0 truncate font-display text-[length:var(--fp-section)] font-bold text-[var(--fp-text)]">{group.league}</h2>
                {i === 0 && (
                  <button
                    type="button"
                    onClick={onGoMatches}
                    className="min-h-[var(--fp-touch)] shrink-0 text-sm font-semibold text-[var(--fp-accent-text)] underline underline-offset-4"
                  >
                    {t("dash.allMatches")}
                  </button>
                )}
              </div>
              <ul>
                {group.rows.map((row) => (
                  <ChanceRow key={row.id} match={row} onOpen={() => onOpenMatch(row)} />
                ))}
              </ul>
            </div>
          ))}
          {finished.length > 0 && (
            <div className="space-y-2" data-testid="today-finished">
              <h2 className="font-display text-[length:var(--fp-section)] font-bold text-[var(--fp-text)]">{t("dash.finishedTitle")}</h2>
              <MatchList label={t("dash.finishedTitle")}>{finished.map(renderRow)}</MatchList>
            </div>
          )}
        </>
      ) : null}

      {/* results: one line, one link; nothing before the first settled pick */}
      <TodayResultsSummary winRate={trackerStats.winRate} settled={trackerStats.settled} onOpen={onGoHistory} />
    </section>
  );
}
