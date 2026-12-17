import { useId } from "react";
import { useLocale } from "../../context/LocaleContext";
import Button from "../../design-system/Button";
import IconButton from "../../design-system/IconButton";
import type { SinceVisitSummary } from "../../utils/lastVisit";

type Props = {
  /** ISO marker: the previous visit's last activity. */
  since: string;
  nowMs: number;
  summary: SinceVisitSummary;
  onViewResults: () => void;
  onDismiss: () => void;
};

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** "acum 3 ore" / "ieri" / "acum 2 zile" — the browser's own wording, no hand-rolled plurals. */
function visitAge(sinceMs: number, nowMs: number, locale: string): string {
  const rtf = new Intl.RelativeTimeFormat(locale === "ro" ? "ro-RO" : "en-US", { numeric: "auto" });
  const diff = Math.max(0, nowMs - sinceMs);
  if (diff < DAY_MS) return rtf.format(-Math.max(1, Math.round(diff / HOUR_MS)), "hour");
  return rtf.format(-Math.round(diff / DAY_MS), "day");
}

/**
 * Home, right under the date line: what finished while the user was away.
 * Renders nothing when nothing finished, so a quiet day costs no space.
 * Wins and losses are counted exactly as on the Results page (historyStatsFromRows).
 */
export default function SinceLastVisitStrip({ since, nowMs, summary, onViewResults, onDismiss }: Props) {
  const { t, locale } = useLocale();
  const headingId = useId();
  if (summary.finished <= 0) return null;

  const sinceMs = Date.parse(since);
  const when = Number.isFinite(sinceMs) ? visitAge(sinceMs, nowMs, locale) : "";
  const finishedLabel =
    summary.finished === 1 ? t("dash.sinceFinishedOne") : t("dash.sinceFinishedMany", { n: summary.finished });

  return (
    <section
      aria-labelledby={headingId}
      data-testid="since-last-visit"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[var(--fp-radius)] border border-[var(--fp-border)] bg-[var(--fp-bg-card)] px-3 py-2"
    >
      <div className="min-w-0 flex-1">
        <h2 id={headingId} className="text-xs font-semibold text-[var(--fp-text)] sm:text-sm">
          {t("dash.sinceTitle", { when })}
        </h2>
        <p className="text-xs tabular-nums text-[var(--fp-text-muted)] sm:text-sm">
          {finishedLabel}
          <span aria-hidden> · </span>
          <span className="text-[var(--fp-success)]">{t("dash.sinceWon", { n: summary.stats.wins })}</span>
          <span aria-hidden> · </span>
          <span className="text-[var(--fp-danger)]">{t("dash.sinceLost", { n: summary.stats.losses })}</span>
        </p>
      </div>
      <Button variant="ghost" size="sm" onClick={onViewResults}>
        {t("dash.sinceViewResults")}
      </Button>
      <IconButton aria-label={t("dash.sinceDismiss")} onClick={onDismiss}>
        <span aria-hidden>×</span>
      </IconButton>
    </section>
  );
}
