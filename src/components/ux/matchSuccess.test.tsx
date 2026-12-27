/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../../context/LocaleContext";
import { useMatchFromUrl } from "../../pages/userDashboard/useMatchFromUrl";
import type { MatchSuccess } from "../../types";
import MatchSuccessStrip from "./MatchSuccessStrip";

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

const success: MatchSuccess = {
  fixtureId: 7,
  teams: { home: "Coventry", away: "Chelsea" },
  score: { home: 1, away: 3 },
  recommended: { pick: "Peste 2.5", family: "Over/Under", bookLine: 2.5 },
  odd: 1.67,
  legs: 3,
  won: 4
};

describe("a match we got right, on Today", () => {
  it("says what came out and how many picks were right, and opens the match", () => {
    const onOpen = vi.fn();
    render(<LocaleProvider><MatchSuccessStrip success={success} onOpen={onOpen} /></LocaleProvider>);
    const strip = screen.getByRole("button");
    expect(strip.textContent).toMatch(/Coventry – Chelsea\s1–3/);
    expect(strip.textContent).toContain("1.67");
    expect(strip.textContent).toMatch(/(corecte|picks): 4(?! (din|of))/);
    fireEvent.click(strip);
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it("promises the picks only to a plan that shows them", () => {
    const text = (ticket: boolean) => {
      cleanup();
      render(<LocaleProvider><MatchSuccessStrip success={success} ticket={ticket} onOpen={() => {}} /></LocaleProvider>);
      return screen.getByRole("button").textContent;
    };
    expect(text(true)).toMatch(/Vezi toate selecțiile|See all the picks/);
    expect(text(false)).toMatch(/Vezi meciul|See the match/);
  });

  it("is plain text when the match is outside the user's leagues", () => {
    render(<LocaleProvider><MatchSuccessStrip success={success} /></LocaleProvider>);
    expect(screen.queryByRole("button")).toBeNull();
    expect(document.body.textContent).not.toMatch(/Vezi|See/);
  });
});

describe("the link in the notification", () => {
  it("opens the match once it is loaded, once, and leaves the rest of the address", () => {
    window.history.replaceState(null, "", "/workspace/today?match=7&x=1");
    const open = vi.fn();
    const { rerender } = renderHook(({ ids }: { ids: number[] }) => useMatchFromUrl((id) => (ids.includes(id) ? open : undefined)), {
      initialProps: { ids: [] as number[] }
    });
    expect(open).not.toHaveBeenCalled();
    rerender({ ids: [7] });
    rerender({ ids: [7, 8] });
    expect(open).toHaveBeenCalledOnce();
    expect(window.location.pathname + window.location.search).toBe("/workspace/today?x=1");
  });
});
