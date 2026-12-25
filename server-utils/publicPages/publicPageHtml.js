/**
 * HTML for the public pages. Plain strings, no client JavaScript: a crawler or a
 * link preview must get the whole page from the first response.
 *
 * Every value from the database goes through esc().
 */

import { PUBLIC_LEAGUES, RECORD_DAYS, UPCOMING_DAYS, leaguePath, matchPath } from "./publicPageData.js";

/** The one address search engines should know. public/robots.txt repeats it (tested). */
export const CANONICAL_ORIGIN = "https://footy-predictor-pro.vercel.app";

const BRAND = "Footy Predictor";
const TIME_ZONE = "Europe/Bucharest";
const FORM_LETTER = { W: ["V", "victorie"], D: ["E", "egal"], L: ["Î", "înfrângere"] };
const OUTCOME = {
  win: ["Câștigat", "win"],
  loss: ["Pierdut", "loss"],
  push: ["Miză returnată", ""],
  half_win: ["Câștigat pe jumătate", "win"],
  half_loss: ["Pierdut pe jumătate", "loss"]
};

export const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const dateFmt = (options) => new Intl.DateTimeFormat("ro-RO", { timeZone: TIME_ZONE, ...options });
const FULL = dateFmt({ weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
const SHORT = dateFmt({ day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const DAY = dateFmt({ day: "numeric", month: "long", year: "numeric" });
const at = (fmt, iso) => fmt.format(new Date(iso));

const dec = (n, digits = 2) => Number(n).toFixed(digits).replace(".", ",");
const signed = (n, digits) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${dec(Math.abs(n), digits)}`;
/** Romanian puts „de” after numbers ending in 00 or 20–99. */
const count = (n, one, many) => (n === 1 ? `un ${one}` : `${n} ${n % 100 === 0 || n % 100 > 19 ? "de " : ""}${many}`);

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

const CSS = `
:root{${Object.entries(TOKENS).map(([k, v]) => `${k}:${v}`).join(";")}}
*{box-sizing:border-box}
body{margin:0;background:var(--fp-bg);color:var(--fp-text);font:400 1rem/1.55 Archivo,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.wrap{max-width:44rem;margin:0 auto;padding:0 16px}
a{color:var(--fp-accent-text);text-underline-offset:3px}
:focus-visible{outline:2px solid var(--fp-accent);outline-offset:3px;border-radius:4px}
.top{background:var(--fp-bg-card);border-bottom:1px solid var(--fp-border)}
.top .wrap,.foot nav{display:flex;flex-wrap:wrap;align-items:center;gap:0 20px}
.top .wrap{justify-content:space-between}
.top a,.foot nav a,.crumb a{display:inline-flex;align-items:center;min-height:44px}
.brand{color:var(--fp-text);font-weight:800;text-decoration:none;letter-spacing:-.01em}
.crumb{color:var(--fp-text-muted);font-size:.875rem;margin-top:8px}
h1{font-size:clamp(1.75rem,6vw,2.5rem);line-height:1.1;letter-spacing:-.015em;margin:4px 0 8px;text-wrap:balance}
h2{font-size:1.125rem;line-height:1.3;margin:0 0 12px}
p{margin:0 0 12px}
.muted{color:var(--fp-text-muted)}
.small{font-size:.875rem}
.num{font-family:"JetBrains Mono",ui-monospace,monospace;font-variant-numeric:tabular-nums}
.score{font-size:clamp(2.5rem,12vw,3.5rem);font-weight:600;line-height:1;margin:12px 0}
section{background:var(--fp-bg-card);border:1px solid var(--fp-border);border-radius:16px;padding:20px 16px;margin:20px 0}
@media(min-width:40rem){section{padding:24px}}
section>:last-child{margin-bottom:0!important}
table{width:100%;border-collapse:collapse}
th{font-weight:500;text-align:left}
thead th{font-size:.8125rem;color:var(--fp-text-muted);padding:0 0 4px}
.r{text-align:right;white-space:nowrap}
.odds tbody th,.odds tbody td{padding:12px 0 0;font-size:1.0625rem}
.odds .ours{font-weight:600}
.odds .top-pick{font-weight:700}
.odds .r{width:5.25rem}
.bar{padding:6px 0 0!important}
.track{position:relative;height:10px;border-radius:5px;background:var(--fp-bg-muted)}
.fill{position:absolute;inset:0 auto 0 0;border-radius:5px;background:var(--fp-text-muted)}
.mark{position:absolute;top:-4px;bottom:-4px;width:3px;margin-left:-1.5px;background:var(--fp-text);border-radius:2px;box-shadow:0 0 0 1.5px var(--fp-bg-card)}
.key{display:flex;flex-wrap:wrap;gap:4px 20px;margin:16px 0 12px;font-size:.8125rem;color:var(--fp-text-muted)}
.key span::before{content:"";display:inline-block;margin-right:8px;vertical-align:-1px}
.key .k1::before{width:18px;height:10px;border-radius:5px;background:var(--fp-text-muted)}
.key .k2::before{width:3px;height:16px;border-radius:2px;background:var(--fp-text);vertical-align:-3px}
.win{color:var(--fp-success);font-weight:700}
.loss{color:var(--fp-danger);font-weight:700}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 20px;border-radius:10px;background:var(--fp-accent-text);color:#fff;font-weight:700;text-decoration:none}
.facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(8.5rem,1fr));gap:16px;margin:0 0 16px}
.facts dt{font-size:.8125rem;color:var(--fp-text-muted)}
.facts dd{margin:0;font-size:1.5rem;font-weight:600}
.form{display:grid;grid-template-columns:1fr auto;gap:12px 16px;margin:0}
.form dt{font-weight:500}
.form dd{margin:0;letter-spacing:.35em;margin-right:-.35em}
.list{list-style:none;margin:0;padding:0}
.list li+li{border-top:1px solid var(--fp-border)}
.list a{display:grid;grid-template-columns:1fr auto;gap:0 16px;padding:12px 0;color:inherit;text-decoration:none}
.list a:hover .t{text-decoration:underline}
.list .t{font-weight:600;overflow-wrap:anywhere}
.foot{border-top:1px solid var(--fp-border);margin-top:32px;padding:16px 0 32px;font-size:.875rem;color:var(--fp-text-muted)}
.age{display:inline-block;border:1px solid var(--fp-border-strong);border-radius:999px;padding:1px 10px;margin-right:8px;color:var(--fp-text);font-weight:700}
`;

function layout({ title, description, path, index, body, jsonLd }) {
  const url = CANONICAL_ORIGIN + path;
  const image = `${CANONICAL_ORIGIN}/icons/icon-512.png`;
  // "<" is the only character that can end a script element early.
  const ld = jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>` : "";
  return `<!DOCTYPE html>
<html lang="ro">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="${esc(description)}">
<meta name="robots" content="${index ? "index, follow" : "noindex"}">
${index ? `<link rel="canonical" href="${esc(url)}">` : ""}
<meta property="og:site_name" content="${BRAND}">
<meta property="og:type" content="website">
<meta property="og:locale" content="ro_RO">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${image}">
<meta name="twitter:card" content="summary">
<meta name="theme-color" content="${TOKENS["--fp-bg"]}">
<link rel="icon" href="/icons/icon-192.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600&amp;family=Archivo:wght@400;500;600;700;800&amp;display=swap">
<style>${CSS}</style>
${ld}
</head>
<body>
<header class="top"><div class="wrap"><a class="brand" href="/">${BRAND}</a><a href="/track-record">Rezultatele noastre</a></div></header>
<main class="wrap">
${body}
</main>
<footer class="foot"><div class="wrap">
<p><span class="age">18+</span>Probabilitățile sunt estimări, nu garanții. Pariurile pot crea dependență: joacă responsabil și nu miza bani pe care nu îți permiți să-i pierzi.</p>
<nav aria-label="Subsol">${PUBLIC_LEAGUES.map((l) => `<a href="${leaguePath(l)}">${esc(l.name)}</a>`).join("")}<a href="/track-record">Rezultatele noastre</a><a href="/privacy">Confidențialitate</a></nav>
</div></footer>
</body>
</html>`;
}

const names = (m) => ({ home: m.home, draw: "Egal", away: m.away });
const scoreText = (s) => `${s.home}–${s.away}`;

function comparisonSentence(m, ours, market) {
  if (!market) return "Pentru acest meci nu avem cote complete, deci nu putem compara cu piața.";
  const gaps = Object.keys(ours).map((k) => ({ k, gap: m.ours[k] - m.market[k] }));
  const widest = gaps.sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))[0];
  if (Math.abs(widest.gap) < 3) return "Suntem aproape de piață: diferența e sub 3 puncte la fiecare rezultat.";
  const what = widest.k === "draw" ? "egalului" : `victoriei echipei ${names(m)[widest.k]}`;
  const points = Math.round(Math.abs(widest.gap));
  return `Cea mai mare diferență: dăm ${what} ${count(points, "punct", "puncte")} ${widest.gap > 0 ? "mai mult" : "mai puțin"} decât piața.`;
}

