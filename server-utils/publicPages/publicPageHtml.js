/**
 * HTML for the public pages. Plain strings, no client JavaScript: a crawler or a
 * link preview must get the whole page from the first response.
 *
 * Wording lives in publicPageText.js. Every value from the database goes through esc().
 */

import {
  LANGS, PUBLIC_LEAGUES, RECORD_DAYS, ROUTES, UPCOMING_DAYS, dayOf, dayPath, leaguePath, matchPath
} from "./publicPageData.js";
import { TEXT } from "./publicPageText.js";

/** The one address search engines should know. public/robots.txt repeats it (tested). */
export const CANONICAL_ORIGIN = "https://footy-predictor-pro.vercel.app";

const BRAND = "Footy Predictor";
const TONE = { win: "win", half_win: "win", loss: "loss", half_loss: "loss", push: "" };

export const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const dec = (t, n, digits = 2) => Number(n).toFixed(digits).replace(".", t.decimal);
const signed = (t, n, digits) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${dec(t, Math.abs(n), digits)}`;
const scoreText = (s) => `${s.home}–${s.away}`;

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
.top nav{display:flex;flex-wrap:wrap;gap:0 16px;font-size:.9375rem}
.days{display:flex;justify-content:space-between;gap:16px}
.days a{display:inline-flex;align-items:center;min-height:44px}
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

/** The bare day address always leads to today. */
const todayPath = (lang) => ROUTES[lang].day.slice(0, -1);

/** @param {{ pathIn?: (lang: string) => string }} page pathIn gives this page's address per language; absent = no address of its own. */
function layout(t, { title, description, pathIn, index, body, jsonLd }) {
  const lang = t.lang;
  const other = LANGS.find((l) => l !== lang);
  const url = (l) => esc(CANONICAL_ORIGIN + pathIn(l));
  const image = `${CANONICAL_ORIGIN}/icons/icon-512.png`;
  // "<" is the only character that can end a script element early.
  const ld = jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>` : "";
  const addresses =
    index && pathIn
      ? `<link rel="canonical" href="${url(lang)}">
${LANGS.map((l) => `<link rel="alternate" hreflang="${l}" href="${url(l)}">`).join("\n")}
<meta property="og:url" content="${url(lang)}">`
      : "";
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<title>${esc(title)} | ${BRAND}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="${esc(description)}">
<meta name="robots" content="${index ? "index, follow" : "noindex"}">
${addresses}
<meta property="og:site_name" content="${BRAND}">
<meta property="og:type" content="website">
<meta property="og:locale" content="${t.ogLocale}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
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
<header class="top"><div class="wrap"><a class="brand" href="/">${BRAND}</a><nav><a href="${todayPath(lang)}">${t.nav.days}</a><a href="/track-record">${t.nav.record}</a></nav></div></header>
<main class="wrap">
${body}
</main>
<footer class="foot"><div class="wrap">
<p><span class="age">18+</span>${t.age}</p>
<nav aria-label="${t.nav.footer}">${PUBLIC_LEAGUES.map((l) => `<a href="${leaguePath(l, lang)}">${esc(l.name[lang])}</a>`).join("")}<a href="/privacy">${t.nav.privacy}</a><a href="${pathIn ? esc(pathIn(other)) : todayPath(other)}" lang="${other}" hreflang="${other}">${t.nav.other}</a></nav>
</div></footer>
</body>
</html>`;
}

function comparisonSentence(t, m) {
  if (!m.market) return t.match.noMarket;
  const [widest] = Object.keys(m.ours)
    .map((k) => ({ k, gap: m.ours[k] - m.market[k] }))
    .sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
  if (Math.abs(widest.gap) < 3) return t.match.close;
  return t.match.widest(widest.k === "draw" ? null : m[widest.k], Math.round(Math.abs(widest.gap)), widest.gap > 0);
}

function probabilitySection(t, m) {
  const ours = wholePercents(m.ours);
  const market = m.market && wholePercents(m.market);
  const label = { home: m.home, draw: t.draw, away: m.away };
  const rows = Object.keys(ours)
    .map(
      (k) => `<tr><th scope="row"${k === m.favourite ? ' class="top-pick"' : ""}>${esc(label[k])}</th><td class="r num ours">${ours[k]}%</td><td class="r num muted">${market ? `${market[k]}%` : "–"}</td></tr>
<tr aria-hidden="true"><td colspan="3" class="bar"><div class="track"><div class="fill" style="width:${ours[k]}%"></div>${market ? `<div class="mark" style="left:${market[k]}%"></div>` : ""}</div></td></tr>`
    )
    .join("\n");
  return `<section><h2>${m.state === "upcoming" ? t.match.headingBefore : t.match.headingAfter}</h2>
