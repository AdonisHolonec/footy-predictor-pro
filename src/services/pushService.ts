import { fetchWithAuth } from "../utils/apiAuth";

/**
 * Web Push on this device (server side: /api/alerts?view=push, migration 075).
 *
 * The browser subscription and the server row are kept in step: enabling
 * stores the row and rolls the browser back if the server refuses; disabling
 * deletes the row first and always unsubscribes the browser. Nothing here ever
 * prompts for permission except enablePush, which only runs on a user's click.
 */

export type PushStatus = "unsupported" | "ios-install" | "unconfigured" | "denied" | "off" | "on";
export type PushErrorCode = "unsupported" | "denied" | "unconfigured" | "rate_limited" | "server";

export class PushError extends Error {
  readonly code: PushErrorCode;
  constructor(code: PushErrorCode) {
    super(`push_${code}`);
    this.name = "PushError";
    this.code = code;
  }
}

const ENDPOINT = "/api/alerts?view=push";
const SW_URL = "/sw.js";

export function urlBase64ToUint8Array(value: string): Uint8Array {
  const padded = value + "=".repeat((4 - (value.length % 4)) % 4);
  const raw = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function hasPushApi(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof navigator !== "undefined" &&
    "serviceWorker" in navigator &&
    typeof (globalThis as { PushManager?: unknown }).PushManager === "function" &&
    typeof (globalThis as { Notification?: unknown }).Notification !== "undefined"
  );
}

/** iOS only exposes Web Push to a site added to the Home Screen. */
function isIosBrowserTab(): boolean {
  if (typeof navigator === "undefined") return false;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    (typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches);
  return ios && !standalone;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration("/");
  return registration ? registration.pushManager.getSubscription() : null;
}

export async function getPushStatus(): Promise<PushStatus> {
  if (!hasPushApi()) return isIosBrowserTab() ? "ios-install" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  try {
    return (await currentSubscription()) ? "on" : "off";
  } catch {
    return "off";
  }
}

async function fetchPublicKey(): Promise<string> {
  const res = await fetchWithAuth(ENDPOINT, { method: "GET" });
  if (!res.ok) throw new PushError("server");
  const body = (await res.json().catch(() => null)) as { configured?: boolean; publicKey?: unknown } | null;
  if (!body?.configured || typeof body.publicKey !== "string" || !body.publicKey) throw new PushError("unconfigured");
  return body.publicKey;
}

async function storeSubscription(subscription: PushSubscription): Promise<void> {
  const res = await fetchWithAuth(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ subscription: subscription.toJSON() })
  });
  if (res.status === 429) throw new PushError("rate_limited");
  if (res.status === 503) throw new PushError("unconfigured");
  if (!res.ok) throw new PushError("server");
}

async function deleteSubscription(endpoint: string): Promise<void> {
  await fetchWithAuth(ENDPOINT, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint })
  });
}

export async function enablePush(): Promise<PushStatus> {
  if (!hasPushApi()) throw new PushError("unsupported");
  const registration = await navigator.serviceWorker.register(SW_URL, { scope: "/" });
  const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (permission !== "granted") throw new PushError("denied");

  const publicKey = await fetchPublicKey();
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource
    }));
  try {
    await storeSubscription(subscription);
  } catch (error) {
    // A browser subscription the server does not know would never be notified.
    await subscription.unsubscribe().catch(() => false);
    throw error;
  }
  return "on";
}

export async function disablePush(): Promise<void> {
  if (!hasPushApi()) return;
  const subscription = await currentSubscription();
  if (!subscription) return;
  try {
    await deleteSubscription(subscription.endpoint);
  } catch {
    /* the browser still unsubscribes; the server drops the row on its next 410 */
  }
  await subscription.unsubscribe().catch(() => false);
}

/** After sign-in: tell the server who owns this device's existing subscription. */
export async function syncPushSubscription(): Promise<boolean> {
  if (!hasPushApi() || Notification.permission !== "granted") return false;
  const subscription = await currentSubscription().catch(() => null);
  if (!subscription) return false;
  await storeSubscription(subscription);
  return true;
}

/** Before sign-out, best effort: a shared device must stop getting this user's alerts. */
export async function releasePushOnLogout(): Promise<void> {
  try {
    await disablePush();
  } catch {
    /* never block a sign-out */
  }
}

export async function sendTestPush(): Promise<number> {
  const res = await fetchWithAuth(`${ENDPOINT}&action=test`, { method: "POST" });
  if (res.status === 429) throw new PushError("rate_limited");
  if (res.status === 503) throw new PushError("unconfigured");
  if (!res.ok) throw new PushError("server");
  const body = (await res.json().catch(() => null)) as { sent?: unknown } | null;
  return Number.isFinite(Number(body?.sent)) ? Number(body?.sent) : 0;
}
