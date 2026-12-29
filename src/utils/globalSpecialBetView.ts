/**
 * Presentation helpers for the Global Special Bet card.
 *
 * Display-only. Nothing here ranks or grades, and the one figure derived here, the
 * running odds of an open ticket, comes from settlement's own arithmetic.
 * What lives here is formatting, status vocabulary and label lookup — the parts
 * that must be testable without React and without a network.
 */

import { bestReturn } from "../../server-utils/ticketMath.js";
import type { TranslateFn } from "../i18n/types";
import type { SettlementOutcome } from "../types";
import { formatRecommendedPick, type MarketFamilyKey } from "./formatRecommendation";
// The k values the product sells, imported rather than re-listed: the engine and
// migration 054 validate against the same three, and a second literal here would
// be free to drift away from both.
import { SYSTEM_K_VALUES } from "../types/globalSpecialBet";
import type {
  GlobalSpecialBet,
  GlobalSpecialBetSelection,
  GlobalSpecialBetStatus,
  SystemK,
  TicketOutcome,
  TicketOutcomeKind
} from "../types/globalSpecialBet";

/** Rows the app already holds; enough to name a fixture the snapshot only numbers. */
type LabelSource = {
  id: number | string;
  league?: string;
  teams?: { home?: string; away?: string };
  logos?: { home?: string; away?: string };
};

export type FixtureLabel = {
  /** "Arsenal – Chelsea" when known, otherwise null so callers can fall back. */
  title: string | null;
  league: string | null;
  /** The crests from the feed, for a club whose shirt we do not have. */
  logos?: { home?: string; away?: string };
};

const STATUS_TONE: Record<GlobalSpecialBetStatus, "success" | "danger" | "warning" | "neutral"> = {
  won: "success",
  lost: "danger",
  pending: "warning",
  void: "neutral"
};

const STATUS_KEY: Record<GlobalSpecialBetStatus, string> = {
  won: "gsb.statusWon",
  lost: "gsb.statusLost",
  pending: "gsb.statusPending",
  void: "gsb.statusVoid"
};

/** The four statuses the API can return. Anything else is data we do not model. */
export function isGlobalSpecialBetStatus(value: unknown): value is GlobalSpecialBetStatus {
  return value === "pending" || value === "won" || value === "lost" || value === "void";
}

/**
 * What a settled ticket actually returned — the single place that decides it.
 *
 * WON NO LONGER IMPLIES PROFIT. For a combo it did: every leg is priced above
 * 1.00, so winning all of them always returns more than the stake. A System
 * breaks that. A 3/5 whose three winners are each at 2.00 pays one combination
 * out of ten, which is 0.80 back for every 1.00 staked — the ticket won and the
 * punter is down twenty percent. The status is still WON and must stay WON; what
 * changes is that the status alone can no longer answer "did I make money", so
 * that question is answered here instead, once, by a number.
 *
 * Three values are kept strictly apart because they are routinely confused:
 *   · ticket probability — the model's chance the ticket wins, e.g. 0.83692.
 *     NOT a confidence, and never shown as one.
 *   · return multiple — gross return per unit staked, e.g. 0.80×. NOT a profit.
 *   · net fraction — return minus stake, e.g. −20%. This is the profit or loss.
 *
 * A LOST ticket is given a return of 0 rather than null: the database stores
 * null there, but "lost" is a definite answer and a definite answer means the
 * return is definitely nothing. PENDING keeps null, because there the number is
 * genuinely unknown — the same null-means-unknown discipline used everywhere
 * else in this file.
 *
 * The copy is factual and carries no marketing: the caller renders `labelKey`
 * for the status word, `detailKey` for the return, and `warningKey` only when a
 * win came back short. Nothing here implies profit for a ticket that made none.
 */
