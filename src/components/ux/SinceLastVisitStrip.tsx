import { useCallback, useEffect, useId, useState, type CSSProperties } from "react";
import { useLocale } from "../../context/LocaleContext";
import IconButton from "../../design-system/IconButton";
import { useAutoDismiss } from "../../hooks/useAutoDismiss";
import { countOf } from "../../utils/countWords";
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
/** How long the card stays in view before it folds away; the ring draws it as --fp-dur-dwell. */
export const SINCE_VISIT_SHOWN_MS = 15_000;
/** The fold itself (--fp-dur-scene), after which the card is really gone. */
const FOLD_MS = 700;

/** "acum 3 ore" / "ieri" / "acum 2 zile" — the browser's own wording, no hand-rolled plurals. */
function visitAge(sinceMs: number, nowMs: number, locale: string): string {
  const rtf = new Intl.RelativeTimeFormat(locale === "ro" ? "ro-RO" : "en-US", { numeric: "auto" });
  const diff = Math.max(0, nowMs - sinceMs);
  if (diff < DAY_MS) return rtf.format(-Math.max(1, Math.round(diff / HOUR_MS)), "hour");
  return rtf.format(-Math.round(diff / DAY_MS), "day");
}

/** The close button, inside a ring that empties as the time runs out. */
function CloseWithTimeLeft({ label, running, onClick }: { label: string; running: boolean; onClick: () => void }) {
  return (
    <span className="relative shrink-0">
      <IconButton aria-label={label} variant="ghost" shape="round" onClick={onClick}>
        <svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <path d="m3.5 3.5 9 9m0-9-9 9" />
        </svg>
      </IconButton>
      <svg className="pointer-events-none absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 44 44" fill="none" strokeWidth="3" aria-hidden="true">
        <circle cx="22" cy="22" r="20" stroke="var(--fp-border)" />
        <circle
          cx="22"
          cy="22"
          r="20"
          pathLength={100}
          strokeDasharray={100}
          strokeLinecap="round"
          stroke="var(--fp-accent)"
          className="fp-time-left"
          style={{ animationPlayState: running ? "running" : "paused" }}
        />
      </svg>
    </span>
  );
}

/**
 * Today, right under the date line: how the predictions did while the user was away.
 * The result is drawn like a match card: two fields that open to their real share.
 * It folds away after SINCE_VISIT_SHOWN_MS in view; the same figures stay in Results.
 * Renders nothing when nothing finished, so a quiet day costs no space.
 */
export default function SinceLastVisitStrip({ since, nowMs, summary, onViewResults, onDismiss }: Props) {
  const { t, locale } = useLocale();
  const headingId = useId();
  const [folding, setFolding] = useState(false);
  const fold = useCallback(() => setFolding(true), []);
  const { ref, running, hold } = useAutoDismiss<HTMLElement>(SINCE_VISIT_SHOWN_MS, fold);

  useEffect(() => {
    if (!folding) return;
    const timer = setTimeout(onDismiss, FOLD_MS);
    return () => clearTimeout(timer);
  }, [folding, onDismiss]);

  const { wins, losses } = summary.stats;
  if (summary.finished <= 0 || wins + losses === 0) return null;

  const sinceMs = Date.parse(since);
  const when = Number.isFinite(sinceMs) ? visitAge(sinceMs, nowMs, locale) : "";
  const fields = [
    { id: "won", n: wins, label: t(wins === 1 ? "dash.sinceWonOne" : "dash.sinceWon"), look: "bg-[var(--fp-success)] text-[var(--fp-on-accent)]" },
    { id: "lost", n: losses, label: t(losses === 1 ? "dash.sinceLostOne" : "dash.sinceLost"), look: "bg-[var(--fp-draw)] text-[var(--fp-on-draw)]" }
  ].filter((field) => field.n > 0);

  return (
    <section
      ref={ref}
      {...hold}
      aria-labelledby={headingId}
      data-testid="since-last-visit"
      data-folding={folding || undefined}
      className="fp-fold"
    >
      <div className="min-h-0 overflow-hidden rounded-[var(--fp-radius-lg)] border border-[var(--fp-border)] bg-[var(--fp-bg-card)] text-[var(--fp-text)]">
        <div className="flex items-center gap-3 py-3 pl-4 pr-3">
          <div className="min-w-0 flex-1">
            <h2 id={headingId} className="font-display text-xl font-extrabold leading-tight">
              {t("dash.sinceTitle")}
            </h2>
            <p className="mt-0.5 text-sm leading-snug text-[var(--fp-text-muted)]">
              {t("dash.sinceWhen", { when })}
            </p>
          </div>
          <CloseWithTimeLeft label={t("dash.sinceDismiss")} running={running && !folding} onClick={fold} />
        </div>
        <button
          type="button"
          onClick={onViewResults}
          className="block w-full text-left focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--fp-accent)]"
        >
          <span className="flex h-24 overflow-hidden">
            {fields.map(({ id, n, label, look }) => (
              <span
                key={id}
                data-field={id}
                className={`fp-zone flex min-w-[6.5rem] flex-col justify-center gap-1 px-4 ${look}`}
                style={{ "--share": n } as CSSProperties}
              >
                <span className="fp-zone-number font-display text-5xl font-extrabold leading-[0.85] tabular-nums tracking-tight [font-stretch:75%]">{n}</span>{" "}
                <span className="text-sm font-bold leading-tight">{label}</span>
              </span>
            ))}
          </span>
          <span className="flex min-h-11 items-center gap-2 px-4 py-1.5 text-sm leading-tight font-bold text-[var(--fp-accent-text)]">
            <span className="whitespace-nowrap">{t("dash.sinceViewResults")}</span>{" "}
            <span className="ml-auto text-right font-normal text-[var(--fp-text-muted)]">{countOf(summary.finished, "finished", t)}</span>
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M3.5 10h13m-5-5 5 5-5 5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </button>
      </div>
    </section>
  );
}
