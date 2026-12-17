import { act, renderHook, waitFor } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { useWatchlistSync, type WatchlistService, type WatchlistStorage } from "./useWatchlistSync";

/**
 * The watchlist stays a local list (instant UI, works signed out); for a signed-in
 * user it is mirrored to user_watchlist.
 *  - The local list is uploaded ONCE per user per device; afterwards the account is
 *    authoritative, so a removal on one device is not resurrected by another.
 *  - Sync is armed only after a successful first read, so a deploy that lands before
 *    migration 072 keeps today's local-only behaviour.
 *  - Toggles are optimistic, written in order, and a failure is undone only for the
 *    user who made it.
 */
function fakeService(overrides: Partial<WatchlistService> = {}): WatchlistService & { log: string[] } {
  const log: string[] = [];
  return {
    log,
    fetch: vi.fn(async () => [] as number[]),
    add: vi.fn(async (_u: string, ids: number[]) => {
      log.push(`add:${ids.join(",")}`);
      return true;
    }),
    remove: vi.fn(async (_u: string, ids: number[]) => {
      log.push(`remove:${ids.join(",")}`);
      return true;
    }),
    ...overrides
  };
}

function memoryStorage(initial: Record<string, string> = {}): WatchlistStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return { data, get: (k) => data[k] ?? null, set: (k, v) => void (data[k] = v) };
}

function setup(
  userId: string | null,
  initial: number[],
  service: WatchlistService,
  storage: WatchlistStorage = memoryStorage()
) {
  return renderHook(
    ({ uid }: { uid: string | null }) => {
      const [ids, setIds] = useState<number[]>(initial);
      const toggle = useWatchlistSync({ userId: uid, ids, setIds, service, storage });
      return { ids, setIds, toggle };
    },
    { initialProps: { uid: userId } }
  );
}

const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
};

describe("useWatchlistSync — first sync on a device", () => {
  it("uploads local-only ids once, merges, and marks the device as migrated", async () => {
    const service = fakeService({ fetch: vi.fn(async () => [7, 3]) });
    const storage = memoryStorage();
    const { result } = setup("u1", [3, 1], service, storage);
    await waitFor(() => expect(result.current.ids).toEqual([3, 1, 7]));
    expect(service.add).toHaveBeenCalledWith("u1", [1]);
    expect(storage.data["footy:watchlist:migrated:u1"]).toBe("1");
  });

  it("does not mark the device migrated when the upload fails (retried next load)", async () => {
    const service = fakeService({ fetch: vi.fn(async () => []), add: vi.fn(async () => false) });
    const storage = memoryStorage();
    setup("u1", [4], service, storage);
    await waitFor(() => expect(service.add).toHaveBeenCalled());
    expect(storage.data["footy:watchlist:migrated:u1"]).toBeUndefined();
  });
});

describe("useWatchlistSync — the account is authoritative once migrated", () => {
  it("a removal made on another device is not resurrected from this device's stale copy", async () => {
    const service = fakeService({ fetch: vi.fn(async () => [7]) });
    const storage = memoryStorage({ "footy:watchlist:migrated:u1": "1" });
    const { result } = setup("u1", [3, 7], service, storage);
    await waitFor(() => expect(result.current.ids).toEqual([7]));
    expect(service.add).not.toHaveBeenCalled();
  });

  it("ids beyond the 80 the UI keeps are deleted from the account", async () => {
    const remote = Array.from({ length: 82 }, (_, i) => 1000 - i);
    const service = fakeService({ fetch: vi.fn(async () => remote) });
    const storage = memoryStorage({ "footy:watchlist:migrated:u1": "1" });
    const { result } = setup("u1", [], service, storage);
    await waitFor(() => expect(result.current.ids).toHaveLength(80));
    await waitFor(() => expect(service.remove).toHaveBeenCalledWith("u1", [920, 919]));
  });
});

