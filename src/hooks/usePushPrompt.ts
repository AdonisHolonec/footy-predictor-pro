import { useCallback, useEffect, useRef, useState } from "react";
import type { PushStatus } from "../services/pushService";

/**
 * When to show the "turn on push" dialog on arrival.
 *
 * Only on a device that could act on it: push supported but off, or an iPhone
 * in Safari that must first add the app to the Home Screen. Never over another
 * dialog or onboarding, never on the first paint, and after "later" not again
 * for 14 days (per user, in this browser). Enabling closes it by itself.
 */
export const PUSH_PROMPT_DELAY_MS = 4000;
export const PUSH_PROMPT_SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

const ASKABLE: ReadonlySet<string> = new Set(["off", "ios-install"]);

export function pushPromptStorageKey(userId: string): string {
  return `fp.pushPrompt:${userId}`;
}

export function shouldShowPushPrompt({
  status,
  snoozedAt,
  now
}: {
  status: PushStatus | "loading";
  snoozedAt: number | null;
  now: number;
}): boolean {
  if (!ASKABLE.has(status)) return false;
  return snoozedAt === null || now - snoozedAt >= PUSH_PROMPT_SNOOZE_MS;
}

function readSnoozedAt(userId: string): number | null {
  try {
    const raw = localStorage.getItem(pushPromptStorageKey(userId));
    if (!raw) return null;
    const value = Number(JSON.parse(raw)?.snoozedAt);
    return Number.isFinite(value) ? value : null;
  } catch {
    // Unreadable storage asks again rather than breaking the dashboard.
    return null;
  }
}

function writeSnoozedAt(userId: string, at: number) {
  try {
    localStorage.setItem(pushPromptStorageKey(userId), JSON.stringify({ snoozedAt: at }));
  } catch {
    /* private mode / quota: the prompt may simply reappear next visit */
  }
}

type Options = {
  userId: string | null;
  status: PushStatus | "loading";
  /** Another dialog or onboarding is on screen. */
  blocked: boolean;
  /** Called once when push turns on while the prompt is open. */
  onEnabled?: () => void;
};

export function usePushPrompt({ userId, status, blocked, onEnabled }: Options) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!userId || blocked || open) return undefined;
    if (!shouldShowPushPrompt({ status, snoozedAt: readSnoozedAt(userId), now: Date.now() })) return undefined;
    const timer = setTimeout(() => setOpen(true), PUSH_PROMPT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [userId, status, blocked, open]);

  // Enabled from the dialog: close it and say so once.
  const onEnabledRef = useRef(onEnabled);
  onEnabledRef.current = onEnabled;
  useEffect(() => {
    if (!open || status !== "on") return;
    setOpen(false);
    onEnabledRef.current?.();
  }, [open, status]);

  const later = useCallback(() => {
    if (userId) writeSnoozedAt(userId, Date.now());
    setOpen(false);
  }, [userId]);

  return { open, later };
}
