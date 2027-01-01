import { SETTINGS_URL, buildAlertEmail, rowPrice, selectAlerts } from "../../server-utils/alertEmail.js";
import { CONTACT_EMAIL } from "../../server-utils/contact.js";
import { isAuthorizedCronOrInternalRequest } from "../../server-utils/cronRequestAuth.js";
import { loadEntitlement } from "../../server-utils/entitlement.js";
import { read, readInChunks } from "../../server-utils/push/pushRecipients.js";
import { assertSupabaseConfigured, getSupabaseAdmin } from "../../server-utils/supabaseAdmin.js";

const HOUR = 60 * 60 * 1000;
/** A match is re-saved many times before kickoff: remember what was announced for a week. */
const LOG_LOOKBACK_HOURS = 24 * 7;
const MAX_PREDICTIONS = 800;

/** Promoted columns only: bulk reads of raw_payload have exhausted the database before. */
const COLUMNS =
  "fixture_id, league_id, league_name, home_team, away_team, kickoff_at, recommended_pick, recommended_family, recommended_period, recommended_scope, recommended_book_line, recommended_confidence, recommended_odd, prob_1, prob_x, prob_2";

async function sendEmail({ to, subject, html, text }) {
  const apiKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.NOTIFY_FROM_EMAIL;
  if (!apiKey || !fromEmail) {
    return { ok: false, reason: "Lipsesc RESEND_API_KEY sau NOTIFY_FROM_EMAIL." };
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: fromEmail,
      to: [to],
      reply_to: CONTACT_EMAIL,
      subject,
      html,
      text,
      headers: { "List-Unsubscribe": `<${SETTINGS_URL}>` }
    })
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Trimiterea prin Resend a eșuat: ${detail || response.status}`);
  }
  return { ok: true };
}

async function getUserEmail(supabase, userId) {
  const { data, error } = await supabase.auth.admin.getUserById(userId);
  if (error) throw error;
  return data?.user?.email || null;
}

/** How many bookmakers stand behind the price: kept only in raw_payload, so read only for prices that look good. */
async function withBookmakers(supabase, rows) {
  const ids = rows.filter((row) => rowPrice(row)?.status === "edge").map((row) => row.fixture_id);
  const counts = await readInChunks(
    ids,
    (chunk) => supabase.from("predictions_history").select("fixture_id, books:payload_core->recommended->bookmakersUsed").in("fixture_id", chunk),
    "predictions_history"
  );
  const byId = new Map(counts.map((row) => [Number(row.fixture_id), row.books]));
  return rows.map((row) => ({ ...row, bookmakers_used: byId.get(Number(row.fixture_id)) ?? null }));
}

/** Email alerts, called by the external scheduler. At most one email per person and call. */
export default async function handler(req, res) {
  if (req.method && req.method !== "GET" && req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Metodă nepermisă." });
  }
  if (!isAuthorizedCronOrInternalRequest(req)) {
    return res.status(401).json({ ok: false, error: "Cerere de notificări neautorizată." });
  }
  const config = assertSupabaseConfigured();
  if (!config.ok) {
    return res.status(500).json({ ok: false, error: config.error });
  }
  const supabase = getSupabaseAdmin();

  try {
    const now = Date.now();
    const hours = Math.max(1, Math.min(Number(req.query.hours) || 8, 48));
    const result = { ok: true, usersProcessed: 0, notificationsSent: 0, notificationsSkipped: 0, windowHours: hours };

    const profiles = (
      await read(
        supabase
          .from("profiles")
          .select("user_id, favorite_leagues, notify_safe, notify_value")
          .eq("is_blocked", false)
          .eq("onboarding_completed", true)
          .eq("notify_email", true)
          .not("notify_email_consent_at", "is", null),
        "profiles"
      )
    ).filter((p) => Array.isArray(p.favorite_leagues) && p.favorite_leagues.length > 0 && (p.notify_safe || p.notify_value));
    if (!profiles.length) return res.status(200).json(result);

    const rows = await withBookmakers(
      supabase,
      await read(
        supabase
          .from("predictions_history")
          .select(COLUMNS)
          .gte("saved_at", new Date(now - hours * HOUR).toISOString())
          .gt("kickoff_at", new Date(now).toISOString())
          .order("kickoff_at", { ascending: true })
          .limit(MAX_PREDICTIONS),
        "predictions_history"
      )
    );
    if (!rows.length) return res.status(200).json(result);

    const logs = await readInChunks(
      profiles.map((p) => p.user_id),
      (ids) =>
        supabase
          .from("notification_dispatch_log")
          .select("user_id, fixture_id, notification_type")
          .eq("channel", "email")
          .eq("status", "sent")
          .in("user_id", ids)
          .gte("created_at", new Date(now - LOG_LOOKBACK_HOURS * HOUR).toISOString()),
      "notification_dispatch_log"
    );

    for (const profile of profiles) {
      const userId = profile.user_id;
      const sent = new Set(logs.filter((l) => l.user_id === userId).map((l) => `${Number(l.fixture_id)}:${l.notification_type}`));
      const items = selectAlerts({ profile, rows, sent, now });
      if (!items.length) continue;

      let status = "error";
      let detail = null;
      try {
        // A plan that has ended does not keep receiving picks by email.
        const { profile: account, tierInfo } = await loadEntitlement(userId, { supabase });
        if (tierInfo?.freeExpired && String(account?.role).toLowerCase() !== "admin") continue;
        const email = await getUserEmail(supabase, userId);
        if (!email) continue;
        const outcome = await sendEmail({ to: email, ...buildAlertEmail(items) });
        status = outcome.ok ? "sent" : "skipped";
        detail = outcome.reason || null;
      } catch (error) {
        detail = String(error?.message || "Trimiterea notificărilor a eșuat").slice(0, 500);
      }

      result.usersProcessed += 1;
      if (status === "sent") result.notificationsSent += items.length;
      else result.notificationsSkipped += items.length;

      const { error: logError } = await supabase.from("notification_dispatch_log").upsert(
        items.flatMap(({ row, types }) =>
          types.map((type) => ({ user_id: userId, fixture_id: Number(row.fixture_id), notification_type: type, channel: "email", status, detail }))
        ),
        { onConflict: "user_id,fixture_id,notification_type,channel" }
      );
      if (logError) throw logError;
    }

    return res.status(200).json(result);
  } catch (error) {
    return res.status(500).json({ ok: false, error: error?.message || "Expedierea notificărilor a eșuat." });
  }
}
