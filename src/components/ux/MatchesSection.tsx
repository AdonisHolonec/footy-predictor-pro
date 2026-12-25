import { useId, useMemo, useState } from "react";
import type { CardMarketValidations, PredictionRow } from "../../types";
import { useLocale } from "../../context/LocaleContext";
import { predictSurfaceProps, type PredictAction } from "./predictState";
import type { UpgradeTier } from "../../design-system/UpgradePrompt";
import SegmentedControl from "../../design-system/SegmentedControl";
import Button from "../../design-system/Button";
import EmptyState from "../../design-system/EmptyState";
import Skeleton from "../../design-system/Skeleton";
import MatchList from "./MatchList";
import MatchListRow, { type MarketFocus } from "./MatchListRow";
import type { MatchesSubFilter } from "./appNav";
import { isFixtureInPlay, localCalendarDateKey } from "../../utils/appUtils";
import { groupByLeague } from "../../utils/todayDeck";
import {
  MARKET_FAMILY,
  MARKET_FILTERS,
  isMarketKey,
  marketOdd,
  marketProbability,
  type MarketFilter
} from "../../utils/marketProbabilityFilter";

type AccessTier = UpgradeTier | "free" | string;

/** What the list is ordered by, per option. */
const MARKET_NAME: Record<MarketFilter, string> = {
  all: "dash.marketNone",
  gg: "dash.marketGgName",
  o15ft: "dash.marketO15FtName",
  o25ft: "dash.marketO25FtName",
  o15fh: "dash.marketO15FhName"
};

type Props = {
  matches: PredictionRow[];
  accessTier: AccessTier;
  marketValidationsByFixtureId: Map<number, CardMarketValidations>;
  isWatched: (fixtureId: number) => boolean;
  onToggleWatch: (fixtureId: number) => void;
  onOpenMatch: (row: PredictionRow) => void;
  onUpgradeRequired: (feature: string, requiredTier: UpgradeTier) => void;
  /** The shared Predict contract. Never call onPredict directly — use action.onActivate. */
  predictAction?: PredictAction;
  /** Segment state — session-local, owned by the page, never a route. */
  matchesFilter?: MatchesSubFilter;
  onSetFilter?: (filter: MatchesSubFilter) => void;
  /**
   * Market ranking — session-local, owned by the page, orthogonal to the
   * segment above. The control only exists when a setter is supplied, so a
   * surface that does not own this state never grows a dead control.
   */
  marketFilter?: MarketFilter;
  onSetMarketFilter?: (market: MarketFilter) => void;
  /** Rows before the market filter ran: > 0 with an empty list means "no such market here". */
  marketBaseCount?: number;
  /** Free-text filter — session-local, owned by the page. */
  search?: string;
  onSearchChange?: (q: string) => void;
  /** Scope controls that used to live in the global header. */
  onOpenLeagues?: () => void;
  onRefresh?: () => void;
  refreshBusy?: boolean;
  /** True while a fetch is in flight and no cached rows exist yet — shows skeleton rows instead of the empty state. */
  loading?: boolean;
};

/**
 * Matches — every match of the day, in direction D.
 *
 * Kickoff order reads by league, with the matches in play first. A ranked view
 * (top picks, or one market's chance) stays one list: its order is the point.
 * On the page: which rows (All | Live | Favourites | Top picks) and search.
 * Everything a first-time visitor does not need sits behind "Filters".
 */