function probabilitySection(m) {
  const ours = wholePercents(m.ours);
  const market = m.market && wholePercents(m.market);
  const label = names(m);
  const rows = Object.keys(ours)
    .map((k) => {
      const top = k === m.favourite ? " top-pick" : "";
      return `<tr><th scope="row" class="${top.trim()}">${esc(label[k])}</th><td class="r num ours">${ours[k]}%</td><td class="r num muted">${market ? `${market[k]}%` : "–"}</td></tr>
<tr aria-hidden="true"><td colspan="3" class="bar"><div class="track"><div class="fill" style="width:${ours[k]}%"></div>${market ? `<div class="mark" style="left:${market[k]}%"></div>` : ""}</div></td></tr>`;
    })
    .join("\n");
  return `<section><h2>${m.state === "upcoming" ? "Cine câștigă?" : "Ce am estimat înainte de meci"}</h2>
<table class="odds"><thead><tr><th scope="col">Rezultat</th><th scope="col" class="r">Noi</th><th scope="col" class="r">Piața</th></tr></thead><tbody>
${rows}
</tbody></table>
${market ? '<div class="key" aria-hidden="true"><span class="k1">estimarea noastră</span><span class="k2">piața, din cote</span></div>' : '<p></p>'}
<p>${esc(comparisonSentence(m, ours, market))}</p>
<p class="small muted">Estimare salvată ${esc(at(FULL, m.savedAt))}, înainte de start.${market ? " Procentele pieței sunt calculate din cotele de atunci, fără marja caselor." : ""}</p></section>`;
}

