// Unified fixtures endpoint (consolidează fostele /api/fixtures/day, /api/fixtures/live-scores, /api/get-xg).
//
// Dispatch prin ?view=:
//   /api/fixtures                   → day (default, backward compat)
//   /api/fixtures?view=day          → day listing (no provider usage in public JSON)
//   /api/fixtures?view=day&usageOnly=1   → usage only (admin)
//   /api/fixtures?view=day&syncBootstrapAdmin=1
//   /api/fixtures?view=day&warmPredictUsage=1
//   /api/fixtures?view=day&gdprExport=1
//   /api/fixtures?view=live&ids=123,456  → live scores
//   /api/fixtures?view=xg&fixtureId=123  → synthetic xG per fixture
//   /api/fixtures?view=leagues          → full current league catalog (24h shared cache)
//
// Păstrează neschimbate toate comportamentele fostelor fișiere.
import { assertAdmin, getRequester } from "../server-utils/authAdmin.js";
import { handleClaimBootstrapAdmin } from "../server-utils/claimBootstrapAdmin.js";
import {
  getWithCache,
  getApiUsage,
  getApiUsageHistory,
  getDailyCacheStats,
  getLocalCacheStats,
  kv
} from "../server-utils/fetcher.js";
import { attachRequestMonitor } from "../server-utils/observability/requestMonitor.js";
import { narrateMatchState } from "../server-utils/momentum/narrateMatchState.js";
import { assertSupabaseConfigured, getSupabaseAdmin } from "../server-utils/supabaseAdmin.js";
import {
  isWarmPredictQuotaExempt,
  peekWarmPredictUsage,
  resolveAuthenticatedUsageContext
} from "../server-utils/userDailyWarmPredictUsage.js";
import { calculateSyntheticXG } from "../server-utils/advancedMath.js";
import { computeCardTotals } from "../server-utils/fixtureCardTotals.js";
import { USER_TIERS } from "../server-utils/accessTier.js";
import { tierAllowance } from "../server-utils/dayAllowance.js";
import { todayCalendarEuropeBucharest } from "../server-utils/fixtureCalendarDateKey.js";
import { logFixtureDetails } from "../server-utils/fixtureDetailSurvey.js";
import { FIXTURE_IDS_PER_CALL } from "../server-utils/fixtureIdBatches.js";
import { loadEntitlement } from "../server-utils/entitlement.js";
import { buildTierStatusPayload } from "../server-utils/tierStatusPayload.js";
import { checkAnonymousRateLimit } from "../server-utils/anonymousRateLimit.js";
import { isAuthorizedCronOrInternalRequest } from "../server-utils/cronRequestAuth.js";
import { corsOriginIfAllowed } from "../server-utils/publicBaseUrl.js";
import {
  parseHalftimeGoalsFromFixture,
  resolveFixtureFirstHalfGoals
} from "../server-utils/fixtureHalftimeGoals.js";
import { buildMomentumEngine } from "../server-utils/momentum/MomentumEngine.js";
import { withObservationScope } from "../server-utils/observability/metricsStore.js";
import { captureLivePoll, noteLivePollDenied } from "../server-utils/liveCapture/liveCaptureStore.js";
import { readLiveHistory } from "../server-utils/liveCapture/liveCaptureHistory.js";
import { substitutionReader } from "../server-utils/liveSubstitutions.js";

async function requireUserOrCron(req, res) {
  if (isAuthorizedCronOrInternalRequest(req)) return { ok: true, cron: true };
  const requester = await getRequester(req);
  if (!requester.ok) {
    res.status(requester.status || 401).json({
      ok: false,
      error: requester.error || "Autentificare necesară."
    });
    return { ok: false };
  }
  return { ok: true, cron: false, user: requester.user };
}

async function enforceAnonRateLimit(req, res, namespace, maxPerHour) {
  const rl = await checkAnonymousRateLimit(req, { namespace, maxPerHour });
  if (!rl.ok) {
    if (rl.retryAfterSec) res.setHeader("Retry-After", String(rl.retryAfterSec));
    res.status(429).json({ ok: false, error: "Prea multe cereri. Încearcă din nou mai târziu." });
    return false;
  }
  return true;
}

// -------------------- Shared / default (day) handler --------------------

