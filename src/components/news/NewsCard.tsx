import { useId, type ReactNode } from "react";
import IconButton from "../../design-system/IconButton";

/** News about the app itself: a title, a few words, one thing to press and a way to close it. */
export default function NewsCard({
  title,
  closeLabel,
  onClose,
  action,
  children,
  ...rest
}: {
  title: string;
  closeLabel: string;
  onClose: () => void;
  action: ReactNode;
  children: ReactNode;
  "data-testid": string;
}) {
  const headingId = useId();
  return (
    <section
      {...rest}
      aria-labelledby={headingId}
      className="fp-arrive mb-4 rounded-[var(--fp-radius-lg)] border border-[var(--fp-border)] bg-[var(--fp-bg-card)] p-4 text-[var(--fp-text)] shadow-fp-sm"
    >
      <div className="flex items-start gap-3">
        <h2 id={headingId} className="min-w-0 flex-1 pt-1.5 font-display text-xl font-extrabold leading-tight">{title}</h2>
        <IconButton aria-label={closeLabel} variant="ghost" shape="round" onClick={onClose} className="-mr-2 -mt-1 shrink-0">
          <svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="m3.5 3.5 9 9m0-9-9 9" />
          </svg>
        </IconButton>
      </div>
      <div className="sm:flex sm:items-start sm:gap-6">
        <div className="min-w-0 flex-1 text-base leading-snug text-[var(--fp-text-muted)]">{children}</div>
        <div className="mt-3 shrink-0 [&>button]:w-full sm:-mt-1">{action}</div>
      </div>
    </section>
  );
}