export function describeTicketOutcome(
  bet: Pick<GlobalSpecialBet, "status" | "settled_total_odds">
): TicketOutcome {
  const status: GlobalSpecialBetStatus = isGlobalSpecialBetStatus(bet?.status) ? bet.status : "pending";
  // Read as unknown, not as the declared number: PostgREST hands numeric columns
  // back as strings often enough that the empty string has to be rejected before
  // Number() sees it — `Number("")` is 0, and a 0 here would read as "returned
  // nothing", which is a very different answer from "no figure was stored".
  const raw: unknown = bet?.settled_total_odds;
  const parsed = raw === null || raw === undefined || raw === "" ? null : Number(raw);
  const settled = parsed !== null && Number.isFinite(parsed) ? parsed : null;

  const shape = (
    kind: TicketOutcomeKind,
    returnMultiple: number | null,
    detailKey: string,
    tone: TicketOutcome["tone"],
    warningKey: string | null = null
  ): TicketOutcome => ({
    kind,
    status,
    returnMultiple,
    netFraction: returnMultiple === null ? null : Number((returnMultiple - 1).toFixed(4)),
    profitable: returnMultiple !== null && returnMultiple > 1,
    labelKey: statusLabelKey(status),
    detailKey,
    warningKey,
    vars:
      returnMultiple === null
        ? {}
        : { multiple: returnMultiple.toFixed(2), net: formatNetPercent(returnMultiple) },
    tone
  });

  if (status === "pending") return shape("pending", null, "gsb.outcomePending", "warning");
  // Every leg voided: each combination returned its own stake, so the ticket
  // returned exactly what it cost.
  if (status === "void") return shape("void", 1, "gsb.outcomeVoidReturn", "neutral");
  if (status === "lost") return shape("lost", 0, "gsb.outcomeNoReturn", "danger");

  // Won, but a legacy row may carry no settled figure at all. Say so instead of
  // rendering a confident zero.
  if (settled === null) return shape("won_return_unknown", null, "gsb.outcomeReturnUnknown", "neutral");
  if (settled > 1) return shape("won_above_stake", settled, "gsb.outcomeReturn", "success");
  if (settled === 1) return shape("won_at_stake", settled, "gsb.outcomeReturn", "neutral");
  return shape("won_below_stake", settled, "gsb.outcomeReturn", "warning", "gsb.outcomeBelowStakeNote");
}

/**
 * The odds to print for a ticket, as its matches stand now.
 *
 * `total_odds` is frozen at generation, so printing it alone leaves a ticket with
 * a void leg, or a System with a lost one, at a figure it can no longer return.
 *
 *   won, void   the settled figure, written by settlement
 *   lost        none: nothing came back, and the starting odds are all there is
 *   open        what it returns if every match still to come is won
 *
 * A System is always priced as a System, start included: the product of its five
 * odds pays one of its ten combinations, so comparing it with the final figure
 * would show a drop that never happened.
 *
 * The arithmetic is settlement's own (server-utils/ticketMath.js).
 */
export function describeTicketOdds(
  bet: Pick<GlobalSpecialBet, "status" | "bet_kind" | "system_k" | "total_odds" | "settled_total_odds" | "selections">
): { value: string | null; start: string | null; changed: boolean; labelKey: string } {
  const legs = (bet.selections ?? []).map((leg) => ({ status: String(leg.status), odds: Number(leg.odds) }));
  const isSystem = bet.bet_kind === "system";
  const untouched = legs.map((leg) => ({ ...leg, status: "pending" }));
  const start = formatOdds(isSystem && legs.length ? bestReturn(bet, untouched) : bet.total_odds) ?? formatOdds(bet.total_odds);
  const startLabel = isSystem ? "gsb.oddsMax" : "gsb.summaryTotalOdds";

  if (bet.status === "lost") return { value: null, start, changed: true, labelKey: "gsb.oddsStart" };
  if (bet.status === "won" || bet.status === "void") {
    const settled = formatOdds(bet.settled_total_odds);
    if (settled === null) return { value: start, start, changed: false, labelKey: "gsb.oddsStart" };
    return { value: settled, start, changed: settled !== start, labelKey: "gsb.oddsFinal" };
  }
  if (!legs.some((leg) => leg.status === "void" || leg.status === "lost")) {
    return { value: start, start, changed: false, labelKey: startLabel };
  }
  const now = formatOdds(bestReturn(bet, legs));
  return { value: now, start, changed: now !== start, labelKey: isSystem ? "gsb.oddsMax" : "gsb.oddsNow" };
}

