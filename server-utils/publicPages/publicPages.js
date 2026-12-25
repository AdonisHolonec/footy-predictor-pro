/**
 * Public, server-rendered pages in Romanian and English (ROUTES in publicPageData.js),
 * plus /sitemap.xml.
 *
 * Reached through vercel.json rewrites into /api/backtest?view=public-page, next to
 * the public track record, because the Hobby plan's 12 functions are all in use.
 * Reads stored predictions only: no provider call, no write.
 */

import { logWarn } from "../observability/logger.js";
import { dayOf, loadDay, loadFeatured, loadLeague, loadLeagueMatches, loadMatch, parseDay } from "./publicPageData.js";
import { renderDay, renderLeague, renderMatch, renderNotice, renderSitemap } from "./publicPageHtml.js";
import { renderImage } from "./publicPageImage.js";
import { BRAND_IMAGE, LANGS, PUBLIC_LEAGUES, dayPath, fixtureIdFromSlug, leagueBySlug, matchPath } from "./publicPagePaths.js";

const CACHE = "public, max-age=0, s-maxage=600, stale-while-revalidate=600";
/** An image address changes with the prediction or the score, so its content can stay. */
const IMAGE_CACHE = "public, max-age=86400, s-maxage=86400";

function send(res, status, body, { type = "text/html", cache = CACHE } = {}) {
  res.setHeader("Content-Type", type.startsWith("image/") ? type : `${type}; charset=utf-8`);
  res.setHeader("Cache-Control", cache);
  // Only production may be indexed; previews hold unfinished work.
  if (process.env.VERCEL_ENV !== "production") res.setHeader("X-Robots-Tag", "noindex");
  return res.status(status).send(body);
}

const notFound = (res, lang) => send(res, 404, renderNotice("notFound", lang));

function redirect(res, status, path, cache) {
  res.setHeader("Location", path);
  return send(res, status, "", { cache });
}

export async function handlePublicPage(req, res, { supabase, now = Date.now() }) {
  if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "", { cache: "no-store" });
  const kind = String(req.query.kind || "");
  const slug = String(req.query.slug || "");
  const lang = LANGS.includes(req.query.lang) ? req.query.lang : LANGS[0];
  try {
    // Temporary, and cached briefly: "today" moves at midnight.
    if (kind === "today") return redirect(res, 302, dayPath(dayOf(now), lang), "public, max-age=0, s-maxage=60");
    const image = kind === "image" ? /^(.+)\.png$/.exec(slug)?.[1] : null;
    const sendImage = async (match) => send(res, 200, await renderImage(match, lang), { type: "image/png", cache: IMAGE_CACHE });
    if (image === BRAND_IMAGE) return await sendImage(null);
    if (!supabase) throw new Error("supabase_not_configured");
    if (kind === "sitemap") {
      const leagues = await Promise.all(
        PUBLIC_LEAGUES.map(async (league) => ({ league, matches: await loadLeagueMatches(supabase, league, now) }))
      );
      return send(res, 200, renderSitemap(leagues), { type: "application/xml" });
    }
    if (kind === "featured") {
      // The one JSON answer here: the front page is the app, not a server-rendered page.
      const m = await loadFeatured(supabase, now);
      const match = m && { id: m.id, home: m.home, away: m.away, kickoffAt: m.kickoffAt, league: m.league.name[lang], ours: m.ours, path: matchPath(m, lang), dayPath: dayPath(dayOf(m.kickoffAt), lang) };
      return send(res, 200, JSON.stringify({ match }), { type: "application/json" });
    }
    if (kind === "league") {
      const league = leagueBySlug(slug);
      return league ? send(res, 200, renderLeague(await loadLeague(supabase, league, now), lang)) : notFound(res, lang);
    }
    if (kind === "day") {
      const day = parseDay(slug, now);
      return day ? send(res, 200, renderDay(await loadDay(supabase, day, now), lang)) : notFound(res, lang);
    }
    const id = kind === "match" ? fixtureIdFromSlug(slug) : fixtureIdFromSlug(image);
    const match = id && (await loadMatch(supabase, id, now));
    if (!match) return notFound(res, lang);
    if (image) return await sendImage(match);
    const path = matchPath(match, lang);
    // One address per match, whatever words the incoming link used.
    if (!path.endsWith(`/${slug}`)) return redirect(res, 301, path);
    return send(res, 200, renderMatch(match, lang));
  } catch (err) {
    logWarn("public_page.failed", { kind, error: err?.message || String(err) });
    // 503, not 404: a crawler must come back, not drop the page.
    res.setHeader("Retry-After", "300");
    return send(res, 503, renderNotice("unavailable", lang), { cache: "no-store" });
  }
}
