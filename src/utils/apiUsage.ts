import type { UsageSnapshot } from "../types/index";

export type ApiUsageFigures = { usageCount: number; usageLimit: number; usagePct: number };

/** A limit of 0 means "not known": rendered as a dash, never as a made-up quota. */
export const UNKNOWN_API_USAGE: ApiUsageFigures = { usageCount: 0, usageLimit: 0, usagePct: 0 };

/**
 * Today's provider usage from the admin-only snapshot.
 *
 * `updatedAt` is what separates a measurement from the server's placeholder: with
 * no KV record for the day, getApiUsage answers 0/100 and `updatedAt: null`, and
 * 100 is not the account's quota.
 */
export function resolveApiUsage(snapshot: UsageSnapshot | null): ApiUsageFigures {
  const today = snapshot?.today;
  const usageLimit = Number(today?.limit);
  if (!today?.updatedAt || !Number.isFinite(usageLimit) || usageLimit <= 0) return UNKNOWN_API_USAGE;
  const usageCount = Math.max(0, Number(today.count) || 0);
  return { usageCount, usageLimit, usagePct: Math.min(100, (usageCount / usageLimit) * 100) };
}

export function formatApiUsage(usageCount: number, usageLimit: number): string {
  return usageLimit > 0 ? `${usageCount} / ${usageLimit}` : "—";
}
