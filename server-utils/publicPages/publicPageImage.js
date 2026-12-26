/**
 * The preview image of a public page (1200×630 PNG), which chat apps show with the link.
 *
 * Same rule as the page: probabilities and the final score, never a recommended pick.
 * Drawn as SVG and rasterised here, because chat apps do not show SVG.
 */

import { fileURLToPath } from "node:url";
import { pitchFields } from "../teamKits.js";
import { SHIRT_VIEWBOX, shirtMarkup } from "../teamShirt.js";
import { IMAGE_SIZE, TOKENS, esc, scoreText, wholePercents } from "./publicPageFormat.js";
import { TEXT } from "./publicPageText.js";

// Bundled: the server has no fonts of its own. vercel.json ships the folder (tested);
// scripts/build-image-fonts.py makes the files from the web fonts.
export const IMAGE_FONTS = ["Footy-Text.ttf", "Footy-Bold.ttf", "Footy-Condensed.ttf"];
const FONT = {
  options: {
    loadSystemFonts: false,
    fontFiles: IMAGE_FONTS.map((f) => fileURLToPath(new URL(`./fonts/${f}`, import.meta.url)))
  },
  text: 'font-family="Footy Text"',
  bold: 'font-family="Footy Bold"',
  number: 'font-family="Footy Condensed"'
};
const BRAND = "Footy Predictor";
const PAD = 48;
const RIGHT = IMAGE_SIZE.width - PAD;
const MIN_TEXT = 24;
const NAVY = TOKENS["--fp-navy"];
const PALE = TOKENS["--fp-draw"];
const TOP = 88;
const STRIP = 132;

/** Loaded on first use: the other views of this function never need the renderer. */
let renderer;
const loadRenderer = () => (renderer ??= import("@resvg/resvg-js").then((m) => m.Resvg));

const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${IMAGE_SIZE.width}" height="${IMAGE_SIZE.height}">${body}</svg>`;
const text = (x, y, size, font, fill, value, anchor = "start") =>
  `<text x="${x}" y="${y}" font-size="${size}" ${font} fill="${fill}" text-anchor="${anchor}">${esc(value)}</text>`;
const rect = (x, y, width, height, fill) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${fill}"/>`;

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

/** Zone widths by chance, none too narrow for its number and name. */
function zoneWidths(shown) {
  const least = 216;
  const room = IMAGE_SIZE.width - 3 * least;
  const over = Object.fromEntries(Object.keys(shown).map((k) => [k, Math.max(0, (shown[k] * IMAGE_SIZE.width) / 100 - least)]));
  const sum = over.home + over.draw + over.away;
  return Object.fromEntries(Object.keys(shown).map((k) => [k, least + (room * over[k]) / sum]));
}

/** A name on one line, or on two when that keeps it larger. */
function nameLines(value, room, { fit }) {
  const words = value.split(" ");
  const splits = words.map((_, i) => [words.slice(0, i).join(" "), words.slice(i).join(" ")].filter(Boolean));
  const sized = splits.map((lines) => {
    const size = Math.min(...lines.map((l) => fit(l, 34, FONT.bold, room).size));
    return { size, lines: lines.map((l) => fit(l, size, FONT.bold, room).value), cut: lines.some((l) => fit(l, size, FONT.bold, room).value !== l) };
  });
  return sized.reduce((a, b) => (a.cut !== b.cut ? (a.cut ? b : a) : b.size > a.size ? b : a));
}

/** The number and a raised, smaller % sign, centred as one. */
function numberWithSign(value, centre, baseline, size, ink, { width }) {
  const sign = size * 0.45;
  const wide = width(String(value), size, FONT.number);
  const left = centre - (wide + width("%", sign, FONT.number)) / 2;
  return text(left, baseline, size, FONT.number, ink, value) + text(left + wide, baseline - (size - sign) * 0.72, sign, FONT.number, ink, "%");
}

