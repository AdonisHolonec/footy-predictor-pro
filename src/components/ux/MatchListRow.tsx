import { clockTime } from "../../utils/clockTime";
import type { CardMarketValidations, PredictionRow } from "../../types";
import { useLocale } from "../../context/LocaleContext";
import { relativeDayLabel } from "../../utils/relativeDay";
import StatusBadge from "../../design-system/StatusBadge";
import { isFixtureInPlay } from "../../utils/appUtils";
import { formatBookOdd, hasRecommendation, recommendedOdd } from "../../utils/marketPicks";
import { comparePrice } from "../../utils/priceComparison";
import { formatRecommendedPick, type MarketFamilyKey } from "../../utils/formatRecommendation";
import { isSettledOutcome, resolveCardMarketOutcome, type MarketOutcome } from "../../utils/cardMarketOutcome";
import { formatLiveMinute, isFinalStatus } from "../matchCard/derivations";
import { pickActual } from "../../utils/pickActual";
import PickCount from "../match/PickCount";
import MarketFamilyIcon from "../icons/MarketFamilyIcon";
import { chancesSpoken, readChances } from "../../utils/matchChances";
import ChangeBump from "../match/ChangeBump";
import MatchTeams from "../match/MatchTeams";
import { useSeen } from "../match/useSeen";

/**
 * MatchListRow — the consumer list unit (direction D).
 *
 * LIST = scan + selection. The first line answers "who has the better chance"
 * without reading: shirts, names, the split bar. The second line holds our pick
 * with its confidence and price, and the time at its right edge. Everything else lives in Match Detail.
 *
 * ONE structure for pre-match, live and settled; only the data changes. In play
 * there is no bar: those were the chances before kickoff. From `lg` the two
 * lines sit side by side.
 *
 * Colour: accent = the prediction only; the live token marks the minute;
 * success/danger appear only on a settled outcome, through StatusBadge.
 */

type Props = {
  row: PredictionRow;
  /** History settlement for this fixture; falls back to the row's own validations. */
  marketValidations?: CardMarketValidations | null;
  watched?: boolean;
  /** Absent = no favourite control (the row never grows a dead slot). */
  onToggleWatch?: () => void;
  onOpen: () => void;
  /**
   * Set while the list is ranked by one market's probability. The grammar does
   * not change — same three decision slots, same type scale — only their DATA:
   * the market instead of the recommendation, its probability instead of the
   * recommendation's confidence, and the price of that same side. Swapped as a
   * set, because "GG" beside the recommendation's confidence, or beside the
   * recommendation's odd, would describe a bet nobody is looking at.
   */
  marketFocus?: MarketFocus | null;
  /** False where the whole list is one day and the page already names it. */
  showDay?: boolean;
};

export type MarketFocus = {
  /** Compact label for the prediction slot, e.g. "GG" or "+1.5 FT". */
  label: string;
  /** Full market name, for the title and the accessible name. */
  name: string;
  familyKey: MarketFamilyKey;
  /** The market's own probability, in percent (0-100). */
  probability: number;
  /** Bookmaker price for the same side, when one exists. */
  odd: number | null;
};

function settlementTone(outcome: MarketOutcome): "success" | "danger" | "neutral" {
  if (outcome === "win" || outcome === "half_win") return "success";
  if (outcome === "loss" || outcome === "half_loss") return "danger";
  return "neutral";
}

