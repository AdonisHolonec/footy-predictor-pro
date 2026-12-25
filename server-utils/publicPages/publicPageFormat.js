/** What the public pages and their preview images share: colours, escaping, rounding. */

export const IMAGE_SIZE = { width: 1200, height: 630 };

export const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const scoreText = (s) => `${s.home}–${s.away}`;

/** Whole shares of `total` that keep the proportions of `p` and add up exactly (largest remainder). */
export function apportion(p, total) {
  const keys = Object.keys(p);
  const sum = keys.reduce((s, k) => s + p[k], 0);
  const exact = Object.fromEntries(keys.map((k) => [k, (p[k] * total) / sum]));
  const out = Object.fromEntries(keys.map((k) => [k, Math.floor(exact[k])]));
  const missing = total - keys.reduce((s, k) => s + out[k], 0);
  keys
    .slice()
    .sort((a, b) => (exact[b] % 1) - (exact[a] % 1))
    .slice(0, Math.max(0, missing))
    .forEach((k) => (out[k] += 1));
  return out;
}

export const wholePercents = (p) => apportion(p, 100);

/** Light-theme values from src/design-system/tokens.css; a test keeps the two in step. */
export const TOKENS = {
  "--fp-bg": "#f7f4fe",
  "--fp-bg-card": "#ffffff",
  "--fp-bg-muted": "#eee9fc",
  "--fp-border": "rgba(42, 20, 88, 0.12)",
  "--fp-border-strong": "rgba(42, 20, 88, 0.26)",
  "--fp-accent": "#5b2be0",
  "--fp-accent-text": "#5b2be0",
  "--fp-text": "#2a1458",
  "--fp-text-muted": "#5a5370",
  "--fp-success": "#126b41",
  "--fp-danger": "#9d174d",
  "--fp-navy": "#2a1458",
  "--fp-highlight": "#ffd84d",
  "--fp-draw": "#e4dbfb",
  "--fp-on-draw": "#2a1458",
  "--fp-dur-slow": "320ms",
  "--fp-dur-scene": "640ms",
  "--fp-ease-out": "cubic-bezier(0.33, 1, 0.68, 1)",
  "--fp-ease-emphasized": "cubic-bezier(0.22, 1, 0.36, 1)"
};
