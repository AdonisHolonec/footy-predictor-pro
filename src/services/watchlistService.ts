/**
 * Watchlist persistence (migration 072, public.user_watchlist).
 *
 * The browser talks to PostgREST directly with the user's JWT: there is no API
 * route (the Hobby plan is at its 12-function ceiling) and RLS restricts every
 * statement to the caller's own rows. Each function reports failure instead of
 * throwing, so the UI can keep working on its local copy.
 */
import { supabase, type SlimSupabaseClient } from "../utils/supabaseClient";

/** Same bound useUiPrefs has always applied locally; the database refuses past 200. */
export const WATCHLIST_LIMIT = 80;

/** Database-side ceiling (migration 072). Reads cover it so nothing is invisible. */
export const WATCHLIST_DB_CAP = 200;

const TABLE = "user_watchlist";

type Client = SlimSupabaseClient | null;

function validIds(ids: number[]): number[] {
  return Array.from(new Set(ids.filter((id) => Number.isInteger(id) && id > 0)));
}

/** Local order first (what the user sees), then ids only the account has. Uncapped. */
export function mergeWatchlist(local: number[], remote: number[]): number[] {
  return Array.from(new Set([...local, ...remote]));
}

/** The caller's watchlist, newest first. `null` means sync is unavailable right now. */
export async function fetchWatchlist(userId: string, client: Client = supabase): Promise<number[] | null> {
  if (!client || !userId) return null;
  try {
    const { data, error } = await client
      .from(TABLE)
      .select("fixture_id")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .order("fixture_id", { ascending: false })
      .limit(WATCHLIST_DB_CAP);
    if (error || !Array.isArray(data)) return null;
    return validIds((data as Array<{ fixture_id: number | string }>).map((r) => Number(r.fixture_id)));
  } catch {
    return null;
  }
}

/** Idempotent add (ON CONFLICT DO NOTHING). */
export async function addToWatchlist(userId: string, fixtureIds: number[], client: Client = supabase): Promise<boolean> {
  const ids = validIds(fixtureIds);
  if (ids.length === 0) return true;
  if (!client || !userId) return false;
  try {
    const { error } = await client.from(TABLE).upsert(
      ids.map((fixtureId) => ({ user_id: userId, fixture_id: fixtureId })),
      { onConflict: "user_id,fixture_id", ignoreDuplicates: true }
    );
    return !error;
  } catch {
    return false;
  }
}

export async function removeFromWatchlist(
  userId: string,
  fixtureIds: number[],
  client: Client = supabase
): Promise<boolean> {
  const ids = validIds(fixtureIds);
  if (ids.length === 0) return true;
  if (!client || !userId) return false;
  try {
    const { error } = await client.from(TABLE).delete().eq("user_id", userId).in("fixture_id", ids);
    return !error;
  } catch {
    return false;
  }
}
