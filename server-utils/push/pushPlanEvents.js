/**
 * Plan push events, for the one user they concern:
 *
 *   changed  the admin gave, extended, shortened or ended a plan (PATCH /api/admin)
 *   ended    a paid plan, the free days or bonus Ultra days ran out (hourly cron, daytime only)
 *
 * Service messages about the account, so no notification preference mutes them: a user who
 * wants none turns push off on the device. Blocked accounts get nothing.
 */

import { PUSH_LEVEL } from "./pushLevel.js";
import { FREE_DAYS_LIMIT, USER_TIERS, resolveEffectiveTierFromProfile } from "../accessTier.js";
import { loadActiveBonusUntil } from "../entitlement.js";
import { groupBy, read, readAllSubscriptions, readInChunks } from "./pushRecipients.js";
import { defaultSendNotification, sendToSubscriptions } from "./pushSender.js";

export const ACCOUNT_URL = "/workspace/account";
const DAY_MS = 86_400_000;
/** How far back the cron looks: covers the night and a missed run, never an old expiry. */
export const ENDED_LOOKBACK_MS = 2 * DAY_MS;
/** Outlives the lookback, so the same end can never be announced twice. */
const CLAIM_TTL_SEC = 7 * 86_400;
/** Unlike a digest, this still matters if the phone was off for a day. */
const PLAN_TTL_SEC = 3 * 86_400;

const PLAN_NAME = { [USER_TIERS.PREMIUM]: "Premium", [USER_TIERS.ULTRA]: "Ultra" };
const ASK_ADMIN = "contactează administratorul.";

