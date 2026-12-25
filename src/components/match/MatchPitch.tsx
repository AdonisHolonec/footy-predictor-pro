import type { CSSProperties } from "react";
import type { PredictionRow } from "../../types";
import { useLocale } from "../../context/LocaleContext";
import { wholePercents } from "../../../server-utils/publicPages/publicPageFormat.js";
import { pitchFields } from "../../../server-utils/teamKits.js";
import { readChances } from "../../utils/matchChances";
import TeamShirt from "./TeamShirt";

type Props = {
  match: Pick<PredictionRow, "teams" | "probs">;
  /** `card`: a preview inside a card. `hero`: the top of the match, with names. */
  size?: "card" | "hero";
};

const SIDES = ["home", "draw", "away"] as const;

/**
 * The pitch split by the three chances. The zones open from equal thirds to their
 * real share on entrance, so the favourite is visibly the side that gains ground.
 */
export default function MatchPitch({ match, size = "card" }: Props) {
  const { t } = useLocale();
  const chances = readChances(match.probs);
  if (!chances) return null;

  const shown = wholePercents(chances);
  const { home, away } = match.teams;
  const fields = pitchFields(home, away);
  const top = SIDES.reduce((a, b) => (shown[b] > shown[a] ? b : a));
  const hero = size === "hero";
  const name = { home, draw: t("match.liveWinDraw"), away };

  return (
    <div
      role="img"
      aria-label={SIDES.map((s) => `${name[s]} ${shown[s]}%`).join(", ")}
      data-slot="match-pitch"
      className={`flex w-full overflow-hidden ${hero ? "h-[21rem]" : "h-52"}`}
    >
      {SIDES.map((side) => {
        const zone = side === "draw" ? { field: "var(--fp-draw)", ink: "var(--fp-on-draw)" } : fields[side];
        return (
          <div
            key={side}
            data-side={side}
            className={`fp-zone flex min-w-[3.25rem] flex-col items-center justify-between overflow-hidden px-1 pb-3 ${hero ? "pt-[4.25rem]" : "pt-3.5"}`}
            style={{ "--share": shown[side], background: zone.field, color: zone.ink } as CSSProperties}
          >
            <span
              className={`fp-zone-number font-display font-extrabold leading-[0.85] tracking-tight [font-stretch:75%] ${
                side === top ? (hero ? "text-8xl" : "text-7xl") : hero ? "text-5xl" : "text-4xl"
              }`}
            >
              {shown[side]}
            </span>
            <span className="flex w-full flex-col items-center gap-1.5">
              {side !== "draw" && (
                <TeamShirt
                  team={match.teams[side]}
                  sticker
                  className={`fp-zone-shirt w-[92%] ${side === "home" ? "-rotate-6" : "rotate-6"} ${hero ? "max-w-[8.75rem]" : "max-w-[7.75rem]"}`}
                />
              )}
              {(hero || side === "draw") && (
                <span className="line-clamp-2 max-w-full text-center text-sm font-bold leading-tight [overflow-wrap:anywhere]">{name[side]}</span>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}
