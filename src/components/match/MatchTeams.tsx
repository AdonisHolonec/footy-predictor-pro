import { useState, type CSSProperties, type ReactNode } from "react";
import type { PredictionRow } from "../../types";
import { wholePercents } from "../../../server-utils/publicPages/publicPageFormat.js";
import { kitFor, pitchFields } from "../../../server-utils/teamKits.js";
import type { MatchChances } from "../../utils/matchChances";
import TeamShirt from "./TeamShirt";

const SIDES = ["home", "draw", "away"] as const;

/** The club's shirt; for a club whose colours we do not have, its crest from the feed, else the neutral shirt. */
export function TeamMark({ team, logo }: { team: string; logo?: string }) {
  const [broken, setBroken] = useState(false);
  if (logo && !broken && !kitFor(team).known) {
    return <img src={logo} alt="" loading="lazy" data-crest={team} onError={() => setBroken(true)} className="mx-auto aspect-square w-full max-w-7 object-contain" />;
  }
  return <TeamShirt team={team} className="w-full" />;
}

type Props = {
  match: Pick<PredictionRow, "teams" | "logos">;
  /** null = no bar: the chances are missing, or no longer describe the match. */
  chances: MatchChances | null;
  /** Between the names: the time or the score. */
  centre?: ReactNode;
};

/**
 * The two teams of a one-line match: shirt, names over the split bar, shirt.
 * Three grid cells; the parent sets the columns. Long names wrap, they are never cut.
 */
export default function MatchTeams({ match, chances, centre }: Props) {
  const { home, away } = match.teams;
  const shown = chances && wholePercents(chances);
  const fields = pitchFields(home, away);
  return (
    <>
      <TeamMark team={home} logo={match.logos?.home} />
      <span className="min-w-0" data-slot="teams">
        <span className="flex items-end justify-between gap-2.5 overflow-hidden text-[0.9375rem] font-semibold leading-tight text-[var(--fp-text)] max-[359px]:gap-1.5 max-[359px]:text-sm sm:text-base">
          <span data-slot="home">{home}</span>
          {centre}
          <span data-slot="away" className="text-right">{away}</span>
        </span>
        {shown && (
          <span data-slot="chances" className="mt-1 flex h-6 gap-0.5 overflow-hidden rounded-lg text-sm font-bold leading-6">
            {SIDES.map((side) => {
              const zone = side === "draw" ? { field: "var(--fp-draw)", ink: "var(--fp-on-draw)" } : fields[side];
              return (
                <span
                  key={side}
                  className="fp-zone min-w-[2.5rem] pl-1.5 tabular-nums"
                  style={{ "--share": shown[side], background: zone.field, color: zone.ink } as CSSProperties}
                >
                  {shown[side]}%
                </span>
              );
            })}
          </span>
        )}
      </span>
      <TeamMark team={away} logo={match.logos?.away} />
    </>
  );
}
