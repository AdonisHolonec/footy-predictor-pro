import { AsyncLocalStorage } from "node:async_hooks";
import { isAuthorizedCronOrInternalRequest } from "./cronRequestAuth.js";

/**
 * A shorter memory for what one run reads from the provider.
 *
 * Odds are kept for 24 hours. A run early in the morning would therefore decide the odds
 * the afternoon runs work with, for users and for the running experiments alike. With a
 * cap, what it read has expired by then and is read again. It lives in async context, like
 * upstreamBudget.js, because the reads happen deep in the pipeline.
 */
export const TTL_CAP_HEADER = "x-cache-ttl-cap";

/** What moves during a day. Standings and season statistics do not, and are read once a day anyway. */
const MOVES_DURING_THE_DAY = new Set(["/odds", "/fixtures", "/injuries"]);

const scope = new AsyncLocalStorage();

export function capTtl(endpoint, ttlSeconds) {
  const cap = scope.getStore();
  return cap && MOVES_DURING_THE_DAY.has(endpoint) ? Math.min(ttlSeconds, cap) : ttlSeconds;
}

/** Runs `fn` under the cap an authorised cron asked for; anyone else's header is ignored. */
export function withRequestTtlCap(req, fn) {
  const cap = Number(req?.headers?.[TTL_CAP_HEADER]);
  return cap > 0 && isAuthorizedCronOrInternalRequest(req) ? scope.run(cap, fn) : fn();
}
