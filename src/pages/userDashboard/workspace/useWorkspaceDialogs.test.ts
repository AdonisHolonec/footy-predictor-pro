import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PredictionRow } from "../../../types";

const pushPromptArgs: Array<{ blocked: boolean }> = [];
let inviteOpen = false;

vi.mock("../usePostLoginReferralInvite", () => ({
  usePostLoginReferralInvite: () => ({ open: inviteOpen })
}));
vi.mock("../../../hooks/usePushNotifications", () => ({
  usePushNotifications: () => ({ status: "default" })
}));
vi.mock("../../../hooks/usePushPrompt", () => ({
  usePushPrompt: (args: { blocked: boolean }) => {
    pushPromptArgs.push(args);
    return { open: !args.blocked };
  }
}));

import { useWorkspaceDialogs } from "./useWorkspaceDialogs";

const onboarded = { id: "u1", onboardingCompleted: true, favoriteLeagues: [39] } as never;
const fresh = { id: "u1", onboardingCompleted: false, favoriteLeagues: [] } as never;

function setup(user = onboarded, mayAsk = true) {
  return renderHook(() =>
    useWorkspaceDialogs({
      user,
      session: { access_token: "t" } as never,
      mayAsk,
      onReferralAccepted: vi.fn(),
      onPushEnabled: vi.fn()
    })
  );
}

const lastBlocked = () => pushPromptArgs[pushPromptArgs.length - 1].blocked;

beforeEach(() => {
  pushPromptArgs.length = 0;
  inviteOpen = false;
});

describe("useWorkspaceDialogs — the arrival-dialog rule", () => {
  it("lets the push prompt through when nothing else is up", () => {
    setup();
    expect(lastBlocked()).toBe(false);
  });

  it("waits until a first match has been opened and closed", () => {
    setup(onboarded, false);
    expect(lastBlocked()).toBe(true);
  });

  it("blocks it while the referral invite is open", () => {
    inviteOpen = true;
    setup();
    expect(lastBlocked()).toBe(true);
  });

  it("blocks it while onboarding has not been completed", () => {
    setup(fresh);
    expect(lastBlocked()).toBe(true);
  });

  it("blocks it while the Predict promo is open, and releases it on close", () => {
    const { result } = setup();
    act(() => result.current.setPredictPromoOpen(true));
    expect(lastBlocked()).toBe(true);
    act(() => result.current.setPredictPromoOpen(false));
    expect(lastBlocked()).toBe(false);
  });

  it("blocks it while a prediction report is open", () => {
    const { result } = setup();
    act(() => result.current.setReportRow({ id: 7 } as PredictionRow));
    expect(lastBlocked()).toBe(true);
  });
});

describe("useWorkspaceDialogs — state it owns", () => {
  it("starts with every dialog closed", () => {
    const { result } = setup();
    expect(result.current.reportRow).toBeNull();
    expect(result.current.predictPromoOpen).toBe(false);
    expect(result.current.commandOpen).toBe(false);
    expect(result.current.upgradePrompt).toBeNull();
    expect(result.current.perfCounterModalOpen).toBe(false);
  });

  it("opens and closes the upgrade prompt with its feature and tier", () => {
    const { result } = setup();
    act(() => result.current.setUpgradePrompt({ feature: "corners", requiredTier: "ultra" }));
    expect(result.current.upgradePrompt).toEqual({ feature: "corners", requiredTier: "ultra" });
    act(() => result.current.setUpgradePrompt(null));
    expect(result.current.upgradePrompt).toBeNull();
  });
});
