/**
 * Counts provider fetches in one history sync so a total outage is reported
 * instead of swallowed. Partial failures stay ok (a few chunks can time out);
 * when EVERY call fails the sync is not healthy, whatever it managed to write.
 * Context: 2026-10-18 → 2026-12-16 every /fixtures call failed and 290 syncs
 * logged ok:true, updated:0.
 */
const MAX_ERROR_CHARS = 300;

function describe(error) {
  if (error == null) return "unknown error";
  if (typeof error === "string") return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

export function createProviderFetchTally() {
  let calls = 0;
  let failures = 0;
  let firstError = null;
  return {
    /** Record one getWithCache result; returns whether it is usable. */
    record(resp) {
      calls += 1;
      const ok = Boolean(resp?.ok);
      if (!ok) {
        failures += 1;
        if (firstError === null) firstError = describe(resp?.error);
      }
      return ok;
    },
    summary() {
      const outage = calls > 0 && failures === calls;
      const error = outage
        ? `provider_unavailable: ${failures}/${calls} fixture calls failed; first: ${firstError}`.slice(0, MAX_ERROR_CHARS)
        : null;
      return { ok: !outage, calls, failures, error };
    }
  };
}
