import { fetchWithAuth } from "../utils/apiAuth";

/**
 * Admin read of the product-events summary (migration 074). Counts only: the
 * server authorises with assertAdmin before reading and never returns rows.
 * Kept apart from productEvents.ts (the tracker every visitor loads) so this
 * code ships only in the lazy admin chunk.
 */

export type FunnelWindow = 7 | 30 | 90;

export type EventTotal = { event: string; events: number; visitors: number; signedInVisitors: number };
export type FunnelStep = { event: string; visitors: number };
export type Funnel = { id: string; steps: FunnelStep[] };
export type ProductFunnelSummary = { days: number; totals: EventTotal[]; funnels: Funnel[] };

export class ProductFunnelError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`product_funnel_${status}`);
    this.name = "ProductFunnelError";
    this.status = status;
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const count = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

function toTotal(v: unknown): EventTotal | null {
  if (!isRecord(v) || typeof v.event !== "string") return null;
  return { event: v.event, events: count(v.events), visitors: count(v.visitors), signedInVisitors: count(v.signedInVisitors) };
}

function toFunnel(v: unknown): Funnel | null {
  if (!isRecord(v) || typeof v.id !== "string" || !Array.isArray(v.steps)) return null;
  const steps = v.steps
    .filter((s): s is Record<string, unknown> => isRecord(s) && typeof s.event === "string")
    .map((s) => ({ event: String(s.event), visitors: count(s.visitors) }));
  return { id: v.id, steps };
}

export async function fetchProductFunnel(days: FunnelWindow): Promise<ProductFunnelSummary> {
  const res = await fetchWithAuth(`/api/alerts?view=events&scope=admin&days=${days}`);
  if (!res.ok) throw new ProductFunnelError(res.status);
  const payload: unknown = await res.json();
  if (!isRecord(payload)) throw new ProductFunnelError(500);
  return {
    days: count(payload.days) || days,
    totals: (Array.isArray(payload.totals) ? payload.totals : []).map(toTotal).filter((t): t is EventTotal => t !== null),
    funnels: (Array.isArray(payload.funnels) ? payload.funnels : []).map(toFunnel).filter((f): f is Funnel => f !== null)
  };
}

export type ConversionStep = FunnelStep & { fromPrevious: number | null; fromFirst: number | null };

const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : null);

/** Whole-number percentages; null where the base is zero, so nothing divides by it. */
export function conversionSteps(steps: FunnelStep[]): ConversionStep[] {
  const first = steps[0]?.visitors ?? 0;
  return steps.map((step, i) => ({
    ...step,
    fromPrevious: i === 0 ? null : percent(step.visitors, steps[i - 1].visitors),
    fromFirst: percent(step.visitors, first)
  }));
}
