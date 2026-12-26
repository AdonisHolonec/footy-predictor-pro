import type { ButtonHTMLAttributes, ReactNode } from "react";

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  children: ReactNode;
  /** Toggle state; rendered as aria-pressed — a FilterChip is a filter, not a tab. */
  selected?: boolean;
};

/**
 * Filter chip — one pill for every admin filter row: accent wash when selected,
 * aria-pressed toggle semantics, theme focus ring. 36px high, the dense-toolbar
 * floor the other small controls use.
 */
export default function FilterChip({ children, selected, className = "", type, ...rest }: Props) {
  return (
    <button
      type={type ?? "button"}
      aria-pressed={selected}
      className={`rounded-full border min-h-11 px-3.5 text-sm font-semibold transition duration-fp ease-fp focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fp-accent)] disabled:cursor-not-allowed disabled:opacity-50 ${
        selected
          ? "border-fp-accent/50 bg-[var(--fp-accent-muted)] text-[var(--fp-accent)]"
          : "border-[var(--fp-border)] bg-[var(--fp-bg-muted)] text-[var(--fp-text-muted)] hover:text-[var(--fp-text)]"
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