/**
 * What KIND of ticket this is, as a translatable label.
 *
 * `variant` alone cannot say: a Combo 5 and any System both carry variant 5, so
 * a history that reads the variant shows them under one heading — same day, same
 * five legs, identical rows for different tickets. `bet_kind` is the
 * discriminator, and `system_k` is the stored threshold that names the shape.
 *
 * THE PUBLIC PRODUCT IS ONE TICKET: Bilet Sistem 3/5 — five selections of which
 * at least three must win, with the k fixed by the server. 4/5 and 5/5 are not
 * products; they are what that ticket DOES when four or five of its legs land,
 * told through its own winning combinations. This function still renders any
 * stored k because the schema permits 3, 4 and 5, and a row written by a direct
 * backend call has to be described honestly rather than mislabelled.
 *
 * `combinationCount` is C(n, k), derived rather than stored: it is a property of
 * the shape, so recomputing it cannot drift from a persisted copy. Null for a
 * combo, which has exactly one combination and no need to say so.
 */
export function describeTicketShape(
  bet: Pick<GlobalSpecialBet, "bet_kind" | "system_k" | "variant">
): { key: string; vars: Record<string, string | number>; combinationCount: number | null } {
  const n = Number(bet?.variant);
  // Anything that is not a System shape the schema can store reads as a combo:
  // the column defaults to 'combo', so an unrecognised shape is one nothing
  // writes, and the safe reading of an unknown shape is the one promising least.
  if (bet?.bet_kind !== "system" || !isSystemK(bet?.system_k) || !Number.isFinite(n)) {
    return { key: "gsb.shapeCombo", vars: { n: Number.isFinite(n) ? n : 0 }, combinationCount: null };
  }
  const k = bet.system_k;
  return { key: "gsb.shapeSystem", vars: { k, n }, combinationCount: binomial(n, k) };
}

/**
 * Is this a k the SCHEMA can hold?
 *
 * Deliberately wider than the public product, which sells one System: 3/5. This
 * guards rendering, not selling — a row stored at another k through a direct
 * backend call must still be described, and refusing it here would print a
 * shape that does not exist instead of the one that does.
 *
 * Order matters, and each step exists for a value that would otherwise slip past:
 *
 *   1. TYPE first, never `Number()` first. `Number(null)` is 0 and 0 is finite, so
 *      coercing up front would render a system with no k as "0/5" — a shape that
 *      does not exist, printed with total confidence. Requiring a real number also
 *      refuses the string "3": `system_k` is a smallint, which arrives as a JSON
 *      number, so a string here means something upstream changed and guessing its
 *      intent would hide that.
 *   2. INTEGER, which removes NaN and 3.5 in one check.
 *   3. MEMBERSHIP in SYSTEM_K_VALUES — the stored contract, not a range. 0, 2, 6
 *      and -1 are all integers and none of them is a shape the database will
 *      hold. This mirrors the list the engine validates against and migration 054
 *      enforces in SQL, so the three layers cannot drift apart. Narrower still is
 *      the public product, which fixes k at 3 in the API layer.
 */
function isSystemK(value: unknown): value is SystemK {
  if (typeof value !== "number" || !Number.isInteger(value)) return false;
  return (SYSTEM_K_VALUES as readonly number[]).includes(value);
}

