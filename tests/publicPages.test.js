import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { dayOf, parseDay, shapeMatch } from "../server-utils/publicPages/publicPageData.js";
import { IMAGE_SIZE, TOKENS, wholePercents } from "../server-utils/publicPages/publicPageFormat.js";
import { TEAM_KITS } from "../server-utils/teamKits.js";
import { renderMatch } from "../server-utils/publicPages/publicPageHtml.js";
import { IMAGE_FONTS } from "../server-utils/publicPages/publicPageImage.js";
import { MOTION_CSS, VISUALS_CSS } from "../server-utils/publicPages/publicPageVisuals.js";
import {
  CANONICAL_ORIGIN, LANGS, PUBLIC_LEAGUES, ROUTES, fixtureIdFromSlug, leaguePath, matchImagePath, matchPath, slugify
} from "../server-utils/publicPages/publicPagePaths.js";
import { TEXT } from "../server-utils/publicPages/publicPageText.js";
import { handlePublicPage } from "../server-utils/publicPages/publicPages.js";

const NOW = Date.parse("2027-01-20T12:00:00Z");
const row = (over = {}) => ({
  fixture_id: 900, league_id: 283, league_name: "Liga I", home_team: "Universitatea Craiova", away_team: "Oţelul",
  kickoff_at: "2027-01-20T18:00:00Z", saved_at: "2027-01-19T08:00:00Z", updated_at: "2027-01-19T08:00:00Z",
  match_status: "NS", score_home: null, score_away: null, prob_1: 55.4, prob_x: 25.3, prob_2: 19.3,
  odds_home: 1.75, odds_draw: 3.6, odds_away: 4.8, formHome: "LLWDLWDWWW", formAway: "WDDLDWDLLL",
  validation: "pending", recommended_pick: "SECRETPICK 7.77", recommended_family: "Corners", recommended_odd: 1.83,
  recommended_confidence: 71.9, recommended_market_valid: true, ...over
});
const played = (over = {}) => row({
  kickoff_at: "2027-01-18T18:00:00Z", saved_at: "2027-01-18T08:00:00Z", match_status: "FT", score_home: 2, score_away: 1,
  validation: "win", recommended_pick: "Over 7.5", ...over
});

/** Applies the filters and returns only the selected columns, like PostgREST. */
function fakeDb(rows, { error = null, log = [] } = {}) {
  return {
    log,
    from() {
      const filters = [];
      let cols = [];
      let take = Infinity;
      const q = {
        select(s) { log.push(s); cols = s.split(",").map((c) => c.trim().split(":")[0]); return q; },
        eq(c, v) { filters.push((r) => r[c] === v); return q; },
        neq(c, v) { filters.push((r) => r[c] !== v); return q; },
        in(c, list) { filters.push((r) => list.includes(r[c])); return q; },
        gte(c, v) { filters.push((r) => Date.parse(r[c]) >= Date.parse(v)); return q; },
        lt(c, v) { filters.push((r) => Date.parse(r[c]) < Date.parse(v)); return q; },
        order() { return q; },
        limit(n) { take = n; return q; },
        then(ok, bad) {
          const data = rows.filter((r) => filters.every((f) => f(r))).slice(0, take)
            .map((r) => Object.fromEntries(cols.map((c) => [c, r[c]])));
          return Promise.resolve(error ? { data: null, error } : { data, error: null }).then(ok, bad);
        }
      };
      return q;
    }
  };
}
async function get(query, rows, options) {
  const res = {
    headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, send(b) { this.body = b; return this; }
  };
  const db = fakeDb(rows, options);
  await handlePublicPage({ method: "GET", query }, res, { supabase: db, now: NOW });
  return { ...res, log: db.log };
}
const match = (rows, slug = "universitatea-craiova-otelul-900", o, lang) => get({ kind: "match", slug, lang }, rows, o);

test("slugs drop diacritics, and only the trailing number identifies the match", () => {
  assert.equal(slugify("Oţelul Galaţi / Știința"), "otelul-galati-stiinta");
  assert.equal(matchPath({ home: "Universitatea Craiova", away: "Oţelul", id: 900 }, "ro"), "/meci/universitatea-craiova-otelul-900");
  assert.equal(fixtureIdFromSlug("u-21-b-900"), 900);
  for (const bad of ["", "abc", "a-1b", "a-0", "x".repeat(50), "1;drop"]) assert.equal(fixtureIdFromSlug(bad), null);
});

