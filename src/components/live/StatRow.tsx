/** One statistic, both sides: the numbers, and each side's share of the total. */
export default function StatRow({
  label,
  home,
  away,
  suffix = "",
  digits = 0
}: {
  label: string;
  home: number | null;
  away: number | null;
  suffix?: string;
  /** Decimals shown; expected goals need two. */
  digits?: number;
}) {
  if (home == null && away == null) return null;
  const h = home ?? 0;
  const a = away ?? 0;
  const total = h + a;
  // 0–0 is two empty bars, not two half bars: a share only exists once something was counted.
  const homeShare = total > 0 ? h / total : 0;
  const awayShare = total > 0 ? a / total : 0;
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="w-10 shrink-0 text-right font-semibold tabular-nums text-[var(--fp-accent)]">
        {home != null ? `${home.toFixed(digits)}${suffix}` : "—"}
      </span>
      <div className="flex h-2 flex-1 overflow-hidden rounded-full bg-[var(--fp-border)]">
        <div
          className="h-full origin-left bg-[var(--fp-accent)] transition-transform duration-fp ease-fp"
          style={{ transform: `scaleX(${homeShare})`, width: "100%" }}
        />
      </div>
      <span className="w-24 shrink-0 text-center text-sm text-[var(--fp-text-muted)]">
        {label}
      </span>
      <div className="flex h-2 flex-1 overflow-hidden rounded-full bg-[var(--fp-border)]">
        <div
          className="ml-auto h-full origin-right bg-[var(--fp-danger)] transition-transform duration-fp ease-fp"
          style={{ transform: `scaleX(${awayShare})`, width: "100%" }}
        />
      </div>
      <span className="w-10 shrink-0 font-semibold tabular-nums text-[var(--fp-danger)]">
        {away != null ? `${away.toFixed(digits)}${suffix}` : "—"}
      </span>
    </div>
  );
}
