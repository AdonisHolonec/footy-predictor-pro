import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../utils/apiAuth", () => ({ fetchWithAuth: vi.fn() }));

import { fetchWithAuth } from "../utils/apiAuth";
import {
  PushError,
  disablePush,
  enablePush,
  getPushStatus,
  releasePushOnLogout,
  sendTestPush,
  syncPushSubscription,
  urlBase64ToUint8Array
} from "./pushService";

const fetchMock = vi.mocked(fetchWithAuth);
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

type FakeSub = { endpoint: string; toJSON: () => unknown; unsubscribe: ReturnType<typeof vi.fn> };
let current: FakeSub | null;
let permission: NotificationPermission;
const subscribe = vi.fn();
const register = vi.fn();

function makeSub(endpoint = "https://fcm.googleapis.com/fcm/send/abc"): FakeSub {
  return {
    endpoint,
    toJSON: () => ({ endpoint, keys: { p256dh: "p", auth: "a" } }),
    unsubscribe: vi.fn(async () => {
      current = null;
      return true;
    })
  };
}

beforeEach(() => {
  current = null;
  permission = "default";
  fetchMock.mockReset();
  subscribe.mockReset().mockImplementation(async () => (current = makeSub()));
  const registration = { pushManager: { getSubscription: async () => current, subscribe } };
  register.mockReset().mockResolvedValue(registration);
  vi.stubGlobal("PushManager", function PushManager() {});
  vi.stubGlobal("Notification", {
    get permission() {
      return permission;
    },
    requestPermission: vi.fn(async () => (permission = "granted"))
  });
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { register, getRegistration: vi.fn(async () => registration), ready: Promise.resolve(registration) }
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("urlBase64ToUint8Array", () => {
  it("decodes base64url with missing padding", () => {
    expect(Array.from(urlBase64ToUint8Array("AQID_-8"))).toEqual([1, 2, 3, 255, 239]);
  });
});

describe("getPushStatus", () => {
  it("is unsupported without the Push API", async () => {
    vi.stubGlobal("PushManager", undefined);
    expect(await getPushStatus()).toBe("unsupported");
  });

  it("reports denied, off and on from the browser state", async () => {
    permission = "denied";
    expect(await getPushStatus()).toBe("denied");
    permission = "granted";
    expect(await getPushStatus()).toBe("off");
    current = makeSub();
    expect(await getPushStatus()).toBe("on");
  });
});

describe("enablePush", () => {
  it("registers the worker, asks permission, subscribes with the server key and stores it", async () => {
    fetchMock.mockResolvedValueOnce(json(200, { ok: true, configured: true, publicKey: "AQID" })).mockResolvedValueOnce(json(200, { ok: true }));
    expect(await enablePush()).toBe("on");
    expect(register).toHaveBeenCalledWith("/sw.js", { scope: "/" });
    expect(subscribe).toHaveBeenCalledWith(expect.objectContaining({ userVisibleOnly: true }));
    const [url, init] = fetchMock.mock.calls[1];
    expect(String(url)).toBe("/api/alerts?view=push");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ subscription: { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: "p", auth: "a" } } });
  });

  it("stops with 'denied' when the user refuses, and subscribes nothing", async () => {
    vi.mocked(Notification.requestPermission).mockImplementationOnce(async () => (permission = "denied"));
    await expect(enablePush()).rejects.toMatchObject({ code: "denied" });
    expect(subscribe).not.toHaveBeenCalled();
  });

  it("fails as 'unconfigured' when the server has no key", async () => {
    fetchMock.mockResolvedValueOnce(json(200, { ok: true, configured: false, publicKey: null }));
    await expect(enablePush()).rejects.toMatchObject({ code: "unconfigured" });
    expect(subscribe).not.toHaveBeenCalled();
  });

  it("rolls the browser subscription back when the server refuses to store it", async () => {
    fetchMock.mockResolvedValueOnce(json(200, { ok: true, configured: true, publicKey: "AQID" })).mockResolvedValueOnce(json(500, { ok: false }));
    const error = await enablePush().catch((e) => e);
    expect(error).toBeInstanceOf(PushError);
    expect(error.code).toBe("server");
    expect(current).toBeNull();
  });
});

describe("disablePush", () => {
  it("removes the server row first, then unsubscribes the browser", async () => {
    const sub = makeSub();
    current = sub;
    fetchMock.mockResolvedValueOnce(json(200, { ok: true }));
    await disablePush();
    const [, init] = fetchMock.mock.calls[0];
    expect(init?.method).toBe("DELETE");
    expect(JSON.parse(String(init?.body))).toEqual({ endpoint: sub.endpoint });
    expect(sub.unsubscribe).toHaveBeenCalled();
  });

  it("still unsubscribes the browser if the server call fails", async () => {
    const sub = makeSub();
    current = sub;
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    await disablePush();
    expect(sub.unsubscribe).toHaveBeenCalled();
  });
});

describe("syncPushSubscription", () => {
  it("re-posts an existing subscription so the server knows the signed-in owner", async () => {
    permission = "granted";
    current = makeSub();
    fetchMock.mockResolvedValueOnce(json(200, { ok: true }));
    expect(await syncPushSubscription()).toBe(true);
    expect(fetchMock.mock.calls[0][1]?.method).toBe("POST");
  });

  it("does nothing (and never prompts) when not subscribed", async () => {
    permission = "default";
    expect(await syncPushSubscription()).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(Notification.requestPermission).not.toHaveBeenCalled();
  });
});

describe("releasePushOnLogout", () => {
  it("unsubscribes so a shared device stops getting the previous user's alerts", async () => {
    const sub = makeSub();
    current = sub;
    fetchMock.mockResolvedValueOnce(json(200, { ok: true }));
    await releasePushOnLogout();
    expect(sub.unsubscribe).toHaveBeenCalled();
  });

  it("never throws", async () => {
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { getRegistration: () => Promise.reject(new Error("x")) } });
    await expect(releasePushOnLogout()).resolves.toBeUndefined();
  });
});

describe("sendTestPush", () => {
  it("returns how many devices were reached", async () => {
    fetchMock.mockResolvedValueOnce(json(200, { ok: true, sent: 2, removed: 0, failed: 0 }));
    expect(await sendTestPush()).toBe(2);
    expect(String(fetchMock.mock.calls[0][0])).toBe("/api/alerts?view=push&action=test");
  });

  it("maps a 429 to a rate-limit error", async () => {
    fetchMock.mockResolvedValueOnce(json(429, { ok: false }));
    await expect(sendTestPush()).rejects.toMatchObject({ code: "rate_limited" });
  });
});
