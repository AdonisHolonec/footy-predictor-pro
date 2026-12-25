import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { fixtureIdFromSlug, matchPath, shapeMatch, slugify } from "../server-utils/publicPages/publicPageData.js";
import { CANONICAL_ORIGIN, TOKENS, wholePercents } from "../server-utils/publicPages/publicPageHtml.js";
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
const match = (rows, slug = "universitatea-craiova-otelul-900", o) => get({ kind: "match", slug }, rows, o);

test("slugs drop diacritics, and only the trailing number identifies the match", () => {
  assert.equal(slugify("Oţelul Galaţi / Știința"), "otelul-galati-stiinta");
  assert.equal(matchPath({ home: "Universitatea Craiova", away: "Oţelul", id: 900 }), "/meci/universitatea-craiova-otelul-900");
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
  assert.match(won.body, /peste 7,5 cornere<\/strong> la cota <span class="num">1,83/);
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
    row({ league_id: 39 }), row({ saved_at: "2027-01-20T18:05:00Z" }), row({ prob_x: null }),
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
  const page = await match([r], matchPath({ home: evil, away: r.away_team, id: 900 }).slice("/meci/".length));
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
  assert.match(page.body, /56\/25\/19/);
  assert.match(page.body, /Pickuri încheiate<\/dt><dd class="num">2</);
  assert.ok(!page.body.includes("SECRETPICK"));
  assert.equal((await get({ kind: "league", slug: "__proto__" }, rows)).code, 404);
  const empty = await get({ kind: "league", slug: "superliga" }, []);
  assert.match(empty.body, /Nu avem încă estimări/);
});

test("sitemap lists canonical addresses only", async () => {
  const page = await get({ kind: "sitemap" }, [row(), row({ fixture_id: 5, league_id: 39 })]);
  assert.match(page.headers["Content-Type"], /application\/xml/);
  assert.ok(page.body.includes(`<loc>${CANONICAL_ORIGIN}/meci/universitatea-craiova-otelul-900</loc>`));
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
  for (const s of ["/meci/:slug", "/liga/:slug", "/sitemap.xml"]) assert.ok(sources.indexOf(s) >= 0 && sources.indexOf(s) < sources.length - 1);
});
