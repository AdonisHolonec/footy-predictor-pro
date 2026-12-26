/**
 * The alert email: which matches go in, and what it says. No database and no network
 * here (api/notifications/dispatch.js does both), so every rule can be tested on rows.
 *
 * Rows are promoted `predictions_history` columns, plus `bookmakers_used`.
 */
import { CONTACT_EMAIL } from "./contact.js";
import { SAFE_CONFIDENCE, passesMinDisplayOdds } from "./predictionDisplayGate.js";
import { priceVerdict } from "./priceRule.js";
import { TOKENS, esc, wholePercents } from "./publicPages/publicPageFormat.js";
import { CANONICAL_ORIGIN } from "./publicPages/publicPagePaths.js";
import { pitchFields } from "./teamKits.js";

export const MAX_MATCHES = 6;
export const SETTINGS_URL = `${CANONICAL_ORIGIN}/workspace/notifications`;
const APP_URL = `${CANONICAL_ORIGIN}/workspace/matches`;

const oddOf = (row) => (Number(row.recommended_odd) > 1 ? Number(row.recommended_odd) : null);

export const rowPrice = (row) =>
  priceVerdict({
    family: row.recommended_family,
    confidence: row.recommended_confidence,
    odd: oddOf(row),
    bookLine: row.recommended_book_line,
    bookmakersUsed: row.bookmakers_used
  });

/**
 * The matches one person should hear about now, each with the reasons ("safe", "value").
 * @param {{ profile: object, rows: object[], sent: Set<string>, now: number }} input `sent` holds "fixtureId:type".
 */
export function selectAlerts({ profile, rows, sent, now }) {
  const leagues = new Set((profile.favorite_leagues || []).map(Number));
  return (rows || [])
    .filter((row) => leagues.has(Number(row.league_id)) && Date.parse(row.kickoff_at) > now)
    .filter((row) => passesMinDisplayOdds({ recommended: { odd: row.recommended_odd ?? undefined } }))
    .map((row) => {
      const price = rowPrice(row);
      const types = [];
      if (profile.notify_value && price?.status === "edge") types.push("value");
      if (profile.notify_safe && Number(row.recommended_confidence) >= SAFE_CONFIDENCE) types.push("safe");
      return { row, price, types: types.filter((type) => !sent.has(`${Number(row.fixture_id)}:${type}`)) };
    })
    .filter((item) => item.types.length > 0)
    .sort(
      (a, b) =>
        Number(b.types.includes("value")) - Number(a.types.includes("value")) ||
        Number(b.row.recommended_confidence) - Number(a.row.recommended_confidence)
    )
    .slice(0, MAX_MATCHES);
}

const LINE_MARKET = {
  Corners: "cornere",
  Cards: "cartonașe",
  Shots: "șuturi în total",
  "Shots on Target": "șuturi pe poartă",
  "Over/Under": "goluri"
};

/** The pick as someone would say it. An unknown shape stays as stored, never guessed. */
export function pickWords(row) {
  const pick = String(row.recommended_pick || "").trim();
  const { home_team: home, away_team: away } = row;
  const result = {
    1: `Câștigă ${home}`,
    X: "Egal",
    2: `Câștigă ${away}`,
    "1X": `${home} nu pierde`,
    X2: `${away} nu pierde`,
    12: "Nu se termină egal",
    GG: "Ambele echipe marchează",
    NGG: "Nu marchează ambele echipe"
  }[pick.toUpperCase()];
  if (result) return result;
  const line = pick.match(/(over|peste|under|sub)\s+(\d+(?:\.\d+)?)/i);
  const market = LINE_MARKET[row.recommended_family];
  if (!line || !market) return pick;
  const half = row.recommended_period === "first_half" ? " în prima repriză" : "";
  return `${/over|peste/i.test(line[1]) ? "Peste" : "Sub"} ${row.recommended_book_line ?? line[2]} ${market}${half}`;
}

const kickoff = new Intl.DateTimeFormat("ro-RO", {
  timeZone: "Europe/Bucharest",
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit"
});
const pair = (row) => `${row.home_team} – ${row.away_team}`;
/** A name from the feed must not be able to add a header line. */
const oneLine = (text) => text.replace(/\s+/g, " ").trim();

function subjectFor(items) {
  const value = items.filter((item) => item.types.includes("value"));
  const others = items.length - 1;
  if (value.length === 1) return `Preț bun: ${pair(value[0].row)}${others ? ` și încă ${others === 1 ? "un meci" : `${others} meciuri`}` : ""}`;
  if (value.length > 1) return `${value.length} meciuri la preț bun`;
  return items.length === 1 ? `Încredere ridicată: ${pair(items[0].row)}` : `${items.length} meciuri cu încredere ridicată`;
}

