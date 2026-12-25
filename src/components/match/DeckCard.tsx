import { clockTime } from "../../utils/clockTime";
import type { PredictionRow } from "../../types";
import { useLocale } from "../../context/LocaleContext";
import { readChances } from "../../utils/matchChances";
import { chanceWords } from "../../utils/todayDeck";
import MatchPitch from "./MatchPitch";
import { useSeen } from "./useSeen";

/** One match to flick to: the pitch, who plays, and the chance in one plain sentence. */
export default function DeckCard({ match, onOpen }: { match: PredictionRow; onOpen: () => void }) {
  const { t, locale } = useLocale();
  const { ref, seen } = useSeen<HTMLLIElement>();
  const chances = readChances(match.probs);
  if (!chances) return null;

  const words = chanceWords(chances);
  const sentence =
    words.kind === "side"
      ? t(words.wins === 1 ? "dash.chanceOne" : "dash.chanceMany", { team: match.teams[words.side], a: words.wins, b: words.of })
      : t(words.kind === "draw" ? "dash.chanceDraw" : "dash.chanceLevel");
  const time = clockTime(match.kickoff, locale);

  return (
    <li ref={ref} data-seen={seen} className="fp-scene w-[84%] max-w-[20.5rem] shrink-0 snap-center">
      <button
        type="button"
        onClick={onOpen}
        className="flex h-full w-full flex-col overflow-hidden rounded-[var(--fp-radius-lg)] bg-[var(--fp-bg-card)] text-left shadow-fp focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fp-accent)]"
      >
        <MatchPitch match={match} />
        <span className="block px-4 pb-4 pt-3">
          <span className="flex justify-between gap-3 text-sm text-[var(--fp-text-muted)]">
            <span className="min-w-0 truncate">{match.league}</span>
            <span className="shrink-0 tabular-nums">{time}</span>
          </span>
          <span className="mt-0.5 block font-display text-xl font-extrabold leading-tight tracking-tight text-[var(--fp-text)]">
            {match.teams.home} – {match.teams.away}
          </span>
          <span className="mt-1 block text-balance text-base leading-snug text-[var(--fp-text)]">{sentence}</span>
        </span>
      </button>
    </li>
  );
}
