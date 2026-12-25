import { expect, it } from "vitest";
import { clockTime } from "./clockTime";

it("shows the 24-hour clock in both languages, whatever the browser's own", () => {
  const evening = new Date(2026, 11, 26, 19, 30);
  expect([clockTime(evening, "ro"), clockTime(evening, "en")]).toEqual(["19:30", "19:30"]);
});
