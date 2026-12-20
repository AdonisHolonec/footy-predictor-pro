import { act, renderHook } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requiredTierForDay } from "../helpers";
import { useWorkspaceDates } from "./useWorkspaceDates";

const TODAY = "2026-12-20";

function useHarness(tier: string, initialDates: string[] = [TODAY]) {
  const [date, setDate] = useState(TODAY);
  const [selectedDates, setSelectedDates] = useState<string[]>(initialDates);
  const dates = useWorkspaceDates({ date, setDate, selectedDates, setSelectedDates, userTier: tier, todayKey: TODAY });
  return { date, selectedDates, ...dates };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${TODAY}T10:00:00`));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("requiredTierForDay", () => {
  it("asks for premium for the first day past the free window", () => {
    expect(requiredTierForDay("2026-12-21", TODAY)).toBe("premium");
  });

  it("asks for ultra for a day beyond premium's window", () => {
    expect(requiredTierForDay("2026-12-22", TODAY)).toBe("ultra");
  });
});

describe("useWorkspaceDates", () => {
  it("offers each plan its own forecast window, anchored on today", () => {
    expect(renderHook(() => useHarness("free")).result.current.forecastableDates).toEqual([TODAY]);
    expect(renderHook(() => useHarness("premium")).result.current.forecastableDates).toEqual([TODAY, "2026-12-21"]);
    expect(renderHook(() => useHarness("ultra")).result.current.forecastableDates).toHaveLength(3);
  });

  it("clamps the selected range to the plan's window", () => {
    const { result } = renderHook(() => useHarness("free", [TODAY, "2026-12-21", "2026-12-22"]));
    expect(result.current.activePredictDates).toEqual([TODAY]);
  });

  it("rolls to a new day, anchors the selection on it and shows the sync badge for six seconds", () => {
    const { result } = renderHook(() => useHarness("premium"));
    act(() => result.current.rollToDate("2026-12-21"));
    expect(result.current.date).toBe("2026-12-21");
    expect(result.current.selectedDates[0]).toBe("2026-12-21");
    expect(result.current.dateSyncBadgeUntil).toBeGreaterThan(Date.now());
    act(() => vi.advanceTimersByTime(6000));
    expect(result.current.dateSyncBadgeUntil).toBe(0);
  });
});
