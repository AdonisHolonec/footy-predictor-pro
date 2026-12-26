import { League } from "../types";
import { useLocale } from "../context/LocaleContext";
import Button from "../design-system/Button";

type LeaguePanelProps = {
  leaguesSorted: League[];
  selectedSet: Set<number>;
  selectedLeagueIds: number[];
  searchLeague: string;
  setSearchLeague: (value: string) => void;
  setSelectedLeagueIds: (ids: number[]) => void;
  selectEliteLeagues: () => void;
  clearLeagueSelection: () => void;
  /** Consumer dashboard only: catalog size and load state for the header hint. */
  catalogStatus?: { count: number; state: "idle" | "loading" | "ready" | "error" };
};

export default function LeaguePanel({
  leaguesSorted,
  selectedSet,
  selectedLeagueIds,
  searchLeague,
  setSearchLeague,
  setSelectedLeagueIds,
  selectEliteLeagues,
  clearLeagueSelection,
  catalogStatus
}: LeaguePanelProps) {
  const { t } = useLocale();

  return (
        <div className="space-y-3">
          <p className="text-sm text-[var(--fp-text-muted)]">{t("leagues.help")}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              id="league-search"
              type="text"
              placeholder={t("leagues.search")}
              value={searchLeague}
              onChange={(e) => setSearchLeague(e.target.value)}
              aria-label={t("leagues.searchLabel")}
              className="min-h-[var(--fp-touch)] min-w-[8rem] flex-1 rounded-[var(--fp-radius-sm)] border border-[var(--fp-border)] bg-[var(--fp-bg)] px-2.5 text-sm font-medium text-[var(--fp-text)] placeholder:text-[var(--fp-text-faint)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--fp-accent)]"
            />
            <Button variant="secondary" title={t("leagues.eliteTitle")} onClick={selectEliteLeagues}>
              {t("leagues.eliteAll")}
            </Button>
            <Button variant="ghost" title={t("leagues.clearTitle")} onClick={clearLeagueSelection}>
              {t("leagues.clear")}
            </Button>
          </div>
          {catalogStatus && (
            <p className="text-sm font-medium text-[var(--fp-text-muted)]" role="status">
              {catalogStatus.state === "loading"
                ? t("leagues.catalogLoading")
                : catalogStatus.state === "error"
                  ? t("leagues.catalogError")
                  : t("leagues.catalogCount", { count: catalogStatus.count })}
            </p>
          )}
          <div className="custom-scrollbar space-y-1.5">
            {leaguesSorted.map((lg) => (
              <button
                key={lg.id}
                type="button"
                aria-pressed={selectedSet.has(lg.id)}
                onClick={() => {
                  const s = new Set(selectedLeagueIds);
                  if (s.has(lg.id)) s.delete(lg.id);
                  else s.add(lg.id);
                  setSelectedLeagueIds(Array.from(s));
                }}
                className={`flex min-h-[var(--fp-touch)] w-full items-center justify-between gap-2 rounded-[var(--fp-radius-sm)] border px-2.5 text-left text-sm touch-manipulation ${
                  selectedSet.has(lg.id)
                    ? "border-fp-accent/40 bg-[var(--fp-accent-muted)]"
                    : "border-[var(--fp-border)] bg-[var(--fp-bg-card)] hover:bg-[var(--fp-bg-muted)]"
                }`}
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <span aria-hidden className={`w-4 shrink-0 text-base font-bold text-[var(--fp-accent)] ${selectedSet.has(lg.id) ? "" : "invisible"}`}>✓</span>
                  {lg.logo && <img src={lg.logo} className="h-4 w-4 rounded object-contain" alt="" />}
                  <span className="truncate text-base font-semibold text-[var(--fp-text)]">{lg.name}</span>
                  <span className="truncate text-sm font-medium text-[var(--fp-text-muted)]">{lg.country}</span>
                </div>
                <span className="shrink-0 text-sm font-bold tabular-nums text-[var(--fp-text-muted)]">{lg.matches}</span>
              </button>
            ))}
          </div>
        </div>
  );
}
