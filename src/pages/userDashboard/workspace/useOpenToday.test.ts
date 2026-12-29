import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PredictionRow } from "../../../types";
import { useOpenToday } from "./useOpenToday";

const openToday = vi.hoisted(() => vi.fn());
vi.mock("../../../services/openTodayService", () => ({ openToday }));

const rows = (...ids: number[]) => ids.map((id) => ({ id })) as PredictionRow[];
const base = { userId: "u1", accessToken: "t", ready: true, today: "2026-12-26", days: [0], leagueIds: [39, 283] };
const setup = (over: Partial<typeof base> = {}, reload = vi.fn().mockResolvedValue(rows(7))) => ({
  reload,
  ...renderHook((props: typeof base) => useOpenToday({ ...props, reload }), { initialProps: { ...base, ...over } })
});

beforeEach(() => {
  openToday.mockReset().mockResolvedValue([7]);
});
afterEach(() => vi.clearAllMocks());

describe("useOpenToday", () => {
  it("asks once, then reloads the board", async () => {
    const { result, rerender, reload } = setup();
    expect(result.current).toBe(true);
    await waitFor(() => expect(result.current).toBe(false));
    rerender({ ...base, accessToken: "fresh", leagueIds: [283, 39] });
    expect(openToday).toHaveBeenCalledExactlyOnceWith("t", [39, 283], 0);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("waits until the plan is known, and asks again for a new day or other leagues", async () => {
    const { rerender } = setup({ ready: false });
    expect(openToday).not.toHaveBeenCalled();
    rerender(base);
    rerender({ ...base, today: "2026-12-27" });
    rerender({ ...base, today: "2026-12-27", leagueIds: [39] });
    await waitFor(() => expect(openToday).toHaveBeenCalledTimes(3));
  });

  it("reloads again when the first answer was already on its way before the matches were added", async () => {
    const reload = vi.fn().mockResolvedValueOnce(rows(1)).mockResolvedValueOnce(rows(1, 7));
    const { result } = setup({}, reload);
    await waitFor(() => expect(result.current).toBe(false));
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("stays quiet when nothing is ready or the server fails", async () => {
    openToday.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("down"));
    const { result, rerender, reload } = setup();
    await waitFor(() => expect(result.current).toBe(false));
    rerender({ ...base, today: "2026-12-27" });
    await waitFor(() => expect(openToday).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current).toBe(false));
    expect(reload).not.toHaveBeenCalled();
  });

  it("opens each day when it is on screen, and does not ask again on the way back", async () => {
    const { rerender } = setup({ days: [] });
    expect(openToday).not.toHaveBeenCalled();
    for (const day of [0, 1, 2, 1, 0]) rerender({ ...base, days: [day] });
    await waitFor(() => expect(openToday).toHaveBeenCalledTimes(3));
    expect(openToday.mock.calls.map((c) => c[2])).toEqual([0, 1, 2]);
  });

  it("does not keep a day already opened waiting for another one", () => {
    openToday.mockReset().mockResolvedValueOnce([]).mockReturnValue(new Promise(() => undefined));
    const { result, rerender } = setup();
    rerender({ ...base, days: [1] });
    expect(result.current).toBe(true);
    rerender(base);
    expect(result.current).toBe(false);
  });
});