<table class="odds"><thead><tr><th scope="col">${t.match.result}</th><th scope="col" class="r">${t.match.us}</th><th scope="col" class="r">${t.match.market}</th></tr></thead><tbody>
${rows}
</tbody></table>
<div class="key" aria-hidden="true"><span class="k1">${t.match.keyUs}</span>${market ? `<span class="k2">${t.match.keyMarket}</span>` : ""}</div>
<p>${esc(comparisonSentence(t, m))}</p>
<p class="small muted">${esc(t.match.saved(t.date.full(m.savedAt), Boolean(market)))}</p></section>`;
}

/** "Over 7.5" alone reads as goals, and "SOT" means nothing to a reader: name the market. */
function pickText(t, pick) {
  const half = pick.period === "first_half" ? t.pick.firstHalf : "";
  const line = /(Over|Under|Peste|Sub)\s+([\d.]+)/.exec(String(pick.pick));
  if (!line) return (t.pick.plain[pick.pick] || String(pick.pick)) + half;
  const side = line[1] === "Over" || line[1] === "Peste" ? t.pick.over : t.pick.under;
  return `${side} ${line[2].replace(".", t.decimal)} ${t.pick.family[pick.family] || t.pick.goals}${half}`;
}

function outcomeSection(t, m) {
  if (m.state !== "final") return "";
  const favourite = t.match.favourite(m.favourite === "draw" ? null : m[m.favourite], wholePercents(m.ours)[m.favourite]);
  const verdict =
    m.favouriteWon == null
      ? `<p>${t.match.afterNinety}</p>`
      : `<p>${esc(favourite)} <span class="${m.favouriteWon ? "win" : "loss"}">${m.favouriteWon ? t.match.happened : t.match.didNot}</span></p>`;
  const result = t.match.outcomes[m.pick?.outcome];
  const [was, at] = t.match.pick;
  const pick = result
    ? `<p>${was} <strong>${esc(pickText(t, m.pick))}</strong> ${at} <span class="num">${dec(t, m.pick.odd)}</span>. <span class="${TONE[m.pick.outcome]}">${result}.</span></p>`
    : "";
  return `<section><h2>${t.match.outcome}</h2>${verdict}${pick}<p class="small"><a href="/track-record">${t.match.allPicks}</a></p></section>`;
}

function formSection(t, m) {
  const sides = ["home", "away"].filter((k) => m.form[k]);
  if (!sides.length) return "";
  const line = (k) => {
    const letters = [...m.form[k]].map((c) => t.match.formLetters[c]);
    return `<dt>${esc(m[k])}</dt><dd class="num"><span role="img" aria-label="${letters.map((l) => l[1]).join(", ")}">${letters.map((l) => l[0]).join("")}</span></dd>`;
  };
  return `<section><h2>${t.match.form}</h2><dl class="form">${sides.map(line).join("")}</dl><p class="small muted" style="margin-top:12px">${t.match.formKey}</p></section>`;
}

export function renderMatch(m, lang) {
  const t = TEXT[lang];
  const pair = `${m.home} – ${m.away}`;
  const day = t.date.day(m.kickoffAt);
  const when = esc(t.match[m.state](t.date.full(m.kickoffAt)));
  const pathIn = (l) => matchPath(m, l);
  const [ctaHeading, ctaText, ctaButton] = t.match.cta;
  const cta = m.state === "upcoming" ? `<section><h2>${ctaHeading}</h2><p>${ctaText}</p><a class="btn" href="/workspace">${ctaButton}</a></section>` : "";
  return layout(t, {
    title: m.state === "final" ? t.match.titleAfter(pair, scoreText(m.score)) : t.match.titleBefore(pair, day),
    description: t.match.description(m.league.name[lang], day, m, wholePercents(m.ours)),
    pathIn,
    index: true,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "SportsEvent",
      name: pair,
      startDate: new Date(m.kickoffAt).toISOString(),
      url: CANONICAL_ORIGIN + pathIn(lang),
      homeTeam: { "@type": "SportsTeam", name: m.home },
      awayTeam: { "@type": "SportsTeam", name: m.away }
    },
    body: `<p class="crumb"><a href="${leaguePath(m.league, lang)}">${esc(m.league.name[lang])}</a> · <a href="${dayPath(dayOf(m.kickoffAt), lang)}">${esc(day)}</a></p>