function facts({ row, price }) {
  const odd = oddOf(row);
  const parts = [`Încredere ${Math.round(Number(row.recommended_confidence))}%`];
  if (odd) parts.push(`cota ${odd.toFixed(2)}`);
  if (price?.status === "edge") parts.push(`merită de la ${price.minOdd.toFixed(2)}`);
  return parts.join(", ");
}

/** The split bar of the app: home, draw, away. Absent when a chance is missing. */
function chanceBar(row) {
  const values = [row.prob_1, row.prob_x, row.prob_2].map((v) => (v == null ? Number.NaN : Number(v)));
  if (!values.every((v) => v > 0)) return "";
  const shown = wholePercents({ home: values[0], draw: values[1], away: values[2] });
  const fields = pitchFields(row.home_team, row.away_team);
  const zones = [
    [shown.home, fields.home.field, fields.home.ink],
    [shown.draw, TOKENS["--fp-draw"], TOKENS["--fp-on-draw"]],
    [shown.away, fields.away.field, fields.away.ink]
  ];
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:10px 0 2px"><tr>${zones
    .map(([n, field, ink]) => `<td width="${n}%" bgcolor="${field}" style="background:${field};color:${ink};font-size:15px;font-weight:bold;padding:6px 8px">${n}</td>`)
    .join("")}</tr></table>`;
}

function matchCard(item) {
  const { row } = item;
  const good = item.price?.status === "edge";
  return `<tr><td style="padding:16px 0;border-top:1px solid #ded8ee">
<div style="font-size:14px;color:${TOKENS["--fp-text-muted"]}">${esc(row.league_name)}, ${esc(kickoff.format(new Date(row.kickoff_at)))}</div>
<div style="font-size:18px;font-weight:bold;margin-top:2px">${esc(pair(row))}</div>
${chanceBar(row)}
<div style="font-size:17px;font-weight:bold;margin-top:10px">${esc(pickWords(row))}${
    good ? ` <span style="background:${TOKENS["--fp-highlight"]};border-radius:6px;padding:2px 8px;font-size:14px;white-space:nowrap">Preț bun</span>` : ""
  }</div>
<div style="font-size:16px;margin-top:2px">${esc(facts(item))}</div>
</td></tr>`;
}

/** @returns {{ subject: string, html: string, text: string }} */
export function buildAlertEmail(items) {
  const title = subjectFor(items);
  const hasBar = items.some((item) => chanceBar(item.row));
  const notes = [];
  if (hasBar) notes.push("Bara arată șansele, în %: gazde, egal, oaspeți.");
  if (items.some((item) => item.price?.status === "untested")) {
    notes.push("La cornere, șuturi în total și șansă dublă nu comparăm cota: încă testăm cât de exact e modelul.");
  }
  notes.push("Probabilitățile sunt estimări, nu garanții. 18+");
  const muted = TOKENS["--fp-text-muted"];
  const accent = TOKENS["--fp-accent"];
  const html = `<!doctype html>
<html lang="ro"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:${TOKENS["--fp-bg"]}">
<div style="display:none;max-height:0;overflow:hidden">${esc(items.map((item) => pair(item.row)).join(", "))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${TOKENS["--fp-bg"]}"><tr><td align="center" style="padding:20px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:20px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;color:${TOKENS["--fp-text"]};text-align:left">
<tr><td bgcolor="${accent}" style="background:${accent};color:#ffffff;padding:20px 24px">
<div style="font-size:15px;font-weight:bold">Footy Predictor</div>
<h1 style="font-size:26px;line-height:1.15;margin:8px 0 0">${esc(title)}</h1>
</td></tr>
<tr><td style="padding:8px 24px 24px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${items.map(matchCard).join("")}</table>
<a href="${APP_URL}" style="display:block;background:${accent};color:#ffffff;text-align:center;text-decoration:none;font-size:17px;font-weight:bold;padding:15px;border-radius:28px;margin-top:8px">Vezi meciurile în aplicație</a>
${notes.map((note) => `<p style="font-size:14px;line-height:1.45;color:${muted};margin:14px 0 0">${esc(note)}</p>`).join("")}
</td></tr></table>
<p style="max-width:560px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:${muted};margin:16px 12px 0">Primești emailul pentru că ai activat alertele din ligile tale favorite. <a href="${SETTINGS_URL}" style="color:${accent}">Oprește-le din Notificări</a> sau scrie-ne la ${CONTACT_EMAIL}.</p>
</td></tr></table>
</body></html>`;
  const text = [
    title,
    ...items.map(({ row, ...item }) => `${pair(row)}\n${row.league_name}, ${kickoff.format(new Date(row.kickoff_at))}\n${pickWords(row)}. ${facts({ row, ...item })}.`),
    `Vezi meciurile: ${APP_URL}`,
    notes.filter((note) => !note.startsWith("Bara")).join("\n"),
    `Oprește alertele din Notificări: ${SETTINGS_URL}`
  ].join("\n\n");
  return { subject: oneLine(title), html, text };
}
