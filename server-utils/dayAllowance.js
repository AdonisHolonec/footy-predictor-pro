/**
 * How many matches a plan includes, counted for each day of matches (accessTier
 * tierDailyLimit): fifty for today, fifty for tomorrow. What counts is what the account
 * already has for that day, however it got there, so opening a day, generating it and
 * generating it again all draw on the same places and a match is never paid for twice.
 */
import { USER_TIERS, tierDailyActionLimit, tierDailyLimit } from "./accessTier.js";
import { read, readInChunks } from "./push/pushRecipients.js";
import { peekWarmPredictUsage } from "./userDailyWarmPredictUsage.js";

/** No calendar day in Bucharest reaches further than this from any moment inside it, clock change included. */
const DAY_REACH_MS = 26 * 60 * 60 * 1000;

/** The matches calculated around a moment, and which of them the account already has. */
export async function matchesAround(supabase, userId, around) {
  const rows = await read(
    supabase
      .from("predictions_history")
      .select("fixture_id, league_id, kickoff_at, recommended_odd")
      .gte("kickoff_at", new Date(around - DAY_REACH_MS).toISOString())
      .lte("kickoff_at", new Date(around + DAY_REACH_MS).toISOString())
      .limit(1000),
    "predictions_history"
  );
  const linked = await readInChunks(
    rows.map((row) => row.fixture_id),
    (ids) => supabase.from("user_prediction_fixtures").select("fixture_id").eq("user_id", userId).in("fixture_id", ids),
    "user_prediction_fixtures"
  );
  return { rows, linkedIds: new Set(linked.map((l) => Number(l.fixture_id))) };
}

/**
 * Which matches of a day a run may calculate: the ones the account has already, and new
 * ones while the day still has places. `full` says that some had to stay out.
 *
 * @param {object} opts
 * @param {Array<string|number>} opts.leagueIds
 * @param {Array<object>} opts.fixtures the provider's fixtures of the day
 * @param {Set<number>} opts.linkedIds matches the account already has
 * @param {number} opts.limit the plan's matches for a day
 */
export function pickDayFixtures({ leagueIds, fixtures, linkedIds, limit }) {
  const idOf = (fx) => Number(fx?.fixture?.id) || 0;
  let places = limit - fixtures.filter((fx) => linkedIds.has(idOf(fx))).length;
  const allowed = new Set();
  let full = false;
  for (const leagueId of leagueIds) {
    for (const fx of fixtures) {
      const id = idOf(fx);
      if (!id || String(fx?.league?.id) !== String(leagueId) || allowed.has(String(id))) continue;
      if (linkedIds.has(id)) allowed.add(String(id));
      else if (places > 0) {
        allowed.add(String(id));
        places -= 1;
      } else full = true;
    }
  }
  return { allowed, full };
}

/**
 * What the account page and the Generate button need. `predictCount` of `dailyLimit` is the
 * number of runs in a day, the only thing that can close the button; Free reads what is
 * already calculated and spends none. `dayMatchLimit` is the plan's matches for each day.
 */
export async function tierAllowance({ userId, day, tier, quotaExempt }) {
  if (quotaExempt) return { predictCount: 0, dailyLimit: Number.POSITIVE_INFINITY, dayMatchLimit: null };
  const dayMatchLimit = tierDailyLimit(tier);
  if (tier === USER_TIERS.FREE) return { predictCount: 0, dailyLimit: dayMatchLimit, dayMatchLimit };
  const { predict } = await peekWarmPredictUsage(userId, day);
  return { predictCount: predict, dailyLimit: tierDailyActionLimit(tier), dayMatchLimit };
}
