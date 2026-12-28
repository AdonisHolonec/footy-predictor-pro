// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { watchPageZoom } from "./pageZoom";

describe("watchPageZoom", () => {
  it("marks the page only while it is zoomed in", () => {
    const viewport = Object.assign(new EventTarget(), { scale: 1 });
    const stop = watchPageZoom(viewport as unknown as VisualViewport);
    const zoomTo = (scale: number) => {
      viewport.scale = scale;
      viewport.dispatchEvent(new Event("resize"));
      return document.documentElement.hasAttribute("data-zoomed");
    };
    expect(document.documentElement.hasAttribute("data-zoomed")).toBe(false);
    expect(zoomTo(2)).toBe(true);
    expect(zoomTo(1)).toBe(false);
    stop();
    expect(zoomTo(2)).toBe(false);
  });

  it("does nothing in a browser that cannot tell the zoom", () => {
    expect(() => watchPageZoom(null)()).not.toThrow();
  });
});

describe("the page under a finger", () => {
  const css = readFileSync(join(__dirname, "../index.css"), "utf8");

  it("moves up and down only, until it is zoomed in", () => {
    expect(css).toMatch(/html:not\(\[data-zoomed\]\),\s*html:not\(\[data-zoomed\]\) \.overflow-y-auto \{\s*touch-action: pan-y pinch-zoom;/);
  });

  it("still shows a real overflow to the scan in e2e/mobileShellAnchor.spec.ts", () => {
    expect(css).not.toMatch(/(html|body)[^{}]*\{[^}]*overflow-x: (hidden|clip)/);
  });
});
