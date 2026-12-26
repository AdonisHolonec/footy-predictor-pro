import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { RELOAD_WINDOW_MS, installStaleBuildReload } from "./staleBuildReload";

let clock = 1_000_000;
const reload = vi.fn();
let uninstall = () => {};
const fail = () => {
  const event = new Event("vite:preloadError", { cancelable: true });
  window.dispatchEvent(event);
  return event;
};

beforeEach(() => {
  sessionStorage.clear();
  reload.mockReset();
  uninstall = installStaleBuildReload(reload, () => clock);
});
afterEach(() => {
  uninstall();
  vi.restoreAllMocks();
});

it("loads the page again when a screen's code is gone", () => {
  expect(fail().defaultPrevented).toBe(true);
  expect(reload).toHaveBeenCalledTimes(1);
});

it("does not loop when the reload did not help, and lets the error show", () => {
  fail();
  expect(fail().defaultPrevented).toBe(false);
  expect(reload).toHaveBeenCalledTimes(1);
});

it("helps again at the next release", () => {
  fail();
  clock += RELOAD_WINDOW_MS + 1;
  fail();
  expect(reload).toHaveBeenCalledTimes(2);
});

it("never reloads when it could not remember having done so", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  fail();
  expect(reload).not.toHaveBeenCalled();
});
