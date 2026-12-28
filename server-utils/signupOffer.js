/**
 * The sign-up offer (migration 078): what the public pages and the admin panel may know
 * about it. The grant itself is made by the database when an email is confirmed; nothing
 * here gives anybody anything.
 */

import { logWarn } from "./observability/logger.js";

/** Short: the number of places left is shown to people deciding whether to sign up. */
const CDN_SECONDS = 60;

/** @returns {Promise<{days: number, places: number, left: number, open: boolean}|null>} null when no offer was ever set up */
export async function readSignupOffer(supabase) {
  const { data, error } = await supabase.rpc("signup_campaign_status");
  if (error) throw new Error(`signup_campaign_status: ${error.message}`);
  const row = Array.isArray(data) ? data[0] : data;
  return row ? { days: row.days, places: row.max_users, left: row.seats_left, open: row.open === true } : null;
}

/** GET /api/backtest?view=signup-offer (public, counts only). */
export async function handleSignupOffer(res, { supabase }) {
  try {
    if (!supabase) throw new Error("supabase_not_configured");
    const offer = await readSignupOffer(supabase);
    res.setHeader("Cache-Control", `public, s-maxage=${CDN_SECONDS}`);
    return res.status(200).json({ ok: true, offer });
  } catch (error) {
    // The pages show no offer rather than one we cannot vouch for.
    logWarn("signup_offer.failed", { error: error?.message });
    res.setHeader("Cache-Control", "no-store");
    return res.status(503).json({ ok: false });
  }
}
