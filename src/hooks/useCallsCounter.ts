import { useCallback, useEffect, useRef, useState } from "react";
import { DayResponse } from "../types";
import type { UsageSnapshot } from "../types/index";
import { loadUsageSnapshot as fetchUsageSnapshot } from "../services/usageService";
import { resolveApiUsage } from "../utils/apiUsage";

export type UseCallsCounterOptions = {
  /** Only a refresh signal: each (re)loaded day may have spent provider calls. */
  day: DayResponse | null;
  isAdmin: boolean;
  setStatus: (message: string) => void;
};

/**
 * Provider quota for the admin workspace.
 *
 * The figures come from the admin-only usage snapshot. They used to be read off
 * the day listing, which is public and deliberately stopped carrying provider
 * usage; the counters then sat at 0 / 100.
 */
export function useCallsCounter({ day, isAdmin, setStatus }: UseCallsCounterOptions) {
  const [usageLoading, setUsageLoading] = useState(false);
  const [usageSnapshot, setUsageSnapshot] = useState<UsageSnapshot | null>(null);
  const inFlight = useRef<Promise<void> | null>(null);

  const load = useCallback(
    (onError?: (message: string) => void) => {
      if (inFlight.current) return inFlight.current;
      setUsageLoading(true);
      const run = fetchUsageSnapshot()
        .then(setUsageSnapshot)
        .catch((error: unknown) => {
          onError?.(error instanceof Error ? error.message : "Nu am putut incarca usage.");
        })
        .finally(() => {
          inFlight.current = null;
          setUsageLoading(false);
        });
      inFlight.current = run;
      return run;
    },
    []
  );

  const loadUsageSnapshot = useCallback(() => load(setStatus), [load, setStatus]);

  // Silent on failure: a background refresh must not overwrite the status line.
  useEffect(() => {
    if (isAdmin) void load();
  }, [isAdmin, day, load]);

  return {
    ...resolveApiUsage(usageSnapshot),
    usageLoading,
    usageSnapshot,
    loadUsageSnapshot
  };
}
