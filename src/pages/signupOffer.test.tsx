/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import BonusWelcome from "../components/ux/BonusWelcome";
import { LocaleProvider } from "../context/LocaleContext";
import { AuthProvider } from "../hooks/useAuth";
import LandingAccess from "./LandingAccess";
import Login from "./Login";

vi.mock("../hooks/usePublicRecommendedRecord", () => ({ usePublicRecommendedRecord: () => null }));

const show = (page: JSX.Element, offer: object | null, path = "/") => {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => ({ ok: true, json: async () => (String(url).includes("signup-offer") ? { ok: true, offer } : {}) })));
  render(
    <LocaleProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={[path]}>{page}</MemoryRouter>
      </AuthProvider>
    </LocaleProvider>
  );
};
const offer = (left: number) => ({ days: 14, places: 50, left, open: left > 0 });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("free Ultra days for new accounts", () => {
  it("the front page says how many days, for how many people and how many places are left", async () => {
    show(<LandingAccess />, offer(47));
    const card = await screen.findByTestId("landing-offer");
    expect(card.textContent).toBe("14 zile Ultra, gratuit Pentru primii 50 de utilizatori noi. Fără card. Au mai rămas 47 de locuri.");
    expect(card.getAttribute("href")).toBe("/login?mode=signup");
  });

  it("the front page makes no offer once the places are gone or when there is none", async () => {
    for (const state of [offer(0), null]) {
      show(<LandingAccess />, state);
      await waitFor(() => expect(fetch).toHaveBeenCalledWith("/api/backtest?view=signup-offer"));
      await new Promise((r) => setTimeout(r, 0));
      expect(screen.queryByTestId("landing-offer")).toBeNull();
      cleanup();
    }
  });

  it("the sign-up form says when the days start, and says it plainly when they are gone", async () => {
    show(<Login />, offer(1), "/login?mode=signup");
    expect((await screen.findByTestId("signup-offer")).textContent).toContain("când confirmi emailul, cât mai sunt locuri. A mai rămas un loc.");
    cleanup();
    show(<Login />, offer(0), "/login?mode=signup");
    expect((await screen.findByTestId("signup-offer")).textContent).toContain("Toate cele 50 de locuri cu Ultra gratuit s-au ocupat.");
    cleanup();
    show(<Login />, offer(5), "/login");
    await waitFor(() => expect(fetch).toHaveBeenCalledWith("/api/backtest?view=signup-offer"));
    expect(screen.queryByTestId("signup-offer")).toBeNull();
  });
});

it("the welcome names the last day, stays closed once closed, and returns only if the end moves", () => {
  const open = (until: string) =>
    render(
      <LocaleProvider>
        <BonusWelcome userId="u1" until={until} />
      </LocaleProvider>
    );
  open("2027-01-11T12:00:00Z");
  expect(screen.getByRole("heading").textContent).toBe("Ai Ultra gratuit până pe 11\u00a0ianuarie");
  fireEvent.click(screen.getByRole("button", { name: "Ascunde mesajul" }));
  expect(screen.queryByTestId("bonus-welcome")).toBeNull();
  cleanup();
  open("2027-01-11T12:00:00Z");
  expect(screen.queryByTestId("bonus-welcome")).toBeNull();
  cleanup();
  open("2027-01-16T12:00:00Z");
  expect(screen.getByRole("heading").textContent).toContain("16\u00a0ianuarie");
});
