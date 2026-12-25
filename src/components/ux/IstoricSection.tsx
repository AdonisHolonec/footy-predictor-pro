import type { ReactNode } from "react";
import { useLocale } from "../../context/LocaleContext";
import SegmentedControl from "../../design-system/SegmentedControl";
import SectionHeader from "../../design-system/SectionHeader";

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
const tabId = (view: IstoricView) => `istoric-tab-${view}`;

/**
 * History — one destination over Results and Performance (4-tab IA, PR A).
 *
 * The page owns the H1; the segment is a real tablist (it swaps content),
 * and the panel carries the selected segment's name. Choosing a segment
 * routes, so the view transition, Back and bookmarks all keep working.
 */
export default function IstoricSection({ view, onSelect, results, performance }: Props) {
  const { t } = useLocale();
  const options = [
    { value: "history" as const, label: t("nav.results"), ariaControls: PANEL_ID, id: tabId("history") },
    { value: "statistics" as const, label: t("nav.performance"), ariaControls: PANEL_ID, id: tabId("statistics") }
  ];
  return (
    <section className="space-y-4" data-surface="istoric">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SectionHeader as="h1" size="page" title={t("nav.history")} />
        <SegmentedControl
          mode="tabs"
          aria-label={t("nav.history")}
          options={options}
          value={view}
          onChange={(next) => {
            if (next !== view) onSelect(next);
          }}
          size="touch"
          className="w-full sm:w-auto"
          optionClassName="flex-1 whitespace-nowrap px-4 text-base"
        />
      </header>
      <div id={PANEL_ID} role="tabpanel" aria-labelledby={tabId(view)}>
        {view === "history" ? results : performance}
      </div>
    </section>
  );
}