function zone({ side, team, name, share, lead, field, ink, x, width, height }, tools) {
  const centre = x + width / 2;
  const number = lead ? Math.min(220, height * 0.38) : 116;
  const label = nameLines(name, width - 24, tools);
  const step = label.size * 1.1;
  const lines = label.lines.map((l, i) => text(centre, TOP + height - 24 - (label.lines.length - 1 - i) * step, label.size, FONT.bold, ink, l, "middle"));
  const numberEnd = TOP + 28 + number * 0.72;
  let shirt = "";
  if (team) {
    const space = TOP + height - 24 - label.lines.length * step - 12 - (numberEnd + 16);
    const w = Math.min(lead ? 250 : 150, width * 0.8, (space / 43) * 46 * 0.92);
    const h = (w * 43) / 46;
    const y = numberEnd + 16 + space - h - (space - h) * 0.2;
    shirt = `<svg x="${centre - w / 2}" y="${y}" width="${w}" height="${h}" viewBox="${SHIRT_VIEWBOX}" overflow="visible">${shirtMarkup(team, { clip: side, sticker: true })}</svg>`;
    shirt = `<g transform="rotate(${side === "home" ? -6 : 6} ${centre} ${y + h / 2})">${shirt}</g>`;
  }
  return rect(x, TOP, width + 1, height, field) + shirt + numberWithSign(share, centre, numberEnd, number, ink, tools) + lines.join("");
}

function matchBody(m, t, tools) {
  const { fit, width } = tools;
  const final = m.state === "final";
  const where = `${m.league.name[t.lang]} · ${t.date.day(m.kickoffAt)}`;
  const whereFit = fit(where, 32, FONT.text, RIGHT - PAD - width(BRAND, 38, FONT.bold) - 48);

  const shown = wholePercents(m.ours);
  const widths = zoneWidths(shown);
  const fields = { ...pitchFields(m.home, m.away), draw: { field: PALE, ink: TOKENS["--fp-on-draw"] } };
  const name = { home: m.home, draw: t.draw, away: m.away };
  const height = IMAGE_SIZE.height - TOP - (final ? STRIP : 0);
  let x = 0;
  const zones = ["home", "draw", "away"].map((side) => {
    const at = x;
    x += widths[side];
    return zone(
      { side, team: side === "draw" ? null : m[side], name: name[side], share: shown[side], lead: side === m.favourite, ...fields[side], x: at, width: widths[side], height },
      tools
    );
  });

  let strip = "";
  if (final) {
    const verdict = m.favouriteWon == null ? "" : m.favouriteWon ? t.match.happened : t.match.didNot;
    const top = IMAGE_SIZE.height - STRIP;
    const note = Math.max(width(t.image.after, 28, FONT.text), width(verdict, 34, FONT.bold));
    const result = fit(`${m.home} ${scoreText(m.score)} ${m.away}`, 60, FONT.bold, RIGHT - PAD - note - 40);
    // A long pair would shrink or lose its score: then the score stands alone, the names are in the zones above.
    const line = result.size < 34 ? { size: 84, value: scoreText(m.score) } : result;
    strip =
      text(PAD, top + STRIP / 2 + line.size * 0.35, line.size, FONT.bold, "#fff", line.value) +
      text(RIGHT, top + (verdict ? 54 : 76), 28, FONT.text, PALE, t.image.after, "end") +
      (verdict ? text(RIGHT, top + 98, 34, FONT.bold, TOKENS["--fp-highlight"], verdict, "end") : "");
  }
  return text(PAD, 58, 38, FONT.bold, "#fff", BRAND) + text(RIGHT, 57, whereFit.size, FONT.text, PALE, whereFit.value, "end") + zones.join("") + strip;
}

function brandBody(t) {
  const [first, second] = t.image.brand;
  const pitchX = 780;
  return (
    text(PAD + 16, 112, 44, FONT.bold, "#fff", BRAND) +
    text(PAD + 16, 316, 92, FONT.bold, "#fff", first) +
    text(PAD + 16, 412, 92, FONT.bold, "#fff", second) +
    text(PAD + 16, 556, 38, FONT.bold, TOKENS["--fp-highlight"], "18+") +
    // The pitch without a match: no invented teams or numbers.
    rect(pitchX, 0, 90, IMAGE_SIZE.height, TOKENS["--fp-highlight"]) +
    rect(pitchX + 90, 0, 100, IMAGE_SIZE.height, PALE) +
    rect(pitchX + 190, 0, IMAGE_SIZE.width - pitchX - 190, IMAGE_SIZE.height, TOKENS["--fp-accent"])
  );
}

/** @param {ReturnType<import("./publicPageData.js").shapeMatch>} match null draws the general image. */
export async function renderImage(match, lang) {
  const t = TEXT[lang];
  const Resvg = await loadRenderer();
  const background = `<rect width="100%" height="100%" fill="${NAVY}"/>`;
  const body = match ? matchBody(match, t, measurer(Resvg)) : brandBody(t);
  return new Resvg(svg(background + body), { font: FONT.options }).render().asPng();
}