function outcomeSection(m) {
  if (m.state !== "final") return "";
  const favourite = m.favourite === "draw" ? "egalul" : `victoria echipei ${m[m.favourite]}`;
  const chance = wholePercents(m.ours)[m.favourite];
  const verdict =
    m.favouriteWon == null
      ? `<p>Meciul s-a decis după cele 90 de minute, așa că nu notăm estimarea 1X2.</p>`
      : `<p>Cel mai probabil rezultat pentru noi era ${esc(favourite)}, cu ${chance}%. <span class="${m.favouriteWon ? "win" : "loss"}">${m.favouriteWon ? "S-a confirmat." : "Nu s-a confirmat."}</span></p>`;
  const [text, tone] = OUTCOME[m.pick?.outcome] || [];
  const pick = m.pick && text
    ? `<p>Pickul recomandat a fost <strong>${esc(pickText(m.pick))}</strong> la cota <span class="num">${dec(m.pick.odd)}</span>. <span class="${tone}">${text}.</span></p>`
    : "";
  return `<section><h2>Cum a ieșit</h2>${verdict}${pick}<p class="small"><a href="/track-record">Vezi toate pickurile, câștigate și pierdute</a></p></section>`;
}

/** "Over 7.5" alone reads as goals, and "SOT" means nothing to a reader: name the market. */
const FAMILY = { Corners: "cornere", Shots: "șuturi", "Shots on Target": "șuturi pe poartă", Cards: "cartonașe" };
const PLAIN_PICK = {
  1: "victorie gazde", X: "egal", 2: "victorie oaspeți",
  "1X": "gazdele nu pierd (1X)", X2: "oaspeții nu pierd (X2)", 12: "fără egal (12)",
  GG: "ambele echipe marchează", NGG: "cel puțin o echipă nu marchează"
};
function pickText(pick) {
  const half = pick.period === "first_half" ? ", prima repriză" : "";
  const line = /(Over|Under|Peste|Sub)\s+([\d.]+)/.exec(String(pick.pick));
  if (!line) return (PLAIN_PICK[pick.pick] || String(pick.pick)) + half;
  const side = line[1] === "Over" || line[1] === "Peste" ? "peste" : "sub";
  return `${side} ${line[2].replace(".", ",")} ${FAMILY[pick.family] || "goluri"}${half}`;
}

