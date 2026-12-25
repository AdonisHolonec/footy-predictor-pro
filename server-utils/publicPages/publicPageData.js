/**
 * Reads and shapes the public match, league and day pages.
 *
 * What may be public: 1X2 probabilities before the match; the recommended pick
 * only once it is settled. The pick columns are read for settled rows alone, so
 * an open pick is never in memory here, let alone in the HTML.
 */

import { shinImpliedProbs } from "../advancedMath.js";
import {
  GAP_DISCLOSURE_DAYS,
  PUBLIC_LEDGER_SELECT,
  buildPickLedger,
  buildRecommendedRecord
} from "../publicRecommendedRecord.js";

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

export const UPCOMING_DAYS = 14;
export const RECORD_DAYS = 180;
const RESULTS_SHOWN = 30;
const ROW_CAP = 1000;
const DAY_MS = 86_400_000;
/** A match still unsettled this long after kickoff was postponed or lost; its page would only mislead. */
const UNSETTLED_MAX_MS = 2 * DAY_MS;
const FINAL = new Set(["FT", "AET", "PEN"]);

/** Never select a recommended_* column here: these rows may still be open. */
const MATCH_SELECT =
  "fixture_id, league_id, home_team, away_team, kickoff_at, saved_at, updated_at, match_status, " +
  "score_home, score_away, prob_1, prob_x, prob_2, odds_home, odds_draw, odds_away";
const FORM_SELECT =
  "formHome:raw_payload->explanation->>formHome, formAway:raw_payload->explanation->>formAway";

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

/** A row saved at or after kickoff is not a prediction, so it is never published as one. */
const isRealPrediction = (row) =>
  Date.parse(row.saved_at) < Date.parse(row.kickoff_at) &&
  [row.prob_1, row.prob_x, row.prob_2].every((p) => p != null && Number.isFinite(Number(p)));

export function shapeMatch(row, now) {
  if (!row || !leagueById(row.league_id) || !isRealPrediction(row)) return null;
  const ours = { home: Number(row.prob_1), draw: Number(row.prob_x), away: Number(row.prob_2) };
  const fair = shinImpliedProbs(row.odds_home, row.odds_draw, row.odds_away);
  const market = fair ? { home: fair.p1 * 100, draw: fair.pX * 100, away: fair.p2 * 100 } : null;
  const final = FINAL.has(row.match_status) && row.score_home != null && row.score_away != null;
  if (!final && Date.parse(row.kickoff_at) < now - UNSETTLED_MAX_MS) return null;
  const favourite = Object.keys(ours).reduce((best, k) => (ours[k] > ours[best] ? k : best), "home");
  // Extra time and penalties do not decide a 1X2 opinion, and the 90-minute score is not stored.
  const result = row.match_status !== "FT" || !final ? null
    : row.score_home > row.score_away ? "home" : row.score_home < row.score_away ? "away" : "draw";
  return {
    id: Number(row.fixture_id),
    league: leagueById(row.league_id),
    home: row.home_team,
    away: row.away_team,
    kickoffAt: row.kickoff_at,
    savedAt: row.saved_at,
    updatedAt: row.updated_at || row.saved_at,
    state: final ? "final" : Date.parse(row.kickoff_at) > now ? "upcoming" : "started",
    score: final ? { home: row.score_home, away: row.score_away } : null,
    ours,
    market,
    favourite,
    favouriteWon: result ? result === favourite : null,
    form: { home: lastFive(row.formHome), away: lastFive(row.formAway) }
  };
}

/** The provider lists results oldest first, so the latest five are the last five. */
function lastFive(form) {
  const letters = String(form || "").toUpperCase().replace(/[^WDL]/g, "");
  return letters.length >= 5 ? letters.slice(-5) : null;
}

function rowsOrThrow({ data, error }) {
  if (error) throw new Error(error.message);
  return data || [];
}

