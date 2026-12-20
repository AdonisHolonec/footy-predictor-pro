import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ConsumerShell from "./ConsumerShell";

/**
 * Navigation step 5: pressing the tab you are already on takes you back to the
 * top of that page, the reflex every large mobile app has. It never navigates
 * (so an open segment, e.g. Statistici under Istoric, stays open).
 */

function renderShell(activeNav: "home" | "matches" | "statistics") {
  const onNavigate = vi.fn();
  render(
    <ConsumerShell activeNav={activeNav} onNavigate={onNavigate} date="2026-12-20" onDateChange={() => {}}>
      <div>content</div>
    </ConsumerShell>
  );
  return { onNavigate };
}

const mobileTab = (id: string) => document.querySelector(`nav.lg\\:hidden [data-nav="${id}"]`) as HTMLButtonElement;
const railTab = (id: string) => document.querySelector(`nav.lg\\:flex [data-nav="${id}"]`) as HTMLButtonElement;

describe("tab re-press scrolls to top", () => {
  let scrollTo: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("scrolls smoothly to the top and does not navigate when the current tab is pressed", () => {
    const { onNavigate } = renderShell("matches");
    fireEvent.click(mobileTab("matches"));
    fireEvent.click(railTab("matches"));
    expect(scrollTo).toHaveBeenCalledTimes(2);
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("keeps the open segment: History pressed while on Statistici only scrolls", () => {
    const { onNavigate } = renderShell("statistics");
    fireEvent.click(mobileTab("history"));
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("jumps without animation when the user prefers reduced motion", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduce"), media: query, addEventListener() {}, removeEventListener() {} }));
    renderShell("home");
    fireEvent.click(mobileTab("home"));
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "auto" });
  });

  it("navigates, without scrolling here, when another tab is pressed", () => {
    const { onNavigate } = renderShell("home");
    fireEvent.click(mobileTab("matches"));
    expect(onNavigate).toHaveBeenCalledWith("matches");
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
