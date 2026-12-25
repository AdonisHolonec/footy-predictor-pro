/**
 * Characterization harness for the UserDashboard decomposition (PR 2a/2b).
 *
 * Renders the REAL workspace at every route slug with a fixed clock, a fixed
 * signed-in user and a deterministic network stub, and pins:
 *  - the normalized DOM of each view,
 *  - the requests the workspace makes while mounting it.
 *
 * The refactor is required to be invisible: these snapshots must stay
 * byte-identical through every commit that moves code out of UserDashboard.
 * A snapshot change is a behaviour change and has to be justified on its own.
 */
import { act, cleanup, render } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "../../context/LocaleContext";
import { APP_NAV_ITEMS } from "../../components/ux/appNav";

const NOW = new Date("2026-12-20T10:00:00.000Z");

const AUTH = {
  user: {
    id: "user-snapshot",
    email: "snapshot@example.test",
    role: "user",
    isBlocked: false,
    favoriteLeagues: [39, 140],
    onboardingCompleted: true,
    notificationPreferences: {}
  },
  userTier: "premium",
  entitlement: { tier: "premium", hasActiveSubscription: true },
  entitlementResolved: true,
  isSubscriptionExpired: false,
  trialRemainingTime: { premiumMs: 0, ultraMs: 0 },
  tierQuotaExempt: false,
  predictCountToday: 1,
  predictLimitToday: 5,
  trialGrants: [],
  session: { access_token: "test-token", user: { id: "user-snapshot" } },
  authStatus: "authenticated",
  loading: false,
  logout: vi.fn(),
  activate24hTrial: vi.fn(),
  getSession: vi.fn(async () => ({ access_token: "test-token" })),
  refreshTierStatus: vi.fn(async () => undefined),
  updateFavoriteLeagues: vi.fn(async () => undefined),
  updateNotificationPreferences: vi.fn(async () => undefined),
  markOnboardingComplete: vi.fn(async () => undefined)
};

vi.mock("../../hooks/useAuth", () => ({
  useAuth: () => AUTH,
  AuthProvider: ({ children }: { children: unknown }) => children
}));

function predictionRow(id: number, pick: string, confidence: number) {
  return {
    id,
    leagueId: 39,
    league: "Premier League",
    teams: { home: `Home ${id}`, away: `Away ${id}` },
    kickoff: "2026-12-20T15:00:00+00:00",
    status: "NS",
    modelVersion: "v3",
    recommended: { pick, confidence, odd: 1.9 },
    probs: { corners: { over: 0.5 }, shotsOnTarget: { over: 0.5 } }
  };
}

let requests: string[] = [];

function respond(url: string) {
  requests.push(url.replace(/^https?:\/\/[^/]+/, ""));
  return Promise.resolve(
    new Response(JSON.stringify({ ok: true, items: [], mine: true }), {
      status: 200,
      headers: { "content-type": "application/json" }
    })
  );
}

/**
 * The only legitimately unstable parts of the markup: useId values, and clock
 * times, which the app renders with the machine's timezone and default locale
 * (`toLocaleTimeString("ro-RO")`) — 17:00 on a UTC+2 laptop, 03:00 PM on UTC CI.
 */
function normalize(html: string): string {
  return html
    .replace(/:r[0-9a-z]+:/g, ":rID:")
    .replace(/«r[0-9a-z]+»/g, "«rID»")
    .replace(/\b\d{1,2}:\d{2}(?:\s?[AP]M)?/g, "HH:MM");
}

async function renderAt(path: string) {
  const { default: UserDashboard } = await import("../UserDashboard");
  // Statistics loads this one lazily. Loaded up front, it is always drawn; otherwise
  // the snapshot held whichever came first, the section or its placeholder.
  await import("../../components/TrackRecordSection");
  const utils = render(
    <LocaleProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/workspace" element={<UserDashboard />} />
          <Route path="/workspace/:view" element={<UserDashboard />} />
        </Routes>
      </MemoryRouter>
    </LocaleProvider>
  );
  // Let mount effects and their stubbed requests settle.
  await act(async () => {
    await vi.advanceTimersByTimeAsync(50);
  });
  // setImmediate is not faked: it lets the lazy component resolve and its request land.
  for (let i = 0; i < 10; i++) {
    await act(async () => {
      await new Promise((resolve) => setImmediate(resolve));
    });
  }
  return utils;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
  vi.setSystemTime(NOW);
  localStorage.clear();
  localStorage.setItem("footy.locale", "ro");
  // Two cached predictions for the browsed day, so Today and Matches render
  // real rows instead of their empty states.
  localStorage.setItem(
    "footy.user.predictionsByUser",
    JSON.stringify({ [AUTH.user.id]: [predictionRow(1, "Over 2.5", 72), predictionRow(2, "1", 64)] })
  );
  requests = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => respond(typeof input === "string" ? input : input.toString()))
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("workspace characterization", () => {
  it.each(APP_NAV_ITEMS.map((item) => [item.slug]))("renders /workspace/%s unchanged", async (slug) => {
    const { container } = await renderAt(`/workspace/${slug}`);
    expect(normalize(container.innerHTML)).toMatchSnapshot();
  });

  it("makes the same requests while mounting", async () => {
    await renderAt("/workspace");
    expect([...new Set(requests)].sort()).toMatchSnapshot();
  });
});
