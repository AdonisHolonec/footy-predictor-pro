import { useId } from "react";
import { kitFor } from "../../../server-utils/teamKits.js";

const BODY = "M15 3 4 9l5 10 4-2v24h22V17l4 2 5-10-11-6c-2 4-16 4-18 0Z";
const COLUMNS = [7, 14, 21, 28, 35, 42];

function Pattern({ kind, colour }: { kind: string; colour: string }) {
  if (kind === "stripes") return <path d={COLUMNS.map((x) => `M${x} 0V44`).join("")} stroke={colour} strokeWidth="3.4" />;
  if (kind === "hoops") return <path d="M0 9H48M0 18H48M0 27H48M0 36H48" stroke={colour} strokeWidth="4.5" />;
  if (kind === "halves") return <path d="M24 0H48V44H24Z" fill={colour} />;
  if (kind === "sleeves") return <path d="M15 3 4 9l5 10 4-2V6ZM33 3l11 6-5 10-4-2V6Z" fill={colour} />;
  if (kind === "band") return <path d="M13 16H35V23H13Z" fill={colour} />;
  if (kind === "centre") return <path d="M19 0H29V44H19Z" fill={colour} />;
  if (kind === "cross") return <path d="M21 0H27V44H21ZM13 17H35V23H13Z" fill={colour} />;
  if (kind === "sash") return <path d="M12 12 36 36" stroke={colour} strokeWidth="6" />;
  if (kind === "diagonal") return <path d="M4 0 48 44H0V0Z" fill={colour} />;
  return null;
}

type Props = {
  /** null = the draw: a blank shirt in the draw colour. */
  team: string | null;
  /** White edge that lifts the shirt off a coloured ground. */
  sticker?: boolean;
  className?: string;
};

/** A club's shirt in its traditional colours. Decorative: the caller names the team in text. */
export default function TeamShirt({ team, sticker = false, className = "" }: Props) {
  const clip = `shirt-${useId().replace(/:/g, "")}`;
  if (team == null) {
    return (
      <svg viewBox="1 0 46 43" className={`block aspect-[46/43] ${className}`} aria-hidden="true" data-shirt="draw">
        <path d={BODY} fill="var(--fp-draw)" />
      </svg>
    );
  }
  const kit = kitFor(team);
  return (
    <svg viewBox="1 0 46 43" className={`block aspect-[46/43] ${className}`} aria-hidden="true" data-shirt={kit.known ? team : "neutral"}>
      <clipPath id={clip}>
        <path d={BODY} />
      </clipPath>
      {sticker && <path d={BODY} fill="#fff" stroke="#fff" strokeWidth="3" strokeLinejoin="round" />}
      <g clipPath={`url(#${clip})`}>
        <path d={BODY} fill={kit.base} />
        <Pattern kind={kit.pattern} colour={kit.second} />
        <path d="M15 3c2 4 16 4 18 0M4 9l5 10M44 9l-5 10" stroke={kit.trim} strokeWidth="3" fill="none" />
        <path d="M13 18V8M35 18V8" stroke="#1e1a2b" strokeOpacity=".3" strokeWidth=".9" />
        <path d="M30 44C33 34 31 26 35 14V44Z" fill="#1e1a2b" fillOpacity=".16" />
      </g>
      <path d={BODY} fill="none" stroke="#1e1a2b" strokeOpacity=".25" strokeWidth=".7" />
    </svg>
  );
}
