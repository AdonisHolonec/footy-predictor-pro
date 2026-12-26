import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PredictionRow, User } from "../../../types";

const loadBillingConfig = vi.fn(async () => ({ configured: true }));
vi.mock("../../../services/billingService", () => ({
  loadBillingConfig: () => loadBillingConfig()
}));

import { useAccountActions } from "./useAccountActions";
import { ro } from "../../../i18n/ro";

const copy = ro.account as unknown as Record<string, string>;

const baseUser = {
  id: "u1",
  notificationPrefs: { safe: false, value: true, email: false },
  emailNotificationsConsentedAt: null
} as unknown as User;

function setup(overrides: Partial<Parameters<typeof useAccountActions>[0]> = {}) {
  const setStatus = vi.fn();
  const updateNotificationPreferences = vi.fn(async () => undefined);
  const hook = renderHook((props: Parameters<typeof useAccountActions>[0]) => useAccountActions(props), {
    initialProps: {
      user: baseUser,
      session: { access_token: "tok" },
      preds: [] as PredictionRow[],
      setStatus,
      updateNotificationPreferences,
      ...overrides
    }
  });
  return { ...hook, setStatus, updateNotificationPreferences };
}

const gates = vi.hoisted(() => ({ EMAIL_ALERTS_LIVE: false }));
vi.mock("../../../constants/featureGates", async (original) => {
  const actual = await original<Record<string, unknown>>();
  return Object.defineProperty({ ...actual }, "EMAIL_ALERTS_LIVE", { get: () => gates.EMAIL_ALERTS_LIVE, enumerable: true });
});

beforeEach(() => {
  gates.EMAIL_ALERTS_LIVE = false;
  loadBillingConfig.mockClear();
});

describe("useAccountActions", () => {
  it("seeds the notification draft from the user's saved preferences", () => {
    const { result } = setup();
    expect([result.current.notifySafe, result.current.notifyValue, result.current.notifyEmail]).toEqual([
      false,
      true,
      false
    ]);
  });

  it("re-seeds the draft when the saved preferences change", () => {
    const { result, rerender, setStatus, updateNotificationPreferences } = setup();
    rerender({
      user: { ...baseUser, notificationPrefs: { safe: true, value: false, email: true } } as unknown as User,
      session: { access_token: "tok" },
      preds: [],
      setStatus,
      updateNotificationPreferences
    });
    expect([result.current.notifySafe, result.current.notifyValue, result.current.notifyEmail]).toEqual([
      true,
      false,
      true
    ]);
  });

  it("refuses to save e-mail alerts without the privacy consent", async () => {
    gates.EMAIL_ALERTS_LIVE = true;
    const { result, setStatus, updateNotificationPreferences } = setup();
    act(() => result.current.setNotifyEmail(true));
    await act(() => result.current.saveNotificationPrefs());
    expect(updateNotificationPreferences).not.toHaveBeenCalled();
    expect(setStatus).toHaveBeenCalledWith(copy.emailConsentNeeded);
  });

  it("while emails are not offered, saving neither blocks on them nor touches the stored choice", async () => {
    const { result, setStatus, updateNotificationPreferences } = setup();
    act(() => result.current.setNotifyEmail(true));
    await act(() => result.current.saveNotificationPrefs());
    expect(updateNotificationPreferences).toHaveBeenCalledWith({ safe: false, value: true });
    expect(setStatus).toHaveBeenCalledWith(copy.alertsSaved);
  });

  it("saves the draft and reports success", async () => {
    gates.EMAIL_ALERTS_LIVE = true;
    const { result, setStatus, updateNotificationPreferences } = setup();
    await act(() => result.current.saveNotificationPrefs());
    expect(updateNotificationPreferences).toHaveBeenCalledWith({
      safe: false,
      value: true,
      email: false,
      emailConsentAcknowledged: undefined
    });
    expect(setStatus).toHaveBeenCalledWith(copy.alertsSaved);
    expect(result.current.notifSaveBusy).toBe(false);
  });

  it("loads the billing configuration once", async () => {
    const { result, rerender, setStatus, updateNotificationPreferences } = setup();
    await waitFor(() => expect(result.current.billingConfigured).toBe(true));
    rerender({ user: baseUser, session: { access_token: "tok" }, preds: [], setStatus, updateNotificationPreferences });
    expect(loadBillingConfig).toHaveBeenCalledTimes(1);
  });

  it("previews how many alerts today's predictions would raise", () => {
    const preds = [
      { recommended: { confidence: 72 } },
      { recommended: { confidence: 69 } },
      { recommended: { confidence: 80 }, insufficientData: true },
      { recommended: { confidence: 50, odd: 2.1 } },
      { recommended: { confidence: 50, odd: 1.5 }, valueBet: { detected: true } }
    ] as unknown as PredictionRow[];
    const { result } = setup({ preds });
    expect(result.current.alertsPreview).toEqual({ safe: 1, value: 1 });
  });

  it("refuses the data export without a session", async () => {
    const { result, setStatus } = setup({ session: null });
    await act(() => result.current.downloadPersonalDataExport());
    expect(setStatus).toHaveBeenCalledWith(copy.exportNoSession);
    expect(result.current.exportBusy).toBe(false);
  });

  it("reports whether any account action is busy", () => {
    const { result } = setup();
    expect(result.current.accountBusy).toBe(false);
    act(() => result.current.setTrialBusy("premium"));
    expect(result.current.accountBusy).toBe(true);
  });
});
