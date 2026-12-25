import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../../context/LocaleContext";
import { ensureCatalog } from "../../i18n";

/**
 * The temporary subscription gate: while it is on, nothing that cannot be bought
 * is rendered, and the way to reach us stays usable. It must also stay clear of
 * entitlement: a paying user is still Premium or Ultra, and referral is untouched.
 */

const startCheckout = vi.fn();
const openBillingPortal = vi.fn();

vi.mock("../../services/billingService", () => ({
  startCheckout: (...a: unknown[]) => startCheckout(...a),
  openBillingPortal: (...a: unknown[]) => openBillingPortal(...a),
  loadBillingConfig: () => Promise.resolve({ configured: true })
}));

// The referral and display-name cards fetch on mount; not what this file tests.
vi.mock("../../services/referralService", () => ({
  fetchReferralStatus: () =>
    Promise.resolve({
      hasReferralCode: false,
      code: null,
      inviter: { attributed: 0, qualified: 0, rewarded: 0, successful: 0, earnedDays: 0, capRemaining: 10, cap: 10 },
      invitee: null
    }),
  fetchOrCreateReferralCode: () => Promise.resolve(""),
  claimReferral: () => Promise.resolve({ state: "attributed", expiresAt: null }),
  ReferralError: class extends Error {}
}));
vi.mock("../../services/displayNameService", () => ({
  DISPLAY_NAME_MIN: 3,
  DISPLAY_NAME_MAX: 24,
  fetchDisplayName: () => Promise.resolve(null),
  saveDisplayName: () => Promise.resolve({ ok: true, reason: null, value: null }),
  validateDisplayNameShape: (v: string) => ({ value: v || null, reason: null }),
  tidyDisplayName: (v: string) => v.trim()
}));

const gate = vi.hoisted(() => ({ disabled: true }));
vi.mock("../../constants/featureGates", () => ({
  get SUBSCRIPTIONS_TEMPORARILY_DISABLED() {
    return gate.disabled;
  }
}));

async function renderProfile(over: Record<string, unknown> = {}) {
  const { default: ProfileView } = await import("./ProfileView");
  const props = {
    user: { id: "u1", email: "ana@example.test" },
    userTier: "free",
    isSubscriptionExpired: false,
    freeExpired: false,
    trialRemainingTime: { premiumMs: 0, ultraMs: 0 },
    tierQuotaExempt: false,
    predictCountToday: 1,
    predictLimitToday: 3,
    logout: vi.fn(),
    activate24hTrial: vi.fn(),
    setStatus: vi.fn(),
    trialBusy: null,
    setTrialBusy: vi.fn(),
    billingBusy: null,
    setBillingBusy: vi.fn(),
    billingConfigured: true,
    formatRemaining: () => "00:00:00",
    handleNav: vi.fn(),
    onOpenFavourites: vi.fn(),
    ...over
  };
  return render(
    <LocaleProvider>
      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      <ProfileView {...(props as any)} />
    </LocaleProvider>
  );
}

const card = () => screen.getByTestId("subscription-card");
const content = () => screen.getByTestId("subscription-content");