describe("useWatchlistSync — toggles", () => {
  it("signed out: no server calls, toggling is local", () => {
    const service = fakeService();
    const { result } = setup(null, [], service);
    act(() => result.current.toggle(5));
    expect(result.current.ids).toEqual([5]);
    expect(service.fetch).not.toHaveBeenCalled();
    expect(service.add).not.toHaveBeenCalled();
  });

  it("synced: add and remove are mirrored to the account", async () => {
    const service = fakeService();
    const { result } = setup("u1", [], service);
    await waitFor(() => expect(service.fetch).toHaveBeenCalled());
    await waitFor(() => expect(result.current.ids).toEqual([]));
    await act(async () => result.current.toggle(9));
    expect(result.current.ids).toEqual([9]);
    await act(async () => result.current.toggle(9));
    expect(result.current.ids).toEqual([]);
    await waitFor(() => expect(service.log).toEqual(["add:9", "remove:9"]));
  });

  it("writes go out in order even when the first is slow", async () => {
    const slow = deferred<boolean>();
    const order: string[] = [];
    const service = fakeService({
      add: vi.fn(async () => {
        order.push("add:start");
        const ok = await slow.promise;
        order.push("add:end");
        return ok;
      }),
      remove: vi.fn(async () => {
        order.push("remove");
        return true;
      })
    });
    const { result } = setup("u1", [], service, memoryStorage({ "footy:watchlist:migrated:u1": "1" }));
    await waitFor(() => expect(service.fetch).toHaveBeenCalled());
    await act(async () => result.current.toggle(4));
    await act(async () => result.current.toggle(4));
    expect(order).toEqual(["add:start"]);
    await act(async () => slow.resolve(true));
    await waitFor(() => expect(order).toEqual(["add:start", "add:end", "remove"]));
  });

  it("a failed write reverts the optimistic toggle", async () => {
    const service = fakeService({ add: vi.fn(async () => false) });
    const { result } = setup("u1", [], service, memoryStorage({ "footy:watchlist:migrated:u1": "1" }));
    await waitFor(() => expect(service.fetch).toHaveBeenCalled());
    await act(async () => result.current.toggle(4));
    await waitFor(() => expect(result.current.ids).toEqual([]));
  });

  it("a write that fails after the user changed does not touch the new user's list", async () => {
    const slow = deferred<boolean>();
    const service = fakeService({ add: vi.fn(() => slow.promise) });
    const storage = memoryStorage({ "footy:watchlist:migrated:u1": "1" });
    const { result, rerender } = setup("u1", [], service, storage);
    await waitFor(() => expect(service.fetch).toHaveBeenCalledTimes(1));
    await act(async () => result.current.toggle(4));
    rerender({ uid: null });
    act(() => result.current.setIds([4, 50]));
    await act(async () => slow.resolve(false));
    expect(result.current.ids).toEqual([4, 50]);
  });

  it("adding past 80 deletes the evicted id from the account too", async () => {
    const full = Array.from({ length: 80 }, (_, i) => i + 1);
    const service = fakeService({ fetch: vi.fn(async () => full) });
    const { result } = setup("u1", full, service, memoryStorage({ "footy:watchlist:migrated:u1": "1" }));
    await waitFor(() => expect(service.fetch).toHaveBeenCalled());
    await act(async () => result.current.toggle(500));
    expect(result.current.ids[0]).toBe(500);
    expect(result.current.ids).toHaveLength(80);
    await waitFor(() => expect(service.log).toEqual(["add:500", "remove:80"]));
  });
});

describe("useWatchlistSync — toggles before the first sync finishes", () => {
  it("are kept and replayed: a removed account id is not resurrected", async () => {
    const first = deferred<number[] | null>();
    const service = fakeService({ fetch: vi.fn(() => first.promise) });
    const { result } = setup("u1", [7, 3], service, memoryStorage({ "footy:watchlist:migrated:u1": "1" }));
    act(() => result.current.toggle(7));
    act(() => result.current.toggle(12));
    await act(async () => first.resolve([7, 3]));
    await waitFor(() => expect(result.current.ids).toEqual([12, 3]));
    await waitFor(() => expect(service.log).toEqual(["remove:7", "add:12"]));
  });

  it("when the first read fails (table not migrated yet), stays local-only and never reverts", async () => {
    const service = fakeService({ fetch: vi.fn(async () => null), add: vi.fn(async () => false) });
    const { result } = setup("u1", [2], service);
    await waitFor(() => expect(service.fetch).toHaveBeenCalled());
    await act(async () => result.current.toggle(8));
    expect(result.current.ids).toEqual([8, 2]);
    expect(service.add).not.toHaveBeenCalled();
  });

  it("unmounting during the first sync applies nothing", async () => {
    const first = deferred<number[] | null>();
    const service = fakeService({ fetch: vi.fn(() => first.promise) });
    const { unmount } = setup("u1", [1], service);
    unmount();
    await act(async () => first.resolve([9]));
    expect(service.add).not.toHaveBeenCalled();
  });
});
