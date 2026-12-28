import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../../context/LocaleContext";
import SinceLastVisitStrip, { SINCE_VISIT_SHOWN_MS } from "./SinceLastVisitStrip";

const NOW = Date.UTC(2026, 11, 12, 12, 0, 0);
const stats = (wins: number, losses: number) => ({ wins, losses, settled: wins + losses, winRate: 0, pushes: 0, halfWins: 0, halfLosses: 0 });

function renderStrip(props: Partial<Parameters<typeof SinceLastVisitStrip>[0]> = {}) {
  const onViewResults = vi.fn();
  const onDismiss = vi.fn();
  render(
    <LocaleProvider>
      <SinceLastVisitStrip
        since={new Date(NOW - 3 * 86_400_000).toISOString()}
        nowMs={NOW}
        summary={{ finished: 4, stats: stats(3, 1) }}
        onViewResults={onViewResults}
        onDismiss={onDismiss}
        {...props}
      />
    </LocaleProvider>
  );
  return { onViewResults, onDismiss };
}

describe("SinceLastVisitStrip", () => {
  afterEach(() => cleanup());

  it("says when the last visit was, what finished and how the predictions did", () => {
    renderStrip();
    const region = screen.getByRole("region", { name: "Cât ai lipsit" });
    expect(region.textContent).toContain("acum 3 zile");
    expect(region.textContent).toContain("4 meciuri încheiate");
    expect(region.textContent).toContain("3 predicții câștigate");
    expect(region.textContent).toContain("1 pierdută");
  });

  it("uses the singular, and draws no field for a result that did not happen", () => {
    renderStrip({ summary: { finished: 1, stats: stats(1, 0) } });
    const region = screen.getByRole("region");
    expect(region.textContent).toContain("un meci încheiat");
    expect(region.textContent).toContain("1 predicție câștigată");
    expect(region.querySelectorAll("[data-field]")).toHaveLength(1);
  });

  it("renders nothing when nothing finished or nothing was won or lost", () => {
    renderStrip({ summary: { finished: 0, stats: stats(0, 0) } });
    renderStrip({ summary: { finished: 1, stats: stats(0, 0) } });
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("opens Results", () => {
    const { onViewResults, onDismiss } = renderStrip();
    fireEvent.click(screen.getByRole("button", { name: /Vezi rezultatele/ }));
    expect(onViewResults).toHaveBeenCalledTimes(1);
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it("draws the same time as it counts", () => {
    const tokens = readFileSync(join(__dirname, "../../design-system/tokens.css"), "utf8");
    expect(tokens).toContain(`--fp-dur-dwell: ${SINCE_VISIT_SHOWN_MS}ms;`);
  });

  describe("goes away by itself", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());
    const pass = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

    it("folds after its time and is then dismissed, once", () => {
      const { onDismiss } = renderStrip();
      pass(SINCE_VISIT_SHOWN_MS - 1);
      expect(screen.getByRole("region").dataset.folding).toBeUndefined();
      pass(1);
      expect(screen.getByRole("region").dataset.folding).toBe("true");
      expect(onDismiss).not.toHaveBeenCalled();
      pass(1000);
      expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it("folds at once from the close button", () => {
      const { onDismiss } = renderStrip();
      fireEvent.click(screen.getByRole("button", { name: "Ascunde rezumatul" }));
      pass(1000);
      expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it("waits while the user is on it, and goes on from where it stopped", () => {
      renderStrip();
      const region = screen.getByRole("region");
      pass(10_000);
      fireEvent.pointerEnter(region);
      pass(60_000);
      expect(region.dataset.folding).toBeUndefined();
      fireEvent.pointerLeave(region);
      pass(SINCE_VISIT_SHOWN_MS - 10_001);
      expect(region.dataset.folding).toBeUndefined();
      pass(1);
      expect(region.dataset.folding).toBe("true");
    });

    it("waits while the app is in the background", () => {
      renderStrip();
      const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
      fireEvent(document, new Event("visibilitychange"));
      pass(60_000);
      expect(screen.getByRole("region").dataset.folding).toBeUndefined();
      hidden.mockRestore();
    });
  });
});
