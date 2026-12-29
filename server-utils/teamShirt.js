/**
 * The one drawing of a club shirt, as SVG markup: the app puts it in a React <svg>,
 * the public pages in plain HTML. Built from the constant kit table only; the team
 * name is never written into the markup.
 */

import { kitFor } from "./teamKits.js";

export const SHIRT_VIEWBOX = "1 0 46 43";

const BODY = "M15 3 4 9l5 10 4-2v24h22V17l4 2 5-10-11-6c-2 4-16 4-18 0Z";
const COLUMNS = [7, 14, 21, 28, 35, 42].map((x) => `M${x} 0V44`).join("");

const PATTERNS = {
  plain: () => "",
  stripes: (c) => `<path d="${COLUMNS}" stroke="${c}" stroke-width="3.4"/>`,
  hoops: (c) => `<path d="M0 9H48M0 18H48M0 27H48M0 36H48" stroke="${c}" stroke-width="4.5"/>`,
  halves: (c) => `<path d="M24 0H48V44H24Z" fill="${c}"/>`,
  sleeves: (c) => `<path d="M15 3 4 9l5 10 4-2V6ZM33 3l11 6-5 10-4-2V6Z" fill="${c}"/>`,
  band: (c) => `<path d="M13 16H35V23H13Z" fill="${c}"/>`,
  centre: (c) => `<path d="M19 0H29V44H19Z" fill="${c}"/>`,
  cross: (c) => `<path d="M21 0H27V44H21ZM13 17H35V23H13Z" fill="${c}"/>`,
  sash: (c) => `<path d="M12 12 36 36" stroke="${c}" stroke-width="6"/>`,
  diagonal: (c) => `<path d="M4 0 48 44H0V0Z" fill="${c}"/>`
};
export const SHIRT_PATTERNS = Object.keys(PATTERNS);

/**
 * @param {string | null} team null = the draw: a blank shirt in the draw colour.
 * @param {{ clip: string, sticker?: boolean }} options clip: an id unique in the page; sticker: white edge that lifts the shirt off a coloured ground.
 */
export function shirtMarkup(team, { clip, sticker = false }) {
  if (team == null) return `<path d="${BODY}" fill="var(--fp-draw)"/>`;
  return kitMarkup(kitFor(team), { clip, sticker });
}

/** The same drawing for a kit that is not a club's (FAN_KITS). */
export function kitMarkup(kit, { clip, sticker = false }) {
  return (
    `<clipPath id="${clip}"><path d="${BODY}"/></clipPath>` +
    (sticker ? `<path d="${BODY}" fill="#fff" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>` : "") +
    `<g clip-path="url(#${clip})"><path d="${BODY}" fill="${kit.base}"/>${PATTERNS[kit.pattern](kit.second)}` +
    `<path d="M15 3c2 4 16 4 18 0M4 9l5 10M44 9l-5 10" stroke="${kit.trim}" stroke-width="3" fill="none"/>` +
    `<path d="M13 18V8M35 18V8" stroke="#1e1a2b" stroke-opacity=".3" stroke-width=".9"/>` +
    `<path d="M30 44C33 34 31 26 35 14V44Z" fill="#1e1a2b" fill-opacity=".16"/></g>` +
    `<path class="fp-shirt-edge" d="${BODY}" fill="none" stroke="#1e1a2b" stroke-opacity=".45" stroke-width="1"/>`
  );
}
