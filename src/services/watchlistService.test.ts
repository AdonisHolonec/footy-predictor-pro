import { describe, expect, it, vi } from "vitest";
import { addToWatchlist, fetchWatchlist, mergeWatchlist, removeFromWatchlist, WATCHLIST_DB_CAP } from "./watchlistService";

/**
 * Minimal stand-in for the PostgREST query builder: records the chain and resolves
 * to the configured result. Only the calls watchlistService makes are modelled.
 */
function fakeClient(result: { data?: unknown; error?: unknown }) {
  const calls: Array<[string, ...unknown[]]> = [];
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "eq", "in", "order", "limit", "delete", "upsert"]) {
    builder[method] = (...args: unknown[]) => {
      calls.push([method, ...args]);
      return builder;
    };
  }
  builder.then = (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve);
  const client = {
    from: vi.fn((table: string) => {
      calls.push(["from", table]);
      return builder;
    })
  };
  return { client: client as never, calls };
}

describe("mergeWatchlist", () => {
  it("keeps local order first, appends remote-only ids, dedupes", () => {
    expect(mergeWatchlist([3, 1], [1, 7, 3, 9])).toEqual([3, 1, 7, 9]);
  });

  it("does not cap: the caller decides what to keep and what to evict", () => {
    expect(mergeWatchlist([1, 2], [3])).toEqual([1, 2, 3]);
  });
});

describe("fetchWatchlist", () => {
  it("reads only the caller's rows, newest first, as numbers", async () => {
    const { client, calls } = fakeClient({ data: [{ fixture_id: 12 }, { fixture_id: "5" }], error: null });
    await expect(fetchWatchlist("u1", client)).resolves.toEqual([12, 5]);
    expect(calls).toContainEqual(["from", "user_watchlist"]);
    expect(calls).toContainEqual(["eq", "user_id", "u1"]);
    expect(calls).toContainEqual(["order", "created_at", { ascending: false }]);
    expect(calls).toContainEqual(["order", "fixture_id", { ascending: false }]);
    expect(calls).toContainEqual(["limit", WATCHLIST_DB_CAP]);
  });

  it("returns null (sync unavailable) on an error, e.g. the table is not migrated yet", async () => {
    const { client } = fakeClient({ data: null, error: { code: "42P01" } });
    await expect(fetchWatchlist("u1", client)).resolves.toBeNull();
  });

  it("returns null without a client or a user", async () => {
    await expect(fetchWatchlist("u1", null)).resolves.toBeNull();
    const { client } = fakeClient({ data: [], error: null });
    await expect(fetchWatchlist("", client)).resolves.toBeNull();
  });
});

describe("addToWatchlist / removeFromWatchlist", () => {
  it("adds idempotently (ON CONFLICT DO NOTHING) and drops invalid ids", async () => {
    const { client, calls } = fakeClient({ error: null });
    await expect(addToWatchlist("u1", [4, 0, -2, Number.NaN, 4, 8], client)).resolves.toBe(true);
    const upsert = calls.find((c) => c[0] === "upsert");
    expect(upsert?.[1]).toEqual([
      { user_id: "u1", fixture_id: 4 },
      { user_id: "u1", fixture_id: 8 }
    ]);
    expect(upsert?.[2]).toEqual({ onConflict: "user_id,fixture_id", ignoreDuplicates: true });
  });

  it("an add with nothing valid is a successful no-op", async () => {
    const { client } = fakeClient({ error: null });
    await expect(addToWatchlist("u1", [0], client)).resolves.toBe(true);
    expect((client as unknown as { from: ReturnType<typeof vi.fn> }).from).not.toHaveBeenCalled();
  });

  it("removes the caller's fixtures, invalid ids dropped", async () => {
    const { client, calls } = fakeClient({ error: null });
    await expect(removeFromWatchlist("u1", [9, 0, 11], client)).resolves.toBe(true);
    expect(calls).toContainEqual(["eq", "user_id", "u1"]);
    expect(calls).toContainEqual(["in", "fixture_id", [9, 11]]);
  });

  it("reports a failed write as false", async () => {
    const { client } = fakeClient({ error: { message: "boom" } });
    await expect(addToWatchlist("u1", [1], client)).resolves.toBe(false);
    await expect(removeFromWatchlist("u1", [1], client)).resolves.toBe(false);
  });
});