/** C(n, k) for the small n this product uses. Exact in integers, no factorials to overflow. */
function binomial(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let out = 1;
  for (let i = 1; i <= Math.min(k, n - k); i += 1) out = (out * (n - i + 1)) / i;
  return Math.round(out);
}

/** Net result as a signed whole percentage: 3.2 -> "+220%", 0.8 -> "-20%". */
function formatNetPercent(returnMultiple: number): string {
  const pct = Math.round((returnMultiple - 1) * 100);
  return `${pct > 0 ? "+" : ""}${pct}%`;
}

export function statusTone(status: string): "success" | "danger" | "warning" | "neutral" {
  return isGlobalSpecialBetStatus(status) ? STATUS_TONE[status] : "neutral";
}

export function statusLabelKey(status: string): string {
  return isGlobalSpecialBetStatus(status) ? STATUS_KEY[status] : "gsb.statusPending";
}

/**
 * Format a numeric API field, or return null when there is nothing to show.
 *
 * Returning null rather than "0.00" is the whole point: `settled_total_odds` is
 * NULL for a lost or pending bet, and rendering a zero there would invent a
 * payout the server deliberately refused to express.
 */
export function formatDecimal(value: unknown, digits: number): string | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n.toFixed(digits) : null;
}

/** Odds carry two decimals everywhere else in the product; keep that. */
export function formatOdds(value: unknown): string | null {
  return formatDecimal(value, 2);
}

/** Confidence is a percentage; the API sends it as a number, not a fraction. */
export function formatConfidencePercent(value: unknown): string | null {
  const n = formatDecimal(value, 0);
  return n === null ? null : `${n}%`;
}

/** Value score is optional on a selection — absent means absent, never zero. */
export function formatValueScore(value: unknown): string | null {
  return formatDecimal(value, 1);
}

/**
 * A stored probability (0–1 fraction, migration 050) as a whole percentage.
 *
 * Null in, null out: a pre-050 snapshot has no probability, and rendering "0%"
 * there would turn an honest absence into a fake certainty of failure. The
 * fraction→percent conversion lives ONLY here, so "0.3256 → 33%" cannot drift
 * between the card, the history and the tests.
 */
export function formatProbabilityPercent(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return `${Math.round(n * 100)}%`;
}

/**
 * fixture_id -> readable labels, built from prediction and history rows the
 * client already loaded.
 *
 * The snapshot stores ids only, so this is a presentation join, not a source of
 * truth: a miss degrades to the fixture id rather than to an invented name.
 */
export function buildFixtureLabelIndex(sources: readonly LabelSource[][]): Map<number, FixtureLabel> {
  const index = new Map<number, FixtureLabel>();
  for (const rows of sources) {
    for (const row of rows || []) {
      const id = Number(row?.id);
      if (!Number.isFinite(id) || index.has(id)) continue;
      const home = row?.teams?.home;
      const away = row?.teams?.away;
      index.set(id, {
        title: home && away ? `${home} – ${away}` : null,
        league: row?.league || null,
        logos: row?.logos
      });
    }
  }
  return index;
}

export function lookupFixtureLabel(
  index: Map<number, FixtureLabel> | undefined,
  fixtureId: number
): FixtureLabel {
  return index?.get(Number(fixtureId)) ?? { title: null, league: null };
}

/** Empty strings are not names; treat them as the absence they are. */
function textOrNull(value: string | null | undefined): string | null {
  const text = String(value ?? "").trim();
  return text === "" ? null : text;
}

/**
 * A timestamp the user can read, or null when the API sent something we cannot
 * parse.
 *
 * One formatter for every moment the Global Special Bet shows — kickoff on a
 * leg, "generated at" on the card, the next leg to start — because three copies
 * of the same Intl options drift the day one of them gains a weekday.
 */