function formSection(m) {
  const teams = [["home", m.home], ["away", m.away]].filter(([k]) => m.form[k]);
  if (!teams.length) return "";
  return `<section><h2>Ultimele 5 meciuri dinainte</h2><dl class="form">${teams
    .map(([k, name]) => {
      const letters = [...m.form[k]].map((c) => FORM_LETTER[c]);
      return `<dt>${esc(name)}</dt><dd class="num"><span role="img" aria-label="${letters.map((l) => l[1]).join(", ")}">${letters.map((l) => l[0]).join("")}</span></dd>`;
    })
    .join("")}</dl><p class="small muted" style="margin:12px 0 0">V victorie, E egal, Î înfrângere. Cel mai recent e ultimul.</p></section>`;
}

const HEADLINE = {
  upcoming: (m) => `<p class="muted">${esc(at(FULL, m.kickoffAt))}, ora României</p>`,
  started: (m) => `<p class="muted">A început ${esc(at(FULL, m.kickoffAt))}. Scorul final apare aici după ce îl confirmăm.</p>`,
  final: (m) => `<p class="score num">${scoreText(m.score)}</p><p class="muted">Final. S-a jucat ${esc(at(FULL, m.kickoffAt))}.</p>`
};

export function renderMatch(m) {
  const pair = `${m.home} – ${m.away}`;
  const ours = wholePercents(m.ours);
  const title =
    m.state === "final"
      ? `${pair} ${scoreText(m.score)}: ce am estimat și cum a ieșit | ${BRAND}`
      : `${pair}: probabilități 1X2, ${at(DAY, m.kickoffAt)} | ${BRAND}`;
  const description = `${m.league.name}, ${at(DAY, m.kickoffAt)}. Estimarea noastră: ${m.home} ${ours.home}%, egal ${ours.draw}%, ${m.away} ${ours.away}%.`;
  const cta =
    m.state === "upcoming"
      ? `<section><h2>Pickul recomandat</h2><p>Îl vezi în cont, cu prețul minim la care merită. După meci îl publicăm aici, oricum ar ieși.</p><a class="btn" href="/workspace">Vezi pickul în cont</a></section>`
      : "";
  return layout({
    title,
    description,
    path: matchPath(m),
    index: true,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "SportsEvent",
      name: pair,
      startDate: new Date(m.kickoffAt).toISOString(),
      url: CANONICAL_ORIGIN + matchPath(m),
      homeTeam: { "@type": "SportsTeam", name: m.home },
      awayTeam: { "@type": "SportsTeam", name: m.away }
    },
    body: `<p class="crumb"><a href="${leaguePath(m.league)}">${esc(m.league.name)}</a></p>
<h1>${esc(m.home)}&nbsp;– ${esc(m.away)}</h1>
${HEADLINE[m.state](m)}
${outcomeSection(m)}${probabilitySection(m)}${cta}${formSection(m)}`
  });
}

