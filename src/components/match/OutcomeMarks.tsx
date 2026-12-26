import type { CSSProperties } from "react";
import type { SettlementOutcome } from "../../types";

/** One result as a glyph and a tone, never the tone alone. */
const MARK: Record<SettlementOutcome, { glyph: string; tone: string }> = {
  win: { glyph: "✓", tone: "bg-fp-success/15 text-[var(--fp-success)]" },
  half_win: { glyph: "½", tone: "bg-fp-success/15 text-[var(--fp-success)]" },
  loss: { glyph: "✕", tone: "bg-fp-danger/10 text-[var(--fp-danger)]" },
  half_loss: { glyph: "½", tone: "bg-fp-danger/10 text-[var(--fp-danger)]" },
  push: { glyph: "=", tone: "bg-[var(--fp-bg-muted)] text-[var(--fp-text-muted)]" },
  void: { glyph: "–", tone: "bg-[var(--fp-bg-muted)] text-[var(--fp-text-muted)]" },
  pending: { glyph: "·", tone: "bg-[var(--fp-bg-muted)] text-[var(--fp-text-muted)]" }
};
/** Marks past this one arrive together, so a full Saturday does not take seconds to draw. */
const LAST_STAGGER = 14;

/** A row of results: a day's picks, or the matches of a ticket. Decorative: the text beside it states the count. */
export default function OutcomeMarks({ outcomes, className = "" }: { outcomes: SettlementOutcome[]; className?: string }) {
  return (
    <span className={`flex flex-wrap gap-1.5 ${className}`} aria-hidden="true" data-testid="outcome-marks">
      {outcomes.map((outcome, i) => (
        <span
          // A fixed list in a fixed order: the position is the identity.
          key={i}
          data-mark={outcome}
          className={`fp-pop flex h-7 w-7 items-center justify-center rounded-full text-sm font-extrabold ${MARK[outcome].tone}`}
          style={{ "--i": Math.min(i, LAST_STAGGER) } as CSSProperties}
        >
          {MARK[outcome].glyph}
        </span>
      ))}
    </span>
  );
}
