/**
 * Motion-foundation guards.
 *
 * `--fp-ease` used to hold a whole transition shorthand ("200ms cubic-bezier(…)")
 * and was fed into an arbitrary Tailwind duration utility. A shorthand is not a <time>,
 * so the browser dropped the declaration: production measured
 * `transition-duration: 0s` on every element carrying it, and hover, press and
 * collapse states snapped instead of moving.
 *
 * Duration and easing are now separate tokens, exposed as Tailwind utilities
 * (`duration-fp*`, `ease-fp*`). These tests keep the two from being merged again.
 */
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import tailwindConfig from "../../tailwind.config.js";

const SRC = join(__dirname, "..");
const TOKENS = readFileSync(join(__dirname, "tokens.css"), "utf8");

const DURATION_TOKENS = ["--fp-dur-fast", "--fp-dur", "--fp-dur-slow", "--fp-dur-scene", "--fp-dur-tally", "--fp-dur-dwell"] as const;
const EASING_TOKENS = ["--fp-ease-out", "--fp-ease-emphasized"] as const;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|css)$/.test(name) && !p.endsWith("motion.guard.test.ts")) out.push(p);
  }
  return out;
}

/** First declaration of a custom property in tokens.css (the light :root). */
function tokenValue(name: string): string | null {
  const m = TOKENS.match(new RegExp(`${name}:\\s*([^;]+);`));
  return m ? m[1].trim() : null;
}

describe("motion tokens", () => {
  it.each(DURATION_TOKENS)("%s is a plain <time> value", (name) => {
    expect(tokenValue(name)).toMatch(/^\d+ms$/);
  });

  it.each(EASING_TOKENS)("%s is a plain timing function", (name) => {
    expect(tokenValue(name)).toMatch(/^cubic-bezier\([^)]+\)$/);
  });

  it("the composite shorthand tokens are gone", () => {
    expect(TOKENS).not.toMatch(/--fp-ease(-fast)?:/);
  });

  it("reduced motion zeroes every duration token", () => {
    const block = TOKENS.match(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*:root\s*\{([^}]*)\}/);
    expect(block).not.toBeNull();
    for (const name of DURATION_TOKENS) {
      expect(block![1]).toMatch(new RegExp(`${name}:\\s*0ms`));
    }
  });
});

describe("motion utilities", () => {
  const theme = (tailwindConfig as { theme: { extend: Record<string, Record<string, string>> } }).theme.extend;

  it("Tailwind exposes the duration tokens", () => {
    expect(theme.transitionDuration).toMatchObject({
      "fp-fast": "var(--fp-dur-fast)",
      fp: "var(--fp-dur)",
      "fp-slow": "var(--fp-dur-slow)"
    });
  });

  it("Tailwind exposes the easing tokens", () => {
    expect(theme.transitionTimingFunction).toMatchObject({
      fp: "var(--fp-ease-out)",
      "fp-emphasized": "var(--fp-ease-emphasized)"
    });
  });

  // Named utilities only: an arbitrary var() is where a wrong token type slips
  // through unnoticed, because Tailwind emits whatever it is given.
  it.each([
    ["duration", /duration-\[var\(/],
    ["ease", /ease-\[var\(/]
  ])("no source file uses an arbitrary var() %s utility", (_kind, pattern) => {
    const offenders = walk(SRC).filter((f) => pattern.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });

  it("press feedback uses the fast duration", () => {
    for (const file of ["Button.tsx", "IconButton.tsx"]) {
      expect(readFileSync(join(__dirname, file), "utf8")).toContain("duration-fp-fast");
    }
  });
});
