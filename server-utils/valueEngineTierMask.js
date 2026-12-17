/**
 * Tier entitlement for `valueEngine` — the same rule maskPredictionForTier already
 * applies to `probs` and `valueBet`, extended to the one field that carried their
 * numbers through unmasked.
 *
 * The policy is NOT new. Each restriction below mirrors one that already exists:
 *
 *   FREE     probs.corners/cards/shotsTotal/shotsOnTarget/firstHalf deleted
 *              -> Corners, Cards, Shots, Shots on Target, first-half markets removed
 *            valueBet.kelly = 0, valueBet.ev kept
 *              -> kellyPct removed, expectedValue kept
 *            explanation removed too: buildExplanation writes "Kelly x%" (and, for
 *            PREMIUM, "EV +y% · edge z×") into its text, so it carries the numbers
 *   PREMIUM  probs.cards/shotsTotal/shotsOnTarget/firstHalf deleted (corners kept)
 *              -> Cards, Shots, Shots on Target, first-half markets removed
 *            valueBet reduced to detected/type ("remove precise EV/edge internals")
 *              -> expectedValue, kellyPct, edge, fairOdds, impliedProb removed;
 *                 signal / positiveEV / negativeEV / valueScore kept as the value signal
 *   ULTRA    untouched
 *
 * A paid best market is DROPPED, never replaced: promoting the next allowed market
 * to "best" would be a recommendation the engine did not make. The top level (the
 * display market) is re-picked among the allowed markets with the engine's own rule
 * (pickDisplayMarket), so no paid market's numbers stay on top.
 *
 * Pure and non-mutating: rows reaching this point can share the stored document's
 * objects (see valueEngineTransport.js), so every level is copied before it changes.
 */
import { evaluateValue, pickDisplayMarket } from "./value/ValueEngine.js";

const FIRST_HALF_PERIOD = "first_half";

/** Keys of valueEngine that describe the engine, not the display market spread on top. */
const ENGINE_KEYS = Object.freeze([
  "detected",
  "highlighted",
  "bestMarket",
  "markets",
  "positiveMarkets",
  "negativeMarkets",
  "rejectedNegativeCount",
  "positiveEvCount",
  "negativeEvCount",
  "familiesSupported",
  "familiesPresent",
  "rule"
]);

const TIER_RULES = Object.freeze({
  free: Object.freeze({
    blockedFamilies: new Set(["Corners", "Cards", "Shots", "Shots on Target"]),
    hiddenFields: Object.freeze(["kellyPct", "explanation"])
  }),
  premium: Object.freeze({
    blockedFamilies: new Set(["Cards", "Shots", "Shots on Target"]),
    hiddenFields: Object.freeze(["expectedValue", "kellyPct", "edge", "fairOdds", "impliedProb", "explanation"])
  })
});

function isAllowed(market, rule) {
  if (!market || typeof market !== "object") return false;
  if (rule.blockedFamilies.has(market.family)) return false;
  return market.period !== FIRST_HALF_PERIOD;
}

function hideFields(market, rule) {
  if (!market || typeof market !== "object") return market;
  const copy = { ...market };
  for (const key of rule.hiddenFields) delete copy[key];
  return copy;
}

function displayFields(engine) {
  const display = {};
  for (const [key, value] of Object.entries(engine)) {
    if (!ENGINE_KEYS.includes(key)) display[key] = value;
  }
  return display;
}

/**
 * @param {object|null|undefined} engine A prediction row's `valueEngine`.
 * @param {string} tier "free" | "premium" | anything else (= unmasked).
 * @returns {object|null|undefined} A masked copy, or the input when nothing applies.
 */
export function maskValueEngineForTier(engine, tier) {
  const rule = TIER_RULES[String(tier)];
  if (!rule || !engine || typeof engine !== "object" || Array.isArray(engine)) return engine;

  const markets = (Array.isArray(engine.markets) ? engine.markets : []).filter((m) => isAllowed(m, rule));
  const bestAllowed = isAllowed(engine.bestMarket, rule);
  // The top level IS the best market when one was detected; judge it by bestMarket too,
  // since a projected top level can lack the `period` that marks a first-half line.
  const topAllowed = isAllowed(engine, rule) && (bestAllowed || !engine.detected);

  // Pick before hiding: the display rule ranks on expectedValue, which PREMIUM loses.
  const display = topAllowed
    ? displayFields(engine)
    : pickDisplayMarket(markets) || evaluateValue(0, 0, { type: "" });

  const masked = {
    ...hideFields(display, rule),
    detected: Boolean(engine.detected && bestAllowed),
    highlighted: Boolean(engine.highlighted && bestAllowed),
    bestMarket: bestAllowed ? hideFields(engine.bestMarket, rule) : null,
    markets: markets.map((m) => hideFields(m, rule)),
    familiesSupported: (engine.familiesSupported || []).filter((f) => !rule.blockedFamilies.has(f)),
    familiesPresent: (engine.familiesPresent || []).filter((f) => !rule.blockedFamilies.has(f)),
    rule: engine.rule
  };
  if (!bestAllowed) masked.recommendable = false;

  // Counts can be re-derived only from the complete market list. A reduced list would
  // yield an invented number, so the counts are omitted (ValueCard renders them only
  // when present) rather than kept, which would count the removed paid markets.
  const allMarkets = Array.isArray(engine.markets) ? engine.markets : [];
  const engineTotal = (Number(engine.positiveEvCount) || 0) + (Number(engine.negativeEvCount) || 0);
  if (allMarkets.length >= engineTotal) {
    masked.rejectedNegativeCount = markets.filter((m) => m.negativeEV).length;
    masked.positiveEvCount = markets.filter((m) => m.positiveEV).length;
    masked.negativeEvCount = markets.filter((m) => m.negativeEV).length;
  }

  for (const key of ["positiveMarkets", "negativeMarkets"]) {
    if (Array.isArray(engine[key])) {
      masked[key] = engine[key].filter((m) => isAllowed(m, rule)).map((m) => hideFields(m, rule));
    }
  }
  return masked;
}
