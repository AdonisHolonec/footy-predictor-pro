import { useLocale } from "../context/LocaleContext";
import type { PriceComparison } from "../utils/priceComparison";

/** Our minimum odds beside the offered ones, and what that means in one sentence. */
export default function PriceVerdict({ price, className = "" }: { price: PriceComparison; className?: string }) {
  const { t } = useLocale();
  if (price.status === "untested") {
    return (
      <p className={`text-xs font-medium text-[var(--fp-text-muted)] ${className}`} data-testid="price-verdict" data-price="untested">
        {t("price.untested")}
      </p>
    );
  }
  const edge = price.status === "edge";
  return (
    <div className={className} data-testid="price-verdict" data-price={price.status}>
      <dl className="grid grid-cols-2 overflow-hidden rounded-[var(--fp-radius-sm)] border border-[var(--fp-border-strong)]">
        <div className="bg-[var(--fp-bg-card)] px-3 py-2.5 text-[var(--fp-text)]">
          <dt className="text-xs font-medium text-[var(--fp-text-muted)]">{t("price.min")}</dt>
          <dd className="mt-0.5 font-mono text-2xl font-semibold leading-tight tabular-nums">{price.minOdd.toFixed(2)}</dd>
        </div>
        <div
          className={`px-3 py-2.5 ${
            edge ? "bg-[var(--fp-value)] text-[var(--fp-on-value)]" : "bg-[var(--fp-bg-muted)] text-[var(--fp-text)]"
          }`}
        >
          <dt className="text-xs font-medium">{t("price.offered")}</dt>
          <dd className="mt-0.5 font-mono text-2xl font-semibold leading-tight tabular-nums">{price.odd.toFixed(2)}</dd>
        </div>
      </dl>
      <p className="mt-2 text-xs font-medium text-[var(--fp-text)]">
        {edge ? t("price.edge") : t("price.noEdge", { min: price.minOdd.toFixed(2) })}
      </p>
    </div>
  );
}
