type Props = {
  label: string;
  val: number;
  /** Only where the colour means something, such as the two teams. */
  color?: string;
};

/** One outcome and its chance, as a bar. */
export const ProbBar = ({ label, val, color = "var(--fp-accent)" }: Props) => (
  <div className="mb-3.5">
    <div className="mb-1 flex justify-between gap-3 text-base text-[var(--fp-text)]">
      <span>{label}</span>
      <span className="font-bold tabular-nums">{Math.round(val || 0)}%</span>
    </div>
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--fp-bg-muted)]">
      <div style={{ width: `${val || 0}%`, backgroundColor: color }} className="h-full rounded-full" />
    </div>
  </div>
);
