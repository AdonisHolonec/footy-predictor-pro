import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ConsumerShell from "./ConsumerShell";
import CommandPalette from "./CommandPalette";
import * as appNav from "./appNav";
import { LocaleProvider } from "../../context/LocaleContext";

/**
 * 4-tab IA · PR B — Tickets is a primary tab (Today · Matches · Tickets ·
 * History, + Account until PR C moves it to the avatar sheet). The desktop
 * "secondary" Tickets icon is gone: one entry, the same on both bars.
 */

const noop = () => {};
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("Tickets · primary tab", () => {
  it("the bar is Today · Matches · Tickets · History · Account", () => {
    expect(appNav.PRIMARY_NAV_ITEMS.map((i) => i.id)).toEqual(["home", "matches", "tickets", "history", "profile"]);
  });

  it("no secondary nav remains", () => {
    expect("DESKTOP_SECONDARY_NAV_ITEMS" in appNav).toBe(false);
  });

  it("Tickets renders once per bar, with no secondary rank", () => {
    render(
      <ConsumerShell activeNav="tickets" onNavigate={noop} date="2026-08-25" onDateChange={noop}>
        <div />
      </ConsumerShell>
    );
    const tickets = document.querySelectorAll('[data-nav="tickets"]');
    expect(tickets).toHaveLength(2);
    for (const el of tickets) {
      expect(el.hasAttribute("data-nav-rank")).toBe(false);
      expect(el.getAttribute("aria-current")).toBe("page");
    }
  });
});

describe("Command palette · tab names", () => {
  it("finds the History tab by its bar label", () => {
    localStorage.setItem("footy.locale", "ro");
    const onNavigate = vi.fn();
    render(
      <LocaleProvider>
        <CommandPalette open onClose={noop} matches={[]} onSelectMatch={noop} onNavigate={onNavigate} />
      </LocaleProvider>
    );
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "Istoric" } });
    const row = screen.getAllByRole("button").find((b) => (b.textContent ?? "").trim() === "Istoric");
    expect(row).toBeTruthy();
    fireEvent.click(row!);
    expect(onNavigate).toHaveBeenCalledWith("history");
  });

  it("never lists the alias in the unfiltered palette (no duplicate destination)", () => {
    localStorage.setItem("footy.locale", "ro");
    render(
      <LocaleProvider>
        <CommandPalette open onClose={noop} matches={[]} onSelectMatch={noop} onNavigate={noop} />
      </LocaleProvider>
    );
    const labels = screen.getAllByRole("button").map((b) => (b.textContent ?? "").trim());
    expect(labels).toContain("Rezultate");
    expect(labels).not.toContain("Istoric");
  });
});
