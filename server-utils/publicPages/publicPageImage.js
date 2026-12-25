/**
 * The preview image of a public page (1200×630 PNG), which chat apps show with the link.
 *
 * Same rule as the page: probabilities and the final score, never a recommended pick.
 * Drawn as SVG and rasterised here, because chat apps do not show SVG.
 */

import { fileURLToPath } from "node:url";
import { IMAGE_SIZE, TOKENS, esc, wholePercents } from "./publicPageFormat.js";
import { TEXT } from "./publicPageText.js";

// Bundled: the server has no fonts of its own. vercel.json ships the folder (tested).
const FONT = {
  // Only the font files' own names select them, so the family differs per weight.
  options: {
    loadSystemFonts: false,
    fontFiles: ["Archivo-500Medium.ttf", "Archivo-700Bold.ttf"].map((f) => fileURLToPath(new URL(`./fonts/${f}`, import.meta.url)))
  },
  medium: 'font-family="Archivo Medium"',
  bold: 'font-family="Archivo" font-weight="700"'
};
const BRAND = "Footy Predictor";
const PAD = 72;
const RIGHT = IMAGE_SIZE.width - PAD;
const MIN_TEXT = 28;

/** Loaded on first use: the other views of this function never need the renderer. */
let renderer;
const loadRenderer = () => (renderer ??= import("@resvg/resvg-js").then((m) => m.Resvg));

const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${IMAGE_SIZE.width}" height="${IMAGE_SIZE.height}">${body}</svg>`;
const text = (x, y, size, font, fill, value, end = false) =>
  `<text x="${x}" y="${y}" font-size="${size}" ${font} fill="${fill}"${end ? ' text-anchor="end"' : ""}>${esc(value)}</text>`;

function measurer(Resvg) {
  const width = (value, size, font) =>
    new Resvg(svg(text(0, 200, size, font, "#000", value)), { font: FONT.options }).getBBox()?.width ?? 0;
  return {
    width,
    /** The largest size, up to `size`, at which the text fits; text too long even at the smallest is cut. */
    fit(value, size, font, room) {
      const wide = width(value, size, font);
      const fitted = Math.max(MIN_TEXT, Math.min(size, Math.floor((size * room) / (wide || 1))));
      let shown = value;
      while (shown.length > 1 && width(shown, fitted, font) > room) shown = `${shown.replace(/…$/, "").slice(0, -1).trimEnd()}…`;
      return { size: fitted, value: shown };
    }
  };
}

function matchBody(m, t, { fit, width }) {
  const ink = TOKENS["--fp-text"];
  const muted = TOKENS["--fp-text-muted"];
  const final = m.state === "final";
  const nameRoom = RIGHT - PAD - (final ? 130 : 0);
  const nameSize = Math.min(fit(m.home, 88, FONT.bold, nameRoom).size, fit(m.away, 88, FONT.bold, nameRoom).size);
  const line = (side, y) =>
    text(PAD, y, nameSize, FONT.bold, ink, fit(m[side], nameSize, FONT.bold, nameRoom).value) +
    (final ? text(RIGHT, y, 88, FONT.bold, ink, m.score[side], true) : "");

  const where = `${m.league.name[t.lang]} · ${t.date.day(m.kickoffAt)}`;
  const verdict =
    m.favouriteWon == null ? "" : m.favouriteWon ? t.match.happened : t.match.didNot;
  const verdictInk = m.favouriteWon ? TOKENS["--fp-success"] : TOKENS["--fp-danger"];

  const p = wholePercents(m.ours);
  const label = { home: m.home, draw: t.draw, away: m.away };
  const column = 320;
  const columns = Object.keys(p).map((k, i) => {
    const x = PAD + i * (column + 48);
    const top = k === m.favourite;
    const name = fit(label[k], 32, FONT.medium, column);
    return (
      text(x, 502, 76, top ? FONT.bold : FONT.medium, top ? ink : muted, `${p[k]}%`) +
      text(x, 546, name.size, FONT.medium, top ? ink : muted, name.value) +
      `<rect x="${x}" y="566" width="${column}" height="12" rx="6" fill="${TOKENS["--fp-bg-muted"]}"/>` +
      `<rect x="${x}" y="566" width="${Math.max(12, (column * p[k]) / 100)}" height="12" rx="6" fill="${top ? ink : muted}"/>`
    );
  });

  const whereFit = fit(where, 32, FONT.medium, RIGHT - PAD - width(BRAND, 34, FONT.bold) - 48);
  return (
    text(PAD, 94, 34, FONT.bold, ink, BRAND) +
    text(RIGHT, 94, whereFit.size, FONT.medium, muted, whereFit.value, true) +
    line("home", 222) +
    line("away", 322) +
    `<rect x="${PAD}" y="362" width="${RIGHT - PAD}" height="2" fill="${TOKENS["--fp-bg-muted"]}"/>` +
    text(PAD, 412, 32, FONT.medium, muted, final ? t.image.after : t.image.before) +
    (verdict ? text(RIGHT, 412, 32, FONT.bold, verdictInk, verdict, true) : "") +
    columns.join("")
  );
}

function brandBody(t) {
  const [first, second] = t.image.brand;
  return (
    text(PAD, 262, 104, FONT.bold, TOKENS["--fp-text"], BRAND) +
    text(PAD, 350, 44, FONT.medium, TOKENS["--fp-text-muted"], first) +
    text(PAD, 408, 44, FONT.medium, TOKENS["--fp-text-muted"], second) +
    text(PAD, 558, 34, FONT.bold, TOKENS["--fp-text"], "18+")
  );
}

/** @param {ReturnType<import("./publicPageData.js").shapeMatch>} match null draws the general image. */
export async function renderImage(match, lang) {
  const t = TEXT[lang];
  const Resvg = await loadRenderer();
  const background = `<rect width="100%" height="100%" fill="${TOKENS["--fp-bg-card"]}"/>`;
  const body = match ? matchBody(match, t, measurer(Resvg)) : brandBody(t);
  return new Resvg(svg(background + body), { font: FONT.options }).render().asPng();
}
