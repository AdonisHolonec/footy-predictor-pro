import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VISIT_GAP_MS } from "../utils/lastVisit";
import { useLastVisit } from "./useLastVisit";

const T0 = Date.UTC(2026, 11, 10, 12, 0, 0);
const key = (id = "anon") => `fp:lastVisit:${id}`;
const iso = (ms: number) => new Date(ms).toISOString();

describe("useLastVisit", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(T0);
  });
  afterEach(() => vi.useRealTimers());

  it("first visit has no marker, and records the activity", () => {
    const { result } = renderHook(() => useLastVisit(null));
    expect(result.current.since).toBeNull();
    expect(JSON.parse(localStorage.getItem(key())!).lastActiveAt).toBe(iso(T0));
  });

  it("a return after the gap exposes the previous activity as the marker", () => {
    localStorage.setItem(key("u1"), JSON.stringify({ lastActiveAt: iso(T0 - VISIT_GAP_MS - 1000), since: null, dismissed: false }));
    const { result } = renderHook(() => useLastVisit("u1"));
    expect(result.current.since).toBe(iso(T0 - VISIT_GAP_MS - 1000));
    expect(result.current.dismissed).toBe(false);
  });

  it("each account keeps its own marker", () => {
    localStorage.setItem(key("u1"), JSON.stringify({ lastActiveAt: iso(T0 - 86_400_000), since: null, dismissed: false }));
    const { result } = renderHook(() => useLastVisit("u2"));
    expect(result.current.since).toBeNull();
  });

  it("dismiss hides the summary for this visit and survives a reload inside it", () => {
    localStorage.setItem(key(), JSON.stringify({ lastActiveAt: iso(T0 - 86_400_000), since: null, dismissed: false }));
    const first = renderHook(() => useLastVisit(null));
    act(() => first.result.current.dismiss());
    expect(first.result.current.dismissed).toBe(true);
    first.unmount();
    vi.setSystemTime(T0 + 60_000);
    const again = renderHook(() => useLastVisit(null));
    expect(again.result.current.dismissed).toBe(true);
    expect(again.result.current.since).toBe(iso(T0 - 86_400_000));
  });

  it("a tab left open past the gap starts a new visit when it becomes visible again", () => {
    const { result } = renderHook(() => useLastVisit(null));
    expect(result.current.since).toBeNull();
    vi.setSystemTime(T0 + VISIT_GAP_MS + 60_000);
    act(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(result.current.since).toBe(iso(T0));
  });

  it("storage that throws (private mode) degrades to no marker, never an error", () => {
    const spy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    const { result } = renderHook(() => useLastVisit(null));
    expect(result.current.since).toBeNull();
    spy.mockRestore();
  });
});
