import { useLocale } from "../../context/LocaleContext";
import type { MarketFamilyKey } from "../../utils/formatRecommendation";
import type { PriceComparison } from "../../utils/priceComparison";
import type { PickActual } from "../../utils/pickActual";
import PickCount from "../match/PickCount";
import MarketFamilyIcon from "../icons/MarketFamilyIcon";

type Props = {
  pickLabel: string;
  familyKey: MarketFamilyKey;
  /** The real count behind an over/under pick, once the match is on. */
  actual?: PickActual | null;
  odd: number | null;
  /** Exact confidence percent, or null when the plan hides it. */
  confidencePct: number | null;
  /** Coarse band shown instead of the exact percent. */
  confidenceCategory: string | null;
  /** Offered price against our minimum; null when it cannot be stated. */
  price: PriceComparison | null;
  /** No odds of this match cover their risk; this pick only comes closest. */
  closest?: boolean;
  /** After kickoff the stored odds are history, not an offer. */
  started?: boolean;
};

/** The recommended pick: what, at which odds, and whether those odds are worth it. Display only. */
export default function PickCard({ pickLabel, familyKey, actual = null, odd, confidencePct, confidenceCategory, price, closest = false, started = false }: Props) {
  const { t } = useLocale();
  const edge = price?.status === "edge";
  const verdict = (() => {
    if (closest && !started && price?.status !== "no_edge") return t("price.closest");
    if (price == null) return null;
    if (price.status === "untested") return t("price.untested");
    const wording = edge ? "price.edge" : (confidencePct ?? 0) >= 50 ? "price.likelyNoEdge" : "price.noEdge";
    return t(wording, { min: price.minOdd.toFixed(2) });
  })();
  const confidence = confidencePct != null && Number.isFinite(confidencePct) ? `${Math.round(confidencePct)}%` : confidenceCategory || t("match.locked");

  return (
    <section aria-label={t("match.decisionTitle")} className="rounded-[var(--fp-radius-lg)] bg-[var(--fp-bg-muted)] p-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="min-w-0">
          <p className="text-sm text-[var(--fp-text-muted)]">{t("match.decisionTitle")}</p>
          <h3
            data-slot="decision-pick"
            className="mt-0.5 flex min-w-0 items-center gap-1.5 font-display text-xl font-bold leading-tight text-[var(--fp-text)]"
          >
            <MarketFamilyIcon familyKey={familyKey} className="shrink-0" />
            <span className="line-clamp-2 min-w-0 break-words">{pickLabel}</span>
          </h3>
          {actual && (
            <p className="mt-2">
              <PickCount actual={actual} className="bg-[var(--fp-bg-card)]" />
            </p>
          )}
        </div>
        {odd != null && Number.isFinite(odd) && (
          <div
            data-slot="decision-odds"
            className={`rounded-[var(--fp-radius)] px-3.5 py-2.5 text-center ${
              edge ? "bg-[var(--fp-value)] text-[var(--fp-on-value)]" : "bg-[var(--fp-bg-card)] text-[var(--fp-text)]"
            }`}
          >
            <div className="font-display text-2xl font-extrabold leading-none tabular-nums">{odd.toFixed(2)}</div>
            <div className="mt-1 text-sm">{t(started ? "price.before" : "price.now")}</div>
          </div>
        )}
      </div>
      {verdict && (
        <p className="mt-2 text-sm leading-snug text-[var(--fp-text)]" data-testid="price-verdict" data-price={price?.status}>
          {verdict}
        </p>
      )}
      <p className="mt-1.5 text-sm text-[var(--fp-text-muted)]" data-slot="decision-confidence">
        {t("match.confidence")}: <span className="font-semibold text-[var(--fp-text)]">{confidence}</span>
      </p>
    </section>
  );
}
