import { beforeEach, describe, expect, it, vi } from "vitest";
import { conversionSteps, fetchProductFunnel, ProductFunnelError } from "./productFunnelService";

const fetchWithAuth = vi.fn();
vi.mock("../utils/apiAuth", () => ({
  fetchWithAuth: (...args: unknown[]) => fetchWithAuth(...args)
}));

const json = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

describe("fetchProductFunnel", () => {
  beforeEach(() => fetchWithAuth.mockReset());

  it("asks the admin scope for the chosen window", async () => {
    fetchWithAuth.mockResolvedValue(json(200, { ok: true, days: 7, totals: [], funnels: [] }));
    const summary = await fetchProductFunnel(7);
    expect(fetchWithAuth).toHaveBeenCalledWith("/api/alerts?view=events&scope=admin&days=7");
    expect(summary.days).toBe(7);
  });

  it("throws a typed error carrying the status on a refusal", async () => {
    fetchWithAuth.mockResolvedValue(json(403, { ok: false, error: "Acces interzis" }));
    await expect(fetchProductFunnel(30)).rejects.toMatchObject({ status: 403 });
    await expect(fetchProductFunnel(30)).rejects.toBeInstanceOf(ProductFunnelError);
  });

  it("drops malformed rows instead of rendering them", async () => {
    fetchWithAuth.mockResolvedValue(
      json(200, {
        ok: true,
        days: 30,
        totals: [{ event: "match_open", events: 3, visitors: 2, signedInVisitors: 1 }, { nope: true }],
        funnels: [{ id: "discovery", steps: [{ event: "match_open", visitors: 2 }, "junk"] }, null]
      })
    );
    const summary = await fetchProductFunnel(30);
    expect(summary.totals).toHaveLength(1);
    expect(summary.funnels).toHaveLength(1);
    expect(summary.funnels[0].steps).toHaveLength(1);
  });
});

describe("conversionSteps", () => {
  it("gives each step its share of the previous step and of the first", () => {
    const out = conversionSteps([
      { event: "a", visitors: 200 },
      { event: "b", visitors: 50 },
      { event: "c", visitors: 10 }
    ]);
    expect(out.map((s) => s.fromPrevious)).toEqual([null, 25, 20]);
    expect(out.map((s) => s.fromFirst)).toEqual([100, 25, 5]);
  });

  it("never divides by zero: an empty step yields no percentage", () => {
    const out = conversionSteps([
      { event: "a", visitors: 0 },
      { event: "b", visitors: 0 }
    ]);
    expect(out.map((s) => s.fromPrevious)).toEqual([null, null]);
    expect(out.map((s) => s.fromFirst)).toEqual([null, null]);
  });
});