export default function MatchListRow({
  row,
  marketValidations = null,
  watched = false,
  onToggleWatch,
  onOpen,
  marketFocus = null,
  showDay = true
}: Props) {
  const { t, locale } = useLocale();
  const { ref, seen } = useSeen<HTMLLIElement>();

  const live = isFixtureInPlay(row.status);
  const finished = isFinalStatus(row.status);
  // Explicit numeric check: Number(null) is 0, which printed "null–null" for an
  // in-play fixture whose score had not arrived (live-state audit, case B).
  const hasScore =
    (live || finished) && typeof row.score?.home === "number" && typeof row.score?.away === "number";

  const kickoff = new Date(row.kickoff);
  const kickoffLabel = Number.isFinite(kickoff.getTime())
    ? clockTime(kickoff, locale)
    : "—";
  const minuteLabel = live ? formatLiveMinute(row.score?.minute, row.score?.extra) : null;
  // The time slot: minute while in play, "FT" once final, kickoff otherwise.
  const timeLabel = live ? (minuteLabel ?? t("card.live")) : finished ? t("list.fullTimeShort") : kickoffLabel;
  // Day context from the SAME Date the time above is formatted from — Today /
  // Tomorrow / Day after tomorrow, else the short date. PRE-MATCH rows only:
  // gated by the row's own live / final semantics (the same predicates that
  // choose the time slot), never by the kickoff date. A live match is today by
  // definition and a finished one has no upcoming day to announce, so both keep
  // their existing "● 72'" / "FT" slot and accessible name untouched.
  const dayLabel = live || finished ? "" : relativeDayLabel(kickoff, t);

  const pick = formatRecommendedPick(row.recommended, row.teams, t);
  const noPick = !marketFocus && !hasRecommendation(row);
  const actual = marketFocus ? null : pickActual(row);
  const conf = Number(row.recommended?.confidence);
  const hasExactConfidence = Number.isFinite(conf);
  const confidenceLabel = hasExactConfidence
    ? `${Math.round(conf)}%`
    : row.recommended?.confidenceCategory
      ? String(row.recommended.confidenceCategory)
      : "—";
  const odd = recommendedOdd(row);
  const oddLabel = formatBookOdd(odd, t("price.none"));

  // The minimum belongs to the recommendation, so another market's focus hides it.
  const price = marketFocus ? null : comparePrice(row);
  const priced = price && price.status !== "untested" ? price : null;

  const outcome = resolveCardMarketOutcome("recommended", row, marketValidations ?? row.cardMarketValidations ?? null);
  const settled = isSettledOutcome(outcome);
  const verdict = settled || outcome === "void";
  const outcomeLabel =
    outcome === "win" || outcome === "half_win"
      ? t("history.win")
      : outcome === "loss" || outcome === "half_loss"
        ? t("history.loss")
        : outcome === "push"
          ? t("history.outcomePush")
          : outcome === "void"
            ? t("history.outcomeVoid")
            : "";

  const scoreLabel = hasScore ? `${row.score?.home}–${row.score?.away}` : t("common.vs");
  const chances = live ? null : readChances(row.probs);
  const stateLabel = live ? t("card.live") : verdict ? outcomeLabel : "";
  // The day is spoken once, here: the visible spans below sit inside a button
  // whose aria-label replaces its content, so nothing is read twice.
  const whenLabel = live ? `${timeLabel} ${scoreLabel}` : finished ? `${t("list.fullTimeShort")} ${scoreLabel}` : kickoffLabel;
  // Same rounding the confidence slot has always used: one slot, one format.
  const focusProbabilityLabel = marketFocus ? `${Math.round(marketFocus.probability)}%` : "";
  const focusOddLabel = marketFocus ? formatBookOdd(marketFocus.odd, t("price.none")) : "";
  const shownOdd = marketFocus ? focusOddLabel : oddLabel;
  const accessibleName = (
    marketFocus
      ? [
          `${row.teams.home} ${t("common.vs")} ${row.teams.away}`,
          dayLabel ? `${dayLabel}, ${whenLabel}` : whenLabel,
          chances ? chancesSpoken(row.teams, chances, t) : "",
          `${marketFocus.name} ${t("dash.marketProbability")} ${focusProbabilityLabel}`,
          `${t("match.odd")} ${focusOddLabel}`,
          // Only "live" carries over: a won/lost verdict belongs to the
          // recommendation, and would read as this market's result.
          live ? t("card.live") : ""
        ]
      : [
          `${row.teams.home} ${t("common.vs")} ${row.teams.away}`,
          dayLabel ? `${dayLabel}, ${whenLabel}` : whenLabel,
          chances ? chancesSpoken(row.teams, chances, t) : "",
          ...(noPick
            ? [t("price.noPick")]
            : [
                `${t("card.topPick")} ${pick.label}${actual ? `, ${t(actual.final ? "match.pickCountFinal" : "match.pickCountNow", { n: actual.total })}` : ""}`,
                `${t("match.confidence")} ${confidenceLabel}`,
                `${t("match.odd")} ${oddLabel}`,
                priced ? `${t("price.min")} ${priced.minOdd.toFixed(2)}, ${t(priced.status === "edge" ? "price.edgeShort" : "price.noEdgeShort")}` : ""
              ]),
          stateLabel
        ]
  )
    .filter(Boolean)
    .join(" · ");

  return (
    <li
      ref={ref}
      data-seen={seen}
      className="fp-scene flex items-stretch gap-1 border-b border-[var(--fp-border)] last:border-b-0"
      data-match-row={live ? "live" : finished ? "final" : "upcoming"}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={accessibleName}
        className="grid min-w-0 flex-1 grid-cols-[2.125rem_minmax(0,1fr)_2.125rem] items-center gap-x-2.5 gap-y-1.5 px-3 py-3 text-left transition-colors duration-fp ease-fp hover-fine:bg-[var(--fp-bg-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--fp-accent)] sm:px-4 lg:grid-cols-[2.125rem_minmax(0,1fr)_2.125rem_29rem] lg:gap-x-4"
      >
        <MatchTeams
          match={row}
          chances={chances}
          centre={
            hasScore ? (
              <span
                data-slot="score"
                className={`shrink-0 text-lg font-extrabold leading-none tabular-nums ${live ? "text-[var(--fp-live)]" : ""}`}
              >
                <ChangeBump value={scoreLabel}>{scoreLabel}</ChangeBump>
              </span>
            ) : null
          }
        />

        {/* The DECISION: the pick, and under it how sure we are and what it pays; then WHEN. */}
        <span data-slot="facts" className="col-span-3 flex min-w-0 items-start gap-2.5 text-sm leading-tight lg:col-span-1">
          {noPick ? (
            <span data-slot="no-pick" className="min-w-0 flex-1 text-base leading-tight text-[var(--fp-text-muted)]">{t("price.noPick")}</span>
          ) : (
          <span className="min-w-0 flex-1">
            <span
              data-slot="prediction"
              className={`flex min-w-0 items-center gap-1 text-base font-bold leading-tight ${
                settled && !marketFocus ? "text-[var(--fp-text)]" : "text-[var(--fp-accent)]"
              }`}
              title={marketFocus ? marketFocus.name : pick.label}
            >
              <MarketFamilyIcon
                familyKey={marketFocus ? marketFocus.familyKey : pick.familyKey}
                className="shrink-0 opacity-80"
              />
              <span className="line-clamp-2 min-w-0">{marketFocus ? marketFocus.label : pick.label}</span>
              {actual && <PickCount actual={actual} />}
            </span>
            {/* Each number says what it is: the bar above has percentages of its own. */}
            <span className="mt-1 block leading-snug tabular-nums text-[var(--fp-text-muted)]">
              <span
                /* A different fact gets a different name, so nothing can read a
                   market probability while believing it is a confidence. */
                data-slot={marketFocus ? "market-probability" : "confidence"}
                className="whitespace-nowrap"
              >
                {t(marketFocus ? "dash.marketProbability" : "match.confidence")}{" "}
                <strong className="font-semibold text-[var(--fp-text)]">{marketFocus ? focusProbabilityLabel : confidenceLabel}</strong>
              </span>
              {", "}
              <span data-slot="odds" className="whitespace-nowrap">
                {shownOdd === t("price.none") ? (
                  shownOdd
                ) : (
                  <>
                    {t("price.odds")}{" "}
                    <strong
                      data-price={priced?.status}
                      className={
                        priced?.status === "edge"
                          ? "rounded-[var(--fp-radius-sm)] bg-[var(--fp-value)] px-1.5 py-0.5 font-semibold text-[var(--fp-on-value)]"
                          : "font-semibold text-[var(--fp-text)]"
                      }
                    >
                      {shownOdd}
                    </strong>
                  </>
                )}
              </span>
              {priced && (
                <>
                  {", "}
                  <span data-slot="min-odds" className="whitespace-nowrap">
                    {t("price.minShort", { min: priced.minOdd.toFixed(2) })}
                  </span>
                </>
              )}
            </span>
          </span>
          )}
          {/* The verdict is the RECOMMENDATION's; beside another market it would lie. */}
          {!marketFocus && verdict && outcomeLabel ? (
            <span data-slot="verdict" className="shrink-0 self-center">
              <StatusBadge status={outcome ?? undefined} tone={settlementTone(outcome)} label={outcomeLabel} />
            </span>
          ) : null}
          {/* Last, on the right edge, so the times of a list read as one column. */}
          <span
            data-slot="time"
            className={`flex shrink-0 items-center justify-end gap-1 self-center whitespace-nowrap font-medium tabular-nums ${showDay ? "lg:w-28" : "lg:w-16"} ${
              live ? "text-[var(--fp-live)]" : "text-[var(--fp-text-muted)]"
            }`}
          >
            {showDay && dayLabel && <span data-slot="day">{dayLabel},</span>}
            <span data-slot="time-value" className="flex items-center gap-1">
              {live && (
                <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--fp-live)] motion-safe:animate-pulse" />
              )}
              {timeLabel}
            </span>
          </span>
        </span>
      </button>

      {onToggleWatch && (
        <button
          type="button"
          onClick={onToggleWatch}
          /* Sibling of the row button, never inside it: a 44×44 control that
             cannot open the match, and a row that cannot toggle the favourite. */
          /* UX-I: hidden below `sm` - on narrow screens the favourite lives in
             Match Detail's recommendation card, and the row reclaims the column. */
          className="my-auto hidden h-11 w-11 shrink-0 items-center justify-center text-sm focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--fp-accent)] sm:flex"
          title={watched ? t("card.removeFavorite") : t("card.addFavorite")}
          aria-label={watched ? t("card.removeFavorite") : t("card.addFavorite")}
          aria-pressed={watched}
        >
          <span aria-hidden className={watched ? "text-[var(--fp-warning)]" : "text-[var(--fp-text-faint)]"}>
            ★
          </span>
        </button>
      )}
    </li>
  );
}
