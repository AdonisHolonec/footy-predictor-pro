import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../../context/LocaleContext";
import { ro } from "../../i18n/ro";
import OnboardingCarousel from "./OnboardingCarousel";

const flow = (ro as unknown as Record<string, Record<string, string>>).flow;
const leagueOptions = [
  { id: 39, name: "Premier League", country: "England" },
  { id: 283, name: "SuperLiga", country: "Romania" }
];

function setup(initialLeagueIds = [39]) {
  const onComplete = vi.fn();
  render(<LocaleProvider><OnboardingCarousel leagueOptions={leagueOptions} initialLeagueIds={initialLeagueIds} onComplete={onComplete} /></LocaleProvider>);
  return { onComplete, press: (name: string) => fireEvent.click(screen.getByRole("button", { name })) };
}

afterEach(cleanup);

describe("OnboardingCarousel", () => {
  it("asks one question and finishes on the first press", () => {
    const { onComplete, press } = setup();
    press("SuperLiga");
    press(flow.onboardingGetStarted);
    expect(onComplete).toHaveBeenCalledExactlyOnceWith([39, 283]);
  });

  it("skipping keeps the leagues that were already chosen", () => {
    const { onComplete, press } = setup();
    press("Premier League");
    press(flow.onboardingSkip);
    expect(onComplete).toHaveBeenCalledExactlyOnceWith([39]);
  });

  it("does not continue without a league: there would be no match to show", () => {
    const { onComplete, press } = setup([]);
    press(flow.onboardingGetStarted);
    expect(onComplete).not.toHaveBeenCalled();
  });
});