test("an open pick never leaves the server, and is not even read", async () => {
  const page = await match([row()]);
  assert.equal(page.code, 200);
  for (const secret of ["SECRETPICK", "7.77", "7,77", "1,83", "71.9", "Corners", "cornere"]) assert.ok(!page.body.includes(secret), secret);
  assert.ok(page.log.every((s) => !s.includes("recommended_")));
  assert.match(page.body, /Vezi pickul în cont/);
  assert.match(page.body, /probabilități 1X2, 20 ianuarie 2027/);
});

test("a match in play shows neither a pick nor a result", async () => {
  const page = await match([row({ kickoff_at: "2027-01-20T11:00:00Z", match_status: "2H", score_home: 1, score_away: 0 })]);
  assert.match(page.body, /A început/);
  assert.ok(!page.body.includes("SECRETPICK") && !page.body.includes("1–0"));
});

test("a settled match shows the score, the verdict and the pick, right or wrong", async () => {
  const won = await match([played()]);
  assert.match(won.body, /2–1/);
  assert.match(won.body, /S-a confirmat\./);
  assert.match(won.body, /Peste 7,5 cornere<\/strong> la cota <span class="num">1,83/);
  const lost = await match([played({ score_home: 0, validation: "loss" })]);
  assert.match(lost.body, /Nu s-a confirmat\./);
  assert.match(lost.body, /Pierdut\./);
  const excluded = await match([played({ recommended_market_valid: false })]);
  assert.ok(!excluded.body.includes("Pickul recomandat a fost"));
});

test("a match decided after 90 minutes is not graded on 1X2", () => {
  assert.equal(shapeMatch(played({ match_status: "PEN" }), NOW).favouriteWon, null);
});

test("never publishes: other leagues, rows saved after kickoff, abandoned fixtures, unknown ids", async () => {
  for (const r of [
    row({ league_id: 40 }), row({ saved_at: "2027-01-20T18:05:00Z" }), row({ prob_x: null }),
    row({ kickoff_at: "2027-01-10T18:00:00Z", saved_at: "2027-01-09T08:00:00Z" })
  ]) assert.equal((await match([r])).code, 404);
  const missing = await match([], "x-y-901");
  assert.equal(missing.code, 404);
  assert.match(missing.body, /content="noindex"/);
  assert.ok(!missing.body.includes('rel="canonical"'));
});

test("one address per match: other wordings redirect to it", async () => {
  const page = await match([row()], "orice-900");
  assert.equal(page.code, 301);
  assert.equal(page.headers.Location, "/meci/universitatea-craiova-otelul-900");
});

test("database text cannot break out of the HTML or the JSON-LD", async () => {
  const evil = '</script><img src=x onerror=alert(1)>"';
  const r = row({ home_team: evil });
  const page = await match([r], matchPath({ home: evil, away: r.away_team, id: 900 }, "ro").slice("/meci/".length));
  assert.equal(page.code, 200);
  assert.ok(!page.body.includes("<img src=x"));
  assert.equal(page.body.match(/<\/script>/g).length, 1);
});

test("a database failure is a temporary 503, never cached and never a 404", async () => {
  const page = await match([row()], undefined, { error: { message: "timeout" } });
  assert.equal(page.code, 503);
  assert.equal(page.headers["Cache-Control"], "no-store");
  assert.ok(page.headers["Retry-After"]);
  assert.ok(!page.body.includes("timeout"));
});

