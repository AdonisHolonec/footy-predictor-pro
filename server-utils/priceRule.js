/**
 * "Our minimum vs the offered price" for one recommended pick: the only rule that may
 * call a price good, on the match screen, in the alert list and in the emails.
 *
 * Presentation only. It inverts a probability already on screen into the lowest odds
 * at which it breaks even; it never ranks, selects or changes a pick.
 */

/**
 * Families whose stated probability has not held up: a minimum derived from it
 * would advertise edges that are not there. Same set as CH-014
 * (docs/audits/CH-014-no-edge-suppression-preregistration.md); a family leaves
 * this list only through its own pre-registered test.
 */
export const UNTESTED_PRICE_FAMILIES = new Set(["Corners", "Shots", "Double Chance"]);

/** Rounded UP: at the printed minimum the pick must really break even. */
const minimumOdd = (probabilityPct) => Math.ceil(10000 / probabilityPct - 1e-9) / 100;

/**
 * @param {{ family?: string|null, confidence?: number|string|null, odd?: number|null, bookLine?: number|string|null, bookmakersUsed?: number|string|null }} pick
 * @returns {{ status: "edge"|"no_edge", minOdd: number, odd: number } | { status: "untested" } | null}
 */
export function priceVerdict({ family, confidence, odd, bookLine, bookmakersUsed }) {
  if (odd == null) return null;
  if (UNTESTED_PRICE_FAMILIES.has(String(family))) return { status: "untested" };

  const probability = confidence == null ? Number.NaN : Number(confidence);
  if (!(probability > 0 && probability < 100)) return null;
  // Whole and quarter lines can push: 1/p is only the break-even price on .5 lines.
  if (bookLine != null && Math.abs(Number(bookLine) % 1) !== 0.5) return null;

  // One bookmaker is a quote, not a market: a large gap there is as likely a
  // mismatched line as an edge. Absent counts (legacy rows) are not penalised.
  if (Number(bookmakersUsed) === 1) return null;

  const minOdd = minimumOdd(probability);
  return { status: odd >= minOdd ? "edge" : "no_edge", minOdd, odd };
}
