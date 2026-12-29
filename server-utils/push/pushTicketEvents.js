/**
 * Ticket push events — one notification to every subscribed, non-blocked user:
 *
 *   published  the admin released a GLOBAL ticket (publishGlobalTicket)
 *   won        a published GLOBAL ticket settled as won (history sync cron)
 *
 * Both events happen exactly once per ticket by construction — publishing is
 * guarded by `published_at IS NULL`, and a settlement write happens only on a
 * status change — so no dispatch log is needed to avoid repeats.
 *
 * Published GLOBAL tickets are readable by every signed-in user (068 RLS), so
 * there is no tier filter. The text gives the ticket's shape and odds only,
 * never its picks: a lock-screen preview is not the ticket.
 */

import { defaultSendNotification, sendToSubscriptions } from "./pushSender.js";
import { PUSH_LEVEL } from "./pushLevel.js";
import { chunks, groupBy, readAllSubscriptions, readInChunks } from "./pushRecipients.js";

export const TICKETS_URL = "/workspace/tickets";
/** Devices handed to one sendToSubscriptions call; the deadline is checked between batches. */
const SEND_BATCH = 200;
/** From these odds up, a won ticket is top news. */
const TOP_ODDS = 10;

function ticketShape(bet) {
  const n = Number(bet?.variant);
  const k = Number(bet?.system_k);
  if (bet?.bet_kind === "system" && Number.isFinite(k) && k > 0) return `Sistem ${k}/${n}`;
  return `Combo ${n} meciuri`;
}

function formatOdds(value) {
  const odds = Number(value);
  return value != null && Number.isFinite(odds) && odds > 1 ? odds.toFixed(2) : null;
}

/** The odds belong in the title: it is the only part a phone draws in bold. */
const withOdds = (title, odds) => (odds ? `${title}, cota ${odds}` : title);

export function buildTicketPublishedPayload(bet) {
  const odds = formatOdds(bet?.total_odds);
  const shape = ticketShape(bet);
  return {
    title: withOdds("🎟️ Bilet nou", odds),
    body: `${shape}\nVezi selecțiile în aplicație.`,
    url: TICKETS_URL,
    tag: `ticket-published-${bet?.id}`,
    level: PUSH_LEVEL.INFO
  };
}

export function buildTicketWonPayload(bet) {
  const odds = formatOdds(bet?.settled_total_odds) ?? formatOdds(bet?.total_odds);
  const shape = ticketShape(bet);
  // The odds as shown, so the level never contradicts the title.
  const top = Number(odds) >= TOP_ODDS;
  return {
    title: withOdds(`${top ? "🏆" : "🎟️"} Bilet câștigător`, odds),
    body: `✅ Biletul ${shape} a ieșit\nVezi-l complet în aplicație.`,
    url: TICKETS_URL,
    tag: `ticket-won-${bet?.id}`,
    level: top ? PUSH_LEVEL.TOP : PUSH_LEVEL.WIN
  };
}

const PAYLOAD_BUILDERS = {
  published: buildTicketPublishedPayload,
  won: buildTicketWonPayload
};

/**
 * Send one payload to every device of every subscribed user whose profile
 * exists and is not blocked. Users with no profile row get nothing.
 */
export async function broadcastPush({
  supabase,
  vapid,
  payload,
  sendNotification = defaultSendNotification,
  deadlineAt = Infinity
}) {
  const result = { users: 0, devices: 0, removed: 0, failed: 0 };

  const subs = await readAllSubscriptions(supabase);
  if (!subs.length) return result;
  const subsByUser = groupBy(subs, "user_id");

  const profiles = await readInChunks(
    [...subsByUser.keys()],
    (ids) => supabase.from("profiles").select("user_id, is_blocked").in("user_id", ids),
    "profiles"
  );
  const eligible = profiles.filter((p) => p.is_blocked !== true).map((p) => String(p.user_id));
  result.users = eligible.length;
  const targets = eligible.flatMap((userId) => subsByUser.get(userId) || []);

  for (const batch of chunks(targets, SEND_BATCH)) {
    // Never outlive the request that triggered it; unsent devices simply miss this one.
    if (Date.now() >= deadlineAt) {
      result.truncated = true;
      break;
    }
    const delivery = await sendToSubscriptions({ supabase, subscriptions: batch, payload, vapid, sendNotification });
    result.devices += delivery.sent;
    result.removed += delivery.removed;
    result.failed += delivery.failed;
  }
  return result;
}

/**
 * Entry point for the publish handler and the settlement cron: never throws, so
 * a push failure can never fail a publish or a settlement run.
 *
 * @param {{ kind: "published"|"won", bet: object }} event
 * @param {{ getVapidConfig: Function, getSupabaseAdmin: Function, sendNotification?: Function, deadlineAt?: number }} deps
 */
export async function notifyTicketEventSafely({ kind, bet } = {}, deps = {}) {
  const { getVapidConfig, getSupabaseAdmin, sendNotification, deadlineAt } = deps;
  try {
    const build = PAYLOAD_BUILDERS[kind];
    if (!build) return { skipped: true, reason: "unknown_kind" };
    if (bet?.bet_type !== "GLOBAL" || !bet?.published_at) return { skipped: true, reason: "not_published_global" };
    const vapid = getVapidConfig();
    if (!vapid) return { skipped: true, reason: "push_not_configured" };
    const supabase = getSupabaseAdmin();
    if (!supabase) return { skipped: true, reason: "supabase_not_configured" };
    const result = await broadcastPush({ supabase, vapid, payload: build(bet), sendNotification, deadlineAt });
    return { ok: true, kind, ...result };
  } catch (error) {
    console.warn("[push.ticket_event_failed]", kind, error?.message || "unknown_error");
    return { ok: false, kind, error: error?.message || "push_ticket_event_failed" };
  }
}

/**
 * Announce every ticket the settlement run just moved to WON (its `wonGlobal`),
 * one notification each, sequentially. Never throws; empty input reads nothing.
 */
export async function announceWonTickets(wonTickets, deps = {}) {
  const results = [];
  for (const bet of Array.isArray(wonTickets) ? wonTickets : []) {
    results.push(await notifyTicketEventSafely({ kind: "won", bet }, deps));
  }
  return results;
}