beforeEach(() => {
  gate.disabled = true;
  startCheckout.mockReset();
  openBillingPortal.mockReset();
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe("the gated card", () => {
  it("keeps the section and says how to get a paid plan", async () => {
    await renderProfile();
    expect(card().textContent).toMatch(/abonament/i);
    expect(screen.getByTestId("subscription-gate").textContent).toMatch(/activăm planul.*holonec@yahoo\.ro/i);
    // Never framed as a payment failure.
    expect(card().textContent).not.toMatch(/eroare|stripe|expirat/i);
  });

  it("renders no price and no purchase control, so nothing can reach Stripe", async () => {
    await renderProfile();
    expect(screen.queryByTestId("subscription-content")).toBeNull();
    const buttons = Array.from(card().querySelectorAll("button"));
    expect(buttons).toHaveLength(1);
    expect(card().textContent).not.toMatch(/€|lei|abonează/i);
    expect(startCheckout).not.toHaveBeenCalled();
    expect(openBillingPortal).not.toHaveBeenCalled();
  });

  it("tells an account whose free days are over", async () => {
    await renderProfile({ freeExpired: true });
    expect(card().textContent).toMatch(/perioada gratuită s-a încheiat/i);
    expect(card().querySelector("a")!.getAttribute("href")).toMatch(/^mailto:holonec@yahoo\.ro\?subject=/);
  });

  it("still tells an account that its subscription expired", async () => {
    await renderProfile({ isSubscriptionExpired: true });
    expect(card().textContent).toMatch(/a expirat/i);
  });
});

describe("the support CTA", () => {
  it("is a real, enabled, keyboard-reachable button", async () => {
    await renderProfile();
    const cta = screen.getByRole("button", { name: /trimite un mesaj/i });
    expect(cta.tagName).toBe("BUTTON");
    expect(cta.hasAttribute("disabled")).toBe(false);
    expect(cta.tabIndex).toBe(0);
    cta.focus();
    expect(document.activeElement).toBe(cta);
  });

  it("has no disabled ancestor, so nothing announces it as unavailable", async () => {
    // The precise shape of the shipped defect: the button was fine, an
    // ancestor was not. Walking up is the only way to catch that — asserting
    // the element in isolation passed the whole time it was broken.
    await renderProfile();
    const cta = screen.getByRole("button", { name: /trimite un mesaj/i });
    expect(cta.closest("[aria-disabled='true']")).toBeNull();
    expect(cta.closest("[disabled]")).toBeNull();
    expect(cta.closest("[aria-hidden='true']")).toBeNull();
  });

  it("opens the existing support dialog rather than navigating away", async () => {
    const handleNav = vi.fn();
    await renderProfile({ handleNav });
    fireEvent.click(screen.getByRole("button", { name: /trimite un mesaj/i }));
    // The same SupportEntry dialog both authenticated trees mount.
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(handleNav).not.toHaveBeenCalled();
  });
});

describe("nothing else is affected", () => {
  it("still shows the user's real tier — the gate is not entitlement", async () => {
    for (const tier of ["free", "premium", "ultra"]) {
      cleanup();
      await renderProfile({ userTier: tier });
      expect(screen.getAllByText(new RegExp(`^plan ${tier}$`, "i")).length).toBeGreaterThan(0);
    }
  });

  it("leaves the referral card mounted and usable", async () => {
    await renderProfile();
    expect(screen.getByTestId("account-referral")).toBeTruthy();
  });

  it("gates only the subscription section, nothing else on the page", async () => {
    await renderProfile();
    expect(screen.queryAllByTestId("subscription-gate")).toHaveLength(1);
  });
});

describe("turning the gate off", () => {
  it("shows the plans and the purchase controls again", async () => {
    gate.disabled = false;
    await renderProfile();
    expect(screen.queryByTestId("subscription-gate")).toBeNull();
    // Purchase controls work again.
    const buttons = Array.from(content().querySelectorAll("button"));
    expect(buttons.some((b) => !b.hasAttribute("disabled"))).toBe(true);
  });
});

describe("trials", () => {
  it("offers only what the account can still try", async () => {
    await renderProfile();
    expect(screen.getByTestId("trial-card").querySelectorAll("button")).toHaveLength(2);
    cleanup();
    await renderProfile({ user: { id: "u1", email: "ana@example.test", premium_trial_activated_at: "2026-01-01" } });
    expect(screen.getByTestId("trial-card").textContent).not.toMatch(/Încearcă Premium/);
    cleanup();
    await renderProfile({ userTier: "ultra" });
    expect(screen.queryByTestId("trial-card")).toBeNull();
  });

  it("shows a running trial instead of an offer", async () => {
    await renderProfile({ userTier: "ultra", trialRemainingTime: { premiumMs: 0, ultraMs: 5000 }, formatRemaining: () => "00:00:05" });
    expect(screen.getByTestId("trial-card").textContent).toMatch(/00:00:05/);
    expect(screen.getByTestId("trial-card").querySelector("button")).toBeNull();
  });
});

describe("the way to the favourites", () => {
  it("opens the favourites themselves, not the whole match list", async () => {
    const onOpenFavourites = vi.fn();
    await renderProfile({ onOpenFavourites });
    fireEvent.click(screen.getByRole("button", { name: /meciuri favorite/i }));
    expect(onOpenFavourites).toHaveBeenCalledTimes(1);
  });
});

describe("localisation", () => {
  it("renders the English wording when the catalogue is English", async () => {
    await ensureCatalog("en");
    window.localStorage.setItem("footy:locale", "en");
    await renderProfile();
    const gateEl = screen.getByTestId("subscription-gate");
    expect(gateEl.textContent).toMatch(/activate your plan/i);
    expect(gateEl.textContent).toMatch(/send a message/i);
    // A missing key would render its dotted path.
    expect(gateEl.textContent).not.toContain("account.subscriptionUnavailable");
  });
});
