import webpush from "web-push";

/**
 * Delivers one payload to a list of push_subscriptions rows (migration 075).
 *
 *  - 404 / 410 from the push service: the endpoint is gone for good — delete it.
 *  - Any other failure: count it on the row; the subscription stays.
 *  - Success: reset the failure count and stamp last_success_at.
 *
 * Never throws: bookkeeping failures are logged without row data, and the
 * caller gets counts it can report.
 */

/** Messages are a digest, not a live alert: drop them if undelivered for 6 hours. */
const PUSH_TTL_SECONDS = 6 * 60 * 60;
const GONE_STATUSES = new Set([404, 410]);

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
  sendNotification = defaultSendNotification
}) {
  const body = JSON.stringify(payload);
  const options = {
    TTL: PUSH_TTL_SECONDS,
    urgency: "normal",
    vapidDetails: { subject: vapid.subject, publicKey: vapid.publicKey, privateKey: vapid.privateKey }
  };
  const result = { sent: 0, removed: 0, failed: 0 };

  for (const row of subscriptions || []) {
    const subscription = { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } };
    try {
      await sendNotification(subscription, body, options);
      result.sent += 1;
      await bookkeep(
        supabase
          .from("push_subscriptions")
          .update({ failure_count: 0, last_success_at: new Date().toISOString() })
          .eq("endpoint", row.endpoint)
      );
    } catch (error) {
      if (GONE_STATUSES.has(Number(error?.statusCode))) {
        result.removed += 1;
        await bookkeep(supabase.from("push_subscriptions").delete().eq("endpoint", row.endpoint));
      } else {
        result.failed += 1;
        console.warn("[push.send_failed]", Number(error?.statusCode) || "network");
        await bookkeep(
          supabase
            .from("push_subscriptions")
            .update({ failure_count: (Number(row.failure_count) || 0) + 1 })
            .eq("endpoint", row.endpoint)
        );
      }
    }
  }
  return result;
}
