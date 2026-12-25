/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { AuthProvider } from "../hooks/useAuth";
import { LocaleProvider } from "../context/LocaleContext";
import { SUBSCRIPTIONS_TEMPORARILY_DISABLED } from "../constants/featureGates";
import { PRICING_CAMPAIGN } from "../constants/pricingCampaign";
import LandingAccess from "./LandingAccess";

vi.mock("../hooks/usePublicRecommendedRecord", () => ({ usePublicRecommendedRecord: () => null }));

afterEach(cleanup);

it("never runs a price campaign while plans cannot be bought", () => {
  expect(PRICING_CAMPAIGN.active).toBe(!SUBSCRIPTIONS_TEMPORARILY_DISABLED);
});

it.runIf(SUBSCRIPTIONS_TEMPORARILY_DISABLED)("offers no subscribe action while plans are closed", () => {
  render(
    <LocaleProvider>
      <AuthProvider>
        <MemoryRouter>
          <LandingAccess />
        </MemoryRouter>
      </AuthProvider>
    </LocaleProvider>
  );
  expect(screen.getByTestId("landing-plans-closed")).toBeTruthy();
  expect(screen.queryByText(/abonează-te|subscribe/i)).toBeNull();
});
