/** @vitest-environment jsdom */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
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
  // The way to a paid plan is a message, and it says which plan it is about.
  expect(screen.getAllByRole("link", { name: "Scrie-ne" }).map((a) => a.getAttribute("href"))).toEqual([
    "mailto:holonec@yahoo.ro?subject=Abonament%20Premium",
    "mailto:holonec@yahoo.ro?subject=Abonament%20Ultra"
  ]);
});

describe("the front page's match", () => {
  const show = () =>
    render(
      <LocaleProvider>
        <AuthProvider>
          <MemoryRouter>
            <LandingAccess />
          </MemoryRouter>
        </AuthProvider>
      </LocaleProvider>
    );
  const answer = (body: unknown, ok = true) => vi.stubGlobal("fetch", vi.fn(async () => ({ ok, json: async () => body })));
  afterEach(() => vi.unstubAllGlobals());

  it("draws the real match it was given and leads to the day's page without an account", async () => {
    const match = (kickoffAt: string) => ({ match: { id: 1, home: "Hull City", away: "Liverpool", kickoffAt, dayPath: "/meciuri/2026-12-30", league: "Premier League", ours: { home: 19, draw: 21, away: 60 }, path: "/meci/x-1" } });
    answer(match(new Date().toISOString()));
    show();
    expect((await screen.findByRole("img", { name: /Hull City/ })).getAttribute("aria-label")).toBe("Hull City 19%, Egal 21%, Liverpool 60%");
    expect(screen.getByRole("link", { name: "Vezi meciurile de azi, fără cont" }).getAttribute("href")).toBe("/meciuri");
    cleanup();
    // No match today: the button opens the day of the match shown.
    answer(match(new Date(Date.now() + 3 * 86_400_000).toISOString()));
    show();
    expect((await screen.findByRole("link", { name: "Vezi meciurile, fără cont" })).getAttribute("href")).toBe("/meciuri/2026-12-30");
  });

  it("invents nothing when there is no match or the request fails", async () => {
    answer(null, false);
    show();
    await waitFor(() => expect(screen.getByTestId("landing-pitch").innerHTML).toBe(""));
    expect(document.body.textContent).not.toMatch(/Liverpool|Tottenham/);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Vezi șansele dintr-o privire");
  });
});