async function handleDay(req, res) {
  const date = req.query.date || new Date().toISOString().slice(0, 10);
  const usageOnly = String(req.query.usageOnly || "") === "1";
  const usageDays = Math.max(1, Math.min(Number(req.query.usageDays) || 7, 60));
  const syncBootstrapAdmin = String(req.query.syncBootstrapAdmin || "") === "1";
  // Public day listing is allowlisted but rate-limited (no ops fields in response).
  if (!usageOnly && !syncBootstrapAdmin) {
    const okRl = await enforceAnonRateLimit(
      req,
      res,
      "fixtures-day",
      Math.max(30, Math.min(Number(process.env.ANON_RATE_FIXTURES_DAY || 120), 600))
    );
    if (!okRl) return;
  }
  const warmPredictUsage = String(req.query.warmPredictUsage || "") === "1";
  const gdprExport = String(req.query.gdprExport || "") === "1";
  const tierStatusOnly = String(req.query.tierStatus || "") === "1";

  try {
    if (gdprExport) {
      if (req.method !== "GET") {
        return res.status(405).json({ ok: false, error: "Metodă nepermisă." });
      }
      const requester = await getRequester(req);
      if (!requester.ok) {
        return res.status(requester.status).json({ ok: false, error: requester.error });
      }
      const config = assertSupabaseConfigured();
      if (!config.ok) {
        return res.status(503).json({ ok: false, error: config.error });
      }
      const sb = getSupabaseAdmin();
      if (!sb) {
        return res.status(503).json({ ok: false, error: "Clientul Supabase admin nu este disponibil." });
      }
      const uid = requester.user.id;
      const { data: profile, error: profileError } = await sb
        .from("profiles")
        .select("*")
        .eq("user_id", uid)
        .maybeSingle();
      if (profileError) {
        return res.status(500).json({ ok: false, error: profileError.message });
      }
      const authRes = await sb.auth.admin.getUserById(uid);
      if (authRes.error || !authRes.data?.user) {
        return res.status(500).json({
          ok: false,
          error: authRes.error?.message || "Nu am putut încărca utilizatorul de autentificare."
        });
      }
      let notificationDispatchLog = [];
      const logResult = await sb
        .from("notification_dispatch_log")
        .select("*")
        .eq("user_id", uid)
        .order("created_at", { ascending: false })
        .limit(2000);
      if (!logResult.error) {
        notificationDispatchLog = logResult.data || [];
      } else {
        console.error("[gdprExport] notification_dispatch_log:", logResult.error.message);
      }
      const au = authRes.data.user;
      return res.status(200).json({
        ok: true,
        legalNotice:
          "Export pentru dreptul de acces și portabilitate (GDPR). Nu constituie consultanță juridică.",
        exportGeneratedAt: new Date().toISOString(),
        profile: profile ?? null,
        account: {
          id: au.id,
          email: au.email,
          phone: au.phone,
          created_at: au.created_at,
          last_sign_in_at: au.last_sign_in_at,
          confirmed_at: au.confirmed_at,
          user_metadata: au.user_metadata ?? {}
        },
        notificationDispatchLog,
        dataScopeNote:
          "Tabelul global predictions_history nu leagă predicții de user_id. Datele din localStorage din browser nu sunt incluse."
      });
    }

    if (syncBootstrapAdmin) {
      const result = await handleClaimBootstrapAdmin(req);
      return res.status(result.status).json(result.body);
    }

    if (warmPredictUsage) {
      const ctx = await resolveAuthenticatedUsageContext(req);
      if (ctx.error) return res.status(ctx.error.status).json(ctx.error.body);
      if (ctx.anonymous) {
        return res.status(401).json({ ok: false, error: "Autentificare necesara pentru contoarele zilnice." });
      }
      if (await isWarmPredictQuotaExempt(ctx.userId, ctx.userEmail)) {
        return res.status(200).json({
          ok: true,
          warmPredictUsage: {
            usage_day: ctx.usageDay,
            warm_count: 0,
            predict_count: 0,
            quota_exempt: true
          }
        });
      }
      const peek = await peekWarmPredictUsage(ctx.userId, ctx.usageDay);
      return res.status(200).json({
        ok: true,
        warmPredictUsage: {
          usage_day: ctx.usageDay,
          warm_count: peek.warm,
          predict_count: peek.predict
        }
      });
    }

    if (tierStatusOnly) {
      const requester = await getRequester(req);
      if (!requester.ok) {
        return res.status(requester.status).json({ ok: false, error: requester.error });
      }
      const config = assertSupabaseConfigured();
      if (!config.ok) {
        return res.status(503).json({ ok: false, error: config.error });
      }
      const sb = getSupabaseAdmin();
      if (!sb) {
        return res.status(503).json({ ok: false, error: "Clientul Supabase admin nu este disponibil." });
      }
      // One profile read + one indexed time_grants read, both inside the loader.
      let entitlement;
      try {
        entitlement = await loadEntitlement(requester.user.id, { supabase: sb });
      } catch (err) {
        return res.status(500).json({ ok: false, error: err?.message || "Nu am putut verifica profilul." });
      }
      const profile = entitlement.profile;
      if (!profile) return res.status(404).json({ ok: false, error: "Profilul nu a fost găsit." });

      const quotaExempt =
        String(profile?.role || "").toLowerCase() === "admin" ||
        (await isWarmPredictQuotaExempt(requester.user.id, String(requester.user.email || "").toLowerCase()));
      const tierInfo = entitlement.tierInfo;
      const effectiveTier = quotaExempt ? USER_TIERS.ULTRA : tierInfo.effectiveTier;
      const allowance = await tierAllowance({ userId: requester.user.id, day: todayCalendarEuropeBucharest(), tier: effectiveTier, quotaExempt });

      return res.status(200).json({
        ok: true,
        tierStatus: buildTierStatusPayload({ tierInfo, effectiveTier, ...allowance, quotaExempt })
      });
    }

    if (usageOnly) {
      // P0: provider usage / cache stats are ops data — admin only.
      const admin = await assertAdmin(req);
      if (!admin.ok) {
        return res.status(admin.status || 401).json({ ok: false, error: admin.error || "Neautorizat" });
      }
      const today = await getApiUsage();
      const yesterday = await getApiUsage(new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10));
      const history = await getApiUsageHistory(usageDays);
      const dailyCache = await getDailyCacheStats();
      const processCache = getLocalCacheStats();
      return res.status(200).json({
        ok: true,
        usage: today,
        yesterday,
        history,
        cache: {
          date: dailyCache.date,
          hits: dailyCache.hits,
          misses: dailyCache.misses,
          inflightJoins: dailyCache.inflightJoins,
          hitRatio: dailyCache.hitRatio,
          processHitRatio: processCache.hitRatio,
          updatedAt: dailyCache.updatedAt
        }
      });
    }

    const fixturesReq = await getWithCache("/fixtures", { date }, 21600);
    const allFixtures = fixturesReq.data?.response || fixturesReq.data || [];

    const leaguesMap = new Map();
    for (const fx of allFixtures) {
      const lId = fx.league?.id;
      if (lId) {
        if (!leaguesMap.has(lId)) {
          leaguesMap.set(lId, {
            id: lId,
            name: fx.league?.name || "Unknown",
            country: fx.league?.country || "Unknown",
            matches: 0
          });
        }
        leaguesMap.get(lId).matches += 1;
      }
    }

    const leagues = Array.from(leaguesMap.values());

    let tierStatus = undefined;
    const requester = await getRequester(req);
    if (requester.ok) {
      const config = assertSupabaseConfigured();
      if (config.ok) {
        const sb = getSupabaseAdmin();
        if (sb) {
          const entitlement = await loadEntitlement(requester.user.id, { supabase: sb });
          const profile = entitlement.profile;
          if (profile) {
            const quotaExempt =
              String(profile?.role || "").toLowerCase() === "admin" ||
              (await isWarmPredictQuotaExempt(requester.user.id, String(requester.user.email || "").toLowerCase()));
            const tierInfo = entitlement.tierInfo;
            const effectiveTier = quotaExempt ? USER_TIERS.ULTRA : tierInfo.effectiveTier;
            const allowance = await tierAllowance({ userId: requester.user.id, day: todayCalendarEuropeBucharest(), tier: effectiveTier, quotaExempt });
            tierStatus = buildTierStatusPayload({ tierInfo, effectiveTier, ...allowance, quotaExempt });
          }
        }
      }
    }

    // P0: never expose provider usage / cache / diagnostics on the public day view.
    return res.status(200).json({ ok: true, date, totalFixtures: allFixtures.length, leagues, tierStatus });
  } catch {
    return res.status(500).json({ ok: false, error: "Eroare internă." });
  }
}

