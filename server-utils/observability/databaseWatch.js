/**
 * Tells the owner's phone when the database stops answering, and when it is back.
 *
 * Why it exists: on 2027-01-01 the database was down from 08:01 to 14:04 and nobody was told.
 * The outside check (.github/workflows/daily-health.yml) ran hours late that day, after the
 * restart. This one rides the quarter-hourly slot, which Vercel starts on time.
 *
 * The phones' push addresses live in the database that is down, so every healthy look keeps a
 * copy of them in KV. Only the accounts in OUTAGE_ALERT_USER_IDS are told.
 */

import { PUSH_LEVEL } from "../push/pushLevel.js";
import { read } from "../push/pushRecipients.js";
import { defaultSendNotification, sendToSubscriptions } from "../push/pushSender.js";

const PHONES_KEY = "footy_db_watch:phones";
const DOWN_SINCE_KEY = "footy_db_watch:down_since";
const TOLD_KEY = "footy_db_watch:told";
const KEEP_SEC = 30 * 86_400;
/** While it stays down the message is repeated: one push at night is easily missed. */
const REPEAT_SEC = 2 * 3600;
const PROBE_TIMEOUT_MS = 10_000;
/** One slow answer is not an outage. */
const RETRY_AFTER_MS = 20_000;

const clock = new Intl.DateTimeFormat("ro-RO", { timeZone: "Europe/Bucharest", hour: "2-digit", minute: "2-digit" });
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function buildDatabaseDownPayload(since) {
  return {
    title: "⚠️ Baza de date nu răspunde",
    body: `Nu răspunde de la ${clock.format(since)}.\nÎn Supabase: Project Settings → General → Restart project (nu Pause).`,
    url: "/",
    tag: "database-status",
    level: PUSH_LEVEL.INFO
  };
}

export function buildDatabaseBackPayload(since, now) {
  const minutes = Math.max(1, Math.round((now - since) / 60_000));
  const hours = Math.floor(minutes / 60);
  const lasted = [hours && `${hours} h`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(" ");
  return {
    title: "✅ Baza de date răspunde din nou",
    body: `Nu a răspuns aproximativ ${lasted}.`,
    url: "/",
    tag: "database-status",
    level: PUSH_LEVEL.INFO
  };
}

/** The phones to tell, or null when the database cannot say. */
async function askDatabase(supabase, userIds) {
  try {
    return await read(
      supabase
        .from("push_subscriptions")
        .select("user_id, endpoint, p256dh, auth, failure_count")
        .in("user_id", userIds)
        .abortSignal(AbortSignal.timeout(PROBE_TIMEOUT_MS)),
      "push_subscriptions"
    );
  } catch (error) {
    console.warn("[database_watch.no_answer]", error?.message || "unknown_error");
    return null;
  }
}

/** Cron entry point. Never throws. `down` tells the caller not to lean on the database now. */
export async function runDatabaseWatchSafely({
  kv,
  supabase,
  getVapidConfig,
  sendNotification = defaultSendNotification,
  env = process.env,
  now = Date.now,
  wait = pause
}) {
  try {
    const userIds = String(env.OUTAGE_ALERT_USER_IDS || "").split(",").map((id) => id.trim()).filter(Boolean);
    if (!userIds.length || !supabase) return { skipped: true, reason: "not_configured" };

    let phones = await askDatabase(supabase, userIds);
    if (!phones) {
      await wait(RETRY_AFTER_MS);
      phones = await askDatabase(supabase, userIds);
    }
    const down = !phones;
    // No bookkeeping while it is down: those writes would hang on the same database.
    const tell = async (subscriptions, payload) => {
      const vapid = getVapidConfig();
      if (!vapid || !subscriptions?.length) return { sent: 0 };
      return sendToSubscriptions({ supabase: down ? null : supabase, subscriptions, payload, vapid, sendNotification });
    };

    if (!down) {
      await kv.set(PHONES_KEY, phones, { ex: KEEP_SEC });
      const since = Number(await kv.get(DOWN_SINCE_KEY));
      if (!since) return { ok: true, down };
      // Forgotten before telling: two overlapping runs must not both speak.
      if (!(await kv.del(DOWN_SINCE_KEY))) return { ok: true, down };
      await kv.del(TOLD_KEY);
      return { ok: true, down, back: true, ...(await tell(phones, buildDatabaseBackPayload(since, now()))) };
    }

    await kv.set(DOWN_SINCE_KEY, now(), { nx: true, ex: KEEP_SEC });
    if (!(await kv.set(TOLD_KEY, 1, { nx: true, ex: REPEAT_SEC }))) return { ok: true, down, told: false };
    const since = Number(await kv.get(DOWN_SINCE_KEY)) || now();
    const delivery = await tell(await kv.get(PHONES_KEY), buildDatabaseDownPayload(since));
    // No phone heard it: the next look tries again.
    if (!delivery.sent) await kv.del(TOLD_KEY);
    return { ok: true, down, told: delivery.sent > 0, ...delivery };
  } catch (error) {
    console.warn("[database_watch.failed]", error?.message || "unknown_error");
    return { ok: false, error: error?.message || "database_watch_failed" };
  }
}
