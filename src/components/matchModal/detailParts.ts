/**
 * Match Detail is composed in layers (UX-C). Each sub-panel component renders a
 * set of blocks, and each block is tagged with the part it belongs to; the
 * composer passes a gate that shows exactly the parts a layer owns.
 *
 *   live        → win-probability strip, Momentum timeline, momentum notice
 *   explanation → "Why this pick"
 *   odds / derived → Markets
 *   specialBet  → the per-match ticket builder
 *   standings   → Context
 *   value / marketPicks / keyFactors / whyPrediction / confidence / lab / monteCarlo / signals
 *               → Advanced (model internals)
 *
 * `value` is internal on purpose: the engine always finds a "best" bet, mostly on
 * markets whose probabilities we have not proven (CH-014), and would contradict the
 * price verdict on the pick card. Only that card says whether a price is worth it.
 */
export type DetailPart =
  | "live"
  | "explanation"
  | "keyFactors"
  | "whyPrediction"
  | "confidence"
  | "odds"
  | "value"
  | "marketPicks"
  | "derived"
  | "specialBet"
  | "standings"
  | "lab"
  | "monteCarlo"
  | "xg"
  | "signals";

/** A gate that shows only the listed parts; everything else gets `hidden`. */
export function partsGate(visible: readonly DetailPart[]): (ids: DetailPart[]) => string {
  return (ids) => (ids.some((id) => visible.includes(id)) ? "" : "hidden");
}
