// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../../context/LocaleContext";
import PlanHeaderStrip from "./PlanHeaderStrip";
import PredictCta from "./PredictCta";
import { PredictDone, PredictProgress } from "./PredictNotices";
import { HEADER_TILE } from "./headerTile";
import { clock, estimatePredictMs, type PredictRun } from "./predictRun";
import { buildPredictAction, type PredictState } from "./predictState";

const LABELS = { label: "Generează predicții", hint: "hint", busy: "Se generează predicțiile…", quotaSpent: "spent" };
const action = (state: PredictState, progress: PredictRun | null = null) => buildPredictAction({ state, labels: LABELS, run: () => {}, progress });
const show = (node: React.ReactNode) => render(<LocaleProvider>{node}</LocaleProvider>);
const pass = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("the longest a run should take", () => {
  it("stays above what production measured, by no more than 20 seconds", () => {
    // predict.timing, 29 Dec 2026: matches in the run → milliseconds it took.
    for (const [matches, took] of [[3, 8_567], [18, 49_073], [32, 88_740]]) {
      const estimate = estimatePredictMs({ matches, days: 1, savedOnly: false });
      expect(estimate).toBeGreaterThan(took);
      expect(estimate).toBeLessThan(took + 20_000);
    }
  });

  it("is short when everything is already calculated", () => {
    expect(estimatePredictMs({ matches: 50, days: 1, savedOnly: true })).toBeLessThan(10_000);
  });

  it("writes minutes and two-digit seconds", () => {
    expect([clock(104), clock(60), clock(9)]).toEqual(["1:44", "1:00", "0:09"]);
  });
});

describe("the countdown", () => {
  it("shows the same time on the button and above the matches, falling to zero", () => {
    const run = { startedAt: Date.now(), estimateMs: 62_000, matches: 21 };
    show(
      <>
        <PredictCta action={action("busy", run)} />
        <PredictProgress run={run} />
      </>
    );
    const button = screen.getByTestId("predict-cta");
    const card = screen.getByTestId("predict-progress");
    expect(button.textContent).toBe("Calculăm1:02");
    expect(card.textContent).toContain("Calculăm 21 de meciuri");
    pass(3_000);
    expect(button.textContent).toBe("Calculăm0:59");
    expect(card.textContent).toContain("0:59");
  });

  it("never sits on 0:00: past the estimate it says it is almost done", () => {
    show(<PredictCta action={action("busy", { startedAt: Date.now(), estimateMs: 5_000, matches: 1 })} />);
    pass(4_000);
    expect(screen.getByTestId("predict-cta").textContent).toBe("Calculăm0:01");
    pass(1_000);
    expect(screen.getByTestId("predict-cta").textContent).toBe("Aproapegata");
    pass(60_000);
    expect(screen.getByTestId("predict-cta").textContent).toBe("Aproapegata");
  });

  it("is announced once, not every second", () => {
    show(<PredictCta action={action("busy", { startedAt: Date.now(), estimateMs: 30_000, matches: 8 })} />);
    pass(5_000);
    expect(screen.getByTestId("predict-status").textContent).toBe("Se generează predicțiile…");
    expect(screen.getByTestId("predict-cta").getAttribute("aria-label")).toBe("Generează predicții — Se generează predicțiile…");
  });

  it("needs no bubble over the page while the page shows the time", () => {
    expect(action("busy", { startedAt: 0, estimateMs: 1, matches: 1 }).bubble).toBe(false);
    expect(action("busy").bubble).toBe(true);
  });
});

describe("the finished message", () => {
  it("leaves by itself after a few seconds", () => {
    const gone = vi.fn();
    show(<PredictDone message="Am generat 12 predicții." onDismiss={gone} />);
    pass(4_000);
    expect(screen.getByTestId("predict-done").hasAttribute("data-folding")).toBe(false);
    pass(1_100);
    expect(screen.getByTestId("predict-done").hasAttribute("data-folding")).toBe(true);
    pass(1_000);
    expect(gone).toHaveBeenCalledTimes(1);
  });

  it("stays twice as long when it also explains the plan's limit", () => {
    show(<PredictDone message="Am generat 50 de predicții. Planul tău include cel mult 50 de meciuri pentru fiecare zi." onDismiss={() => {}} />);
    pass(9_000);
    expect(screen.getByTestId("predict-done").hasAttribute("data-folding")).toBe(false);
    pass(1_100);
    expect(screen.getByTestId("predict-done").hasAttribute("data-folding")).toBe(true);
  });
});

it("the plan card and the button share one box", () => {
  show(
    <>
      <PlanHeaderStrip tier="ultra" requestedTier="ultra" hasActiveBonus={false} bonusUntil={null} />
      <PredictCta action={action("idle")} />
    </>
  );
  for (const id of ["plan-card", "predict-cta"]) expect(screen.getByTestId(id).className).toContain(HEADER_TILE);
});
