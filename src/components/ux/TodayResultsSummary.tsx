import Button from "../../design-system/Button";
import { useLocale } from "../../context/LocaleContext";
import { NavIcon } from "./navIcons";

type Props = {
  /** Percentage of settled predictions that won (0–100), from the shared tracker. */
  winRate: number;
  /** Settled predictions behind that rate; nothing renders at zero. */
  settled: number;
  onOpen: () => void;
};

/**
 * "Your results" on Today: one line and one link to History. Replaces the
 * Results and Performance entry cards, which were a second menu; this states
 * the fact those cards only pointed at.
 */
export default function TodayResultsSummary({ winRate, settled, onOpen }: Props) {
  const { t } = useLocale();
  if (!(settled > 0)) return null;
  return (
    <div
      data-testid="today-results"
      className="flex items-center gap-3 rounded-[var(--fp-radius)] border border-[var(--fp-border)] bg-[var(--fp-bg-card)] px-3 py-2"
    >
      <span className="text-[var(--fp-text-muted)]">
        <NavIcon id="history" />
      </span>
      <p className="min-w-0 flex-1 text-sm text-[var(--fp-text)]">
        <span className="tabular-nums font-bold">{Math.round(winRate)}%</span>{" "}
        {t("dash.resultsSummary", { n: settled })}
      </p>
      <Button variant="ghost" size="sm" onClick={onOpen}>
        {t("dash.showAll")}
      </Button>
    </div>
  );
}
