import { useState } from "react";
import type { PredictionRow } from "../../types";
import { useLocale } from "../../context/LocaleContext";
import PredictionContributionsChart from "../PredictionContributionsChart";
import { formatRecommendedPick } from "../../utils/formatRecommendation";
import { comparePrice } from "../../utils/priceComparison";
import PriceVerdict from "../PriceVerdict";
import MarketFamilyIcon from "../icons/MarketFamilyIcon";
import MatchPitch from "../match/MatchPitch";

type Props = {
  match: PredictionRow | null;
  onOpenAnalysis: () => void;
};

export default function FeaturedPredictionCard({ match, onOpenAnalysis }: Props) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);

  if (!match) return null;

  const recommendedLabel = formatRecommendedPick(match.recommended?.pick, match.recommended?.family, t, match.recommended);
  const confPct =
    match.recommended?.confidence != null && Number.isFinite(Number(match.recommended.confidence))
      ? Math.round(Number(match.recommended.confidence))
      : 0;
  const hasExactConfidence = match.recommended?.confidence != null;
  const odd = Number(match.recommended?.odd);
  const hasOdd = Number.isFinite(odd) && odd > 1;
  const price = comparePrice(match);
  // The verdict below states the odds itself; the line carries them only without it.
  const oddLine = hasOdd && (!price || price.status === "untested") ? t("card.oddLabel", { odd: odd.toFixed(2) }) : null;
  const kickoffTime = new Date(match.kickoff).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  return (
    <div className="rounded-[var(--fp-radius-lg)] border border-[var(--fp-border)] bg-[var(--fp-bg-card)] shadow-fp overflow-hidden">
      {/* The whole verdict area opens the analysis, like every other match card;
          the "why" toggle below stays a separate, secondary interaction. */}
      <button
        type="button"
        onClick={onOpenAnalysis}
        className="block w-full text-left focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--fp-accent)]"
      >
        <MatchPitch match={match} />
        <span className="block px-4 pb-1 pt-3">
          <span className="flex justify-between gap-3 text-sm text-[var(--fp-text-muted)]">
            <span className="min-w-0 truncate">{match.league}</span>
            <span className="shrink-0">
              {kickoffTime}
              {oddLine ? ` · ${oddLine}` : ""}
            </span>
          </span>
          <span className="mt-1 block font-display text-xl font-extrabold leading-tight tracking-tight text-[var(--fp-text)]">
            {match.teams.home} – {match.teams.away}
          </span>
          <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <span className="text-[var(--fp-text-muted)]">{t("dash.featuredKicker")}</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--fp-accent-muted)] px-2.5 py-1 font-bold text-[var(--fp-accent-text)]">
              <MarketFamilyIcon familyKey={recommendedLabel.familyKey} />
              {recommendedLabel.label}
              {hasExactConfidence && <span className="tabular-nums">{confPct}%</span>}
            </span>
          </span>
        </span>
      </button>
      {price ? <PriceVerdict price={price} className="mx-4 mt-3" /> : null}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="mt-2 flex min-h-[var(--fp-touch)] w-full items-center gap-2 border-t border-[var(--fp-border)] px-4 py-3 text-xs font-bold text-[var(--fp-text)] hover:bg-[var(--fp-bg-muted)]"
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 3v3M18.4 5.6l-2.1 2.1M21 12h-3M12 21v-3M3 12h3M5.6 5.6l2.1 2.1" />
          <circle cx="12" cy="12" r="3.4" />
        </svg>
        {t("dash.featuredWhyConfident")}
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="ml-auto transition-transform duration-fp ease-fp"
          style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)" }}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className="px-4 pb-4">
          {match.predictionContributions ? (
            <PredictionContributionsChart data={match.predictionContributions} framed={false} />
          ) : (
            <p className="text-xs text-[var(--fp-text-muted)]">{t("dash.advancedEmpty")}</p>
          )}
          {!hasExactConfidence && (
            <p className="mt-2 text-[10px] text-[var(--fp-text-muted)]">
              {match.recommended?.confidenceCategory || ""}
            </p>
          )}
          <button
            type="button"
            onClick={onOpenAnalysis}
            className="mt-4 min-h-[var(--fp-touch)] w-full rounded-xl border border-[var(--fp-accent)] bg-transparent py-2.5 text-xs font-extrabold text-[var(--fp-accent)] hover:bg-[var(--fp-accent-muted)]"
          >
            {t("dash.featuredOpenAnalysis")}
          </button>
        </div>
      )}
    </div>
  );
}
