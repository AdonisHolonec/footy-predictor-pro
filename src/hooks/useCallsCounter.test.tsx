import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DayResponse } from "../types";
import type { UsageSnapshot } from "../types/index";
import { formatApiUsage, resolveApiUsage } from "../utils/apiUsage";
import { useCallsCounter } from "./useCallsCounter";

vi.mock("../services/usageService", () => ({ loadUsageSnapshot: vi.fn() }));
import { loadUsageSnapshot } from "../services/usageService";
const fetchMock = vi.mocked(loadUsageSnapshot);

const snapshot = (count: number, limit = 7500, updatedAt: string | null = "2026-12-25T08:00:00Z"): UsageSnapshot => ({
  today: { count, limit, updatedAt },
  yesterday: { count: 0, limit, updatedAt },
  history: []
});
// The public day listing carries no provider usage.
const day = (date: string) => ({ ok: true, date, totalFixtures: 1, leagues: [] }) as unknown as DayResponse;

function mount(isAdmin: boolean) {
  const setStatus = vi.fn();
  const hook = renderHook((p: { day: DayResponse | null; isAdmin: boolean }) => useCallsCounter({ ...p, setStatus }), {
    initialProps: { day: null as DayResponse | null, isAdmin }
  });
  return { ...hook, setStatus };
}

describe("useCallsCounter", () => {
  beforeEach(() => {
    fetchMock.mockReset();
  });

  it("shows the admin snapshot's usage and quota without a click", async () => {
    fetchMock.mockResolvedValue(snapshot(1500));
    const { result } = mount(true);
    await waitFor(() => expect(result.current.usageLimit).toBe(7500));
    expect(result.current).toMatchObject({ usageCount: 1500, usagePct: 20 });
  });

  it("refreshes when the day is reloaded", async () => {
    fetchMock.mockResolvedValueOnce(snapshot(100)).mockResolvedValueOnce(snapshot(250));
    const { result, rerender } = mount(true);
    await waitFor(() => expect(result.current.usageCount).toBe(100));
    rerender({ day: day("2026-12-25"), isAdmin: true });
    await waitFor(() => expect(result.current.usageCount).toBe(250));
  });

  it("never asks for admin data on behalf of a non-admin", () => {
    mount(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails quietly in the background, once, and out loud on request", async () => {
    fetchMock.mockRejectedValue(new Error("Neautorizat"));
    const { result, setStatus } = mount(true);
    await waitFor(() => expect(result.current.usageLoading).toBe(false));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(setStatus).not.toHaveBeenCalled();
    await act(async () => { await result.current.loadUsageSnapshot(); });
    expect(setStatus).toHaveBeenCalledWith("Neautorizat");
  });
});

describe("api usage figures", () => {
  it("treats the server's 0/100 placeholder as unknown, not as the quota", () => {
    const { usageCount, usageLimit } = resolveApiUsage(snapshot(0, 100, null));
    expect(formatApiUsage(usageCount, usageLimit)).toBe("—");
  });
  it("keeps a genuine zero", () => {
    expect(formatApiUsage(0, 7500)).toBe("0 / 7500");
  });
});
