/**
 * Addresses of the public pages: which leagues have them and how a URL is built.
 *
 * No imports, on purpose: the app's share button uses this file in the browser,
 * so a link shared there is always one the server answers.
 */

/** The one address search engines should know. public/robots.txt repeats it (tested). */
export const CANONICAL_ORIGIN = "https://footy-predictor-pro.vercel.app";

/** Leagues with public pages. Adding one here is the whole rollout for it. */
export const PUBLIC_LEAGUES = [
  { id: 283, slug: "superliga", name: { ro: "SuperLiga", en: "Romanian SuperLiga" }, country: { ro: "România", en: "Romania" } },
  { id: 39, slug: "premier-league", name: { ro: "Premier League", en: "Premier League" }, country: { ro: "Anglia", en: "England" } },
  { id: 140, slug: "la-liga", name: { ro: "La Liga", en: "La Liga" }, country: { ro: "Spania", en: "Spain" } },
  { id: 135, slug: "serie-a", name: { ro: "Serie A", en: "Serie A" }, country: { ro: "Italia", en: "Italy" } },
  { id: 78, slug: "bundesliga", name: { ro: "Bundesliga", en: "Bundesliga" }, country: { ro: "Germania", en: "Germany" } }
];

/** vercel.json carries the same prefixes; a test keeps them in step. */
export const ROUTES = {
  ro: { match: "/meci/", league: "/liga/", day: "/meciuri/" },
  en: { match: "/en/match/", league: "/en/league/", day: "/en/matches/" }
};
export const LANGS = Object.keys(ROUTES);

export const leagueById = (id) => PUBLIC_LEAGUES.find((l) => l.id === Number(id)) || null;
export const leagueBySlug = (slug) => PUBLIC_LEAGUES.find((l) => l.slug === slug) || null;

export function slugify(text) {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export const matchPath = (m, lang) =>
  ROUTES[lang].match + [slugify(m.home), slugify(m.away), m.id].filter(Boolean).join("-");
export const leaguePath = (league, lang) => ROUTES[lang].league + league.slug;
export const dayPath = (day, lang) => ROUTES[lang].day + day;

/** The trailing number is the identity; the words before it are decoration. */
export function fixtureIdFromSlug(slug) {
  const id = Number(/(?:^|-)(\d{1,12})$/.exec(String(slug || ""))?.[1]);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/**
 * The preview image. Chat apps keep an image by its address, so the version makes
 * a finished match show its result instead of the picture from before kickoff.
 */
export const matchImagePath = (m, lang) => `/og/${lang}/${m.id}.png?v=${Date.parse(m.updatedAt).toString(36)}`;
export const brandImagePath = (lang) => `/og/${lang}/${BRAND_IMAGE}.png`;
export const BRAND_IMAGE = "footy-predictor";
