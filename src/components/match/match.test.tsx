/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LocaleProvider } from "../../context/LocaleContext";
import { TEAM_KITS, contrast, kitFor, pitchFields } from "../../../server-utils/teamKits.js";
import { SHIRT_PATTERNS } from "../../../server-utils/teamShirt.js";
import type { PredictionRow } from "../../types";
import ChangeBump from "./ChangeBump";
import MatchPitch from "./MatchPitch";
import TenMatches from "./TenMatches";

afterEach(cleanup);

const match = (p1: number | null, pX: number, p2: number, home = "Blackburn", away = "Birmingham") =>
  ({ teams: { home, away }, probs: { p1, pX, p2 } }) as unknown as PredictionRow;
const show = (node: React.ReactNode) => render(<LocaleProvider>{node}</LocaleProvider>);

describe("team shirts", () => {
  it("holds valid colours and patterns only", () => {
    for (const [team, [base, pattern, second, trim]] of Object.entries(TEAM_KITS)) {
      expect(SHIRT_PATTERNS, team).toContain(pattern);
      for (const c of [base, second, trim]) expect(c, team).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("gives an unknown club a neutral shirt instead of invented colours", () => {
    expect(kitFor("Unlisted FC").known).toBe(false);
  });

  it("knows the clubs of the leagues people follow, not only the seven biggest", () => {
    const seen = ["Casa Pia", "Famalicao", "Benfica", "Sporting CP", "Ajax", "Anderlecht", "Celtic", "Galatasaray", "FC Thun", "Malmo FF", "Bodo/Glimt", "Inter Miami", "Maccabi Haifa", "Linfield", "Doncaster", "VfL Bochum", "Girona", "Romania"];
    expect(seen.filter((team) => !kitFor(team).known)).toEqual([]);
  });

  it("dresses a youth, women's or second side like its club, and nobody else", () => {
    expect(kitFor("Arsenal U21")).toEqual(kitFor("Arsenal"));
    expect(kitFor("Everton W")).toEqual(kitFor("Everton"));
    expect(kitFor("Real Sociedad II")).toEqual(kitFor("Real Sociedad"));
    expect(kitFor("Unlisted FC U21").known).toBe(false);
  });

  it("keeps every pairing legible: numbers read on their ground and the two grounds differ", () => {
    // One club for each different shirt: the same colours give the same grounds.
    const teams = [...new Map(Object.entries(TEAM_KITS).map(([team, kit]) => [kit.join(), team])).values()];
    const same = Object.keys(TEAM_KITS).find((team) => team !== "Liverpool" && kitFor(team).base === kitFor("Liverpool").base);
    if (same) expect(pitchFields("Liverpool", same).home.field).not.toBe(pitchFields("Liverpool", same).away.field);
    for (const h of teams) {
      for (const a of teams) {
        if (h === a) continue;
        const f = pitchFields(h, a);
        for (const side of [f.home, f.away]) expect(contrast(side.field, side.ink), `${h} – ${a}`).toBeGreaterThanOrEqual(4.5);
        expect(f.home.field, `${h} – ${a}`).not.toBe(f.away.field);
      }
    }
  });
});

describe("match chances", () => {
  it("states the three chances in one label, adding up to 100", () => {
    show(<MatchPitch match={match(28.6, 26.3, 45.1)} />);
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe("Blackburn 29%, Egal 26%, Birmingham 45%");
  });

  it("prints every chance with its percent sign", () => {
    const { container } = show(<MatchPitch match={match(28.6, 26.3, 45.1)} />);
    expect([...container.querySelectorAll(".fp-zone-number")].map((n) => n.textContent)).toEqual(["29%", "26%", "45%"]);
  });

  describe("counting up", () => {
    let frames: FrameRequestCallback[] = [];
    const tick = (time: number) => {
      const due = frames;
      frames = [];
      due.forEach((run) => run(time));
    };
    const showing = (box: Element) =>
      [...box.querySelectorAll(".fp-count")].map((n) => (n.hasAttribute("data-counting") ? n.lastElementChild : n.firstElementChild)!.textContent);
    const withDuration = (value: string) =>
      vi.spyOn(window, "getComputedStyle").mockReturnValue({ getPropertyValue: () => value } as unknown as CSSStyleDeclaration);

    beforeEach(() => {
      frames = [];
      vi.stubGlobal("requestAnimationFrame", (run: FrameRequestCallback) => frames.push(run));
      vi.stubGlobal("cancelAnimationFrame", () => {});
    });
    afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    it("climbs from 0 to each chance, writing the digits as it goes", () => {
      withDuration(" 1200ms");
      const { container } = show(<MatchPitch match={match(28.6, 26.3, 45.1)} />);
      expect(showing(container)).toEqual(["0", "0", "0"]);
      tick(1000);
      tick(1400);
      const midway = showing(container).map(Number);
      midway.forEach((n, i) => {
        expect(n).toBeGreaterThan(0);
        expect(n).toBeLessThan([29, 26, 45][i]);
      });
      tick(2200);
      expect(container.querySelector("[data-counting]")).toBeNull();
      expect([...container.querySelectorAll(".fp-zone-number")].map((n) => n.textContent)).toEqual(["29%", "26%", "45%"]);
      expect(frames).toHaveLength(0);
    });

    it("waits for its card to be on screen", () => {
      withDuration("1200ms");
      const pitch = (seen: boolean) => <LocaleProvider><MatchPitch match={match(28.6, 26.3, 45.1)} seen={seen} /></LocaleProvider>;
      const { container, rerender } = render(pitch(false));
      expect(container.querySelector("[data-counting]")).toBeNull();
      rerender(pitch(true));
      expect(showing(container)).toEqual(["0", "0", "0"]);
    });

    it("shows the chances at once when motion is reduced", () => {
      withDuration("0ms");
      const { container } = show(<MatchPitch match={match(28.6, 26.3, 45.1)} />);
      expect(showing(container)).toEqual(["29", "26", "45"]);
      expect(frames).toHaveLength(0);
    });
  });

  it("draws nothing when a chance is missing, never a zero", () => {
    const { container } = show(<><MatchPitch match={match(null, 26, 45)} /><TenMatches match={match(null, 26, 45)} /></>);
    expect(container.innerHTML).toBe("");
  });

  it("splits exactly ten matches", () => {
    const { container } = show(<TenMatches match={match(29, 26, 45)} />);
    const kinds = [...container.querySelectorAll("[data-shirt]")].map((n) => n.getAttribute("data-shirt"));
    expect(kinds).toEqual([...Array(3).fill("Blackburn"), ...Array(3).fill("draw"), ...Array(4).fill("Birmingham")]);
  });
});

describe("motion", () => {
  it("bumps the score only when it changes", () => {
    const { container, rerender } = render(<ChangeBump value="0–0">0–0</ChangeBump>);
    const bumps = () => container.querySelector("[data-bumps]")!.getAttribute("data-bumps");
    expect(bumps()).toBe("0");
    rerender(<ChangeBump value="0–0">0–0</ChangeBump>);
    expect(bumps()).toBe("0");
    rerender(<ChangeBump value="1–0">1–0</ChangeBump>);
    expect(bumps()).toBe("1");
  });

  it("times everything from tokens, so reduced motion stops it; only what is live loops", () => {
    const css = readFileSync(join(__dirname, "../../design-system/match-motion.css"), "utf8");
    for (const rule of css.match(/animation: [^;]+;/g)!) {
      expect(rule).toMatch(/var\(--fp-dur/);
      expect(rule).not.toMatch(/\d(ms|s)\b/);
      expect(/infinite/.test(rule), rule).toBe(rule.includes("fp-live-pulse"));
    }
  });
});
