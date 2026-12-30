import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PredictionRow } from "../../types";
import { missingPredictionsKey } from "../../utils/stalePredictions";
import { useLeagueSelection } from "./useLeagueSelection";

/** The leagues a person follows belong to the account. A device may show them, and change them when asked to. */
const PREMIER = 39;
const ISRAEL = 383;
const SCOTLAND = 179;

type AuthUser = Parameters<typeof useLeagueSelection>[0]["user"];
/** `leagues` null = signed in, profile not loaded yet: exactly what useAuth publishes first. */
const userWith = (leagues: number[] | null, id = "u1") =>
  ({ id, favoriteLeagues: leagues ?? [], onboardingCompleted: leagues ? true : undefined }) as unknown as AuthUser;

const deviceHas = (ids: number[], inAccount: boolean) => {
  localStorage.setItem("footy.user.favoriteLeagueByUser", JSON.stringify({ u1: ids }));
  if (inAccount) localStorage.setItem("footy.user.leaguesInAccount", JSON.stringify({ u1: true }));
};

const save = vi.fn(async (_ids: number[]) => undefined as unknown);
const setStatus = vi.fn();
const days = ["2026-12-30"];
const open = (first: AuthUser) =>
  renderHook(
    ({ user }) =>
      useLeagueSelection({ user, accessToken: "t", date: days[0], selectedDates: days, updateFavoriteLeagues: save, setStatus, catalog: null }),
    { initialProps: { user: first } }
  );
const settle = () => act(async () => void (await vi.advanceTimersByTimeAsync(1000)));

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  save.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ ok: true, leagues: [] }) })));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the account's leagues on several devices", () => {
  it("opening a device that kept an older list shows the account's, and writes nothing", async () => {
    deviceHas([PREMIER], true);
    const { result, rerender } = open(userWith(null));
    expect(result.current.selectedLeagueIds, "at once, from the device").toEqual([PREMIER]);
    rerender({ user: userWith([PREMIER, ISRAEL, SCOTLAND]) });
    await settle();
    expect(result.current.selectedLeagueIds).toEqual([PREMIER, ISRAEL, SCOTLAND]);
    expect(save).not.toHaveBeenCalled();
  });

  it("a new device never empties the account while the profile is still loading", async () => {
    const { result, rerender } = open(userWith(null));
    await settle();
    expect(save).not.toHaveBeenCalled();
    rerender({ user: userWith([PREMIER, ISRAEL]) });
    await settle();
    expect(result.current.selectedLeagueIds).toEqual([PREMIER, ISRAEL]);
    expect(save).not.toHaveBeenCalled();
  });

  it("choices the account never received are added to it once, and nothing is lost", async () => {
    deviceHas([PREMIER, ISRAEL], false);
    const { result, rerender } = open(userWith([PREMIER, SCOTLAND]));
    await settle();
    expect(result.current.selectedLeagueIds).toEqual([PREMIER, SCOTLAND, ISRAEL]);
    expect(save.mock.calls).toEqual([[[PREMIER, SCOTLAND, ISRAEL]]]);
    rerender({ user: userWith([PREMIER, SCOTLAND, ISRAEL]) }); // the account, read back after the save
    // Later removed on another device: this one follows and does not put it back.
    rerender({ user: userWith([PREMIER, SCOTLAND]) });
    await settle();
    expect(result.current.selectedLeagueIds).toEqual([PREMIER, SCOTLAND]);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("a choice made here is saved once, and an answer read meanwhile does not undo it", async () => {
    const { result, rerender } = open(userWith([PREMIER]));
    await settle();
    act(() => result.current.setSelectedLeagueIdsLimited([PREMIER, ISRAEL]));
    rerender({ user: userWith([PREMIER, SCOTLAND]) });
    expect(result.current.selectedLeagueIds).toEqual([PREMIER, ISRAEL]);
    await settle();
    expect(save.mock.calls).toEqual([[[PREMIER, ISRAEL]]]);
  });

  it("emptying the list on purpose is saved", async () => {
    const { result } = open(userWith([PREMIER]));
    await settle();
    act(() => result.current.setSelectedLeagueIdsLimited([]));
    await settle();
    expect(save.mock.calls).toEqual([[[]]]);
  });

  it("a save that failed is tried again at the next start", async () => {
    save.mockRejectedValueOnce(new Error("offline"));
    const first = open(userWith([PREMIER]));
    await settle();
    act(() => first.result.current.setSelectedLeagueIdsLimited([PREMIER, ISRAEL]));
    await settle();
    expect(setStatus).toHaveBeenCalledWith("offline");
    first.unmount();
    save.mockClear();
    open(userWith([PREMIER]));
    await settle();
    expect(save.mock.calls).toEqual([[[PREMIER, ISRAEL]]]);
  });

  it("another person on the same device gets their own list", async () => {
    deviceHas([PREMIER], true);
    const { result, rerender } = open(userWith([PREMIER]));
    await settle();
    rerender({ user: userWith([SCOTLAND], "u2") });
    await settle();
    expect(result.current.selectedLeagueIds).toEqual([SCOTLAND]);
    expect(save).not.toHaveBeenCalled();
  });
});

describe("matches predicted on another device", () => {
  const row = (id: number, leagueId: number) => ({ id, leagueId }) as unknown as PredictionRow;
  it("names the ones on screen that this device does not hold", () => {
    const history = [row(3, ISRAEL), row(1, PREMIER), row(2, ISRAEL), row(4, SCOTLAND)];
    const onScreen = (r: PredictionRow) => r.leagueId !== SCOTLAND;
    expect(missingPredictionsKey([row(1, PREMIER)], history, onScreen)).toBe("2|3");
    expect(missingPredictionsKey(history, history, onScreen)).toBe("");
  });
});
