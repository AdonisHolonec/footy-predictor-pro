/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CONTACT_EMAIL } from "../constants/contact";
import { PRIVACY } from "../content/privacy";
import { LocaleProvider } from "../context/LocaleContext";
import Privacy from "./Privacy";

vi.mock("../hooks/useAuth", () => ({ useAuth: () => ({ user: null }) }));
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("privacy policy", () => {
  it.each(["ro", "en"] as const)("%s: says who to write to, for real", async (locale) => {
    localStorage.setItem("footy:locale", locale);
    render(<LocaleProvider><MemoryRouter><Privacy /></MemoryRouter></LocaleProvider>);
    // English loads its dictionary first.
    expect((await screen.findByRole("heading", { level: 1 })).textContent).toBe(PRIVACY[locale].title);
    const links = screen.getAllByRole("link").filter((a) => a.getAttribute("href") === `mailto:${CONTACT_EMAIL}`);
    expect(links.length).toBeGreaterThanOrEqual(3);
    expect(document.body.textContent).not.toMatch(/\{email\}/);
  });

  it("both languages cover the same ground", () => {
    const shape = (locale: "ro" | "en") => PRIVACY[locale].sections.map((s) => [Boolean(s.body), s.items?.length ?? 0]);
    expect(shape("en")).toEqual(shape("ro"));
  });
});