// -------------------- Live-scores handler --------------------

// Align TTL with client poll interval (≥75s) so most ticks are cache hits.
const LIVE_SCORES_CACHE_TTL_SEC = Math.max(
  45,
  Math.min(Number(process.env.LIVE_SCORES_CACHE_TTL_SEC || 75), 180)
);

function parseIds(raw) {
  const s = String(raw || "").trim();
  if (!s) return [];
  const parts = s.split(/[,]+/).map((x) => x.trim()).filter(Boolean);
  const nums = [];
  for (const p of parts) {
    const n = Number(p);
    if (Number.isFinite(n) && n > 0) nums.push(n);
  }
  // An app version from before the client split its own list still gets its first matches.
  return [...new Set(nums)].slice(0, FIXTURE_IDS_PER_CALL);
}

function parseRefereeName(raw) {
  if (!raw) return "";
  if (typeof raw === "string") return raw.trim();
  if (typeof raw === "object") {
    const name = raw.name || raw.full_name || raw.last_name || "";
    return String(name || "").trim();
  }
  return "";
}

/** Safe HT goals total — never treat null as 0 via Number(null). */
function parseHalftimeGoals(fx) {
  return parseHalftimeGoalsFromFixture(fx);
}

// Keep in sync with IN_PLAY_STATUSES in src/utils/appUtils.ts.
const LIVE_IN_PLAY_STATUSES = new Set(["1H", "2H", "HT", "ET", "BT", "P", "LIVE", "INT", "SUSP", "VAR", "1ST", "2ND"]);

