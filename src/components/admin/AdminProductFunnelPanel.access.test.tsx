import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import AdminProductFunnelPanel from "./AdminProductFunnelPanel";

/*
 * Kept in its own file on purpose: the access path runs through the REAL
 * productFunnelService (only the transport is mocked), so the 403 is mapped
 * exactly as in production and no server wording can leak into the panel.
 */
const fetchWithAuth = vi.fn();
vi.mock("../../utils/apiAuth", () => ({
  fetchWithAuth: (...args: unknown[]) => fetchWithAuth(...args)
}));

afterEach(() => cleanup());

it("shows an access error on a 403, never the server's wording", async () => {
  fetchWithAuth.mockResolvedValue({ ok: false, status: 403, json: async () => ({ error: "Acces interzis: detaliu" }) });
  render(<AdminProductFunnelPanel />);
  expect(await screen.findByText("Este necesar acces de administrator.")).toBeTruthy();
  expect(screen.queryByText(/detaliu/)).toBeNull();
});
