import { useLocale } from "../../context/LocaleContext";

/** In the pick's place when there is none: says so, and why. */
export default function NoPickCard() {
  const { t } = useLocale();
  return (
    <section aria-label={t("match.decisionTitle")} data-slot="no-pick" className="rounded-[var(--fp-radius-lg)] bg-[var(--fp-bg-muted)] p-4">
      <h3 className="font-display text-xl font-bold leading-tight text-[var(--fp-text)]">{t("price.noPick")}</h3>
      <p className="mt-1.5 text-base leading-snug text-[var(--fp-text)]">{t("price.noPickWhy")}</p>
    </section>
  );
}
