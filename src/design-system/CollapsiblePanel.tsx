import { useId, useState, type ReactNode } from "react";

type Props = {
  title: string;
  subtitle?: string;
  defaultOpen?: boolean;
  children: ReactNode;
  /** When true, children mount only after first expand (lazy). */
  lazy?: boolean;
  /** Denser title row for match-detail stacks. */
  compact?: boolean;
  /** Optional badge next to the title (e.g. lock). */
  badge?: ReactNode;
  className?: string;
  /** The bottom part of a card that already has a frame: no border or shadow of its own. */
  flush?: boolean;
  /** What a press does, in words, where the title alone reads as information. */
  action?: { open: string; close: string };
};

/** Progressive disclosure — compact header for secondary analysis. */
export default function CollapsiblePanel({
  title,
  subtitle,
  defaultOpen = false,
  children,
  lazy = true,
  compact = false,
  badge,
  className = "",
  flush = false,
  action
}: Props) {
  const [open, setOpen] = useState(defaultOpen);
  const [mounted, setMounted] = useState(defaultOpen || !lazy);
  const panelId = useId();
  // Inside a list row the title is a line of news, not a heading of the page.
  const Title = flush ? "span" : "h2";

  return (
    <section
      className={`overflow-hidden ${
        flush
          ? "border-t border-[var(--fp-border)] bg-[var(--fp-bg-muted)]"
          : "rounded-[var(--fp-radius)] border border-[var(--fp-border)] bg-[var(--fp-bg-card)] shadow-fp-sm"
      } ${className}`}
    >
      <button
        type="button"
        className={`flex min-h-[var(--fp-touch)] w-full items-center justify-between gap-2 text-left transition-colors duration-fp ease-fp hover-fine:bg-[var(--fp-bg-muted)] focus-visible:outline focus-visible:outline-2 ${flush ? "focus-visible:-outline-offset-2" : "focus-visible:outline-offset-2"} focus-visible:outline-[var(--fp-accent)] ${
          compact ? "px-3 py-2" : "px-3 py-2.5"
        }`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          setOpen((v) => !v);
          setMounted(true);
        }}
      >
        <div className="min-w-0">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Title
              className={
                flush
                  ? "line-clamp-2 text-sm font-medium text-[var(--fp-text)]"
                  : compact
                  ? "text-base font-semibold text-[var(--fp-text)]"
                  : "font-display text-base font-semibold text-[var(--fp-text)] sm:text-[length:var(--fp-section)]"
              }
            >
              {title}
            </Title>
            {badge}
          </div>
          {subtitle && (
            <p className="mt-0.5 text-sm text-[var(--fp-text-muted)]">
              {subtitle}
            </p>
          )}
        </div>
        {action ? (
          <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--fp-accent)] bg-[var(--fp-bg-card)] px-3 py-1.5 text-sm font-semibold text-[var(--fp-accent-text)]">
            {open ? action.close : action.open}
            <svg
              aria-hidden
              viewBox="0 0 12 12"
              className={`h-3 w-3 transition-transform duration-fp ease-fp ${open ? "rotate-180" : ""}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m2.5 4.5 3.5 3.5 3.5-3.5" />
            </svg>
          </span>
        ) : (
          <span
            className={`shrink-0 text-[var(--fp-text-muted)] transition-transform duration-fp ease-fp ${
              compact ? "text-base" : "text-lg"
            } ${open ? "rotate-180" : ""}`}
            aria-hidden
          >
            ⌄
          </span>
        )}
      </button>
      <div
        id={panelId}
        className={`grid transition-[grid-template-rows] duration-fp ease-fp ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
      >
        <div className="overflow-hidden">
          {mounted && (
            <div className={`border-t border-[var(--fp-border)] ${compact ? "px-3 py-2.5" : "px-3 py-3 sm:px-4 sm:py-4"}`}>
              {children}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