const listItem = (m) => {
  const ours = wholePercents(m.ours);
  const mark = m.favouriteWon == null ? "" : m.favouriteWon ? '<span class="win">confirmat</span>' : '<span class="loss">neconfirmat</span>';
  const side = m.state === "final" ? scoreText(m.score) : `${ours.home}/${ours.draw}/${ours.away}`;
  return `<li><a href="${matchPath(m)}"><span class="t">${esc(m.home)} – ${esc(m.away)}</span><span class="num r">${side}</span><span class="small muted">${esc(at(SHORT, m.kickoffAt))}</span><span class="small r">${m.state === "final" ? mark : '<span class="muted">1/X/2, în %</span>'}</span></a></li>`;
};

function recordSection(record, gaps) {
  if (!record.settled) return "";
  const range = record.roiCi95 == null ? "" : ` ±${dec(record.roiCi95, 1)}`;
  const fact = (dt, dd) => `<div><dt>${dt}</dt><dd class="num">${dd}</dd></div>`;
  return `<section><h2>Pickurile noastre recomandate aici</h2><dl class="facts">
${fact("Pickuri încheiate", record.settled)}${record.hitRate == null ? "" : fact("Câștigate", `${dec(record.hitRate, 1)}%`)}${fact("Necesar la cotele jucate", `${dec(record.breakEvenRate, 1)}%`)}${fact("Randament la miză egală", `${signed(record.roi, 1)}%`)}</dl>
<p class="small muted">Ultimele ${count(RECORD_DAYS, "zi", "zile")}.${range ? ` Marja de eroare a randamentului este${range} puncte: la un număr mic de pickuri, cifra poate fi noroc sau ghinion.` : ""}${gaps
    .map((g) => ` Fără predicții salvate între ${esc(at(DAY, g.from))} și ${esc(at(DAY, g.to))}.`)
    .join("")}</p></section>`;
}

export function renderLeague({ league, upcoming, results, record, gaps }) {
  const upcomingHtml = upcoming.length
    ? `<ul class="list">${upcoming.map(listItem).join("")}</ul>`
    : `<p class="muted" style="margin:0">Nu avem încă estimări pentru următoarele ${count(UPCOMING_DAYS, "zi", "zile")}. Apar aici de obicei în ziua meciului sau cu o zi înainte.</p>`;
  const resultsHtml = results.length
    ? `<section><h2>Rezultate recente</h2><p class="small muted">„Confirmat” înseamnă că s-a întâmplat rezultatul 1X2 căruia îi dădeam cea mai mare șansă.</p><ul class="list">${results.map(listItem).join("")}</ul></section>`
    : "";
  return layout({
    title: `${league.name}: probabilități și rezultate | ${BRAND}`,
    description: `Probabilitățile 1X2 pentru meciurile din ${league.name}, comparate cu piața, și cum au ieșit estimările noastre de până acum.`,
    path: leaguePath(league),
    index: true,
    body: `<p class="crumb">${esc(league.country)}</p>
<h1>${esc(league.name)}</h1>
<p class="muted">Ce șanse dăm fiecărei echipe, comparat cu piața. După meci rămâne aici și ce am greșit.</p>
<section><h2>Meciurile următoare</h2>${upcomingHtml}</section>
${resultsHtml}${recordSection(record, gaps)}`
  });
}

export function renderNotice({ heading, text }) {
  return layout({
    title: `${heading} | ${BRAND}`,
    description: text,
    path: "/",
    index: false,
    body: `<section><h1>${esc(heading)}</h1><p>${esc(text)}</p><a class="btn" href="${leaguePath(PUBLIC_LEAGUES[0])}">Vezi ${esc(PUBLIC_LEAGUES[0].name)}</a></section>`
  });
}

export function renderSitemap(leagues) {
  const url = (path, lastmod) =>
    `<url><loc>${esc(CANONICAL_ORIGIN + path)}</loc>${lastmod ? `<lastmod>${new Date(lastmod).toISOString()}</lastmod>` : ""}</url>`;
  const entries = [url("/"), url("/track-record"), url("/privacy")];
  for (const { league, matches } of leagues) {
    entries.push(url(leaguePath(league)), ...matches.map((m) => url(matchPath(m), m.updatedAt)));
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("\n")}\n</urlset>\n`;
}
