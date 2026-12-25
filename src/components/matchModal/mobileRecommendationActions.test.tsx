import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import MatchModal from "../MatchModal";
import MatchListRow from "../ux/MatchListRow";
import { en } from "../../i18n/en";
import { ro } from "../../i18n/ro";
import type { PredictionRow } from "../../types";

/**
 * The match's two actions. Follow is the main button of Match Detail at every
 * width, on the same handler as the list row's star; Report closes the details.
 */

type Leaves = Record<string, Record<string, string>>;
const E = en as unknown as Leaves;
const R = ro as unknown as Leaves;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const either = (ns: string, key: string) => new RegExp(`^(${esc(E[ns][key])}|${esc(R[ns][key])})$`);

vi.mock("../PredictionLaboratory", () => ({ default: () => null }));
vi.mock("../MonteCarloPanel", () => ({ default: () => null }));

afterEach(cleanup);

function row(overrides: Record<string, unknown> = {}): PredictionRow {
  return {
    id: 1,
    leagueId: 39,
    league: "Premier League",
    teams: { home: "Hull City", away: "Manchester United" },
    kickoff: "2026-08-25T17:30:00.000Z",
    status: "NS",
    logos: { home: "https://img/a.png", away: "https://img/b.png" },
    probs: { p1: 0.5, pX: 0.25, p2: 0.25 },
    recommended: { pick: "Over 2.5", family: "Over/Under", confidence: 83, odd: 1.25 },
    ...overrides
  } as unknown as PredictionRow;
}

const noop = () => {};

function renderModal(props: Record<string, unknown> = {}) {
  const onClose = vi.fn();
  render(<MatchModal match={row()} logoColors={{}} onClose={onClose} hashColor={() => "#888"} accessTier="ultra" {...props} />);
  const slot = (name: string) => document.querySelector(`[data-slot="${name}"]`) as HTMLElement | null;
  return { slot, onClose };
}

const isHiddenBelowSm = (el: HTMLElement | null) => Boolean(el && /\bhidden\b/.test(el.className) && /\bsm:(flex|inline-flex|block)\b/.test(el.className));

describe("A · favourite", () => {
  it("1/2. MatchListRow: the star is hidden below sm and present from sm, on the same handler", () => {
    const onToggleWatch = vi.fn();
    const { container } = render(
      <ul>
        <MatchListRow row={row()} watched={false} onToggleWatch={onToggleWatch} onOpen={noop} />
      </ul>
    );
    const star = container.querySelector("li > button[aria-pressed]") as HTMLElement;
    expect(star).toBeTruthy();
    expect(isHiddenBelowSm(star)).toBe(true);
    expect(star.className).toMatch(/\bh-11\b.*\bw-11\b|\bw-11\b.*\bh-11\b/);
    fireEvent.click(star);
    expect(onToggleWatch).toHaveBeenCalledTimes(1);
    // No placeholder: the only other child of the row is the row button itself.
    expect(container.querySelectorAll("li > *")).toHaveLength(2);
  });

  it("Match Detail: Follow says whether the match is followed and calls the same handler", () => {
    const onToggleWatch = vi.fn();
    const { slot } = renderModal({ watched: false, onToggleWatch });
    expect(slot("follow")!.textContent).toMatch(either("detail", "follow"));
    fireEvent.click(slot("follow")!);
    expect(onToggleWatch).toHaveBeenCalledTimes(1);
    cleanup();
    expect(renderModal({ watched: true, onToggleWatch }).slot("follow")!.textContent).toMatch(new RegExp(`^✓ (${R.detail.following}|${E.detail.following})$`));
  });

  it("offers no Follow without a handler (admin workspace shape) or after full time", () => {
    expect(renderModal().slot("follow")).toBeNull();
    cleanup();
    expect(renderModal({ onToggleWatch: noop, match: row({ status: "FT", score: { home: 1, away: 0 } }) }).slot("follow")).toBeNull();
  });
});

describe("B · report and close", () => {
  it("Report sits at the end of the details, once, on the existing handler", () => {
    const onReport = vi.fn();
    const { slot } = renderModal({ onReport });
    expect(slot("report")).toBeNull();
    fireEvent.click(slot("details-toggle")!);
    fireEvent.click(screen.getByRole("button", { name: either("predictionReport", "cardAction") }));
    expect(onReport).toHaveBeenCalledTimes(1);
  });

  it("Close stays in the header at every width", () => {
    const { onClose } = renderModal();
    const close = screen.getByRole("button", { name: either("match", "close") });
    expect(close.className).not.toMatch(/\bhidden\b|sm:hidden/);
    fireEvent.click(close);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
