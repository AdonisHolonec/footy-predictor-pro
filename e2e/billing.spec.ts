import { expect, test } from "@playwright/test";
import { gotoWorkspace, hasCreds, openAccount } from "./helpers";

/*
  Subscriptions are temporarily unavailable — a deliberate product gate
  (src/constants/featureGates.ts), not a billing outage and not an entitlement
  change. Stripe, the billing API and every paid tier are untouched behind it.

  This spec used to prove the opposite: that Premium was one click from a real
  checkout session. That contract is gone, so the interesting question became
  its mirror image — the gate must actually hold. A blurred overlay is easy to
  ship and easy to get subtly wrong: `disabled` can be missed on one of three
  buttons, and a control that still fires would sell a plan the product has
  deliberately stopped selling.

  The assertion therefore stays network-level in the same spirit as before,
  only inverted: driving the real UI must elicit NO billing call at all.
*/

test.describe("billing", () => {
  test.skip(!hasCreds, "E2E_EMAIL / E2E_PASSWORD not configured");

  test("the availability gate blocks checkout, and no billing call escapes", async ({ page }) => {
    await gotoWorkspace(page);

    // Armed before the account route paints, so a call fired during mount is
    // caught too — not just one provoked by the click below.
    const billingCalls: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/billing")) billingCalls.push(`${r.method()} ${r.url()}`);
    });

    await openAccount(page);

    // The section is still there. Removing it would have been the easy fix and
    // the wrong one: people expect their plan controls to exist.
    const card = page.getByTestId("subscription-card");
    await expect(card).toBeVisible({ timeout: 15_000 });
    // Deliberately NOT aria-disabled. The card is a plain div — role
    // `generic`, which does not support the attribute — and marking it
    // disabled leaked onto the support CTA inside it. See profile.spec.
    await expect(card).not.toHaveAttribute("aria-disabled", /.*/);

    // While the gate is on nothing purchasable is rendered at all.
    await expect(page.getByTestId("subscription-gate")).toBeVisible();
    await expect(page.getByTestId("subscription-content")).toHaveCount(0);
    for (const name of [/abonează-te premium/i, /abonează-te ultra/i, /gestionează facturarea/i]) {
      await expect(page.getByRole("button", { name, includeHidden: true })).toHaveCount(0);
    }

    // Absence is the claim, so it needs a settle window rather than something
    // to await: a leaked handler would reach the network well inside this.
    await page.waitForTimeout(2_000);

    expect(billingCalls, "the gated account page still reached /api/billing").toEqual([]);
    await expect(page).toHaveURL(/\/workspace\/account/);

  });
});