export async function loadMatch(supabase, fixtureId, now) {
  const [row] = rowsOrThrow(
    await supabase.from("predictions_history").select(`${MATCH_SELECT}, ${FORM_SELECT}`).eq("fixture_id", fixtureId).limit(1)
  );
  const match = shapeMatch(row, now);
  if (!match || match.state !== "final") return match && { ...match, pick: null };

  const settled = rowsOrThrow(
    await supabase
      .from("predictions_history")
      .select(PUBLIC_LEDGER_SELECT)
      .eq("fixture_id", fixtureId)
      .neq("validation", "pending")
      .limit(1)
  );
  // The ledger decides which settled picks are publishable; excluded ones are not shown as results.
  const pick = buildPickLedger(settled).items.find((p) => !p.excluded) || null;
  return { ...match, pick };
}

const leagueRows = (supabase, league, select, fromMs, toMs, ascending) =>
  supabase
    .from("predictions_history")
    .select(select)
    .eq("league_id", league.id)
    .gte("kickoff_at", new Date(fromMs).toISOString())
    .lt("kickoff_at", new Date(toMs).toISOString())
    .order("kickoff_at", { ascending })
    .order("fixture_id", { ascending: true })
    .limit(ROW_CAP);

/** Every publishable match of a league in the window, newest first. */
export async function loadLeagueMatches(supabase, league, now) {
  const rows = rowsOrThrow(
    await leagueRows(supabase, league, MATCH_SELECT, now - RECORD_DAYS * DAY_MS, now + UPCOMING_DAYS * DAY_MS, false)
  );
  return rows.map((r) => shapeMatch(r, now)).filter(Boolean);
}

export async function loadLeague(supabase, league, now) {
  const [matches, pickRows] = await Promise.all([
    loadLeagueMatches(supabase, league, now),
    leagueRows(supabase, league, PUBLIC_LEDGER_SELECT, now - RECORD_DAYS * DAY_MS, now, true).then(rowsOrThrow)
  ]);
  const record = buildRecommendedRecord(
    pickRows.filter((r) => Date.parse(r.saved_at) < Date.parse(r.kickoff_at)),
    { days: RECORD_DAYS, now }
  );
  return {
    league,
    upcoming: matches.filter((m) => m.state === "upcoming").reverse(),
    results: matches.filter((m) => m.state === "final").slice(0, RESULTS_SHOWN),
    record,
    // Ordinary breaks between rounds are not an outage worth a line on this page.
    gaps: record.gaps.filter((g) => g.days >= GAP_DISCLOSURE_DAYS * 3)
  };
}

/**
 * A page's day is the calendar day in Romania, in both languages, so that the
 * Romanian and English versions of an address always list the same matches.
 */
const DAY_KEY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Bucharest", year: "numeric", month: "2-digit", day: "2-digit" });
export const dayOf = (time) => DAY_KEY.format(new Date(time));
export const shiftDay = (day, by) => new Date(Date.parse(`${day}T12:00:00Z`) + by * DAY_MS).toISOString().slice(0, 10);

/** Only real dates inside the window that has data; anything else has no page. */
export function parseDay(text, now) {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(`${text}T12:00:00Z`)) ? text : null;
  if (!day || shiftDay(day, 0) !== day) return null;
  const today = dayOf(now);
  return day >= shiftDay(today, -RECORD_DAYS) && day <= shiftDay(today, UPCOMING_DAYS) ? day : null;
}

export async function loadDay(supabase, day, now) {
  const noon = Date.parse(`${day}T12:00:00Z`);
  // A day wider than any time zone needs; dayOf() then keeps the exact ones.
  const rows = rowsOrThrow(
    await supabase
      .from("predictions_history")
      .select(MATCH_SELECT)
      .in("league_id", PUBLIC_LEAGUES.map((l) => l.id))
      .gte("kickoff_at", new Date(noon - DAY_MS).toISOString())
      .lt("kickoff_at", new Date(noon + DAY_MS).toISOString())
      .order("kickoff_at", { ascending: true })
      .order("fixture_id", { ascending: true })
      .limit(ROW_CAP)
  );
  const matches = rows.map((r) => shapeMatch(r, now)).filter((m) => m && dayOf(m.kickoffAt) === day);
  return {
    day,
    total: matches.length,
    leagues: PUBLIC_LEAGUES.map((league) => ({ league, matches: matches.filter((m) => m.league === league) })).filter((g) => g.matches.length),
    previous: parseDay(shiftDay(day, -1), now),
    next: parseDay(shiftDay(day, 1), now)
  };
}
