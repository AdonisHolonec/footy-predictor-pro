import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { VIEW_TRANSITION_CLASS, runViewTransition } from "./viewTransition";

type StartViewTransition = (cb: () => void) => { finished: Promise<void> };
// The DOM lib types the real API; the tests install a minimal stand-in.
const doc = document as unknown as { startViewTransition?: StartViewTransition };

function mockReducedMotion(reduced: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: reduced && query.includes("reduce"), media: query }));
}

afterEach(() => {
  delete doc.startViewTransition;
  document.documentElement.classList.remove(VIEW_TRANSITION_CLASS);
  vi.unstubAllGlobals();
});

describe("runViewTransition", () => {
  it("updates immediately where the browser has no View Transitions API", () => {
    mockReducedMotion(false);
    const update = vi.fn();
    runViewTransition(update);
    expect(update).toHaveBeenCalledTimes(1);
    expect(document.documentElement.classList.contains(VIEW_TRANSITION_CLASS)).toBe(false);
  });

  it("updates immediately, without a transition, when the user asks for reduced motion", () => {
    mockReducedMotion(true);
    const start = vi.fn<StartViewTransition>();
    doc.startViewTransition = start;
    const update = vi.fn();
    runViewTransition(update);
    expect(start).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("runs the update inside a transition and names the view only while it runs", async () => {
    mockReducedMotion(false);
    let finish!: () => void;
    const finished = new Promise<void>((resolve) => (finish = resolve));
    doc.startViewTransition = (cb) => {
      cb();
      return { finished };
    };
    const update = vi.fn();
    runViewTransition(update);
    expect(update).toHaveBeenCalledTimes(1);
    expect(document.documentElement.classList.contains(VIEW_TRANSITION_CLASS)).toBe(true);
    finish();
    await finished;
    await Promise.resolve();
    expect(document.documentElement.classList.contains(VIEW_TRANSITION_CLASS)).toBe(false);
  });

  it("falls back to a plain update if starting the transition throws", () => {
    mockReducedMotion(false);
    doc.startViewTransition = () => {
      throw new Error("InvalidStateError");
    };
    const update = vi.fn();
    runViewTransition(update);
    expect(update).toHaveBeenCalledTimes(1);
    expect(document.documentElement.classList.contains(VIEW_TRANSITION_CLASS)).toBe(false);
  });
});

describe("wiring", () => {
  const read = (rel: string) => readFileSync(join(__dirname, "..", rel), "utf8");

  it("workspace navigation is the one place that starts a transition", () => {
    expect(read("pages/userDashboard/useWorkspaceRoute.ts")).toMatch(/runViewTransition\(\(\) => navigate\(workspacePath\(view\)\)\)/);
  });

  it("only the content area animates, on the motion tokens", () => {
    const css = read("index.css");
    expect(css).toMatch(/::view-transition-old\(root\),\s*::view-transition-new\(root\)\s*\{\s*animation:\s*none/);
    expect(css).toMatch(/html\.fp-view-transition \[data-fp-view-root\]\s*\{\s*view-transition-name:\s*fp-view/);
    expect(css).toMatch(/::view-transition-new\(fp-view\)\s*\{[^}]*var\(--fp-dur\)[^}]*var\(--fp-ease-emphasized\)/);
    expect(css).toMatch(/::view-transition-old\(fp-view\)\s*\{[^}]*var\(--fp-dur-fast\)/);
    expect(read("components/ux/ConsumerShell.tsx")).toMatch(/<main data-fp-view-root/);
  });
});
