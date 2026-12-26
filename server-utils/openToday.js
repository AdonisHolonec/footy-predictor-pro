/**
 * Today's matches, ready when the app opens.
 *
 * It only ties matches that are ALREADY calculated to the account; the board then reads
 * them through the usual prediction-list. So it calls no football API, runs no model and
 * spends no daily action. What still holds: the free days, the plan's daily number of
 * matches, and matches that have not started (a result must not enter someone's record
 * after the fact).
 */
import { FREE_EXPIRED_BODY, FREE_EXPIRED_STATUS, USER_TIERS, tierDailyLimit } from "./accessTier.js";
import { loadEntitlement } from "./entitlement.js";
import { calendarDateKeyEuropeBucharest } from "./fixtureCalendarDateKey.js";
import { linkUserPredictionFixtures } from "./linkUserPredictionFixtures.js";
import { resolveLeagueGate } from "./pipeline/competitionGate.js";
import { passesMinDisplayOdds } from "./predictionDisplayGate.js";
import { read, readInChunks } from "./push/pushRecipients.js";
import { getSupabaseAdmin } from "./supabaseAdmin.js";

/** No calendar day in Bucharest reaches further than this from any moment inside it. */
const DAY_REACH_MS = 26 * 60 * 60 * 1000;
const MAX_LEAGUES = 100;

const parseLeagues = (raw) => [...new Set(String(raw || "").split(",").map(Number).filter((id) => Number.isInteger(id) && id > 0))].slice(0, MAX_LEAGUES);

/** Which of today's calculated matches this person gets now, soonest first, within what the plan still allows. */
export function pickTodayMatches({ rows, linkedIds, leagueIds, limit, now }) {
  const wanted = new Set(leagueIds);
  const today = calendarDateKeyEuropeBucharest(new Date(now).toISOString());
  const todays = rows.filter((row) => calendarDateKeyEuropeBucharest(row.kickoff_at) === today);
  const room = limit - todays.filter((row) => linkedIds.has(Number(row.fixture_id))).length;
  return todays
    .filter((row) => Date.parse(row.kickoff_at) > now && wanted.has(Number(row.league_id)) && !linkedIds.has(Number(row.fixture_id)))
    .filter((row) => !resolveLeagueGate(row.league_id).gated && passesMinDisplayOdds({ recommended: { odd: row.recommended_odd ?? undefined } }))
    .sort((a, b) => Date.parse(a.kickoff_at) - Date.parse(b.kickoff_at))
    .slice(0, Math.max(0, room))
    .map((row) => Number(row.fixture_id));
}

export async function handleOpenToday(req, res, deps = {}) {
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Metodă nepermisă." });
  const requester = await deps.getRequester(req);
  if (!requester.ok) return res.status(requester.status || 401).json({ ok: false, error: requester.error || "Neautorizat." });
  const leagueIds = parseLeagues(req.query.leagueIds);
  if (!leagueIds.length) return res.status(400).json({ ok: false, error: "Lipsesc leagueIds." });

  const supabase = (deps.getSupabaseAdmin || getSupabaseAdmin)();
  const link = deps.linkUserPredictionFixtures || linkUserPredictionFixtures;
  const now = deps.now ?? Date.now();
  const userId = requester.user.id;
  try {
    const { profile, tierInfo } = await (deps.loadEntitlement || loadEntitlement)(userId, { supabase });
    const admin = String(profile?.role || "").toLowerCase() === "admin";
    if (!admin && tierInfo?.freeExpired) return res.status(FREE_EXPIRED_STATUS).json(FREE_EXPIRED_BODY);
    const limit = tierDailyLimit(admin ? USER_TIERS.ULTRA : tierInfo?.effectiveTier);

    const rows = await read(
      supabase
        .from("predictions_history")
        .select("fixture_id, league_id, kickoff_at, recommended_odd")
        .gte("kickoff_at", new Date(now - DAY_REACH_MS).toISOString())
        .lte("kickoff_at", new Date(now + DAY_REACH_MS).toISOString())
        .limit(1000),
      "predictions_history"
    );
    const linked = await readInChunks(
      rows.map((row) => row.fixture_id),
      (ids) => supabase.from("user_prediction_fixtures").select("fixture_id").eq("user_id", userId).in("fixture_id", ids),
      "user_prediction_fixtures"
    );
    const added = pickTodayMatches({ rows, linkedIds: new Set(linked.map((l) => Number(l.fixture_id))), leagueIds, limit, now });
    if (added.length) {
      const result = await link(userId, added);
      if (!result.ok) throw new Error(result.error || "link_failed");
    }
    return res.status(200).json({ ok: true, added });
  } catch (error) {
    console.error("[open-today]", error?.message || error);
    return res.status(500).json({ ok: false, error: "Meciurile de azi nu au putut fi încărcate." });
  }
}