test("league page lists upcoming and played matches; unknown leagues are 404", async () => {
  const rows = [row(), played({ fixture_id: 899 }), played({ fixture_id: 898, validation: "loss", score_home: 0 })];
  const page = await get({ kind: "league", slug: "superliga" }, rows);
  assert.equal(page.code, 200);
  assert.match(page.body, /aria-label="Universitatea Craiova – Oţelul, 20 ian[^"]*Universitatea Craiova 56%, Egal 25%, Oţelul 19%"/);
  assert.match(page.body, /, neconfirmat"/);
  assert.match(page.body, /Pickuri încheiate<\/dt><dd class="num">2</);
  assert.ok(!page.body.includes("SECRETPICK"));
  assert.equal((await get({ kind: "league", slug: "__proto__" }, rows)).code, 404);
  const empty = await get({ kind: "league", slug: "superliga" }, []);
  assert.match(empty.body, /Nu avem încă estimări/);
});

test("sitemap lists canonical addresses only", async () => {
  const page = await get({ kind: "sitemap" }, [row(), row({ fixture_id: 5, league_id: 40 })]);
  assert.match(page.headers["Content-Type"], /application\/xml/);
  assert.ok(page.body.includes(`<loc>${CANONICAL_ORIGIN}/meci/universitatea-craiova-otelul-900</loc>`));
  assert.ok(page.body.includes(`<loc>${CANONICAL_ORIGIN}/en/match/universitatea-craiova-otelul-900</loc>`));
  assert.ok(page.body.includes(`<loc>${CANONICAL_ORIGIN}/meciuri/2027-01-20</loc>`));
  for (const l of PUBLIC_LEAGUES) assert.ok(page.body.includes(`/en/league/${l.slug}</loc>`));
  assert.ok(!page.body.includes("-5</loc>"));
});

test("only production is indexable", async () => {
  const before = process.env.VERCEL_ENV;
  process.env.VERCEL_ENV = "preview";
  assert.equal((await match([row()])).headers["X-Robots-Tag"], "noindex");
  process.env.VERCEL_ENV = "production";
  assert.equal((await match([row()])).headers["X-Robots-Tag"], undefined);
  if (before === undefined) delete process.env.VERCEL_ENV;
  else process.env.VERCEL_ENV = before;
});

test("whole percentages add up to 100", () => {
  for (const p of [[33.4, 33.3, 33.3], [55.4, 25.3, 19.3], [76.005, 16.746, 7.249]]) {
    const w = wholePercents({ a: p[0], b: p[1], c: p[2] });
    assert.equal(w.a + w.b + w.c, 100);
  }
});

test("copies that must agree: design tokens, robots.txt, rewrite order", () => {
  const root = /:root\s*\{([\s\S]*?)\n\}/.exec(fs.readFileSync("src/design-system/tokens.css", "utf8"))[1];
  for (const [name, value] of Object.entries(TOKENS)) assert.ok(root.includes(`${name}: ${value};`), name);
  assert.ok(fs.readFileSync("public/robots.txt", "utf8").includes(`Sitemap: ${CANONICAL_ORIGIN}/sitemap.xml`));
  const sources = JSON.parse(fs.readFileSync("vercel.json", "utf8")).rewrites.map((r) => r.source);
  const served = LANGS.flatMap((l) => [...Object.values(ROUTES[l]).map((p) => `${p}:slug`), ROUTES[l].day.slice(0, -1)]);
  for (const s of [...served, "/og/:lang/:slug", "/sitemap.xml"]) assert.ok(sources.indexOf(s) >= 0 && sources.indexOf(s) < sources.length - 1);
});

test("each language has its own address, and both versions point at each other", async () => {
  const slug = "universitatea-craiova-otelul-900";
  for (const lang of LANGS) {
    const page = await match([row()], slug, undefined, lang);
    assert.equal(page.code, 200);
    assert.ok(page.body.includes(`<html lang="${lang}">`));
    assert.ok(page.body.includes(`<link rel="canonical" href="${CANONICAL_ORIGIN}${ROUTES[lang].match}${slug}">`));
    for (const l of LANGS) assert.ok(page.body.includes(`hreflang="${l}" href="${CANONICAL_ORIGIN}${ROUTES[l].match}${slug}">`));
  }
  assert.equal((await match([row()], "any-900", undefined, "en")).headers.Location, `/en/match/${slug}`);
});

test("English pages carry no Romanian copy, state UTC, and keep an open pick private", async () => {
  const pages = [
    await match([row()], undefined, undefined, "en"),
    await match([played()], undefined, undefined, "en"),
    await get({ kind: "league", slug: "superliga", lang: "en" }, [row(), played({ fixture_id: 899 })]),
    await get({ kind: "day", slug: "2027-01-20", lang: "en" }, [row()]),
    await get({ kind: "day", slug: "2027-01-22", lang: "en" }, [row()]),
    await get({ kind: "match", slug: "x-1", lang: "en" }, [])
  ];
  for (const { body } of pages) {
    assert.ok(!/[ăâîșț]/i.test(body.replace(/Română/g, "")), body.match(/.{0,40}[ăâîșț].{0,20}/i)?.[0]);
    assert.ok(!body.includes("SECRETPICK") && !/undefined|NaN/.test(body));
  }
  assert.match(pages[0].body, /18:00 UTC/);
  assert.match(pages[1].body, /Over 7\.5 corners<\/strong> at odds of <span class="num">1\.83/);
});

test("both languages define the same texts", () => {
  const shape = (v) => (v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, shape(v[k])])) : typeof v);
  assert.deepEqual(shape(TEXT.en), shape(TEXT.ro));
});

