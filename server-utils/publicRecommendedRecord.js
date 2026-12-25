/**
 * Public record of the RECOMMENDED pick — the one number the product sells.
 *
 * Why it exists: the landing and login pages used to publish the /api/history
 * aggregate, which counts every market tile of a fixture (recommended + goals +
 * corners + shots). That is a real figure, but not the accuracy of the pick a
 * user follows, and it says nothing about price. This record answers three
 * questions about recommended picks only:
 *
 *   how often did they win, how often did they NEED to win at the odds quoted,
 *   and what did one flat unit on each of them return.
 *
 * Read-only analytics. It grades nothing: `validation` is the settlement
 * verdict, payouts come from asianTotals, and eligibility reuses the display
 * gate and the market-validity flag. PredictorV3 is not involved.
 */

import { payoutMultiplier } from "./asianTotals.js";
import { passesMinDisplayOdds } from "./predictionDisplayGate.js";
import { isRecommendedSlotExcluded } from "./recommendedMarketValidity.js";

/** Columns only — never raw_payload (egress). */
export const PUBLIC_RECORD_SELECT =
  "fixture_id, kickoff_at, validation, recommended_family, recommended_confidence, recommended_odd, recommended_market_valid";

/** PostgREST caps a response at its max-rows, so the window is paged. */
export const PUBLIC_RECORD_PAGE_SIZE = 1000;

/**
 * A recommended pick carries a model probability of at least 50%. A price above
 * this implies under 10%, which is a feed error rather than an opinion (seen
 * once: "Over 1.5" at 26.00 from a single book). Such rows are excluded AND
 * counted, so the published total can always be reconciled.
 */
export const MAX_PLAUSIBLE_RECOMMENDED_ODD = 10;

/** Days without a single saved prediction that must be disclosed as a gap. */
export const GAP_DISCLOSURE_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;
const SETTLED = new Set(["win", "loss", "push", "half_win", "half_loss"]);

const mean = (nums) => (nums.length ? nums.reduce((s, x) => s + x, 0) / nums.length : null);
const round = (n, digits) => (n == null ? null : Number(n.toFixed(digits)));
const dayKey = (ms) => new Date(ms).toISOString().slice(0, 10);

/** 95% half-width of the mean, normal approximation; null below two rows. */
function ci95(nums) {
  if (nums.length < 2) return null;
  const m = mean(nums);
  const variance = nums.reduce((s, x) => s + (x - m) ** 2, 0) / (nums.length - 1);
  return 1.96 * Math.sqrt(variance / nums.length);
}

function summarize(picks) {
  const count = (outcome) => picks.filter((p) => p.outcome === outcome).length;
  const wins = count("win");
  const losses = count("loss");
  const profits = picks.map((p) => p.profit);
  const halfWidth = ci95(profits);
  const avgProfit = mean(profits);
  return {
    settled: picks.length,
    wins,
    losses,
    pushes: count("push"),
    halfWins: count("half_win"),
    halfLosses: count("half_loss"),
    /** Full wins over full decisions; pushes and halves are listed, not hidden. */
    hitRate: wins + losses > 0 ? round((wins / (wins + losses)) * 100, 1) : null,
    /** Mean implied probability of the quoted odds. */
    breakEvenRate: round(mean(picks.map((p) => 100 / p.odd)), 1),
    promisedRate: round(mean(picks.map((p) => p.confidence).filter((n) => n != null)), 1),
    roi: avgProfit == null ? null : round(avgProfit * 100, 1),
    roiCi95: halfWidth == null ? null : round(halfWidth * 100, 1),
    pnlUnits: round(profits.reduce((s, x) => s + x, 0), 2)
  };
}

function findGaps(rows, { days, now }) {
  const kickoffs = rows
    .map((r) => Date.parse(r.kickoff_at))
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  const edges = [now - days * DAY_MS, ...kickoffs, now];
  const gaps = [];
  for (let i = 1; i < edges.length; i += 1) {
    const length = Math.floor((edges[i] - edges[i - 1]) / DAY_MS);
    if (length > GAP_DISCLOSURE_DAYS) gaps.push({ from: dayKey(edges[i - 1]), to: dayKey(edges[i]), days: length });
  }
  return gaps;
}

/**
 * @param {Array<object>} rows predictions_history rows (PUBLIC_RECORD_SELECT)
 * @param {{ days: number, now?: number }} window
 */
export function buildRecommendedRecord(rows, { days, now = Date.now() }) {
  const list = Array.isArray(rows) ? rows : [];
  const excluded = { invalidMarket: 0, implausibleOdds: 0 };
  const picks = [];

  for (const row of list) {
    if (!SETTLED.has(row?.validation)) continue;
    if (isRecommendedSlotExcluded(row)) {
      excluded.invalidMarket += 1;
      continue;
    }
    // Users never saw it, so it is not part of what the product recommended.
    if (row.recommended_odd == null || !passesMinDisplayOdds({ recommended: { odd: row.recommended_odd } })) continue;
    const odd = Number(row.recommended_odd);
    if (odd > MAX_PLAUSIBLE_RECOMMENDED_ODD) {
      excluded.implausibleOdds += 1;
      continue;
    }
    const payout = payoutMultiplier(row.validation, odd);
    if (payout == null) continue;
    picks.push({
      family: row.recommended_family || "Other",
      outcome: row.validation,
      odd,
      confidence: row.recommended_confidence == null ? null : Number(row.recommended_confidence),
      profit: payout - 1
    });
  }

  const families = new Map();
  for (const p of picks) families.set(p.family, [...(families.get(p.family) || []), p]);

  return {
    days,
    ...summarize(picks),
    byFamily: [...families.entries()]
      .map(([family, items]) => ({ family, ...summarize(items) }))
      .sort((a, b) => b.settled - a.settled || (a.family < b.family ? -1 : 1)),
    gaps: findGaps(list, { days, now }),
    excluded
  };
}

/** Pages the whole window; a truncated window would publish a wrong number. */
export async function readRecommendedRecord(supabase, { days, now = Date.now(), pageSize = PUBLIC_RECORD_PAGE_SIZE }) {
  const from = new Date(now - days * DAY_MS).toISOString();
  const to = new Date(now).toISOString();
  const rows = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("predictions_history")
      .select(PUBLIC_RECORD_SELECT)
      .gte("kickoff_at", from)
      .lte("kickoff_at", to)
      .order("kickoff_at", { ascending: true })
      .order("fixture_id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < pageSize) break;
  }
  return buildRecommendedRecord(rows, { days, now });
}
