import type { PerformanceLeagueBreakdown } from "../types";
import Dialog from "../design-system/Dialog";
import { useLocale } from "../context/LocaleContext";

type Props = {
  open: boolean;
  onClose: () => void;
  days: number;
  /** The user's own settled picks, league by league — already loaded by the page. */
  byLeague?: PerformanceLeagueBreakdown[];
};

/** How the user's picks did in each league: one line per league, best-covered first. */
export default function PerformanceCounterModal({ open, onClose, days, byLeague = [] }: Props) {
  const { t } = useLocale();
  const settled = byLeague.filter((row) => row.wins + row.losses > 0);
  return (
    <Dialog open={open} onClose={onClose} presentation="sheet" title={t("perfLeagues.title")} description={t("perfLeagues.window", { n: days })}>
      {settled.length === 0 ? (
        <p className="text-base text-[var(--fp-text-muted)]">{t("perfLeagues.empty")}</p>
      ) : (
        <ul className="divide-y divide-[var(--fp-border)]">
          {settled.map((row) => (
            <li key={row.leagueId} className="flex items-center justify-between gap-3 py-3 first:pt-0">
              <div className="min-w-0">
                <p className="text-base font-semibold leading-snug text-[var(--fp-text)]">{row.leagueName || row.leagueId}</p>
                <p className="mt-0.5 text-sm tabular-nums text-[var(--fp-text-muted)]">
                  {t("perfLeagues.line", { won: row.wins, settled: row.wins + row.losses })}
                </p>
              </div>
              <span className="shrink-0 font-display text-lg font-bold tabular-nums text-[var(--fp-text)]">{Math.round(row.winRate)}%</span>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