// Momentum stats change fast during play; keep TTL short but still cache-hit most polls.
const MOMENTUM_STATS_CACHE_TTL_SEC = Math.max(
  30,
  Math.min(Number(process.env.MOMENTUM_STATS_CACHE_TTL_SEC || 60), 180)
);

function parseMomentumStatValue(raw) {
  if (raw == null) return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (typeof raw === "string") {
    const cleaned = raw.replace(/%/g, "").trim();
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function readMomentumStat(statistics, types) {
  if (!Array.isArray(statistics)) return null;
  for (const type of types) {
    const row = statistics.find((s) => String(s?.type || "").toLowerCase() === type.toLowerCase());
    if (!row) continue;
    const v = parseMomentumStatValue(row.value);
    if (v != null) return v;
  }
  return null;
}

function extractMomentumTeamStats(statistics) {
  return {
    possession: readMomentumStat(statistics, ["Ball Possession"]),
    shotsTotal: readMomentumStat(statistics, ["Total Shots"]),
    shotsOnTarget: readMomentumStat(statistics, ["Shots on Goal", "Shots on Target"]),
    corners: readMomentumStat(statistics, ["Corner Kicks"]),
    yellowCards: readMomentumStat(statistics, ["Yellow Cards"]),
    redCards: readMomentumStat(statistics, ["Red Cards"])
  };
}

/** Shown beside the ones above, never scored: the engine's inputs stay the six it was built on. */
function extractShownTeamStats(statistics) {
  return {
    shotsInsideBox: readMomentumStat(statistics, ["Shots insidebox"]),
    fouls: readMomentumStat(statistics, ["Fouls"]),
    offsides: readMomentumStat(statistics, ["Offsides"]),
    saves: readMomentumStat(statistics, ["Goalkeeper Saves"]),
    passAccuracy: readMomentumStat(statistics, ["Passes %"]),
    expectedGoals: readMomentumStat(statistics, ["expected_goals"])
  };
}

/**
 * What the Live Predictor Lab capture layer needs from a getWithCache result: where it
 * came from and the raw `response`. Capture reads the RAW payload on purpose — the
 * widget normalisers below turn "" into 0, which is fine for a widget and wrong for a
 * research dataset. Nothing here is sent to the client.
 */
function captureResultOf(req) {
  const ok = req?.ok === true;
  return {
    ok,
    fromCache: req?.fromCache === true,
    reason: typeof req?.reason === "string" ? req.reason : null,
    response: ok ? req.data?.response ?? null : null
  };
}

/**
 * `/fixtures?ids=` answers with each match's statistics and events inside its row, in the same
 * shape as the two dedicated endpoints. Returned here as if those endpoints had answered, so a
 * match in play costs no call of its own; null means the row came without statistics (a league
 * that has none, or too early in the match) and both are asked for separately, as before.
 */
function detailsInRow(fx, fromCache) {
  if (!Array.isArray(fx?.statistics) || fx.statistics.length < 2 || !Array.isArray(fx.events)) return null;
  const answer = (response) => ({ ok: true, fromCache: fromCache === true, data: { response } });
  return { stats: answer(fx.statistics), events: answer(fx.events) };
}

const CAPTURE_RESULT_THREW = Object.freeze({ ok: false, fromCache: false, reason: "exception", response: null });

/**
 * Momentum only makes sense for matches currently in play — never fetched for NS/FT rows.
 * Returns the widget's momentum exactly as before, plus the request result for capture.
 */
async function fetchMomentumForFixture(fixtureId, homeTeamId = null, awayTeamId = null, inRow = null) {
  try {
    const statsReq = inRow ?? await getWithCache(
      "/fixtures/statistics",
      { fixture: fixtureId },
      MOMENTUM_STATS_CACHE_TTL_SEC,
      {
        // Empty / one-sided payloads are common early or on low-coverage leagues.
        // Never cache them — otherwise a 60s empty hit keeps momentum hidden at 70'.
        shouldCache: (json) => Array.isArray(json?.response) && json.response.length >= 2
      }
    );
    return { momentum: buildMomentumFromStats(statsReq, homeTeamId, awayTeamId), statsResult: captureResultOf(statsReq) };
  } catch {
    return { momentum: null, statsResult: CAPTURE_RESULT_THREW };
  }
}

function buildMomentumFromStats(statsReq, homeTeamId, awayTeamId) {
  try {
    if (!statsReq.ok) return null;
    const resp = statsReq.data?.response;
    if (!Array.isArray(resp) || resp.length < 2) return null;

    const byTeamId = new Map();
    for (const block of resp) {
      const tid = Number(block?.team?.id);
      if (!Number.isFinite(tid)) continue;
      byTeamId.set(tid, block?.statistics);
    }

    let home =
      Number.isFinite(Number(homeTeamId)) && byTeamId.has(Number(homeTeamId))
        ? byTeamId.get(Number(homeTeamId))
        : null;
    let away =
      Number.isFinite(Number(awayTeamId)) && byTeamId.has(Number(awayTeamId))
        ? byTeamId.get(Number(awayTeamId))
        : null;

    // Fallback: API usually returns [home, away], but order is not contractually guaranteed.
    if (!home) home = resp[0]?.statistics;
    if (!away) away = resp[1]?.statistics;

    const inputs = { home: extractMomentumTeamStats(home), away: extractMomentumTeamStats(away) };
    const engine = buildMomentumEngine(inputs);
    if (!engine) return null;
    // Raw per-team stats were already fetched/computed above for the engine — surface
    // them too so the client can render possession/shots/corners/cards, not just the
    // composite momentum %. Additive only: engine output/shape is unchanged.
    return {
      ...engine,
      raw: {
        home: { ...inputs.home, ...extractShownTeamStats(home) },
        away: { ...inputs.away, ...extractShownTeamStats(away) }
      }
    };
  } catch {
    return null;
  }
}

// Live events change as fast as momentum stats; same short-TTL pattern.
const LIVE_EVENTS_CACHE_TTL_SEC = Math.max(
  30,
  Math.min(Number(process.env.LIVE_EVENTS_CACHE_TTL_SEC || 60), 180)
);

/**
 * Map API-Football's raw type/detail pair to the compact event kind the client renders.
 * Returns null for event types the timeline doesn't display (e.g. "Var" cancellations we
 * can't attribute cleanly, or unknown future types) — never guessed, just omitted.
 */
function mapLiveEventKind(type, detail) {
  const t = String(type || "").toLowerCase();
  const d = String(detail || "").toLowerCase();
  if (t === "goal") {
    if (d.includes("missed penalty")) return "penaltyMissed";
    if (d.includes("penalty")) return "penalty";
    if (d.includes("own goal")) return "ownGoal";
    return "goal";
  }
  if (t === "card") {
    return d.includes("red") ? "red" : "yellow";
  }
  if (t === "subst") return "substitution";
  if (t === "var") return "var";
  return null;
}

/** Only events attributable to a known side (home/away by team.id) are kept — never guessed. */
function extractLiveEvents(events, homeTeamId, awayTeamId, lineups) {
  if (!Array.isArray(events) || (!homeTeamId && !awayTeamId)) return [];
  const readSubstitution = substitutionReader(lineups);
  const out = [];
  for (const ev of events) {
    const kind = mapLiveEventKind(ev?.type, ev?.detail);
    if (!kind) continue;
    const teamId = Number(ev?.team?.id);
    const team = teamId === Number(homeTeamId) ? "home" : teamId === Number(awayTeamId) ? "away" : null;
    if (!team) continue;
    const minute = Number(ev?.time?.elapsed);
    if (!Number.isFinite(minute)) continue;
    const extra = Number(ev?.time?.extra);
    out.push({
      minute,
      extra: Number.isFinite(extra) ? extra : null,
      team,
      type: kind,
      player: ev?.player?.name || null,
      assist: ev?.assist?.name || null,
      ...(kind === "substitution" ? readSubstitution(ev) : {}),
      ...(kind === "var" && ev?.detail ? { detail: String(ev.detail) } : {}),
      ...(ev?.comments ? { reason: String(ev.comments) } : {})
    });
  }
  return out.slice(0, 60);
}

/**
 * Live events only make sense for matches currently in play — never fetched for NS/FT rows.
 * Returns the widget's event list exactly as before, plus the request result for capture.
 */
async function fetchLiveEventsForFixture(fixtureId, homeTeamId, awayTeamId, inRow = null, lineups = null) {
  try {
    const evReq = inRow ?? await getWithCache("/fixtures/events", { fixture: fixtureId }, LIVE_EVENTS_CACHE_TTL_SEC);
    return {
      liveEvents: evReq.ok ? extractLiveEvents(evReq.data?.response, homeTeamId, awayTeamId, lineups) : [],
      eventsResult: captureResultOf(evReq)
    };
  } catch {
    return { liveEvents: [], eventsResult: CAPTURE_RESULT_THREW };
  }
}

async function handleLive(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Metodă nepermisă." });
  }
  const gate = await requireUserOrCron(req, res);
  if (!gate.ok) return;
  const ids = parseIds(req.query.ids);
  if (!ids.length) {
    return res.status(400).json({ ok: false, error: "Parametrul ids lipsește sau e invalid (ex: ?ids=123,456)." });
  }
  const idsParam = ids.join("-");
  try {
    const r = await getWithCache("/fixtures", { ids: idsParam }, LIVE_SCORES_CACHE_TTL_SEC);
    /*
      Live Predictor Lab: the capture clock. Taken the moment the fixture rows are in
      hand — before the statistics / events fetches and before narration, which can add
      seconds — so capturedAt says when the source response was obtained, never when
      processing finished. Nothing below reads it except the capture call.
    */
    const captureNowMs = Date.now();
    if (!r.ok) {
      // Capture never fetches on its own: a refused poll is only remembered as a miss.
      noteLivePollDenied(r.reason);
      return res.status(502).json({ ok: false, error: typeof r.error === "string" ? r.error : "Eroare upstream la fixtures." });
    }
    const rows = r.data?.response || [];
    if (r.fromCache !== true) logFixtureDetails("live", rows);
    /*
      Live Predictor Lab (Phase 1, capture only). Identity for a snapshot comes straight
      from the provider rows and lives in this side map — never on `baseFixtures`, whose
      leftover fields are spread into the response below. The response stays exactly as
      it was.
    */
    const captureIdentityById = new Map(
      rows.map((fx) => [
        fx?.fixture?.id,
        {
          kickoffAt: fx?.fixture?.date ?? null,
          leagueId: fx?.league?.id ?? null,
          season: fx?.league?.season ?? null,
          periodFirstStart: fx?.fixture?.periods?.first ?? null,
          periodSecondStart: fx?.fixture?.periods?.second ?? null
        }
      ])
    );
    const detailsById = new Map(rows.map((fx) => [fx?.fixture?.id, { ...detailsInRow(fx, r.fromCache), lineups: fx?.lineups }]));
    const captureRows = [];
    const baseFixtures = rows.map((fx) => {
      const firstHalfGoals = parseHalftimeGoals(fx);
      const htHomeRaw = fx?.score?.halftime?.home;
      const htAwayRaw = fx?.score?.halftime?.away;
      const htHome = htHomeRaw != null ? Number(htHomeRaw) : NaN;
      const htAway = htAwayRaw != null ? Number(htAwayRaw) : NaN;
      // fx.fixture.status.elapsed can be null upstream; Number(null) === 0, so check raw value first
      // or a null elapsed would be misread as minute 0 instead of "unknown".
      const rawElapsed = fx?.fixture?.status?.elapsed;
      const elapsed = rawElapsed != null && Number.isFinite(Number(rawElapsed)) ? Number(rawElapsed) : null;
      const rawExtra = fx?.fixture?.status?.extra;
      const extra = rawExtra != null && Number.isFinite(Number(rawExtra)) ? Number(rawExtra) : null;
      const status = fx?.fixture?.status?.short || "";
      const homeTeamId = Number(fx?.teams?.home?.id);
      const awayTeamId = Number(fx?.teams?.away?.id);
      return {
        id: fx?.fixture?.id,
        status,
        referee: parseRefereeName(fx?.fixture?.referee) || null,
        score: {
          home: typeof fx?.goals?.home === "number" ? fx.goals.home : null,
          away: typeof fx?.goals?.away === "number" ? fx.goals.away : null,
          halftime:
            Number.isFinite(htHome) && Number.isFinite(htAway)
              ? { home: htHome, away: htAway }
              : null
        },
        firstHalfGoals,
        elapsed,
        extra,
        inPlay: LIVE_IN_PLAY_STATUSES.has(String(status).toUpperCase()),
        homeTeamId: Number.isFinite(homeTeamId) ? homeTeamId : null,
        awayTeamId: Number.isFinite(awayTeamId) ? awayTeamId : null,
        // Only used server-side to build the AI narration prompt below — never included in the
        // response payload (the client already has team names from the initial prediction fetch).
        homeTeamName: fx?.teams?.home?.name || "",
        awayTeamName: fx?.teams?.away?.name || ""
      };
    });

    const locale = req.query.locale === "en" ? "en" : "ro";

    // Momentum/events come with the row; when they do not, each needs a second upstream call —
    // only pay for them on fixtures actually in play right now, never for NS/FT rows in the batch.
    const fixtures = await Promise.all(
      baseFixtures.map(async ({ inPlay, homeTeamId, awayTeamId, homeTeamName, awayTeamName, ...f }) => {
        const captureRow = {
          ...captureIdentityById.get(f.id),
          fixtureId: f.id,
          homeTeamId,
          awayTeamId,
          status: f.status,
          elapsed: f.elapsed,
          extra: f.extra,
          score: { home: f.score.home, away: f.score.away }
        };
        if (!inPlay || !Number.isFinite(Number(f.id))) {
          // No statistics / events were fetched for this row, and capture will not fetch them.
          captureRows.push(captureRow);
          return { ...f, momentum: null, liveEvents: [], momentumNarrative: null };
        }
        const inRow = detailsById.get(f.id);
        const [{ momentum, statsResult }, { liveEvents, eventsResult }] = await Promise.all([
          fetchMomentumForFixture(f.id, homeTeamId, awayTeamId, inRow?.stats),
          fetchLiveEventsForFixture(f.id, homeTeamId, awayTeamId, inRow?.events, inRow?.lineups)
        ]);
        captureRows.push({ ...captureRow, statsResult, eventsResult });
        // Narration needs momentum to describe — skip cleanly when momentum itself is unavailable.
        const momentumNarrative = momentum
          ? await narrateMatchState({
              locale,
              fixtureId: f.id,
              homeTeam: homeTeamName,
              awayTeam: awayTeamName,
              score: { home: f.score.home, away: f.score.away, minute: f.elapsed },
              momentum,
              recentEvents: liveEvents
            })
          : null;
        return { ...f, momentum, liveEvents, momentumNarrative };
      })
    );

    /*
      Record what this poll observed — from the results above, with no provider call of
      its own. It is awaited (bounded by its own write timeout) because nothing in this
      runtime keeps an un-awaited promise alive after the response, and it has its own
      error boundary: whatever happens in there, the response below is unchanged.
    */
    await captureLivePoll({ rows: captureRows, scoresFromCache: r.fromCache === true, nowMs: captureNowMs }).catch(() => {});

    return res.status(200).json({
      ok: true,
      fixtures
    });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e?.message || "Eroare internă." });
  }
}

