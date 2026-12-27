/**
 * The match visuals of the public pages: the pitch and the one-line match, the same
 * two drawings the app has (MatchPitch, ChanceRow), as plain HTML without JavaScript.
 */

import { pitchFields } from "../teamKits.js";
import { SHIRT_VIEWBOX, shirtMarkup } from "../teamShirt.js";
import { esc, wholePercents } from "./publicPageFormat.js";

const SIDES = ["home", "draw", "away"];

/** Rules copied word for word from src/design-system/match-motion.css; a test keeps them in step. */
export const MOTION_CSS = `.fp-zone {
  flex: var(--share) 1 0;
  contain: layout paint;
  animation: fp-zone-open var(--fp-dur-scene) var(--fp-ease-emphasized) backwards;
}

.fp-zone-number {
  animation: fp-rise var(--fp-dur-slow) var(--fp-ease-out) calc(var(--fp-dur-scene) * 0.35) backwards;
}

.fp-zone-shirt {
  transform-origin: 50% 0;
  animation: fp-swing var(--fp-dur-scene) var(--fp-ease-out) calc(var(--fp-dur-scene) * 0.35) backwards;
}

@keyframes fp-zone-open {
  from { flex-grow: 33.3; }
}

@keyframes fp-rise {
  from { opacity: 0; transform: translateY(12px); }
}

@keyframes fp-swing {
  from { rotate: 14deg; translate: 0 -10px; }
  55% { rotate: -5deg; translate: 0 0; }
  80% { rotate: 2deg; }
}`;

export const VISUALS_CSS = `${MOTION_CSS}
@media(prefers-reduced-motion:reduce){:root{--fp-dur-slow:0ms;--fp-dur-scene:0ms}}
/* The width is not optional: without it Safari draws the shirt as wide as the page. */
.shirt{display:block;width:100%;height:auto;aspect-ratio:46/43}
.pitch{display:flex;height:21rem;margin:0 -16px;overflow:hidden}
.pitch .fp-zone{display:flex;flex-direction:column;align-items:center;justify-content:space-between;min-width:4rem;overflow:hidden;padding:20px 4px 12px}
.pitch .fp-zone-number{font-size:3rem;font-weight:800;font-stretch:75%;line-height:.85;letter-spacing:-.02em}
.pitch .lead .fp-zone-number{font-size:6rem}
.pitch .fp-zone-number small{font-size:.45em;line-height:1;vertical-align:top}
.pitch .foot-of{display:flex;flex-direction:column;align-items:center;gap:6px;width:100%}
.pitch .shirt{width:92%;max-width:9rem;transform:rotate(6deg)}
.pitch .home .shirt{transform:rotate(-6deg)}
.pitch .name{max-width:100%;font-size:.875rem;font-weight:700;line-height:1.2;text-align:center;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
@media(min-width:40rem){.pitch{margin:0;border-radius:24px}}
.list{list-style:none;margin:0 -8px;padding:0}
.list a{display:grid;grid-template-columns:2.125rem minmax(0,1fr) 2.125rem;align-items:center;gap:10px;min-height:3.75rem;padding:10px 8px;border-radius:12px;color:inherit;text-decoration:none}
.list a:hover{background:var(--fp-bg-muted)}
.teams{display:flex;align-items:flex-end;justify-content:space-between;gap:10px;font-size:.9375rem;font-weight:600;line-height:1.2}
.teams span{min-width:0;overflow-wrap:break-word}
.teams :last-child{text-align:right}
@media(min-width:40rem){.teams{font-size:1rem}}
.split{display:flex;gap:2px;margin-top:4px;border-radius:8px;overflow:hidden;font-size:.875rem;font-weight:700;line-height:1.7}
.split .fp-zone{min-width:2.8em;padding-left:.4em;white-space:nowrap}
.under{display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:0 8px;margin-top:4px;font-size:.875rem;line-height:1.3;color:var(--fp-text-muted)}
.goals{margin-right:8px;color:var(--fp-text);font-size:1.125rem;font-weight:800;white-space:nowrap}
@media(max-width:24rem){.list a{grid-template-columns:1.75rem minmax(0,1fr) 1.75rem;gap:8px}.teams{gap:6px;font-size:.875rem;font-stretch:80%}}
`;

function shirt(team, clip, { sticker = false, className = "" } = {}) {
  return `<svg class="shirt ${className}" viewBox="${SHIRT_VIEWBOX}" aria-hidden="true">${shirtMarkup(team, { clip, sticker })}</svg>`;
}

const names = (t, m) => ({ home: m.home, draw: t.draw, away: m.away });
const spoken = (t, m, shown) => SIDES.map((s) => `${names(t, m)[s]} ${shown[s]}%`).join(", ");

function zones(m, shown, className, inside) {
  const fields = pitchFields(m.home, m.away);
  return SIDES.map((s) => {
    const zone = s === "draw" ? { field: "var(--fp-draw)", ink: "var(--fp-on-draw)" } : fields[s];
    return `<span class="fp-zone ${className(s)}" style="--share:${shown[s]};background:${zone.field};color:${zone.ink}">${inside(s)}</span>`;
  }).join("");
}

/** The pitch split by the three chances. */
export function pitch(t, m) {
  const shown = wholePercents(m.ours);
  const inside = (s) =>
    `<span class="fp-zone-number">${shown[s]}<small>%</small></span><span class="foot-of">${
      s === "draw" ? "" : shirt(m[s], `p-${s}`, { sticker: true, className: "fp-zone-shirt" })
    }<span class="name">${esc(names(t, m)[s])}</span></span>`;
  return `<div class="pitch" role="img" aria-label="${esc(spoken(t, m, shown))}">${zones(m, shown, (s) => (s === m.favourite ? `${s} lead` : s), inside)}</div>`;
}

/**
 * One match on one line: shirts, names, the chances as a split bar.
 * @param {{ score: string, when: string, verdict: { text: string, tone: "win" | "loss" } | null }} facts score is empty before the end.
 */
export function matchLine(t, m, href, { score, when, verdict }) {
  const shown = wholePercents(m.ours);
  const label = [`${m.home} – ${m.away}`, score, when, spoken(t, m, shown), verdict?.text].filter(Boolean).join(", ");
  return `<li><a href="${esc(href)}" aria-label="${esc(label)}">${shirt(m.home, `h-${m.id}`)}<span><span class="teams"><span>${esc(m.home)}</span><span>${esc(m.away)}</span></span><span class="split num">${zones(m, shown, () => "", (s) => `${shown[s]}%`)}</span><span class="under"><span class="num">${score && `<strong class="goals">${esc(score)}</strong>`}${esc(when)}</span>${verdict ? `<span class="${verdict.tone}">${esc(verdict.text)}</span>` : ""}</span></span>${shirt(m.away, `a-${m.id}`)}</a></li>`;
}
