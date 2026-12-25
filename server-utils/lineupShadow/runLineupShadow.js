/**
 * CH-015 — lineup-time shadow refresh.
 *
 * Once both starting elevens are published, re-run PredictorV3 on current odds,
 * injuries and lineups, and store the result NEXT TO the prediction users were
 * being shown at that moment. Nothing here writes predictions_history, and
 * nothing in the product reads what it does write.
 *
 * Rules: docs/audits/CH-015-lineup-refresh-shadow-preregistration.md
 */

import { consensusMatchWinnerOdds } from "../marketOdds.js";
import { logInfo, logWarn } from "../observability/logger.js";
import { passesMinDisplayOdds } from "../predictionDisplayGate.js";
import { withUpstreamBudget } from "../upstreamBudget.js";

export const EXPERIMENT = "CH-015";
export const SHADOW_TABLE = "lineup_shadow_predictions";

/** Agreed ceilings. The environment may lower them, never raise them. */
const MAX_DAILY_CALLS = 300;
const PAUSE_AT_ACCOUNT_CALLS = 5000;

const WINDOW_MIN = 45;
/** Too close to kickoff for the run to finish with a genuinely pre-match row. */
const TOO_LATE_MIN = 3;
/** From here on, a fixture the batch shows without lineups is asked for directly. */
const SINGLE_LOOKUP_MIN = 30;
const IDS_PER_CALL = 20;
/** Worst case for one fixture when its cached team inputs have all expired. */
const CALLS_PER_FIXTURE = 10;
/** Leaves room to finish inside the function's 300 s limit. */
const DEADLINE_MS = 220_000;
const LOCK_KEY = "footy_lineup_shadow:lock";
const LOCK_SEC = 300;
const COUNTER_TTL_SEC = 3 * 86400;

function ceiling(raw, max) {
  const n = Number(raw);
  return raw !== undefined && raw !== "" && Number.isFinite(n) ? Math.min(max, Math.max(0, Math.floor(n))) : max;
}

const minutesTo = (kickoff, now) => (new Date(kickoff).getTime() - now) / 60_000;
const rowsOf = (req) => (req?.ok && Array.isArray(req.data?.response) ? req.data.response : null);

/** Compact, id-based copy of both elevens; null until BOTH are complete. */
export function confirmedLineups(rows, homeId, awayId) {
  const side = (teamId) => {
    const r = (rows || []).find((x) => Number(x?.team?.id) === Number(teamId));
    const start = (r?.startXI || []).map((x) => Number(x?.player?.id)).filter((id) => id > 0);
    return start.length >= 11 ? { teamId: Number(teamId), formation: r.formation || null, start } : null;
  };
  const home = side(homeId);
  const away = side(awayId);
  return home && away ? { home, away } : null;
}

const num = (v) => (v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null);

export function buildShadowRow({ served, fixture, row, odds, lineups, lineupSource, injuries, calls, complete, capturedAt }) {
  const consensus = consensusMatchWinnerOdds(odds);
  const rec = row.recommended || {};
  return {
    experiment: EXPERIMENT,
    fixture_id: Number(fixture.fixture.id),
    league_id: num(fixture.league?.id),
    kickoff_at: fixture.fixture.date,
    captured_at: capturedAt,
    complete,
    provider_calls: calls,
    served_saved_at: served.saved_at,
    served_model_version: served.model_version,
    served_blend_weight: num(served.blend_weight),
    served_p1: num(served.prob_1),
    served_px: num(served.prob_x),
    served_p2: num(served.prob_2),
    served_pick: served.recommended_pick,
    served_family: served.recommended_family,
    served_odd: num(served.recommended_odd),
    refreshed_model_version: row.modelVersion,
    refreshed_blend_weight: num(row.evaluation?.marketBlendWeight),
    refreshed_p1: num(row.probs?.p1),
    refreshed_px: num(row.probs?.pX),
    refreshed_p2: num(row.probs?.p2),
    refreshed_pick: rec.pick || null,
    refreshed_family: rec.family || null,
    refreshed_odd: num(rec.odd),
    refreshed_displayable: passesMinDisplayOdds(row),
    market_home: num(consensus?.home),
    market_draw: num(consensus?.draw),
    market_away: num(consensus?.away),
    market_books: num(consensus?.bookmakersUsed),
    lineups: { source: lineupSource, ...lineups },
    injuries_count: injuries ? injuries.length : null
  };
}

