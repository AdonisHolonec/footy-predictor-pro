import webpush from "web-push";

/**
 * Delivers one payload to a list of push_subscriptions rows (migration 075).
 *
 *  - 404 / 410 from the push service: the endpoint is gone for good — delete it.
 *  - Any other failure: count it on the row; the subscription stays.
 *  - Success: reset the failure count and stamp last_success_at.
 *
 * Without `supabase` (the alert that the database is down) nothing is recorded.
 *
 * Never throws: bookkeeping failures are logged without row data, and the
 * caller gets counts it can report.
 */

/** Messages are a digest, not a live alert: drop them if undelivered for 6 hours. */
const PUSH_TTL_SECONDS = 6 * 60 * 60;
const GONE_STATUSES = new Set([404, 410]);
/** web-push sets no timeout by default: one silent endpoint must not stall a cron. */
const SEND_TIMEOUT_MS = 10_000;
/** Consecutive failures after which an endpoint is treated as dead and deleted. */
export const MAX_CONSECUTIVE_FAILURES = 5;
const SEND_CONCURRENCY = 10;

export const defaultSendNotification = (subscription, payload, options) =>
  webpush.sendNotification(subscription, payload, options);

async function bookkeep(promise) {
  try {
    const { error } = await promise;
    if (error) console.warn("[push.bookkeeping_failed]", error.message || "db_error");
  } catch (error) {
    console.warn("[push.bookkeeping_failed]", error?.message || "db_error");
  }
}

export async function sendToSubscriptions({
  supabase,
  subscriptions,
  payload,
  vapid,
  sendNotification = defaultSendNotification,
  ttlSeconds = PUSH_TTL_SECONDS
}) {
  const body = JSON.stringify(payload);
  const options = {
    TTL: ttlSeconds,
    // Every message here is news for a person, shown on the lock screen. "normal" lets a
    // phone hold it back to save power: on 2027-01-01 a new ticket showed minutes late.
    urgency: "high",
    timeout: SEND_TIMEOUT_MS,
    vapidDetails: { subject: vapid.subject, publicKey: vapid.publicKey, privateKey: vapid.privateKey }
  };
  const result = { sent: 0, removed: 0, failed: 0 };
  const record = async (change) => {
    if (supabase) await bookkeep(change(supabase.from("push_subscriptions")));
  };

  const deliver = async (row) => {
    const subscription = { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } };
    try {
      await sendNotification(subscription, body, options);
      result.sent += 1;
      await record((table) =>
        table.update({ failure_count: 0, last_success_at: new Date().toISOString() }).eq("endpoint", row.endpoint)
      );
    } catch (error) {
      const failures = (Number(row.failure_count) || 0) + 1;
      if (!GONE_STATUSES.has(Number(error?.statusCode))) {
        result.failed += 1;
        console.warn("[push.send_failed]", Number(error?.statusCode) || "network");
      }
      if (GONE_STATUSES.has(Number(error?.statusCode)) || failures >= MAX_CONSECUTIVE_FAILURES) {
        result.removed += 1;
        await record((table) => table.delete().eq("endpoint", row.endpoint));
      } else {
        await record((table) => table.update({ failure_count: failures }).eq("endpoint", row.endpoint));
      }
    }
  };

  const queue = [...(subscriptions || [])];
  const worker = async () => {
    while (queue.length) await deliver(queue.shift());
  };
  await Promise.all(Array.from({ length: Math.min(SEND_CONCURRENCY, queue.length) }, worker));
  return result;
}
