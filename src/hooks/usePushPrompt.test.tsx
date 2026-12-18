import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PUSH_PROMPT_DELAY_MS,
  PUSH_PROMPT_SNOOZE_MS,
  pushPromptStorageKey,
  shouldShowPushPrompt,
  usePushPrompt
} from "./usePushPrompt";

const T0 = Date.parse("2026-12-18T10:00:00Z");

describe("shouldShowPushPrompt", () => {
  it("asks only on a device that could turn push on (off) or install the app first (ios-install)", () => {
    expect(shouldShowPushPrompt({ status: "off", snoozedAt: null, now: T0 })).toBe(true);
    expect(shouldShowPushPrompt({ status: "ios-install", snoozedAt: null, now: T0 })).toBe(true);
    for (const status of ["on", "denied", "unsupported", "unconfigured", "loading"] as const) {
      expect(shouldShowPushPrompt({ status, snoozedAt: null, now: T0 })).toBe(false);
    }
  });

  it("stays quiet for 14 days after 'later', then asks again", () => {
    expect(shouldShowPushPrompt({ status: "off", snoozedAt: T0, now: T0 + PUSH_PROMPT_SNOOZE_MS - 1 })).toBe(false);
    expect(shouldShowPushPrompt({ status: "off", snoozedAt: T0, now: T0 + PUSH_PROMPT_SNOOZE_MS })).toBe(true);
  });
});

type HookProps = Parameters<typeof usePushPrompt>[0];

describe("usePushPrompt", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(T0);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const render = (props: Partial<HookProps> = {}) =>
    renderHook((p: HookProps) => usePushPrompt(p), {
      initialProps: { userId: "u1", status: "off", blocked: false, ...props } as HookProps
    });

  it("opens after a short delay, not on the first paint", () => {
    const { result } = render();
    expect(result.current.open).toBe(false);
    act(() => void vi.advanceTimersByTime(PUSH_PROMPT_DELAY_MS));
    expect(result.current.open).toBe(true);
  });

  it("never opens while another dialog or onboarding is up, nor without a user", () => {
    const blocked = render({ blocked: true });
    const anon = render({ userId: null });
    act(() => void vi.advanceTimersByTime(PUSH_PROMPT_DELAY_MS * 2));
    expect(blocked.result.current.open).toBe(false);
    expect(anon.result.current.open).toBe(false);
  });

  it("'later' closes it and stores the snooze per user", () => {
    const { result } = render();
    act(() => void vi.advanceTimersByTime(PUSH_PROMPT_DELAY_MS));
    act(() => result.current.later());
    expect(result.current.open).toBe(false);
    expect(JSON.parse(localStorage.getItem(pushPromptStorageKey("u1"))!).snoozedAt).toBe(T0 + PUSH_PROMPT_DELAY_MS);
  });

  it("a snoozed user is not asked again on the next visit", () => {
    localStorage.setItem(pushPromptStorageKey("u1"), JSON.stringify({ snoozedAt: T0 - 1000 }));
    const { result } = render();
    act(() => void vi.advanceTimersByTime(PUSH_PROMPT_DELAY_MS * 2));
    expect(result.current.open).toBe(false);
  });

  it("closes by itself once push is on, and reports the success once", () => {
    const onEnabled = vi.fn();
    const { result, rerender } = render({ onEnabled });
    act(() => void vi.advanceTimersByTime(PUSH_PROMPT_DELAY_MS));
    expect(result.current.open).toBe(true);
    rerender({ userId: "u1", status: "on", blocked: false, onEnabled });
    expect(result.current.open).toBe(false);
    expect(onEnabled).toHaveBeenCalledTimes(1);
  });

  it("unreadable storage fails open to asking, never to a crash", () => {
    localStorage.setItem(pushPromptStorageKey("u1"), "{not json");
    const { result } = render();
    act(() => void vi.advanceTimersByTime(PUSH_PROMPT_DELAY_MS));
    expect(result.current.open).toBe(true);
  });
});