async function loadDue(supabase, now) {
  const iso = (min) => new Date(now + min * 60_000).toISOString();
  const { data, error } = await supabase
    .from("predictions_history")
    .select(
      "fixture_id, kickoff_at, saved_at, model_version, prob_1, prob_x, prob_2, " +
        "recommended_pick, recommended_family, recommended_odd, " +
        "blend_weight:raw_payload->evaluation->marketBlendWeight"
    )
    .gte("kickoff_at", iso(TOO_LATE_MIN))
    .lte("kickoff_at", iso(WINDOW_MIN))
    .order("kickoff_at", { ascending: true })
    .limit(200);
  if (error) throw new Error(`predictions_history: ${error.message}`);
  const due = data || [];
  if (!due.length) return due;

  const done = await supabase
    .from(SHADOW_TABLE)
    .select("fixture_id")
    .eq("experiment", EXPERIMENT)
    .in("fixture_id", due.map((r) => r.fixture_id));
  // Without this answer every call below could be a repeat, so do not spend any.
  if (done.error) throw new Error(`${SHADOW_TABLE}: ${done.error.message}`);
  const captured = new Set((done.data || []).map((r) => Number(r.fixture_id)));
  return due.filter((r) => !captured.has(Number(r.fixture_id)));
}

/** One batched read, in chunks; a failed chunk is reported as missing, not empty. */
async function fetchByIds(getWithCache, endpoint, ids) {
  const out = [];
  for (let i = 0; i < ids.length; i += IDS_PER_CALL) {
    const chunk = ids.slice(i, i + IDS_PER_CALL);
    const rows = rowsOf(await getWithCache(endpoint, { ids: chunk.join("-") }, 60, { fresh: true }));
    out.push({ ids: new Set(chunk), rows });
  }
  return out;
}

async function findReady({ getWithCache, due, clock, summary }) {
  const servedById = new Map(due.map((r) => [Number(r.fixture_id), r]));
  const chunks = await fetchByIds(getWithCache, "/fixtures", [...servedById.keys()]);
  const ready = [];
  for (const fixture of chunks.flatMap((c) => c.rows || [])) {
    const id = Number(fixture?.fixture?.id);
    const served = servedById.get(id);
    const left = minutesTo(fixture?.fixture?.date, clock());
    // The fresh fixture decides: it may have been moved, postponed or started.
    if (!served || fixture.fixture.status?.short !== "NS" || !(left > TOO_LATE_MIN)) continue;

    const homeId = fixture.teams?.home?.id;
    const awayId = fixture.teams?.away?.id;
    let raw = Array.isArray(fixture.lineups) ? fixture.lineups : [];
    let lineupSource = "batch";
    let lineups = confirmedLineups(raw, homeId, awayId);
    if (!lineups && left <= SINGLE_LOOKUP_MIN) {
      raw = rowsOf(await getWithCache("/fixtures/lineups", { fixture: id }, 60, { fresh: true })) || [];
      lineupSource = "single";
      lineups = confirmedLineups(raw, homeId, awayId);
    }
    if (lineups) ready.push({ id, fixture, served, rawLineups: raw, lineups, lineupSource });
    else summary.waiting += 1;
  }
  return ready.sort((a, b) => new Date(a.fixture.fixture.date) - new Date(b.fixture.fixture.date));
}

async function captureOne({ item, injuries, budget, deps, predictOne }) {
  const { supabase, getWithCache, clock } = deps;
  const { id, fixture, served, rawLineups, lineups, lineupSource } = item;
  const usedBefore = budget.used;
  const refusedBefore = budget.refused;

  const oddsReq = await getWithCache("/odds", { fixture: id }, 60, { fresh: true });
  if (!oddsReq.ok) return "odds_unavailable";

  const row = await predictOne({ fixture, odds: oddsReq.data, lineups: rawLineups, injuries });
  if (!row) return "no_prediction";

  const now = clock();
  if (!(new Date(fixture.fixture.date).getTime() > now)) return "kicked_off";

  const { error } = await supabase.from(SHADOW_TABLE).upsert(
    buildShadowRow({
      served,
      fixture,
      row,
      odds: oddsReq.data,
      lineups,
      lineupSource,
      injuries,
      calls: budget.used - usedBefore,
      complete: budget.refused === refusedBefore && injuries !== undefined,
      capturedAt: new Date(now).toISOString()
    }),
    // The first capture is the experiment's row; a repeat must never replace it.
    { onConflict: "experiment,fixture_id", ignoreDuplicates: true }
  );
  if (error) throw new Error(`${SHADOW_TABLE}: ${error.message}`);
  return "captured";
}

