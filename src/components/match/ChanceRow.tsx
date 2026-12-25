import { clockTime } from "../../utils/clockTime";
import type { PredictionRow } from "../../types";
import { useLocale } from "../../context/LocaleContext";
import { chancesSpoken, readChances } from "../../utils/matchChances";
import MatchTeams from "./MatchTeams";
import { useSeen } from "./useSeen";

/** One upcoming match on one line: both shirts and the three chances as a split bar. */
export default function ChanceRow({ match, onOpen }: { match: PredictionRow; onOpen: () => void }) {
  const { t, locale } = useLocale();
  const { ref, seen } = useSeen<HTMLLIElement>();
  const { home, away } = match.teams;
  const chances = readChances(match.probs);
  const time = clockTime(match.kickoff, locale);
  const label = [`${home} ${t("common.vs")} ${away}`, time, chances && chancesSpoken(match.teams, chances, t)].filter(Boolean).join(", ");

  return (
    <li ref={ref} data-seen={seen} data-chance-row className="fp-scene">
      <button
        type="button"
        onClick={onOpen}
        aria-label={label}
        className="grid min-h-[3.75rem] w-full grid-cols-[2.125rem_minmax(0,1fr)_2.125rem] items-center gap-2.5 rounded-[var(--fp-radius-sm)] py-1.5 text-left transition-colors duration-fp ease-fp hover-fine:bg-[var(--fp-bg-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--fp-accent)]"
      >
        <MatchTeams
          match={match}
          chances={chances}
          centre={<span className="text-sm font-normal tabular-nums text-[var(--fp-text-muted)]">{time}</span>}
        />
      </button>
    </li>
  );
}
