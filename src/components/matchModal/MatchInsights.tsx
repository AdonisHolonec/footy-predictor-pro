import { useState } from "react";
import { useLocale } from "../../context/LocaleContext";
import Button from "../../design-system/Button";
import type { PredictionRow } from "../../types";
import { matchInsights } from "../../utils/matchInsights";
import MarketFamilyIcon from "../icons/MarketFamilyIcon";

/** Read at a glance; the rest is one tap away. */
const SHOWN = 3;

/** What the season says about this match, market by market, beside our estimate. */
export default function MatchInsights({ match, started }: { match: PredictionRow; started: boolean }) {
  const { t, locale } = useLocale();
  const [open, setOpen] = useState(false);
  const insights = matchInsights(match, t, locale);
  if (!insights.length) return null;
  // One hidden block is not worth a button.
  const folds = insights.length > SHOWN + 1;
  const shown = open || !folds ? insights : insights.slice(0, SHOWN);

  return (
    <section data-layer="insights" aria-labelledby="match-insights-title">
      <h3 id="match-insights-title" className="font-display text-xl font-bold leading-tight text-[var(--fp-text)]">
        {t(started ? "insights.headingStarted" : "insights.heading")}
      </h3>
      <ul className="mt-1 divide-y divide-[var(--fp-border)]">
        {shown.map((insight) => (
          <li key={insight.key} data-insight={insight.key} className="py-4">
            <h4 className="flex items-center gap-2 text-base font-bold text-[var(--fp-text)]">
              <MarketFamilyIcon familyKey={insight.icon} className="shrink-0 text-[var(--fp-accent)]" />
              {insight.title}
            </h4>
            {insight.estimates.map((e) => (
              <div key={e.label} className="mt-2">
                <p className="flex items-baseline justify-between gap-3 text-base text-[var(--fp-text)]">
                  <span className="min-w-0">{e.label}</span>
                  <strong className="shrink-0 text-lg font-bold tabular-nums">{e.pct}%</strong>
                </p>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-[var(--fp-bg-muted)]" aria-hidden>
                  <div className="h-full rounded-full bg-[var(--fp-accent)]" style={{ width: `${e.pct}%` }} />
                </div>
              </div>
            ))}
            {insight.facts.length > 0 && (
              <div className="mt-2 space-y-1 text-base leading-snug text-[var(--fp-text-muted)]">
                {insight.facts.map((fact) => <p key={fact}>{fact}</p>)}
              </div>
            )}
          </li>
        ))}
      </ul>
      {folds && (
        <Button variant="secondary" className="w-full" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? t("insights.less") : t("insights.more", { n: insights.length - SHOWN })}
        </Button>
      )}
    </section>
  );
}
