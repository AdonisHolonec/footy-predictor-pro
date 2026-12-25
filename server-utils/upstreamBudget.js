import { AsyncLocalStorage } from "node:async_hooks";

/**
 * A hard ceiling on provider calls for one unit of work.
 *
 * apiBudgetCircuit.js protects the ACCOUNT's day; this protects everything else
 * from one background job. It lives in async context rather than in a parameter
 * because the calls it must count are issued deep inside the pipeline (team
 * statistics, form, head-to-head), by code that must not know who is asking.
 *
 * Outside a scope nothing is counted and nothing is refused.
 */
const scope = new AsyncLocalStorage();

/** @returns {Promise<{ value: any, used: number, refused: number }>} */
export async function withUpstreamBudget(limit, fn) {
  const budget = createBudget(limit);
  const value = await scope.run(budget, () => fn(budget));
  return { value, used: budget.used, refused: budget.refused };
}

function createBudget(limit) {
  const max = Math.max(0, Math.floor(Number(limit) || 0));
  return {
    used: 0,
    refused: 0,
    get remaining() {
      return Math.max(0, max - this.used);
    }
  };
}

/** Reserve one provider call. Synchronous, so parallel callers cannot overshoot. */
export function takeUpstreamCall() {
  const budget = scope.getStore();
  if (!budget) return true;
  if (budget.remaining <= 0) {
    budget.refused += 1;
    return false;
  }
  budget.used += 1;
  return true;
}
