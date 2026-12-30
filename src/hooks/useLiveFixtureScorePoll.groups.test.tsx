import { renderHook, waitFor } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FIXTURE_IDS_PER_CALL, fixtureIdBatches } from "../../server-utils/fixtureIdBatches.js";
import { LocaleProvider } from "../context/LocaleContext";
import type { PredictionRow } from "../types";

const fetchWithAuth = vi.fn();
vi.mock("../utils/apiAuth", () => ({ fetchWithAuth: (...args: unknown[]) => fetchWithAuth(...args) }));

const { useLiveFixtureScorePoll } = await import("./useLiveFixtureScorePoll");

const inPlay = (id: number) =>
  ({ id, status: "1H", kickoff: new Date(Date.now() - 1_800_000).toISOString(), score: { home: 0, away: 0 } }) as unknown as PredictionRow;

const askedIds = (url: string) => (new URL(url, "https://x.test").searchParams.get("ids") ?? "").split(",").filter(Boolean).map(Number);
/** The language setting goes through the same function; only the score requests count here. */
const scoreRequests = () => fetchWithAuth.mock.calls.map(([url]) => askedIds(url)).filter((ids) => ids.length > 0);
const answer = (ids: number[]) => ({
  ok: true,
  json: async () => ({ ok: true, fixtures: ids.map((id) => ({ id, status: "2H", elapsed: 60, score: { home: 2, away: 1 } })) })
});

function poll(count: number) {
  const wrapper = ({ children }: { children: ReactNode }) => <LocaleProvider>{children}</LocaleProvider>;
  return renderHook(
    () => {
      const [rows, setRows] = useState(() => Array.from({ length: count }, (_, i) => inPlay(100 + i)));
      useLiveFixtureScorePoll(rows, setRows);
      return rows;
    },
    { wrapper }
  );
}

const updated = (rows: PredictionRow[]) => rows.filter((r) => r.score?.home === 2).length;

describe("live scores on an evening with more matches than one request may name", () => {
  beforeEach(() => fetchWithAuth.mockReset());

  it("asks in groups the provider accepts and updates every match", async () => {
    fetchWithAuth.mockImplementation(async (url: string) => answer(askedIds(url)));
    const { result } = poll(45);
    await waitFor(() => expect(updated(result.current)).toBe(45));
    const groups = scoreRequests();
    expect(groups.map((g) => g.length)).toEqual([20, 20, 5]);
    expect(new Set(groups.flat()).size).toBe(45);
  });

  it("a refused group leaves the others up to date", async () => {
    fetchWithAuth.mockImplementation(async (url: string) => {
      const ids = askedIds(url);
      return ids.includes(100) ? { ok: false, json: async () => ({ ok: false, error: "upstream" }) } : answer(ids);
    });
    const { result } = poll(27);
    await waitFor(() => expect(updated(result.current)).toBe(7));
  });

  it("an ordinary evening is still one request", async () => {
    fetchWithAuth.mockImplementation(async (url: string) => answer(askedIds(url)));
    const { result } = poll(FIXTURE_IDS_PER_CALL);
    await waitFor(() => expect(updated(result.current)).toBe(FIXTURE_IDS_PER_CALL));
    expect(scoreRequests()).toHaveLength(1);
    expect(fixtureIdBatches([])).toEqual([]);
  });
});
