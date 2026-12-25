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

/** The ledger adds what identifies the pick; still columns only. */
export const PUBLIC_LEDGER_SELECT = `${PUBLIC_RECORD_SELECT}, home_team, away_team, league_name, score_home, score_away, recommended_pick, recommended_period, recommended_scope, recommended_book_line, saved_at`;

export const LEDGER_PAGE_SIZE = 25;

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
 * The single eligibility pass behind both the totals and the ledger, so a
 * published total and the list under it can never describe different picks.
 * Unsettled rows stop here: an open pick is never public.
 */
function gradePicks(rows) {
  const picks = [];
  const excluded = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!SETTLED.has(row?.validation)) continue;
    if (isRecommendedSlotExcluded(row)) {
      excluded.push({ row, reason: "invalidMarket" });
      continue;
    }
    // Users never saw it, so it is not part of what the product recommended.
    if (row.recommended_odd == null || !passesMinDisplayOdds({ recommended: { odd: row.recommended_odd } })) continue;
    const odd = Number(row.recommended_odd);
    if (odd > MAX_PLAUSIBLE_RECOMMENDED_ODD) {
      excluded.push({ row, reason: "implausibleOdds" });
      continue;
    }
    const payout = payoutMultiplier(row.validation, odd);
    if (payout == null) continue;
    picks.push({
      row,
      family: row.recommended_family || "Other",
      outcome: row.validation,
      odd,
      confidence: row.recommended_confidence == null ? null : Number(row.recommended_confidence),
      profit: payout - 1
    });
  }
  return { picks, excluded };
}

/**
 * @param {Array<object>} rows predictions_history rows (PUBLIC_RECORD_SELECT)
 * @param {{ days: number, now?: number }} window
 */
export function buildRecommendedRecord(rows, { days, now = Date.now() }) {
  const list = Array.isArray(rows) ? rows : [];
  const { picks, excluded } = gradePicks(list);
  const countExcluded = (reason) => excluded.filter((e) => e.reason === reason).length;

  const families = new Map();
  for (const p of picks) families.set(p.family, [...(families.get(p.family) || []), p]);

  return {
    days,
    ...summarize(picks),
    byFamily: [...families.entries()]
      .map(([family, items]) => ({ family, ...summarize(items) }))
      .sort((a, b) => b.settled - a.settled || (a.family < b.family ? -1 : 1)),
    gaps: findGaps(list, { days, now }),
    excluded: { invalidMarket: countExcluded("invalidMarket"), implausibleOdds: countExcluded("implausibleOdds") }
  };
}

/**
 * Every settled recommended pick of the window, newest first, one page at a
 * time. Excluded rows are listed too, with their reason and no profit: an
 * exclusion nobody can inspect is not a disclosure.
 */
export function buildPickLedger(rows, { page = 1, pageSize = LEDGER_PAGE_SIZE } = {}) {
  const { picks, excluded } = gradePicks(rows);
  const all = [...picks, ...excluded].sort(
    (a, b) =>
      Date.parse(b.row.kickoff_at) - Date.parse(a.row.kickoff_at) || Number(b.row.fixture_id) - Number(a.row.fixture_id)
  );
  const pages = Math.max(1, Math.ceil(all.length / pageSize));
  const current = Math.min(Math.max(1, Math.trunc(Number(page)) || 1), pages);
  return {
    total: all.length,
    page: current,
    pages,
    items: all.slice((current - 1) * pageSize, current * pageSize).map(({ row, profit, reason }) => ({
      fixtureId: Number(row.fixture_id),
      kickoffAt: row.kickoff_at,
      savedAt: row.saved_at ?? null,
      league: row.league_name ?? null,
      home: row.home_team,
      away: row.away_team,
      score: row.score_home == null || row.score_away == null ? null : { home: row.score_home, away: row.score_away },
      pick: row.recommended_pick,
      family: row.recommended_family ?? null,
      period: row.recommended_period ?? null,
      scope: row.recommended_scope ?? null,
      bookLine: row.recommended_book_line == null ? null : Number(row.recommended_book_line),
      odd: row.recommended_odd == null ? null : Number(row.recommended_odd),
      confidence: row.recommended_confidence == null ? null : round(Number(row.recommended_confidence), 1),
      outcome: row.validation,
      profit: profit == null ? null : round(profit, 2),
      excluded: reason ?? null
    }))
  };
}

/** Pages the whole window; a truncated window would publish a wrong number. */
async function readWindow(supabase, select, { days, now, pageSize }) {
  const from = new Date(now - days * DAY_MS).toISOString();
  const to = new Date(now).toISOString();
  const rows = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("predictions_history")
      .select(select)
      .gte("kickoff_at", from)
      .lte("kickoff_at", to)
      .order("kickoff_at", { ascending: true })
      .order("fixture_id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < pageSize) return rows;
  }
}

export async function readRecommendedRecord(supabase, { days, now = Date.now(), pageSize = PUBLIC_RECORD_PAGE_SIZE }) {
  return buildRecommendedRecord(await readWindow(supabase, PUBLIC_RECORD_SELECT, { days, now, pageSize }), { days, now });
}

export async function readPickLedger(supabase, { days, page, now = Date.now() }) {
  const rows = await readWindow(supabase, PUBLIC_LEDGER_SELECT, { days, now, pageSize: PUBLIC_RECORD_PAGE_SIZE });
  return buildPickLedger(rows, { page });
}
