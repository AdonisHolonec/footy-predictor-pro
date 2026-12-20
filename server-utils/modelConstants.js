/**
 * Model constants + league params façade.
 * Per-league behaviour comes from League Profiles (configurable JSON) — not hardcoded here.
 */

import {
  resolveLeagueParams,
  getLeagueProfileSnapshot,
  listConfiguredLeagueIds
} from "./leagueProfiles/LeagueProfile.js";
import { MODEL_MARKET_BLEND_MIN_WEIGHT } from "./advancedMath.js";

/** Semantic version for calibration / A-B analysis (override via PREDICT_MODEL_VERSION). */
export const MODEL_VERSION = process.env.PREDICT_MODEL_VERSION || "v3-dc-bp-shin-2026-04";

/**
 * Canonical tracked league ids (from leagueProfiles.config.json).
 * Keep UI `ELITE_LEAGUES` aligned when adding competitions.
 */
export const TOP_LEAGUE_IDS = listConfiguredLeagueIds();

/** Snapshot of league params for a competition (profiles applied automatically). */
export function getLeagueParams(leagueId) {
  return resolveLeagueParams(leagueId);
}

/** Rate-only profile snapshot for API / UI / ML. */
export function getLeagueProfile(leagueId) {
  return getLeagueProfileSnapshot(leagueId);
}

export function getLeagueConfidenceMultiplier(leagueId) {
  return getLeagueParams(leagueId).confidenceMultiplier;
}

export function getLeagueStakeCap(leagueId) {
  return getLeagueParams(leagueId).stakeCap;
}

/**
 * MODEL share of the 1X2 model/market blend, promoted from the market-weight
 * canary (PR #212). Judged 2026-12-20 by the pre-registered rule on 1,421
 * settled fixtures: Brier vs the old profile weights −0.030 [−0.035, −0.024],
 * top-pick ECE 5.98 vs 8.25 pp → PROMOTE. Before this it lived only in the
 * MODEL_MARKET_BLEND_WEIGHT env var of production.
 */
export const PROMOTED_MODEL_MARKET_BLEND_WEIGHT = 0.2;

/** Env value that rolls back to the legacy per-league profile weights. */
const PROFILE_BLEND_ENV = "profile";

/**
 * Legacy weight: league profile + method heuristic, floor 0.35. Served only
 * when MODEL_MARKET_BLEND_WEIGHT=profile (rollback path).
 */
export function getProfileMarketBlendWeight(method, leagueId = null) {
  const base = getLeagueParams(leagueId).blendWeight;
  let adjusted = base;
  if (method === "strength-ratings" || method === "advanced-teamstats" || method === "modular-engine") {
    adjusted = base + 0.05;
  } else if (method === "standings") {
    adjusted = base - 0.08;
  }
  return Math.max(0.35, Math.min(0.9, adjusted));
}

/**
 * Blend weight: a numeric MODEL_MARKET_BLEND_WEIGHT wins (clamped to
 * [MODEL_MARKET_BLEND_MIN_WEIGHT, 0.92]; 0 = market-only); "profile" restores
 * the legacy per-league weights; anything else — unset, empty, garbage — is the
 * promoted weight, so a typo can never silently roll the model back.
 */
export function getModelMarketBlendWeight(method, leagueId = null) {
  const raw = process.env.MODEL_MARKET_BLEND_WEIGHT;
  if (raw !== undefined && raw !== "") {
    if (String(raw).trim().toLowerCase() === PROFILE_BLEND_ENV) return getProfileMarketBlendWeight(method, leagueId);
    const n = Number(raw);
    if (Number.isFinite(n)) return Math.max(MODEL_MARKET_BLEND_MIN_WEIGHT, Math.min(0.92, n));
  }
  return PROMOTED_MODEL_MARKET_BLEND_WEIGHT;
}
