/**
 * Is the service still doing its job? One coarse, public answer for an outside
 * watcher (.github/workflows/daily-health.yml), which emails when it is "no".
 *
 * Why it exists: from 2026-10-18 to 2026-12-16 every provider call failed and no
 * prediction was saved. The ops alerts live in the admin dashboard, so nobody was told.
 *
 * "Hours since the last saved prediction" is not a usable signal: gaps of 24–56 hours
 * are ordinary. The question asked here is whether matches were played yesterday in our
 * leagues without a single prediction, which stays quiet in breaks and off-season.
 *
 * Returns problem codes only. Provider messages and counts stay in the admin views.
 */

import { dayOf, shiftDay } from "../publicPages/publicPageData.js";

/** History sync runs five times a day, at most 8 hours apart, and Hobby crons may start an hour late. */
const SYNC_MAX_AGE_MS = 14 * 3_600_000;
/** One failed sync can be a blip; two in a row is an outage. */
const SYNCS_CHECKED = 2;
/** Below this a day with no predictions can be honest: too little data on the few matches there were. */
export const MIN_MATCHES = 5;
/** Same key and lifetime as the app's own day listing, so the call is usually a cache hit. */
const DAY_TTL_SEC = 21_600;
const NOT_PLAYED = new Set(["PST", "CANC", "ABD", "TBD"]);

function dataOrThrow({ data, error }) {
  if (error) throw new Error(error.message);
  return data || [];
}

/** @returns {Promise<{ ok: boolean, day: string, problems: string[] }>} throws when the database cannot answer */
export async function checkServiceHealth({ supabase, getWithCache, leagueIds, now = Date.now() }) {
  const day = shiftDay(dayOf(now), -1);
  const problems = new Set();

  const syncs = dataOrThrow(
    await supabase
      .from("history_sync_log")
      .select("ran_at, ok")
      .eq("source", "vercel_cron")
      .order("ran_at", { ascending: false })
      .limit(SYNCS_CHECKED)
  );
  if (!syncs.length || now - Date.parse(syncs[0].ran_at) > SYNC_MAX_AGE_MS) problems.add("sync_stopped");
  if (syncs.length === SYNCS_CHECKED && syncs.every((s) => s.ok === false)) problems.add("provider_unavailable");

  const listing = await getWithCache("/fixtures", { date: day }, DAY_TTL_SEC);
  if (!listing.ok) {
    problems.add("provider_unavailable");
  } else {
    const leagues = new Set(leagueIds.map(Number));
    const ids = (listing.data?.response || [])
      .filter((f) => leagues.has(Number(f?.league?.id)) && !NOT_PLAYED.has(f?.fixture?.status?.short))
      .map((f) => Number(f.fixture.id));
    if (ids.length >= MIN_MATCHES) {
      const predicted = dataOrThrow(
        await supabase.from("predictions_history").select("fixture_id").in("fixture_id", ids).limit(1)
      );
      if (!predicted.length) problems.add("no_predictions");
    }
  }
  return { ok: problems.size === 0, day, problems: [...problems] };
}

/** 200 when healthy, 503 otherwise, so a plain HTTP check is enough to notice. */
export async function handleServiceHealth(res, deps) {
  let result;
  try {
    if (!deps.supabase) throw new Error("supabase_not_configured");
    result = await checkServiceHealth(deps);
  } catch (err) {
    console.error("[service_health]", err?.message || err);
    result = { ok: false, problems: ["database_unavailable"] };
  }
  res.setHeader("Cache-Control", result.ok ? "public, max-age=0, s-maxage=300" : "no-store");
  return res.status(result.ok ? 200 : 503).json(result);
}
