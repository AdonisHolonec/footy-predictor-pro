import SegmentedControl from "../../design-system/SegmentedControl";
import StatusBadge from "../../design-system/StatusBadge";
import { useLocale } from "../../context/LocaleContext";
import type { PredictionRow } from "../../types";
import { isSettledOutcome, type MarketOutcome } from "../../utils/cardMarketOutcome";
import { formatRecommendedPick } from "../../utils/formatRecommendation";
import type { SpecialBetLeg, SpecialBetLegId } from "../../utils/specialBet";
import MarketFamilyIcon from "../icons/MarketFamilyIcon";
import LockedBox from "./LockedBox";

type Props = {
  match: PredictionRow;
  /** The plan includes tickets. */
  unlocked: boolean;
  onUnlock: () => void;
  legs: SpecialBetLeg[];
  candidates: number;
  legCount: 2 | 3;
  onLegCount: (n: 2 | 3) => void;
  combinedOdd: number | null;
  combinedOutcome: MarketOutcome;
};

/** The market each leg is about, in the names the pick words understand. */
const LEG_MARKET: Record<Exclude<SpecialBetLegId, "recommended">, { family?: string; period?: string }> = {
  goals: { family: "Over/Under" },
  gg: { family: "BTTS" },
  corners: { family: "Corners" },
  shots: { family: "Shots on Target" },
  cards: { family: "Cards" },
  ht: { family: "Over/Under", period: "first_half" },
  // "1X" and "1" say their own market.
  result: {}
};

/** The ticket of one match: two or three picks, worded and marked like every other ticket. */
export default function MatchTicket(props: Props) {
  const { match, unlocked, onUnlock, legs, candidates, legCount, onLegCount, combinedOdd, combinedOutcome } = props;
  const { t } = useLocale();
  if (!unlocked) return <LockedBox text={t("card.specialBetLocked")} onUnlock={onUnlock} />;
  if (legs.length < 2) return <p className="text-sm text-[var(--fp-text-muted)]">{t("detail.ticketNone")}</p>;

  const verdict = (outcome: MarketOutcome) => {
    if (!isSettledOutcome(outcome)) return null;
    const good = outcome === "win" || outcome === "half_win";
    const label = outcome === "push" ? "history.outcomePush" : good ? "history.win" : "history.loss";
    return <StatusBadge status={outcome ?? undefined} tone={outcome === "push" ? "neutral" : good ? "success" : "danger"} label={t(label)} />;
  };

  return (
    <div data-testid="match-ticket" className="space-y-3">
      {candidates >= 3 && (
        <SegmentedControl
          mode="toggle"
          size="touch"
          className="w-full"
          optionClassName="flex-1 px-4 text-sm"
          aria-label={t("detail.ticketSize")}
          options={(["2", "3"] as const).map((n) => ({ value: n, label: t("match.specialBetLegs", { n }) }))}
          value={String(legCount) as "2" | "3"}
          onChange={(n) => onLegCount(Number(n) as 2 | 3)}
        />
      )}
      <ul className="divide-y divide-[var(--fp-border)]">
        {legs.map((leg) => {
          const pick =
            leg.id === "recommended"
              ? formatRecommendedPick(match.recommended, match.teams, t)
              : formatRecommendedPick({ pick: leg.pick, ...LEG_MARKET[leg.id] }, match.teams, t);
          return (
            <li key={leg.id} className="flex items-center justify-between gap-3 py-3 first:pt-0">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-base font-bold leading-tight text-[var(--fp-text)]">
                  <MarketFamilyIcon familyKey={pick.familyKey} className="shrink-0" />
                  {pick.label}
                </p>
                <p className="mt-1 text-sm tabular-nums text-[var(--fp-text-muted)]">
                  {t("gsb.probability")} <strong className="font-semibold text-[var(--fp-text)]">{Math.round(leg.probability)}%</strong>,{" "}
                  {t("price.odds")} <strong className="font-semibold text-[var(--fp-text)]">{leg.odd.toFixed(2)}</strong>
                </p>
              </div>
              {verdict(leg.outcome)}
            </li>
          );
        })}
      </ul>
      {combinedOdd != null && Number.isFinite(combinedOdd) && (
        <div className="flex items-center justify-between gap-3 rounded-[var(--fp-radius)] bg-[var(--fp-bg-muted)] px-4 py-3">
          <p className="text-base text-[var(--fp-text)]">
            {t("gsb.summaryTotalOdds")}{" "}
            <strong className="ml-1 font-display text-xl font-extrabold tabular-nums">{combinedOdd.toFixed(2)}</strong>
          </p>
          {verdict(combinedOutcome)}
        </div>
      )}
    </div>
  );
}