// -------------------- Live history handler --------------------

/** GET /api/fixtures?view=live-history&id=123 → the readings already recorded for one match. */
async function handleLiveHistory(req, res) {
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "Metodă nepermisă." });
  const gate = await requireUserOrCron(req, res);
  if (!gate.ok) return;
  const id = Number(req.query.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ ok: false, error: "Meci invalid." });
  try {
    return res.status(200).json({ ok: true, points: await readLiveHistory(kv, id) });
  } catch {
    // The card still draws what this person's own readings bring in.
    return res.status(200).json({ ok: true, points: [] });
  }
}

// -------------------- xG handler --------------------

async function handleXg(req, res) {
  const allowedOrigin = corsOriginIfAllowed(req);
  if (allowedOrigin) {
    res.setHeader("Access-Control-Allow-Origin", allowedOrigin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET");

  const gate = await requireUserOrCron(req, res);
  if (!gate.ok) return;

  const { fixtureId } = req.query;
  const fid = Number(fixtureId);
  if (!fixtureId || !Number.isFinite(fid) || fid <= 0) {
    return res.status(400).json({ error: "Lipsește fixtureId valid." });
  }

  try {
    const parseNumericStat = (statistics, candidates) => {
      if (!Array.isArray(statistics)) return null;
      for (const cand of candidates) {
        const row = statistics.find((s) => String(s?.type || "").toLowerCase() === cand.toLowerCase());
        if (!row) continue;
        const raw = row.value;
        if (raw == null) return null;
        if (typeof raw === "number" && Number.isFinite(raw)) return raw;
        if (typeof raw === "string") {
          const parsed = Number(raw.replace(/[^\d.-]/g, ""));
          if (Number.isFinite(parsed)) return parsed;
        }
      }
      return null;
    };

    // Short TTL + events fallback — avoid 24h cache stuck without HT score.
    const htResolved = await resolveFixtureFirstHalfGoals(fid, getWithCache);
    const firstHalfGoals = htResolved.firstHalfGoals;

    // The live poll and the settlement read this same cache entry: a long life given to it
    // while the match is on would freeze the live counts for everyone, for a quarter of an hour.
    const statsTtl = LIVE_IN_PLAY_STATUSES.has(String(htResolved.status || "").toUpperCase()) ? MOMENTUM_STATS_CACHE_TTL_SEC : 900;
    const statsReq = await getWithCache("/fixtures/statistics", { fixture: fid }, statsTtl);
    if (!statsReq.ok) {
      if (firstHalfGoals != null) {
        return res.status(200).json({
          fixtureId: fid,
          homeXG: null,
          awayXG: null,
          marketResults: {
            cornersTotal: null,
            shotsOnTargetTotal: null,
            shotsTotal: null,
            cardsTotal: null,
            cardsPoints: null,
            firstHalfGoals
          },
          updatedAt: new Date().toISOString()
        });
      }
      return res.status(502).json({
        error: "Eroare upstream la fixtures/statistics"
      });
    }
    const result = statsReq.data;
    if (!result?.response || result.response.length < 2) {
      if (firstHalfGoals != null) {
        return res.status(200).json({
          fixtureId: fid,
          homeXG: null,
          awayXG: null,
          marketResults: {
            cornersTotal: null,
            shotsOnTargetTotal: null,
            shotsTotal: null,
            cardsTotal: null,
            cardsPoints: null,
            firstHalfGoals
          },
          updatedAt: new Date().toISOString()
        });
      }
      return res.status(404).json({ error: "Statisticile nu sunt încă disponibile pentru acest meci." });
    }

    const homeStats = result.response[0].statistics;
    const awayStats = result.response[1].statistics;
    const xGHome = calculateSyntheticXG(homeStats);
    const xGAway = calculateSyntheticXG(awayStats);
    const cornersHome = parseNumericStat(homeStats, ["Corner Kicks"]);
    const cornersAway = parseNumericStat(awayStats, ["Corner Kicks"]);
    const shotsOnTargetHome = parseNumericStat(homeStats, ["Shots on Goal", "Shots on Target"]);
    const shotsOnTargetAway = parseNumericStat(awayStats, ["Shots on Goal", "Shots on Target"]);
    const shotsTotalHome = parseNumericStat(homeStats, ["Total Shots"]);
    const shotsTotalAway = parseNumericStat(awayStats, ["Total Shots"]);
    // Cards read from the same already-fetched statistics payload. See
    // fixtureCardTotals.js for the known-vs-unknown rule and the two units.
    const { cardsTotal, cardsPoints } = computeCardTotals(homeStats, awayStats);

    return res.status(200).json({
      fixtureId: fid,
      homeXG: xGHome,
      awayXG: xGAway,
      marketResults: {
        cornersTotal: cornersHome != null && cornersAway != null ? cornersHome + cornersAway : null,
        shotsOnTargetTotal:
          shotsOnTargetHome != null && shotsOnTargetAway != null
            ? shotsOnTargetHome + shotsOnTargetAway
            : null,
        shotsTotal: shotsTotalHome != null && shotsTotalAway != null ? shotsTotalHome + shotsTotalAway : null,
        cardsTotal,
        cardsPoints,
        firstHalfGoals
      },
      updatedAt: new Date().toISOString()
    });
  } catch (error) {
    console.error("🔴 eroare handler xG:", error.message);
    return res.status(500).json({ error: "Eroare internă de server" });
  }
}

// -------------------- Leagues catalog --------------------

/** Trim a provider /leagues row to what the selector needs. Null when the row has no usable id. */
function leagueCatalogEntry(row) {
  const id = Number(row?.league?.id);
  if (!Number.isInteger(id) || id <= 0) return null;
  return {
    id,
    name: row?.league?.name || `League ${id}`,
    country: row?.country?.name || "Unknown",
    type: row?.league?.type === "Cup" ? "Cup" : "League",
    logo: row?.league?.logo || undefined
  };
}

/**
 * /api/fixtures?view=leagues — the FULL current league catalog for the consumer selector.
 *
 * One upstream call per 24h for everyone: `getWithCache` shares the provider response through
 * KV, so this view costs nothing per user and nothing per league. Public like the day listing,
 * with its own anonymous rate limit. Read-only; no tier, no persistence, no prediction logic.
 */
async function handleLeagues(req, res) {
  const okRl = await enforceAnonRateLimit(
    req,
    res,
    "fixtures-leagues",
    Math.max(10, Math.min(Number(process.env.ANON_RATE_FIXTURES_LEAGUES || 60), 600))
  );
  if (!okRl) return;
  try {
    const upstream = await getWithCache("/leagues", { current: "true" }, 86400);
    if (!upstream.ok) {
      const status = Number(upstream?.status);
      return res.status(Number.isFinite(status) && status >= 400 ? status : 502).json({ ok: false, error: "Catalogul de ligi nu este disponibil." });
    }
    const rows = Array.isArray(upstream.data?.response) ? upstream.data.response : [];
    const byId = new Map();
    for (const row of rows) {
      const entry = leagueCatalogEntry(row);
      if (entry && !byId.has(entry.id)) byId.set(entry.id, entry);
    }
    const leagues = Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name) || a.country.localeCompare(b.country));
    res.setHeader("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400");
    return res.status(200).json({ ok: true, count: leagues.length, fromCache: Boolean(upstream.fromCache), leagues });
  } catch (error) {
    console.error("🔴 eroare handler leagues:", error?.message || error);
    return res.status(500).json({ ok: false, error: "Eroare internă de server" });
  }
}

// -------------------- Dispatcher --------------------

async function handlerImpl(req, res) {
  attachRequestMonitor(req, res, { route: "fixtures" });
  const view = String(req.query.view || "").toLowerCase();
  if (view === "live") return handleLive(req, res);
  if (view === "live-history") return handleLiveHistory(req, res);
  if (view === "xg") return handleXg(req, res);
  if (view === "leagues") return handleLeagues(req, res);
  return handleDay(req, res);
}

/**
 * One buffered metrics document per invocation: every recordObservation /
 * bumpCounter inside this handler is applied to a single read and written back
 * once, instead of a GET+SET each. Wrapping is required HERE because this is
 * the invocation boundary — requestMonitor only covers predict and fixtures,
 * and the warm/cron paths that issue the most cache telemetry never reach it.
 */
export default async function handler(req, res) {
  return withObservationScope(() => handlerImpl(req, res));
}