test("a day page lists that Romanian calendar day only, across leagues", async () => {
  const rows = [
    row({ kickoff_at: "2027-01-19T22:30:00Z", saved_at: "2027-01-19T08:00:00Z", home_team: "Dupa Miezul Noptii" }),
    row({ fixture_id: 901, league_id: 39, home_team: "Leeds" }),
    row({ fixture_id: 902, kickoff_at: "2027-01-20T22:30:00Z", home_team: "Maine" }),
    row({ fixture_id: 903, league_id: 40, home_team: "Alta Liga" })
  ];
  const page = await get({ kind: "day", slug: "2027-01-20" }, rows);
  assert.equal(page.code, 200);
  assert.match(page.body, /Dupa Miezul Noptii/);
  assert.match(page.body, /Leeds/);
  assert.ok(!page.body.includes("Maine") && !page.body.includes("Alta Liga"));
  assert.ok(page.log.every((s) => !s.includes("recommended_")));
  assert.match(page.body, /href="\/meciuri\/2027-01-19"/);
  assert.match(page.body, /content="index, follow"/);
});

test("days: empty ones are not indexed, impossible ones do not exist, today is a short-lived redirect", async () => {
  const empty = await get({ kind: "day", slug: "2027-01-21" }, []);
  assert.equal(empty.code, 200);
  assert.match(empty.body, /content="noindex"/);
  for (const slug of ["2027-02-30", "2027-1-2", "2020-01-01", "2030-01-01", "azi", ""]) assert.equal((await get({ kind: "day", slug }, [])).code, 404, slug);
  assert.equal(parseDay("2027-01-20", NOW), "2027-01-20");
  assert.equal(dayOf("2027-01-20T22:30:00Z"), "2027-01-21");
  const today = await get({ kind: "today", lang: "en" }, []);
  assert.equal(today.code, 302);
  assert.equal(today.headers.Location, "/en/matches/2027-01-20");
  assert.match(today.headers["Cache-Control"], /s-maxage=60$/);
});

const pngSize = (b) => ({ width: b.readUInt32BE(16), height: b.readUInt32BE(20) });
const image = (slug, rows = [], options, lang) => get({ kind: "image", slug, lang }, rows, options);

test("the page's preview image exists, is a PNG of the declared size, and never reads an open pick", async () => {
  for (const r of [row(), played(), row({ home_team: "A".repeat(200), odds_home: null })]) {
    for (const lang of LANGS) {
      const page = await image("900.png", [r], undefined, lang);
      assert.equal(page.code, 200);
      assert.equal(page.headers["Content-Type"], "image/png");
      assert.equal(page.body.subarray(1, 4).toString(), "PNG");
      assert.deepEqual(pngSize(page.body), IMAGE_SIZE);
      if (r.validation === "pending") assert.ok(page.log.every((s) => !s.includes("recommended_")));
    }
  }
});