const dayText = (iso) =>
  new Intl.DateTimeFormat("ro-RO", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Bucharest" }).format(new Date(iso));

const payload = (title, body) => ({ title, body, url: ACCOUNT_URL, tag: "plan", level: PUSH_LEVEL.INFO });

/** The paid plan a profile row holds right now: its name and end, or null when there is none. */
function activePlan(row) {
  const info = resolveEffectiveTierFromProfile({ tier: row?.tier, subscription_expires_at: row?.subscription_expires_at });
  if (!info.hasActiveSubscription || !PLAN_NAME[info.requestedTier]) return null;
  return { name: PLAN_NAME[info.requestedTier], until: info.subscriptionExpiresAt };
}

/** What to tell the user after an admin edit, or null when nothing changed for them. */
export function buildPlanChangedPayload(before, after) {
  const was = activePlan(before);
  const now = activePlan(after);
  if (!now) {
    return was ? payload(`Planul ${was.name} s-a încheiat`, `Pentru un abonament nou, ${ASK_ADMIN}`) : null;
  }
  const validity = now.until ? `Este activ până pe ${dayText(now.until)}.` : "Este activ fără dată de expirare.";
  if (!was || was.name !== now.name) return payload(`Ai planul ${now.name}`, validity);
  if (was.until === now.until) return null;
  const end = (plan) => (plan.until ? Date.parse(plan.until) : Infinity);
  return payload(end(now) > end(was) ? `Planul ${now.name} a fost prelungit` : `Planul ${now.name} are o dată nouă`, validity);
}

/**
 * What ran out last for this user, if that was within the lookback; null otherwise.
 * @param {string|null} bonusEnd end of their last bonus Ultra days
 */
export function recentlyEnded(profile, now, bonusEnd = null) {
  const own = ownAccessEnded(profile, now);
  const endedAt = Date.parse(bonusEnd ?? "");
  const bonus = isRecent(endedAt, now) ? { endedAt, paid: null, bonus: true } : null;
  return !own || (bonus && bonus.endedAt > own.endedAt) ? bonus : own;
}

const isRecent = (endedAt, now) => Number.isFinite(endedAt) && endedAt <= now && endedAt > now - ENDED_LOOKBACK_MS;

function ownAccessEnded(profile, now) {
  const paid = PLAN_NAME[String(profile?.tier || "").toLowerCase()] ?? null;
  // Admins use the app without a plan, so the free days mean nothing to them.
  if (!paid && profile?.role === "admin") return null;
  const endedAt = paid
    ? Date.parse(profile.subscription_expires_at ?? "")
    : Date.parse(profile?.created_at ?? "") + FREE_DAYS_LIMIT * DAY_MS;
  return isRecent(endedAt, now) ? { endedAt, paid } : null;
}

/** @param {{ paid: string|null, bonus?: boolean }} ended @param {boolean} freeLeft the free days are still running */
export function buildPlanEndedPayload({ paid, bonus = false }, freeLeft = false) {
  if (bonus) {
    return payload("Zilele Ultra gratuite s-au încheiat", freeLeft ? "Rămâi cu planul Free." : `Pentru un abonament, ${ASK_ADMIN}`);
  }
  return paid
    ? payload(`Planul ${paid} a expirat`, `Ca să îl prelungești, ${ASK_ADMIN}`)
    : payload("Perioada gratuită s-a încheiat", `Pentru un abonament, ${ASK_ADMIN}`);
}

const SUBSCRIPTION_COLUMNS = "endpoint, p256dh, auth, failure_count";

function readyDeps({ getVapidConfig, getSupabaseAdmin, sendNotification = defaultSendNotification }) {
  const vapid = getVapidConfig();
  if (!vapid) return { skipped: true, reason: "push_not_configured" };
  const supabase = getSupabaseAdmin();
  if (!supabase) return { skipped: true, reason: "supabase_not_configured" };
  return { vapid, supabase, sendNotification };
}

/**
 * After an admin edit. Never throws: the edit is saved whether or not a phone hears of it.
 * @param {{ userId: string, before: object|null, after: object|null }} change profile rows
 */
export async function notifyPlanChangedSafely({ userId, before, after }, deps) {
  try {
    if (!before || !after || after.is_blocked === true) return { skipped: true, reason: "not_applicable" };
    const message = buildPlanChangedPayload(before, after);
    if (!message) return { skipped: true, reason: "nothing_changed" };
    const ready = readyDeps(deps);
    if (ready.skipped) return ready;
    const subscriptions = await read(
      ready.supabase.from("push_subscriptions").select(SUBSCRIPTION_COLUMNS).eq("user_id", userId),
      "push_subscriptions"
    );
    return { ok: true, ...(await sendToSubscriptions({ ...ready, subscriptions, payload: message, ttlSeconds: PLAN_TTL_SEC })) };
  } catch (error) {
    console.warn("[push.plan_changed_failed]", error?.message || "unknown_error");
    return { ok: false, error: error?.message || "push_plan_changed_failed" };
  }
}

/** Every subscribed user whose access ran out since the lookback, each end announced once. */
export async function runPlanEndedSafely(deps) {
  const { kv, now = Date.now(), loadBonusUntil = loadActiveBonusUntil } = deps;
  try {
    const ready = readyDeps(deps);
    if (ready.skipped) return ready;
    const { supabase } = ready;
    const result = { due: 0, notified: 0, devices: 0, failed: 0 };

    const subsByUser = groupBy(await readAllSubscriptions(supabase), "user_id");
    if (!subsByUser.size) return { ok: true, ...result };
    const profiles = await readInChunks(
      [...subsByUser.keys()],
      (ids) =>
        supabase
          .from("profiles")
          .select("user_id, role, tier, subscription_expires_at, premium_trial_activated_at, ultra_trial_activated_at, created_at, is_blocked")
          .in("user_id", ids),
      "profiles"
    );

    const bonuses = groupBy(
      await readInChunks(
        [...subsByUser.keys()],
        (ids) =>
          supabase
            .from("time_grants")
            .select("user_id, effective_until")
            .in("user_id", ids)
            .is("revoked_at", null)
            .gt("effective_until", new Date(now - ENDED_LOOKBACK_MS).toISOString())
            .lte("effective_until", new Date(now).toISOString())
            .order("effective_until", { ascending: true }),
        "time_grants"
      ),
      "user_id"
    );

    for (const profile of profiles) {
      const userId = String(profile.user_id);
      const bonusEnd = bonuses.get(userId)?.at(-1).effective_until ?? null;
      const ended = profile.is_blocked === true ? null : recentlyEnded(profile, now, bonusEnd);
      if (!ended) continue;
      // A trial or a bonus still running means nothing has ended for them yet.
      const access = resolveEffectiveTierFromProfile(profile, await loadBonusUntil(userId, { supabase }));
      if (access.effectiveTier !== USER_TIERS.FREE) continue;
      result.due += 1;

      // Claimed before sending: two overlapping runs must not both speak.
      const claim = `footy_push_plan_ended:${userId}:${ended.endedAt}`;
      if (!(await kv.set(claim, 1, { nx: true, ex: CLAIM_TTL_SEC }))) continue;
      const delivery = await sendToSubscriptions({
        ...ready,
        subscriptions: subsByUser.get(userId),
        payload: buildPlanEndedPayload(ended, !access.freeExpired),
        ttlSeconds: PLAN_TTL_SEC
      });
      result.devices += delivery.sent;
      result.failed += delivery.failed;
      if (delivery.sent > 0) result.notified += 1;
      // Nobody heard it: leave it for the next run.
      else await kv.del(claim);
    }
    return { ok: true, ...result };
  } catch (error) {
    console.warn("[push.plan_ended_failed]", error?.message || "unknown_error");
    return { ok: false, error: error?.message || "push_plan_ended_failed" };
  }
}