export function formatDateTime(value: string, locale: string): string | null {
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return null;
  return new Intl.DateTimeFormat(locale === "ro" ? "ro-RO" : "en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(ms));
}

/** Kickoff as epoch ms, or null when the field is not a date we can order by. */
function kickoffMs(selection: Pick<GlobalSpecialBetSelection, "kickoff_at">): number | null {
  const ms = Date.parse(selection.kickoff_at);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * How a leg is named, snapshot first.
 *
 * The stored `fixture_label` / `league_name` (migration 048) win over the
 * display index, because they are what the bet was actually built from — the
 * index only knows fixtures still loaded in this session, which is precisely
 * the wrong set for a bet from three weeks ago.
 *
 * The two fields fall back independently: a selection can carry a fixture label
 * and no league, and there is no reason to discard the half we have. Both null
 * leaves the caller to show the ids.
 */
export function resolveSelectionLabel(
  selection: Pick<GlobalSpecialBetSelection, "fixture_id" | "fixture_label" | "league_name">,
  index: Map<number, FixtureLabel> | undefined
): FixtureLabel {
  const joined = lookupFixtureLabel(index, selection.fixture_id);
  return {
    title: textOrNull(selection.fixture_label) ?? joined.title,
    league: textOrNull(selection.league_name) ?? joined.league,
    logos: joined.logos
  };
}

const MARKET_ICON_KEY: Record<string, MarketFamilyKey> = {
  ou: "GOALS",
  corners: "CORNERS",
  shots: "SHOTS",
  "1x2": "1X2",
  dc: "DOUBLE_CHANCE",
  btts: "BTTS"
};

export function marketIconKey(market: string): MarketFamilyKey {
  return MARKET_ICON_KEY[String(market).toLowerCase()] ?? "OTHER";
}

/**
 * What actually happened to a bet, in one line.
 *
 * A lost 8-leg bet where seven legs won reads identically to one where five
 * failed — both are just "Pierdut" — and the user cannot tell them apart without
 * expanding and counting badges. This states the outcome the counts already
 * imply.
 *
 * Every case below follows from aggregateBetStatus() in the settlement engine:
 * ANY lost leg loses the bet, so when exactly one lost, that one ended it, and
 * when several did there is no single culprit to name. A void leg settles at
 * 1.00, which is why a won bet's settled odds can sit below what was promised.
 *
 * Deliberately absent: what the bet WOULD have paid without its losing leg. The
 * number is computable, but a product that tells you what you nearly won is
 * taunting the user, which PRODUCT_DNA rules out.
 */
export type GlobalSpecialBetReading = {
  tally: { won: number; lost: number; void: number; pending: number };
  total: number;
  /** i18n key for the one-line reading, with the counts it interpolates. */
  key: string;
  vars: Record<string, number>;
};

/**
 * Counts are exact; the copy never claims a partition.
 *
 * Romanian needs a separate singular, so the one-leg cases get their own keys.
 * The 20+ form ("20 de selecții") is unreachable: a bet holds 3, 5 or 8 legs,
 * enforced by the variant CHECK constraint and by GLOBAL_SPECIAL_BET_VARIANTS.
 */
export function readGlobalSpecialBet(bet: GlobalSpecialBet): GlobalSpecialBetReading {
  const tally = { won: 0, lost: 0, void: 0, pending: 0 };
  for (const selection of bet.selections || []) {
    const status = isGlobalSpecialBetStatus(selection.status) ? selection.status : "pending";
    tally[status] += 1;
  }
  const total = (bet.selections || []).length;
  const status = isGlobalSpecialBetStatus(bet.status) ? bet.status : "pending";

  if (status === "lost") {
    return tally.lost === 1
      ? { tally, total, key: "gsb.readingLostOne", vars: {} }
      : { tally, total, key: "gsb.readingLostMany", vars: { n: tally.lost, total } };
  }
  if (status === "won") {
    if (tally.void === 0) return { tally, total, key: "gsb.readingWonClean", vars: { total } };
    return tally.void === 1
      ? { tally, total, key: "gsb.readingWonVoidOne", vars: {} }
      : { tally, total, key: "gsb.readingWonVoidMany", vars: { n: tally.void } };
  }
  if (status === "void") return { tally, total, key: "gsb.readingVoid", vars: {} };
  return { tally, total, key: "gsb.readingPending", vars: { won: tally.won, pending: tally.pending, total } };
}

/**
 * Whether a leg is one of those that ended the bet.
 *
 * Only meaningful on a lost bet: nothing "decides" a win, every leg does. Used
 * to draw the eye straight to the failure instead of making it scan eight badges.
 */
export function isDecidingSelection(
  betStatus: string,
  selection: Pick<GlobalSpecialBetSelection, "status">
): boolean {
  return betStatus === "lost" && selection.status === "lost";
}

/**
 * The legs in the order they are played.
 *
 * The API returns them in the order the engine ranked them, which is the right
 * record for a finished bet but the wrong one for a bet still running: while it
 * runs the list is a timeline, and the user is looking for what is on now and
 * what comes next. Legs with an unreadable kickoff sink to the end rather than
 * being dropped — sort is stable, so they keep the server's order among
 * themselves.
 */
export function orderSelectionsByKickoff(
  selections: readonly GlobalSpecialBetSelection[]
): GlobalSpecialBetSelection[] {
  return [...selections].sort((a, b) => {
    const left = kickoffMs(a);
    const right = kickoffMs(b);
    if (left === null && right === null) return 0;
    if (left === null) return 1;
    if (right === null) return -1;
    return left - right;
  });
}

/**
 * Where a bet stands at a given moment.
 *
 * Status wins over the clock: a leg the server has graded is settled no matter
 * what its kickoff says, and only a *pending* leg is measured against `now`.
 * That ordering matters because the two disagree constantly — a match kicked
 * off an hour ago is under way, not lost, until settlement says so.
 *
 * A leg whose kickoff will not parse counts as waiting and is never offered as
 * `next`: we cannot claim it started, and we have no time to show for it.
 */
export type GlobalSpecialBetProgress = {
  /** Legs the server has graded — won, lost or void. */
  settled: number;
  total: number;
  /** Pending legs already kicked off: being decided right now. */
  underway: number;
  /** Pending legs that have not started. */
  waiting: number;
  /** The next leg to kick off, or null once every leg has started. */
  next: GlobalSpecialBetSelection | null;
};

export function readBetProgress(bet: GlobalSpecialBet, nowMs: number): GlobalSpecialBetProgress {
  const selections = bet.selections || [];
  let settled = 0;
  let underway = 0;
  let waiting = 0;
  let next: GlobalSpecialBetSelection | null = null;
  let nextMs = Number.POSITIVE_INFINITY;

  for (const selection of selections) {
    const status = isGlobalSpecialBetStatus(selection.status) ? selection.status : "pending";
    if (status !== "pending") {
      settled += 1;
      continue;
    }
    const ms = kickoffMs(selection);
    if (ms !== null && ms <= nowMs) {
      underway += 1;
      continue;
    }
    waiting += 1;
    if (ms !== null && ms < nextMs) {
      nextMs = ms;
      next = selection;
    }
  }

  return { settled, total: selections.length, underway, waiting, next };
}

/**
 * Whether this leg is one of those being played right now.
 *
 * Same shape as isDecidingSelection(): the row stays dumb, and the rule lives
 * where it can be tested without a DOM.
 */
export function isUnderwaySelection(
  selection: Pick<GlobalSpecialBetSelection, "status" | "kickoff_at">,
  nowMs: number
): boolean {
  if (selection.status !== "pending") return false;
  const ms = kickoffMs(selection);
  return ms !== null && ms <= nowMs;
}

/**
 * The numbers shown in the card header, taken verbatim from the snapshot.
 *
 * `selectionCount` is the length of what the API returned — a fact about the
 * response, not a recomputation. Everything else is passed through untouched.
 */
export type GlobalSpecialBetSummary = {
  variant: number;
  selectionCount: number;
  /** Secondary metadata since Increment 3 — never the headline metric. */
  averageConfidence: string | null;
  /**
   * The persisted `ticket_probability` (migration 050), formatted. Null for
   * legacy snapshots — the summary never recomputes it from the legs.
   */
  ticketProbability: string | null;
  status: GlobalSpecialBetStatus;
  createdAt: string;
};

export function summarizeGlobalSpecialBet(bet: GlobalSpecialBet): GlobalSpecialBetSummary {
  return {
    variant: Number(bet.variant),
    selectionCount: bet.selections.length,
    averageConfidence: formatConfidencePercent(bet.average_confidence),
    ticketProbability: formatProbabilityPercent(bet.ticket_probability),
    status: isGlobalSpecialBetStatus(bet.status) ? bet.status : "pending",
    createdAt: bet.created_at
  };
}

/**
 * Which message an HTTP failure deserves.
 *
 * The server's own text wins whenever it sent one — it knows why it refused far
 * better than any generic copy here. A 500 maps to a retryable failure and is
 * never dressed up as "not enough selections", which is a successful 200.
 */
export type GlobalSpecialBetErrorView = {
  titleKey: string;
  /** i18n key for the fallback message; ignored when `message` is present. */
  messageKey: string;
  /** Server-supplied reason, already human-readable. */
  message: string | null;
  retryable: boolean;
};

export function describeGlobalSpecialBetError(
  status: number,
  apiMessage: string | null
): GlobalSpecialBetErrorView {
  if (status === 401) {
    return { titleKey: "gsb.errorAuthTitle", messageKey: "gsb.errorAuthDesc", message: null, retryable: false };
  }
  if (status === 403) {
    return {
      titleKey: "gsb.errorAccessTitle",
      messageKey: "gsb.errorAccessDesc",
      message: apiMessage,
      retryable: false
    };
  }
  if (status === 400) {
    return {
      titleKey: "gsb.errorRequestTitle",
      messageKey: "gsb.errorRequestDesc",
      message: apiMessage,
      retryable: false
    };
  }
  if (status === 409) {
    return {
      titleKey: "gsb.errorConflictTitle",
      messageKey: "gsb.errorConflictDesc",
      message: apiMessage,
      retryable: true
    };
  }
  return {
    titleKey: "gsb.errorTitle",
    messageKey: "gsb.errorDesc",
    message: apiMessage,
    retryable: true
  };
}

/** A leg's status in the words the match lists use, for the shared result marks. */
export function legOutcome(status: string): SettlementOutcome {
  if (status === "won") return "win";
  if (status === "lost") return "loss";
  return status === "void" ? "push" : "pending";
}

/** The app's family name for a ticket market. */
export const MARKET_FAMILY: Record<string, string> = {
  ou: "Over/Under",
  corners: "Corners",
  shots: "Shots",
  "1x2": "1X2",
  dc: "Double Chance",
  btts: "BTTS"
};

/** The leg's bet in the reader's language, worded like every other pick in the app. */
export function legPickLabel(
  selection: Pick<GlobalSpecialBetSelection, "market" | "selection">,
  teams: [string, string] | null,
  t: TranslateFn
): string {
  const family = MARKET_FAMILY[String(selection.market).toLowerCase()];
  if (!family) return selection.selection;
  return formatRecommendedPick({ pick: selection.selection, family }, teams && { home: teams[0], away: teams[1] }, t).label;
}

/** "Arsenal – Chelsea" as two teams, or null when the stored label is not a plain pair. */
export function teamsOfLabel(title: string | null): [string, string] | null {
  const teams = String(title ?? "").split(" – ").map((team) => team.trim());
  return teams.length === 2 && teams.every(Boolean) ? [teams[0], teams[1]] : null;
}
