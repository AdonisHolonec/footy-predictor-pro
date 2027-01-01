import type { CSSProperties } from "react";
import type { PredictionRow } from "../../types";
import { useLocale } from "../../context/LocaleContext";
import { wholePercents } from "../../../server-utils/publicPages/publicPageFormat.js";
import { pitchFields } from "../../../server-utils/teamKits.js";
import { chancesSpoken, readChances } from "../../utils/matchChances";
import CountUp from "./CountUp";
import TeamShirt from "./TeamShirt";

type Props = {
  match: Pick<PredictionRow, "teams" | "probs">;
  /** `card`: inside a card. `hero`: top of the match, with names. `poster`: the front page. */
  size?: keyof typeof SIZE;
  /** False while the card waits off screen (useSeen): the numbers start when it arrives. */
  seen?: boolean;
};

const SIZE = {
  card: { box: "h-52", pad: "pt-3.5", top: "text-7xl max-[359px]:text-6xl", number: "text-4xl", shirt: "max-w-[7.75rem]" },
  hero: { box: "h-[21rem]", pad: "pt-[4.25rem]", top: "text-8xl max-[359px]:text-7xl", number: "text-5xl", shirt: "max-w-[8.75rem]" },
  poster: { box: "h-[24.5rem]", pad: "pt-6", top: "text-9xl", number: "text-5xl", shirt: "max-w-[12.5rem]" }
} as const;

const SIDES = ["home", "draw", "away"] as const;

/**
 * The pitch split by the three chances. The zones open from equal thirds to their
 * real share on entrance while the numbers climb from 0, so the favourite is visibly
 * the side that gains ground.
 */
export default function MatchPitch({ match, size = "card", seen = true }: Props) {
  const { t } = useLocale();
  const chances = readChances(match.probs);
  if (!chances) return null;

  const shown = wholePercents(chances);
  const { home, away } = match.teams;
  const fields = pitchFields(home, away);
  const top = SIDES.reduce((a, b) => (shown[b] > shown[a] ? b : a));
  const look = SIZE[size];
  const name = { home, draw: t("match.liveWinDraw"), away };

  return (
    <div
      role="img"
      aria-label={chancesSpoken(match.teams, chances, t)}
      data-slot="match-pitch"
      className={`fp-tally flex w-full overflow-hidden ${look.box}`}
    >
      {SIDES.map((side) => {
        const zone = side === "draw" ? { field: "var(--fp-draw)", ink: "var(--fp-on-draw)" } : fields[side];
        return (
          <div
            key={side}
            data-side={side}
            className={`fp-zone flex min-w-[4rem] flex-col items-center justify-between overflow-hidden px-0.5 pb-3 ${look.pad}`}
            style={{ "--share": shown[side], background: zone.field, color: zone.ink } as CSSProperties}
          >
            <span
              className={`fp-zone-number font-display font-extrabold leading-[0.85] tracking-tight [font-stretch:75%] ${
                side === top ? look.top : look.number
              }`}
            >
              <CountUp value={shown[side]} run={seen} />
              <span className="align-top text-[0.4em] leading-none">%</span>
            </span>
            <span className="flex w-full flex-col items-center gap-1.5">
              {side !== "draw" && (
                <TeamShirt
                  team={match.teams[side]}
                  sticker
                  className={`fp-zone-shirt w-[92%] ${side === "home" ? "-rotate-6" : "rotate-6"} ${look.shirt}`}
                />
              )}
              {(size !== "card" || side === "draw") && (
                /* Condensed in the narrow zones, so "Brentford" stays in one piece. */
                <span className={`line-clamp-2 max-w-full text-center text-sm font-bold leading-tight [overflow-wrap:anywhere] ${side === top ? "" : "font-display [font-stretch:75%]"}`}>
                  {name[side]}
                </span>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}