test("the image's address changes when the match is settled, so chat apps fetch the new one", async () => {
  const address = (body) => /og:image" content="([^"]+)"/.exec(body)[1];
  const before = address((await match([row()])).body);
  const after = address((await match([row({ match_status: "FT", score_home: 1, score_away: 0, updated_at: "2027-01-20T20:00:00Z" })])).body);
  assert.match(before, /\/og\/ro\/900\.png\?v=\w+$/);
  assert.notEqual(before, after);
  assert.equal(before, CANONICAL_ORIGIN + matchImagePath({ id: 900, updatedAt: row().updated_at }, "ro"));
});

test("the general image needs no database; other images follow the page's rules", async () => {
  const down = { error: { message: "timeout" } };
  assert.equal((await image("footy-predictor.png", [], down)).code, 200);
  assert.equal((await image("900.png", [row()], down)).code, 503);
  assert.equal((await image("900.png", [row({ saved_at: "2027-01-20T18:05:00Z" })])).code, 404);
  for (const bad of ["900", "900.svg", ".png", "../x.png"]) assert.equal((await image(bad, [row()])).code, 404, bad);
  const league = await get({ kind: "league", slug: "superliga" }, []);
  assert.ok(league.body.includes(`${CANONICAL_ORIGIN}/og/ro/footy-predictor.png`));
  assert.ok(fs.readFileSync("index.html", "utf8").includes(`${CANONICAL_ORIGIN}/og/ro/footy-predictor.png`));
  assert.equal(leaguePath(PUBLIC_LEAGUES[0], "ro"), "/liga/superliga");
});

test("the fonts drawn into images are shipped with the function", () => {
  const { includeFiles } = JSON.parse(fs.readFileSync("vercel.json", "utf8")).functions["api/backtest.js"];
  const fonts = fs.readdirSync(includeFiles.replace("/**", ""));
  assert.deepEqual(fonts.filter((f) => f.endsWith(".ttf")).sort(), [...IMAGE_FONTS].sort());
});

test("the front page gets one real upcoming match: the next day's clearest favourite, without its pick", async () => {
  const later = row({ fixture_id: 903, kickoff_at: "2027-01-22T18:00:00Z", prob_1: 90, prob_x: 6, prob_2: 4 });
  const rows = [played({ fixture_id: 899 }), row({ fixture_id: 901, prob_1: 40, prob_x: 30, prob_2: 30 }), row(), later, row({ fixture_id: 904, league_id: 40, prob_1: 95 })];
  const page = await get({ kind: "featured", lang: "ro" }, rows);
  assert.equal(page.code, 200);
  assert.match(page.headers["Content-Type"], /application\/json/);
  const { match: m } = JSON.parse(page.body);
  assert.deepEqual([m.id, m.home, m.path, m.dayPath], [900, "Universitatea Craiova", "/meci/universitatea-craiova-otelul-900", "/meciuri/2027-01-20"]);
  assert.deepEqual(m.ours, { home: 55.4, draw: 25.3, away: 19.3 });
  assert.ok(!page.body.includes("SECRETPICK"));
  assert.ok(page.log.every((s) => !s.includes("recommended_")));
  assert.deepEqual(JSON.parse((await get({ kind: "featured" }, [played()])).body), { match: null });
  assert.equal((await get({ kind: "featured" }, [], { error: { message: "down" } })).code, 503);
});

test("the match visuals are the app's own: same motion rules, a shirt per team, chances stated in words", async () => {
  const motion = fs.readFileSync("src/design-system/match-motion.css", "utf8");
  for (const rule of MOTION_CSS.split("\n\n")) assert.ok(motion.includes(rule), rule.slice(0, 40));
  const { body } = await get({ kind: "match", slug: "universitatea-craiova-otelul-900" }, [row()]);
  assert.match(body, /class="pitch" role="img" aria-label="Universitatea Craiova 56%, Egal 25%, Oţelul 19%"/);
  assert.equal(body.match(/<svg class="shirt/g).length, 2);
  assert.match(body, /prefers-reduced-motion:reduce/);

  const day = (await get({ kind: "day", slug: "2027-01-20" }, [row(), row({ fixture_id: 901 })])).body;
  const ids = [...day.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(ids.length, 4);
  assert.equal(new Set(ids).size, 4);
});

test("every letter of every club we draw is in the image fonts: a missing one would be a blank", async () => {
  const { Resvg } = await import("@resvg/resvg-js");
  const fontFiles = IMAGE_FONTS.map((f) => `server-utils/publicPages/fonts/${f}`);
  const letters = new Set([...Object.keys(TEAM_KITS).join(""), ..."ăâîșțşţĂÂÎȘȚŞŢ–·%…"].filter((c) => c.trim()));
  for (const family of ["Footy Text", "Footy Bold", "Footy Condensed"]) {
    const drawn = (c) =>
      new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="99" height="99"><text y="60" font-size="50" font-family="${family}">${c}</text></svg>`, {
        font: { loadSystemFonts: false, fontFiles }
      }).getBBox();
    assert.deepEqual([...letters].filter((c) => !drawn(c === "&" ? "&amp;" : c)), [], family);
  }
});

test("the sentence about the market agrees with the rounded numbers in the table", async () => {
  // Hull City – Liverpool, 26 December 2026: 18.7 beside about 16.2 is shown as 19 and 16, so the gap is 3.
  const body = renderMatch(
    {
      ...shapeMatch(row(), Date.parse("2027-01-19T12:00:00Z")),
      ours: { home: 18.7, draw: 21.3, away: 60 },
      market: { home: 16.2, draw: 21.2, away: 62.6 }
    },
    "ro"
  );
  assert.match(body, /Cea mai mare diferență: dăm [^<]* 3 puncte/);
  assert.ok(!body.includes("sub 3 puncte"));
});

test("a shirt states its width: Safari draws an unsized one as wide as the page", () => {
  const rule = VISUALS_CSS.match(/^\.shirt\{([^}]*)\}/m)[1];
  assert.match(rule, /(^|;)width:100%/);
});

test("team names wrap inside the line instead of being cut at its edge", () => {
  assert.doesNotMatch(VISUALS_CSS.match(/^\.teams\{([^}]*)\}/m)[1], /overflow:hidden/);
  assert.match(VISUALS_CSS, /\.teams span\{min-width:0;overflow-wrap:break-word\}/);
});
