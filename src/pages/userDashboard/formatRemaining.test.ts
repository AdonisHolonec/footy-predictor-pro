import { describe, expect, it } from "vitest";
import { formatRemaining } from "./helpers";

describe("formatRemaining", () => {
  it.each([
    [0, "00:00:00"],
    [-5_000, "00:00:00"],
    [999, "00:00:00"],
    [1_000, "00:00:01"],
    [61_000, "00:01:01"],
    [3_661_000, "01:01:01"],
    [24 * 3_600_000 - 1, "23:59:59"],
    [100 * 3_600_000, "100:00:00"]
  ])("formats %d ms as %s", (ms, expected) => {
    expect(formatRemaining(ms)).toBe(expected);
  });
});