export default function MatchesSection({
  matches,
  marketValidationsByFixtureId,
  isWatched,
  onToggleWatch,
  onOpenMatch,
  predictAction,
  matchesFilter = "all",
  onSetFilter,
  marketFilter = "all",
  onSetMarketFilter,
  marketBaseCount = 0,
  search = "",
  onSearchChange,
  onOpenLeagues,
  onRefresh,
  refreshBusy = false,
  loading = false
}: Props) {
  const { t } = useLocale();
  const mode = matchesFilter === "live" ? "live" : "all";

  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();
  const marketName = t(MARKET_NAME[marketFilter]);
  /*
    What each row shows while a market is selected. Built once per list/market
    change rather than per row per render, and keyed by fixture id so the row
    lookup below is a Map hit. Null when no market is selected: the rows then
    receive no `marketFocus` at all and render exactly as they always have.
  */
  const focusByFixtureId = useMemo(() => {
    if (!isMarketKey(marketFilter)) return null;
    const focus = new Map<number, MarketFocus>();
    for (const row of matches) {
      const probability = marketProbability(row, marketFilter);
      if (probability === null) continue;
      focus.set(Number(row.id), {
        label: marketName,
        name: marketName,
        familyKey: MARKET_FAMILY[marketFilter],
        probability,
        odd: marketOdd(row, marketFilter)
      });
    }
    return focus;
  }, [matches, marketFilter, marketName]);
  /*
    The list is empty BECAUSE of the market only when there were rows to rank.
    Otherwise the segment's own empty state is the true one (no live games, no
    favourites, nothing predicted yet) and must keep its message and its action.
  */
  const emptiedByMarket = isMarketKey(marketFilter) && marketBaseCount > 0 && !matches.length;

  const ranked = isMarketKey(marketFilter) || matchesFilter === "picks";
  const groups = useMemo(() => {
    if (ranked) return [{ league: "", rows: matches }];
    const inPlay = matches.filter((row) => isFixtureInPlay(row.status));
    const rest = groupByLeague(matches.filter((row) => !isFixtureInPlay(row.status)));
    return inPlay.length ? [{ league: t("dash.inPlayNow"), rows: inPlay }, ...rest] : rest;
  }, [matches, ranked, t]);
  const severalDays = useMemo(() => new Set(matches.map((row) => localCalendarDateKey(new Date(row.kickoff)))).size > 1, [matches]);
  const hasFilters = Boolean(onSetMarketFilter || onOpenLeagues || onRefresh);

  return (
    <section className="space-y-4">
      <header>
        <h1 className="font-display text-[length:var(--fp-hero)] font-extrabold leading-tight tracking-tight text-[var(--fp-text)]">
          {t("nav.matches")}
        </h1>
        <p className="mt-1 text-base text-[var(--fp-text-muted)]">{t(mode === "live" ? "dash.liveSub" : "dash.matchesSub")}</p>
      </header>

      <div className="max-w-full overflow-x-auto scrollbar-none" data-testid="matches-controls">
        <SegmentedControl
          mode="toggle"
          size="touch"
          className="w-max !flex-nowrap"
          optionClassName="px-3 text-sm"
          options={(
            [
              ["all", "dash.filterAll"],
              ["live", "dash.filterLive"],
              ["favorites", "dash.filterFavorites"],
              ["picks", "dash.filterPicks"]
            ] as const
          ).map(([id, key]) => ({
            value: id,
            label: t(key),
            title: t("dash.filterTitle", { label: t(key) })
          }))}
          value={matchesFilter}
          onChange={(id) => onSetFilter?.(id)}
        />
      </div>

      {(onSearchChange || hasFilters) && (
        <div className="flex items-center gap-2" data-testid="matches-scope">
          {onSearchChange && (
            <>
              <label className="sr-only" htmlFor="matches-search">
                {t("shell.search")}
              </label>
              <input
                id="matches-search"
                type="search"
                title={t("shell.searchTeams")}
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={t("shell.searchTeams")}
                className="h-11 min-w-0 flex-1 rounded-full border border-[var(--fp-border-strong)] bg-[var(--fp-bg-card)] px-4 text-base text-[var(--fp-text)] placeholder:text-[var(--fp-text-muted)] sm:max-w-[22rem]"
              />
            </>
          )}
          {hasFilters && (
            <Button
              variant="secondary"
              onClick={() => setFiltersOpen((open) => !open)}
              className="h-11 shrink-0"
              aria-expanded={filtersOpen}
              aria-controls={filtersId}
            >
              {t("dash.filters")}
            </Button>
          )}
        </div>
      )}

      {hasFilters && filtersOpen && (
        <div id={filtersId} className="space-y-4 rounded-[var(--fp-radius-lg)] bg-[var(--fp-bg-card)] p-4 shadow-fp-sm">
          {onSetMarketFilter && (
            <div className="space-y-2" data-testid="matches-market-filter">
              <p className="text-base font-semibold text-[var(--fp-text)]">{t("dash.marketFilterLabel")}</p>
              <SegmentedControl
                mode="toggle"
                frame="bare"
                size="touch"
                aria-label={t("dash.marketFilterLabel")}
                className="flex-wrap !gap-2"
                optionClassName="border border-[var(--fp-border-strong)] px-3 text-sm"
                options={MARKET_FILTERS.map((id) => ({ value: id, label: t(MARKET_NAME[id]) }))}
                value={marketFilter}
                onChange={(id) => onSetMarketFilter(id)}
              />
            </div>
          )}
          {(onOpenLeagues || onRefresh) && (
            <div className="flex flex-wrap gap-2">
              {onOpenLeagues && (
                <Button variant="secondary" onClick={onOpenLeagues} className="h-11" aria-label={t("shell.filterLeagues")}>
                  {t("shell.leagues")}
                </Button>
              )}
              {onRefresh && (
                <Button
                  variant="ghost"
                  loading={refreshBusy}
                  onClick={onRefresh}
                  className="h-11"
                  aria-label={t("shell.refreshPredictions")}
                  aria-busy={refreshBusy}
                >
                  {t("shell.refresh")}
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      {isMarketKey(marketFilter) && (
        /* With the panel closed, the order would otherwise have no visible reason. */
        <p className="flex flex-wrap items-center gap-x-3 text-base text-[var(--fp-text)]" data-testid="matches-ranked-by">
          {t("dash.marketFilterTitle", { label: marketName })}
          <button
            type="button"
            onClick={() => onSetMarketFilter?.("all")}
            className="min-h-11 font-semibold text-[var(--fp-accent)] underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--fp-accent)]"
          >
            {t("dash.marketReset")}
          </button>
        </p>
      )}

      {!matches.length && loading ? (
        <div className="overflow-hidden rounded-[var(--fp-radius)] border border-[var(--fp-border)] bg-[var(--fp-bg-card)]" aria-hidden>
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="flex h-[92px] items-center gap-3 border-b border-[var(--fp-border)] px-3 last:border-b-0">
              <Skeleton className="h-8 w-8" />
              <Skeleton className="h-6 flex-1" />
              <Skeleton className="h-8 w-8" />
            </div>
          ))}
        </div>
      ) : emptiedByMarket ? (
        /*
          There ARE matches — none of them carries this market. Same EmptyState
          as every other narrowed view, and the same kind of exit: step out of
          the filter that emptied the list. Only the market is cleared, so the
          segment the user chose (Live, Favorites…) is still theirs afterwards.
          Never Predict: regenerating would produce the same rows without it.
        */
        <EmptyState
          title={t("dash.emptyMarketTitle", { label: marketName })}
          description={t("dash.emptyMarketDesc")}
          actionLabel={t("dash.showAll")}
          onAction={() => onSetMarketFilter?.("all")}
        />
      ) : !matches.length ? (
        /*
          "picks" empties for a different reason than the rest: the slate is
          not missing, it just holds nothing the model will stand behind. So it
          reads like favorites — a filter you can step out of — rather than
          offering Predict, which would regenerate the same unbacked rows.
        */
        <EmptyState
          title={
            mode === "live"
              ? t("dash.emptyLiveTitle")
              : matchesFilter === "favorites"
                ? t("dash.emptyFavoritesTitle")
                : matchesFilter === "picks"
                  ? t("dash.emptyPicksTitle")
                  : t("dash.emptyPredsTitle")
          }
          description={
            mode === "live"
              ? t("dash.emptyLiveDesc")
              : matchesFilter === "favorites"
                ? t("dash.emptyFavoritesDesc")
                : matchesFilter === "picks"
                  ? t("dash.emptyPicksDesc")
                  : /* Never instruct an action the system will refuse. */
                    predictAction?.reason ?? t("dash.emptyPredsDesc")
          }
          /* Every narrowed segment — live included — offers the way back out;
             only the unfiltered slate offers Predict. */
          actionLabel={matchesFilter === "all" ? t("shell.predict") : t("dash.showAll")}
          onAction={matchesFilter === "all" ? predictAction?.onActivate : () => onSetFilter?.("all")}
          /*
            Only the Predict branch carries Predict's state; "show all" is
            always available and gets no surface at all. The state arrives whole
            rather than as a native `disabled` beside it — see EmptyState.
          */
          actionProps={
            matchesFilter === "all" && predictAction ? predictSurfaceProps(predictAction) : undefined
          }
        />
      ) : (
        groups.map((group) => (
          <div key={group.league} className="space-y-2">
            {group.league && (
              <h2 className="font-display text-[length:var(--fp-section)] font-bold text-[var(--fp-text)]">{group.league}</h2>
            )}
            <MatchList label={group.league || t("nav.matches")}>
              {group.rows.map((row) => (
                <MatchListRow
                  key={row.id}
                  row={row}
                  marketValidations={marketValidationsByFixtureId.get(Number(row.id)) ?? row.cardMarketValidations ?? null}
                  watched={isWatched(Number(row.id))}
                  onToggleWatch={() => onToggleWatch(Number(row.id))}
                  onOpen={() => onOpenMatch(row)}
                  marketFocus={focusByFixtureId?.get(Number(row.id)) ?? null}
                  showDay={severalDays}
                />
              ))}
            </MatchList>
          </div>
        ))
      )}
    </section>
  );
}
