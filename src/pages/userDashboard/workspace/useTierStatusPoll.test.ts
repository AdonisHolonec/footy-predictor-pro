import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const bonusKeys: number[] = [];
vi.mock("../../../hooks/useReferralBonusToasts", () => ({
  useReferralBonusToasts: (_userId: string | null, key: number) => {
    bonusKeys.push(key);
    return { current: null };
  }
}));

import { TIER_STATUS_POLL_MS, useTierStatusPoll } from "./useTierStatusPoll";

function setup(accessToken: string | null = "tok") {
  const refreshTierStatus = vi.fn(async () => undefined);
  const hook = renderHook(() => useTierStatusPoll({ userId: "u1", accessToken, refreshTierStatus }));
  return { ...hook, refreshTierStatus };
}

const lastKey = () => bonusKeys[bonusKeys.length - 1];

beforeEach(() => {
  vi.useFakeTimers();
  bonusKeys.length = 0;
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useTierStatusPoll", () => {
  it("polls every five minutes, not sooner", () => {
    expect(TIER_STATUS_POLL_MS).toBe(5 * 60_000);
    const { refreshTierStatus } = setup();
    act(() => vi.advanceTimersByTime(TIER_STATUS_POLL_MS - 1));
    expect(refreshTierStatus).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(refreshTierStatus).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(TIER_STATUS_POLL_MS));
    expect(refreshTierStatus).toHaveBeenCalledTimes(2);
  });

  it("re-checks the referral bonus queue on the same tick", () => {
    setup();
    const before = lastKey();
    act(() => vi.advanceTimersByTime(TIER_STATUS_POLL_MS));
    expect(lastKey()).toBe(before + 1);
  });

  it("does not poll without a session", () => {
    const { refreshTierStatus } = setup(null);
    act(() => vi.advanceTimersByTime(TIER_STATUS_POLL_MS * 3));
    expect(refreshTierStatus).not.toHaveBeenCalled();
  });

  it("stops polling once unmounted", () => {
    const { refreshTierStatus, unmount } = setup();
    unmount();
    act(() => vi.advanceTimersByTime(TIER_STATUS_POLL_MS * 2));
    expect(refreshTierStatus).not.toHaveBeenCalled();
  });

  it("lets a completed Predict bump the bonus queue on demand", () => {
    const { result } = setup();
    const before = lastKey();
    act(() => result.current.bumpReferralBonuses());
    expect(lastKey()).toBe(before + 1);
  });
});
