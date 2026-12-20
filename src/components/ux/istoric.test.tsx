import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import ConsumerShell from "./ConsumerShell";
import IstoricSection from "./IstoricSection";
import { APP_NAV_ITEMS, PRIMARY_NAV_ITEMS, navTabFor, slugToView, workspacePath } from "./appNav";
import { useWorkspaceRoute } from "../../pages/userDashboard/useWorkspaceRoute";
import { en } from "../../i18n/en";
import { ro } from "../../i18n/ro";

/**
 * 4-tab IA · PR A — Results and Performance are one destination, "Istoric",
 * with a two-segment tab control. Both historical slugs stay the segments'
 * URLs, so every bookmark and deep link keeps working.
 */

type Leaves = Record<string, Record<string, string>>;
const E = en as unknown as Leaves;
const R = ro as unknown as Leaves;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const either = (ns: string, key: string) => new RegExp(`^(${esc(E[ns][key])}|${esc(R[ns][key])})$`);
const noop = () => {};

afterEach(cleanup);

function Harness() {
  const { navView, setNavView } = useWorkspaceRoute();
  const location = useLocation();
  return (
    <ConsumerShell activeNav={navView} onNavigate={setNavView} date="2026-08-25" onDateChange={noop}>
      <span data-testid="path">{location.pathname}</span>
      {(navView === "history" || navView === "statistics") && (
        <IstoricSection
          view={navView}
          onSelect={setNavView}
          results={<div data-testid="results-body" />}
          performance={<div data-testid="performance-body" />}
        />
      )}
    </ConsumerShell>
  );
}

function mount(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/workspace" element={<Harness />} />
        <Route path="/workspace/:view" element={<Harness />} />
      </Routes>
    </MemoryRouter>
  );
}

describe("Istoric · destination model", () => {
  it("the primary bar is Today · Matches · History · Account", () => {
    expect(PRIMARY_NAV_ITEMS.map((i) => i.id)).toEqual(["home", "matches", "history", "profile"]);
    expect(PRIMARY_NAV_ITEMS.map((i) => i.labelKey)).toEqual(["nav.today", "nav.matches", "nav.history", "nav.account"]);
  });

  it("has RO and EN strings for the History tab", () => {
    expect(E.nav.history).toBe("History");
    expect(R.nav.history).toBe("Istoric");
  });

  it("Performance belongs to the History tab; every other view is its own tab", () => {
    expect(navTabFor("statistics")).toBe("history");
    expect(navTabFor("history")).toBe("history");
    for (const view of ["home", "matches", "profile", "tickets", "notifications", "settings"] as const) {
      expect(navTabFor(view)).toBe(view);
    }
  });

  it("keeps both historical slugs: /results and /performance are the two segments", () => {
    expect(slugToView("results")).toBe("history");
    expect(slugToView("performance")).toBe("statistics");
    expect(workspacePath("statistics")).toBe("/workspace/performance");
    // Results and Performance stay separate palette entries (deep-linkable segments).
    expect(APP_NAV_ITEMS.find((i) => i.id === "statistics")?.labelKey).toBe("nav.performance");
  });
});

describe("Istoric · shell", () => {
  it("marks History as the current tab on both bars while Performance is open", () => {
    render(
      <ConsumerShell activeNav="statistics" onNavigate={noop} date="2026-08-25" onDateChange={noop}>
        <div />
      </ConsumerShell>
    );
    expect(document.querySelectorAll('[data-nav="history"][aria-current="page"]')).toHaveLength(2);
    expect(document.querySelector('[data-nav="statistics"]')).toBeNull();
  });
});

describe("Istoric · section", () => {
  it("one H1 for the destination and a tablist that swaps the panel", () => {
    const onSelect = vi.fn();
    render(<IstoricSection view="history" onSelect={onSelect} results={<p>R</p>} performance={<p>P</p>} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(either("nav", "history"));
    const tablist = screen.getByRole("tablist");
    const [results, performance] = within(tablist).getAllByRole("tab");
    expect(results.textContent).toMatch(either("nav", "results"));
    expect(performance.textContent).toMatch(either("nav", "performance"));
    expect(results.getAttribute("aria-selected")).toBe("true");
    const panel = screen.getByRole("tabpanel");
    expect(results.getAttribute("aria-controls")).toBe(panel.id);
    expect(panel.getAttribute("aria-labelledby")).toBe(results.id);
    expect(panel.textContent).toBe("R");
    fireEvent.click(performance);
    expect(onSelect).toHaveBeenCalledWith("statistics");
  });

  it("re-selecting the open segment does not navigate", () => {
    const onSelect = vi.fn();
    render(<IstoricSection view="statistics" onSelect={onSelect} results={<p>R</p>} performance={<p>P</p>} />);
    fireEvent.click(screen.getAllByRole("tab")[1]);
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.getByRole("tabpanel").textContent).toBe("P");
  });
});

describe("Istoric · keyboard (ARIA tabs, manual activation)", () => {
  it("one Tab stop; arrows and Home/End move focus without navigating", () => {
    const onSelect = vi.fn();
    render(<IstoricSection view="history" onSelect={onSelect} results={<p>R</p>} performance={<p>P</p>} />);
    const [results, performance] = screen.getAllByRole("tab");
    expect(results.tabIndex).toBe(0);
    expect(performance.tabIndex).toBe(-1);
    results.focus();
    fireEvent.keyDown(results, { key: "ArrowRight" });
    expect(document.activeElement).toBe(performance);
    fireEvent.keyDown(performance, { key: "ArrowRight" });
    expect(document.activeElement).toBe(results);
    fireEvent.keyDown(results, { key: "End" });
    expect(document.activeElement).toBe(performance);
    fireEvent.keyDown(performance, { key: "Home" });
    expect(document.activeElement).toBe(results);
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe("Istoric · routing", () => {
  it("/workspace/performance opens History on the Performance segment", () => {
    mount("/workspace/performance");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(either("nav", "history"));
    expect(screen.getByTestId("performance-body")).toBeTruthy();
    expect(screen.getAllByRole("tab")[1].getAttribute("aria-selected")).toBe("true");
  });

  it("switching segment changes the URL; the History tab opens on Results", () => {
    mount("/workspace/performance");
    fireEvent.click(screen.getAllByRole("tab")[0]);
    expect(screen.getByTestId("path").textContent).toBe("/workspace/results");
    expect(screen.getByTestId("results-body")).toBeTruthy();
    fireEvent.click(document.querySelector('nav.lg\\:hidden [data-nav="history"]') as HTMLButtonElement);
    expect(screen.getByTestId("path").textContent).toBe("/workspace/results");
  });

  it("pressing the current History tab on Performance keeps Performance", () => {
    mount("/workspace/performance");
    fireEvent.click(document.querySelector('nav.lg\\:hidden [data-nav="history"]') as HTMLButtonElement);
    expect(screen.getByTestId("path").textContent).toBe("/workspace/performance");
    expect(screen.getByTestId("performance-body")).toBeTruthy();
  });
});
