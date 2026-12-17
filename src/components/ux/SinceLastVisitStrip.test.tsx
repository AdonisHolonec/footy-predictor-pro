import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../../context/LocaleContext";
import SinceLastVisitStrip from "./SinceLastVisitStrip";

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

  it("summarises what finished since the last visit, with the visit's age", () => {
    renderStrip();
    const region = screen.getByRole("region", { name: /ultima vizită/i });
    expect(region.textContent).toMatch(/acum 3 zile/);
    expect(region.textContent).toContain("4 meciuri încheiate");
    expect(region.textContent).toContain("3 câștigate");
    expect(region.textContent).toContain("1 pierdute");
  });

  it("uses the singular for one match", () => {
    renderStrip({ summary: { finished: 1, stats: stats(1, 0) } });
    expect(screen.getByRole("region").textContent).toContain("1 meci încheiat");
  });

  it("renders nothing when nothing finished", () => {
    renderStrip({ summary: { finished: 0, stats: stats(0, 0) } });
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("opens Results and can be dismissed", () => {
    const { onViewResults, onDismiss } = renderStrip();
    fireEvent.click(screen.getByRole("button", { name: "Vezi rezultatele" }));
    expect(onViewResults).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Ascunde rezumatul" }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