/**
 * @param {{ supabase: object, kv: object, getWithCache: Function, getApiUsage: Function,
 *   createPredictor: () => Promise<Function>, clock?: () => number, env?: object }} deps
 */
export async function runLineupShadow(deps) {
  const { supabase, kv, getWithCache, getApiUsage, createPredictor, clock = Date.now, env = process.env } = deps;
  if (String(env.LINEUP_SHADOW_ENABLED || "0") !== "1") return { ok: true, skipped: "flag_disabled" };
  if (!supabase) return { ok: false, skipped: "no_supabase" };

  const startedAt = clock();
  // Scheduled runs can overlap or be delivered twice. A KV error throws: with no
  // lock and no counter the ceilings cannot be honoured, so nothing is spent.
  if (!(await kv.set(LOCK_KEY, String(startedAt), { nx: true, ex: LOCK_SEC }))) return { ok: true, skipped: "locked" };

  const counterKey = `footy_lineup_shadow:${new Date(startedAt).toISOString().slice(0, 10)}`;
  try {
    const due = await loadDue(supabase, startedAt);
    if (!due.length) return { ok: true, due: 0 };

    const usedToday = Number(await kv.get(counterKey)) || 0;
    const account = Number((await getApiUsage())?.count) || 0;
    const allowance = Math.min(
      ceiling(env.LINEUP_SHADOW_DAILY_CALLS, MAX_DAILY_CALLS) - usedToday,
      ceiling(env.LINEUP_SHADOW_PAUSE_AT, PAUSE_AT_ACCOUNT_CALLS) - account
    );
    if (allowance <= 0) {
      logInfo("lineup_shadow.paused", { usedToday, account });
      return { ok: true, due: due.length, skipped: "budget", usedToday, account };
    }

    const summary = { ok: true, due: due.length, ready: 0, waiting: 0, captured: 0, notCaptured: {}, calls: 0 };
    const skip = (reason) => {
      summary.notCaptured[reason] = (summary.notCaptured[reason] || 0) + 1;
    };

    await withUpstreamBudget(allowance, async (budget) => {
      try {
        const ready = await findReady({ getWithCache, due, clock, summary });
        summary.ready = ready.length;
        if (!ready.length) return;

        const injuryChunks = await fetchByIds(getWithCache, "/injuries", ready.map((r) => r.id));
        // undefined = not read (row marked incomplete); [] = read, none reported.
        const injuriesFor = (id) =>
          injuryChunks.find((c) => c.ids.has(id))?.rows?.filter((r) => Number(r?.fixture?.id) === id);

        const predictOne = await createPredictor();
        for (const item of ready) {
          if (budget.remaining < CALLS_PER_FIXTURE) skip("budget");
          else if (clock() - startedAt > DEADLINE_MS) skip("deadline");
          else {
            try {
              const outcome = await captureOne({ item, injuries: injuriesFor(item.id), budget, deps: { ...deps, clock }, predictOne });
              if (outcome === "captured") summary.captured += 1;
              else skip(outcome);
            } catch (err) {
              // One bad fixture never aborts the run.
              skip("error");
              logWarn("lineup_shadow.fixture_failed", { fixtureId: item.id, error: err?.message || String(err) });
            }
          }
        }
      } finally {
        summary.calls = budget.used;
        if (budget.used > 0) {
          await kv.incrby(counterKey, budget.used);
          await kv.expire(counterKey, COUNTER_TTL_SEC);
        }
      }
    });
    return summary;
  } finally {
    await kv.del(LOCK_KEY);
  }
}
