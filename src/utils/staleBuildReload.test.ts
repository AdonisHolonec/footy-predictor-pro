import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RELOADED_AT_KEY, RELOAD_WINDOW_MS, installStaleBuildReload } from "./staleBuildReload";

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

describe("the first file, watched from index.html", () => {
  const html = readFileSync(join(__dirname, "../../index.html"), "utf8");
  const scripts = new DOMParser().parseFromString(html, "text/html").querySelectorAll("script:not([src])");
  const code = [...scripts].map((script) => script.textContent!).find((text) => text.includes("location.reload"))!;
  const reloadPage = vi.fn();
  let time = 5_000_000;
  const at = { now: () => time };

  /** Runs the page's own script and lets one of its files fail. */
  const load = (markup: string) => {
    const doc = document.implementation.createHTMLDocument();
    new Function("document", "location", "setTimeout", "Date", code)(doc, { reload: reloadPage }, (run: () => void) => run(), at);
    doc.body.innerHTML = markup;
    doc.body.firstElementChild!.dispatchEvent(new Event("error"));
  };

  beforeEach(() => reloadPage.mockReset());

  it.each(['<script type="module" src="/assets/index-old.js"></script>', '<link rel="stylesheet" href="/assets/index-old.css">'])("loads the page again, once: %s", (markup) => {
    load(markup);
    load(markup);
    expect(reloadPage).toHaveBeenCalledTimes(1);
    time += RELOAD_WINDOW_MS + 1;
    load(markup);
    expect(reloadPage).toHaveBeenCalledTimes(2);
  });

  it("shares its memory with the rule inside the app, so the two never add up to a loop", () => {
    load('<script src="/assets/index-old.js"></script>');
    expect(sessionStorage.getItem(RELOADED_AT_KEY)).toBe(String(time));
    clock = time + 1;
    expect(fail().defaultPrevented).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it("leaves alone a picture or a file of someone else", () => {
    load('<img src="/assets/shirt.png">');
    load('<script src="https://elsewhere.example/x.js"></script>');
    load('<link rel="modulepreload" href="/assets/later.js">');
    expect(reloadPage).not.toHaveBeenCalled();
  });

  it("does not reload when it could not remember having done so", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    load('<script src="/assets/index-old.js"></script>');
    expect(reloadPage).not.toHaveBeenCalled();
  });
});