<h1>${esc(m.home)}&nbsp;– ${esc(m.away)}</h1>
${m.state === "final" ? `<p class="score num">${scoreText(m.score)}</p>` : ""}<p class="muted">${when}</p>
${outcomeSection(t, m)}${probabilitySection(t, m)}${cta}${formSection(t, m)}`
  });
}

function matchList(t, matches, when) {
  const item = (m) => {
    const p = wholePercents(m.ours);
    const verdict =
      m.state !== "final" ? `<span class="muted">${t.percentHint}</span>`
        : m.favouriteWon == null ? ""
          : m.favouriteWon ? `<span class="win">${t.confirmed}</span>` : `<span class="loss">${t.notConfirmed}</span>`;
    return `<li><a href="${matchPath(m, t.lang)}"><span class="t">${esc(m.home)} – ${esc(m.away)}</span><span class="num r">${m.state === "final" ? scoreText(m.score) : `${p.home}/${p.draw}/${p.away}`}</span><span class="small muted">${esc(when(m.kickoffAt))}</span><span class="small r">${verdict}</span></a></li>`;
  };
  return `<ul class="list">${matches.map(item).join("")}</ul>`;
}

function recordSection(t, record, gaps) {
  if (!record.settled) return "";
  const fact = (dt, dd) => `<div><dt>${dt}</dt><dd class="num">${dd}</dd></div>`;
  const pct = (n) => `${dec(t, n, 1)}%`;
  return `<section><h2>${t.league.record}</h2><dl class="facts">
${fact(t.league.settled, record.settled)}${record.hitRate == null ? "" : fact(t.league.won, pct(record.hitRate))}${fact(t.league.needed, pct(record.breakEvenRate))}${fact(t.league.roi, `${signed(t, record.roi, 1)}%`)}</dl>
<p class="small muted">${t.league.window(RECORD_DAYS)}${record.roiCi95 == null ? "" : t.league.margin(dec(t, record.roiCi95, 1))}${gaps.map((g) => esc(t.league.gap(t.date.day(g.from), t.date.day(g.to)))).join("")}</p></section>`;
}

export function renderLeague({ league, upcoming, results, record, gaps }, lang) {
  const t = TEXT[lang];
  const name = league.name[lang];
  return layout(t, {
    title: t.league.title(name),
    description: t.league.description(name),
    pathIn: (l) => leaguePath(league, l),
    index: true,
    body: `<p class="crumb">${esc(league.country[lang])}</p>
<h1>${esc(name)}</h1>
<p class="muted">${t.league.intro}</p>
<section><h2>${t.league.upcoming}</h2>${upcoming.length ? `<p class="small muted">${t.day.intro}</p>${matchList(t, upcoming, t.date.short)}` : `<p class="muted">${t.league.none(UPCOMING_DAYS)}</p>`}</section>
${results.length ? `<section><h2>${t.league.results}</h2><p class="small muted">${t.league.legend}</p>${matchList(t, results, t.date.short)}</section>` : ""}${recordSection(t, record, gaps)}`
  });
}

export function renderDay({ day, total, leagues, previous, next }, lang) {
  const t = TEXT[lang];
  const date = t.date.calendar(`${day}T12:00:00Z`);
  const link = (to, text) => (to ? `<a href="${dayPath(to, lang)}">${text}</a>` : "<span></span>");
  return layout(t, {
    title: t.day.title(date),
    description: total ? t.day.description(date, total) : t.day.none,
    pathIn: (l) => dayPath(day, l),
    // An empty day is useful to someone paging through, not to a search engine.
    index: total > 0,
    body: `<h1 style="margin-top:24px">${esc(t.day.heading(date))}</h1>
<nav class="days">${link(previous, t.day.previous)}${link(next, t.day.next)}</nav>
${total ? `<p class="muted">${t.day.intro}${leagues.some((g) => g.matches.some((m) => m.favouriteWon != null)) ? ` ${t.league.legend}` : ""}</p>` : `<section><p>${t.day.none}</p></section>`}
${leagues
  .map(({ league, matches }) => `<section><h2><a href="${leaguePath(league, lang)}">${esc(league.name[lang])}</a></h2>${matchList(t, matches, t.date.time)}</section>`)
  .join("\n")}`
  });
}

/** @param {"notFound" | "unavailable"} kind */
export function renderNotice(kind, lang) {
  const t = TEXT[lang];
  const [heading, text] = t[kind];
  return layout(t, {
    title: heading,
    description: text,
    index: false,
    body: `<section style="margin-top:32px"><h1>${heading}</h1><p>${text}</p><a class="btn" href="${todayPath(lang)}">${t.nav.days}</a></section>`
  });
}

export function renderSitemap(leagues) {
  const url = (path, lastmod) =>
    `<url><loc>${esc(CANONICAL_ORIGIN + path)}</loc>${lastmod ? `<lastmod>${new Date(lastmod).toISOString()}</lastmod>` : ""}</url>`;
  const matches = leagues.flatMap((l) => l.matches);
  const days = [...new Set(matches.map((m) => dayOf(m.kickoffAt)))].sort().reverse();
  const entries = [url("/"), url("/track-record"), url("/privacy")];
  for (const lang of LANGS) {
    entries.push(
      ...leagues.map((l) => url(leaguePath(l.league, lang))),
      ...days.map((d) => url(dayPath(d, lang))),
      ...matches.map((m) => url(matchPath(m, lang), m.updatedAt))
    );
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("\n")}\n</urlset>\n`;
}
