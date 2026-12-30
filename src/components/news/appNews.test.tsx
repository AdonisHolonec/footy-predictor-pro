import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHECK_EVERY_MS, QUIET_AFTER_ANSWER_MS, useAppUpdate } from "../../hooks/useAppUpdate";
import { newerBuildOnline, runningBuild } from "../../utils/appVersion";
import { WHATS_NEW } from "../../whatsNew";
import AppNews, { entryToShow } from "./AppNews";

const page = (hash: string) =>
  `<script type="module" src="/assets/index-${hash}.js"></script><link rel="stylesheet" href="/assets/index-${hash}css.css"><link rel="modulepreload" href="/assets/vendor-x.js">`;
const online = (hash: string) => vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, text: async () => page(hash) })));
const T0 = Date.parse("2026-12-31T10:00:00Z");
const OLD_ACCOUNT = "2026-10-01T08:00:00Z";
const [NEWEST] = WHATS_NEW;

let hidden = false;
beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ now: T0 });
  hidden = false;
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
  document.head.innerHTML = page("aaa");
  online("aaa");
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.head.innerHTML = "";
});

const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const comeBack = () =>
  act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(0);
  });

describe("is a newer build online", () => {
  it("compares the entry files of this page with those of the page online", async () => {
    const running = runningBuild();
    expect(running).toEqual(["/assets/index-aaa.js", "/assets/index-aaacss.css"]);
    expect(await newerBuildOnline(running)).toBe(false);
    // A stylesheet that came with a later screen is not a sign of another build.
    expect(await newerBuildOnline([...running, "/assets/index-later.css"])).toBe(false);
    online("bbb");
    expect(await newerBuildOnline(running)).toBe(true);
  });

  it("claims nothing in development, offline, or from an answer that is not the app", async () => {
    online("bbb");
    expect(await newerBuildOnline([])).toBe(false);
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("offline"))));
    expect(await newerBuildOnline(["/assets/index-aaa.js"])).toBe(false);
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, text: async () => "<h1>maintenance</h1>" })));
    expect(await newerBuildOnline(["/assets/index-aaa.js"])).toBe(false);
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, text: async () => page("bbb") })));
    expect(await newerBuildOnline(["/assets/index-aaa.js"])).toBe(false);
  });
});

function Update({ reload }: { reload: () => void }) {
  const { ready, update, later } = useAppUpdate(reload);
  return ready ? <><button onClick={update}>update</button><button onClick={later}>later</button></> : <p>up to date</p>;
}

describe("telling a person about it", () => {
  const reload = vi.fn();
  const told = () => screen.queryByText("update") !== null;
  beforeEach(() => reload.mockReset());

  it("looks when they come back, and every half hour in view, never while hidden", async () => {
    render(<Update reload={reload} />);
    online("bbb");
    await comeBack();
    expect(told(), "just opened").toBe(false);
    hidden = true;
    await pass(CHECK_EVERY_MS);
    expect(fetch).not.toHaveBeenCalled();
    hidden = false;
    await comeBack();
    expect(told()).toBe(true);
    cleanup();
    render(<Update reload={reload} />);
    await pass(CHECK_EVERY_MS);
    expect(told()).toBe(true);
  });

  it("never reloads by itself; the button does", async () => {
    render(<Update reload={reload} />);
    online("bbb");
    await pass(3 * CHECK_EVERY_MS);
    expect(reload).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("update"));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("answered once, it stays quiet for a day, however many releases go out", async () => {
    render(<Update reload={reload} />);
    online("bbb");
    await pass(CHECK_EVERY_MS);
    fireEvent.click(screen.getByText("later"));
    online("ccc");
    await pass(QUIET_AFTER_ANSWER_MS - CHECK_EVERY_MS);
    expect(told()).toBe(false);
    await pass(2 * CHECK_EVERY_MS);
    expect(told()).toBe(true);
  });
});

describe("what's new", () => {
  const shown = () => screen.queryByTestId("whats-new");

  it("shows the newest entry once per device, and stays until closed", () => {
    const { rerender } = render(<AppNews />);
    expect(shown(), "account not known yet").toBeNull();
    rerender(<AppNews accountCreatedAt={OLD_ACCOUNT} />);
    expect(shown()!.querySelectorAll("li")).toHaveLength(NEWEST.lines.ro.length);
    rerender(<AppNews accountCreatedAt={OLD_ACCOUNT} />);
    expect(shown()).toBeTruthy();
    fireEvent.click(shown()!.querySelectorAll("button")[1]);
    expect(shown()).toBeNull();
    cleanup();
    render(<AppNews accountCreatedAt={OLD_ACCOUNT} />);
    expect(shown()).toBeNull();
  });

  it("not for an account made that day or later, nor once it is old", () => {
    expect(entryToShow(`${NEWEST.date}T07:00:00Z`)).toBeNull();
    expect(entryToShow(OLD_ACCOUNT, Date.parse(NEWEST.date) + 40 * 86_400_000)).toBeNull();
    expect(entryToShow(OLD_ACCOUNT, T0, [])).toBeNull();
  });

  it("every entry is short, dated newest first, and says the same in both languages", () => {
    const dates = WHATS_NEW.map((e) => e.date);
    expect(dates).toEqual([...new Set(dates)].sort().reverse());
    for (const { date, lines } of WHATS_NEW) {
      expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(lines.ro.length).toBeGreaterThan(0);
      expect(lines.ro.length).toBeLessThanOrEqual(3);
      expect(lines.en).toHaveLength(lines.ro.length);
      for (const line of [...lines.ro, ...lines.en]) expect(line.length).toBeLessThanOrEqual(110);
    }
  });
});
