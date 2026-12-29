import type { CSSProperties } from "react";
import { useLocale } from "../../context/LocaleContext";
import Banner from "../../design-system/Banner";
import { useFoldAway } from "../../hooks/useAutoDismiss";
import { countOf } from "../../utils/countWords";
import { usePredictCountdown, type PredictRun } from "./predictRun";

/** How long a finished message stays in view: the same as a toast, twice that when it has more to say. */
const DONE_SHOWN_MS = 5_000;
const LONG_MESSAGE = 60;

/** What is being calculated and how long it can still take, above the matches. */
export function PredictProgress({ run }: { run: PredictRun }) {
  const { t } = useLocale();
  const { time, share } = usePredictCountdown(run);
  return (
    <div
      data-testid="predict-progress"
      className="mb-3 rounded-[var(--fp-radius)] border border-[var(--fp-border)] bg-[var(--fp-bg-card)] px-4 py-3"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-base font-semibold leading-snug">
          {run.matches > 0 ? t("dash.calculating", { matches: countOf(run.matches, "matches", t) }) : t("shell.predictBusy")}
        </p>
        {time ? (
          <span className="shrink-0 font-display text-3xl font-extrabold leading-none tabular-nums text-[var(--fp-accent-text)]">
            <span className="sr-only">{t("dash.timeLeft")} </span>
            {time}
          </span>
        ) : (
          <span className="shrink-0 text-base font-bold text-[var(--fp-accent-text)]">{t("shell.predictAlmost")}</span>
        )}
      </div>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-[var(--fp-bg-muted)]" aria-hidden="true">
        <div className="fp-predict-left h-full rounded-full bg-[var(--fp-accent)]" style={{ "--left": share } as CSSProperties} />
      </div>
    </div>
  );
}

/** "Au fost generate 12 predicții." — said once, then it folds away by itself. */
export function PredictDone({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  const { ref, folding, hold } = useFoldAway<HTMLDivElement>(message.length > LONG_MESSAGE ? 2 * DONE_SHOWN_MS : DONE_SHOWN_MS, onDismiss);
  return (
    <div ref={ref} {...hold} data-testid="predict-done" data-folding={folding || undefined} className="fp-fold">
      <div className="min-h-0 overflow-hidden">
        <Banner tone="info" live="status" className="mb-3 font-semibold">
          {message}
        </Banner>
      </div>
    </div>
  );
}
