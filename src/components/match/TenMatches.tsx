import type { CSSProperties } from "react";
import type { PredictionRow } from "../../types";
import { useLocale } from "../../context/LocaleContext";
import { apportion } from "../../../server-utils/publicPages/publicPageFormat.js";
import { readChances } from "../../utils/matchChances";
import TeamShirt from "./TeamShirt";

const SIDES = ["home", "draw", "away"] as const;

/** The same three chances as whole matches: "out of 10 matches like this one". */
export default function TenMatches({ match }: { match: Pick<PredictionRow, "teams" | "probs"> }) {
  const { t } = useLocale();
  const chances = readChances(match.probs);
  if (!chances) return null;

  const count = apportion(chances, 10);
  const name = { home: match.teams.home, draw: t("match.liveWinDraw"), away: match.teams.away };
  const sides = SIDES.flatMap((side) => Array.from({ length: count[side] }, () => side));

  return (
    <div data-slot="ten-matches">
      <h3 className="text-sm font-semibold text-[var(--fp-text)]">{t("match.tenMatches")}</h3>
      <div className="mt-2 grid grid-cols-10 gap-1" aria-hidden="true">
        {sides.map((side, i) => (
          <span key={i} className="fp-pop" style={{ "--i": i } as CSSProperties}>
            <TeamShirt team={side === "draw" ? null : match.teams[side]} className="w-full" />
          </span>
        ))}
      </div>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-[var(--fp-text-muted)]">
        {SIDES.map((side) => (
          <span key={side}>
            <strong className="font-bold text-[var(--fp-text)]">{count[side]}</strong> {name[side]}
          </span>
        ))}
      </p>
    </div>
  );
}
