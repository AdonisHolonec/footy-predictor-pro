import type { ReactNode } from "react";
import { useLocale } from "../../context/LocaleContext";
import SegmentedControl from "../../design-system/SegmentedControl";

/** The two views the History tab groups; each keeps its own URL slug. */
export type IstoricView = "history" | "statistics";

type Props = {
  view: IstoricView;
  /** Navigates to the other segment (a route change, so Back and deep links work). */
  onSelect: (view: IstoricView) => void;
  results: ReactNode;
  performance: ReactNode;
};

const PANEL_ID = "istoric-panel";

/**
 * History — one destination over Results and Performance (4-tab IA, PR A).
 *
 * The page owns the H1; the segment is a real tablist (it swaps content),
 * and the panel carries the selected segment's name. Choosing a segment
 * routes, so the view transition, Back and bookmarks all keep working.
 */
export default function IstoricSection({ view, onSelect, results, performance }: Props) {
  const { t } = useLocale();
  const resultsLabel = t("nav.results");
  const performanceLabel = t("nav.performance");
  const options = [
    { value: "history" as const, label: resultsLabel, ariaControls: PANEL_ID },
    { value: "statistics" as const, label: performanceLabel, ariaControls: PANEL_ID }
  ];
  return (
    <section className="space-y-4" data-surface="istoric">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-xl font-semibold tracking-tight text-[var(--fp-text)] sm:text-[length:var(--fp-hero)]">
          {t("nav.history")}
        </h1>
        <SegmentedControl
          mode="tabs"
          aria-label={t("nav.history")}
          options={options}
          value={view}
          onChange={(next) => {
            if (next !== view) onSelect(next);
          }}
          size="touch"
          optionClassName="px-4 text-sm"
        />
      </header>
      <div id={PANEL_ID} role="tabpanel" aria-label={view === "history" ? resultsLabel : performanceLabel}>
        {view === "history" ? results : performance}
      </div>
    </section>
  );
}
