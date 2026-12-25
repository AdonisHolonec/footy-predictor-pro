import { clockTime } from "../../utils/clockTime";
import type { CSSProperties } from "react";
import type { PredictionRow } from "../../types";
import { useLocale } from "../../context/LocaleContext";
import { wholePercents } from "../../../server-utils/publicPages/publicPageFormat.js";
import { pitchFields } from "../../../server-utils/teamKits.js";
import { readChances } from "../../utils/matchChances";
import TeamShirt from "./TeamShirt";
import { useSeen } from "./useSeen";

const SIDES = ["home", "draw", "away"] as const;

/** One upcoming match on one line: both shirts and the three chances as a split bar. */
export default function ChanceRow({ match, onOpen }: { match: PredictionRow; onOpen: () => void }) {
  const { t, locale } = useLocale();
  const { ref, seen } = useSeen<HTMLLIElement>();
  const { home, away } = match.teams;
  const chances = readChances(match.probs);
  const shown = chances && wholePercents(chances);
  const fields = pitchFields(home, away);
  const name = { home, draw: t("match.liveWinDraw"), away };
  const time = clockTime(match.kickoff, locale);
  const label = [
    `${home} ${t("common.vs")} ${away}`,
    time,
    ...(shown ? SIDES.map((s) => `${name[s]} ${shown[s]}%`) : [])
  ].join(", ");

  return (
    <li ref={ref} data-seen={seen} data-chance-row className="fp-scene">
      <button
        type="button"
        onClick={onOpen}
        aria-label={label}
        className="grid min-h-[3.75rem] w-full grid-cols-[2.125rem_minmax(0,1fr)_2.125rem] items-center gap-2.5 rounded-[var(--fp-radius-sm)] py-1.5 text-left transition-colors duration-fp ease-fp hover-fine:bg-[var(--fp-bg-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--fp-accent)]"
      >
        <TeamShirt team={home} className="w-full" />
        <span className="min-w-0">
          <span className="grid grid-cols-[minmax(0,auto)_auto_minmax(0,auto)] items-baseline justify-between gap-2 text-base font-semibold leading-tight text-[var(--fp-text)]">
            <span className="truncate">{home}</span>
            <span className="text-sm font-normal tabular-nums text-[var(--fp-text-muted)]">{time}</span>
            <span className="truncate text-right">{away}</span>
          </span>
          {shown && (
            <span className="mt-1 flex h-6 gap-0.5 overflow-hidden rounded-lg text-sm font-bold leading-6">
              {SIDES.map((side) => {
                const zone = side === "draw" ? { field: "var(--fp-draw)", ink: "var(--fp-on-draw)" } : fields[side];
                return (
                  <span
                    key={side}
                    className="fp-zone min-w-[1.75rem] pl-2 tabular-nums"
                    style={{ "--share": shown[side], background: zone.field, color: zone.ink } as CSSProperties}
                  >
                    {shown[side]}
                  </span>
                );
              })}
            </span>
          )}
        </span>
        <TeamShirt team={away} className="w-full" />
      </button>
    </li>
  );
}
