/** What the public pages and their preview images share: colours, escaping, rounding. */

export const IMAGE_SIZE = { width: 1200, height: 630 };

export const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const scoreText = (s) => `${s.home}–${s.away}`;

/** Whole percentages that still add up to 100 (largest remainder). */
export function wholePercents(p) {
  const keys = Object.keys(p);
  const out = Object.fromEntries(keys.map((k) => [k, Math.floor(p[k])]));
  const missing = 100 - keys.reduce((s, k) => s + out[k], 0);
  keys
    .slice()
    .sort((a, b) => (p[b] % 1) - (p[a] % 1))
    .slice(0, Math.max(0, missing))
    .forEach((k) => (out[k] += 1));
  return out;
}

/** Light-theme values from src/design-system/tokens.css; a test keeps the two in step. */
export const TOKENS = {
  "--fp-bg": "#f3f2f2",
  "--fp-bg-card": "#ffffff",
  "--fp-bg-muted": "#eae7e7",
  "--fp-border": "rgba(32, 30, 29, 0.12)",
  "--fp-border-strong": "rgba(32, 30, 29, 0.24)",
  "--fp-accent": "#ec3013",
  "--fp-accent-text": "#d22b11",
  "--fp-text": "#201e1d",
  "--fp-text-muted": "#605d5d",
  "--fp-success": "#157a4a",
  "--fp-danger": "#9d174d"
};
