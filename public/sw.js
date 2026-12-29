/*
 * Footy Predictor service worker — Web Push only.
 *
 * Deliberately no fetch handler and no caching: the app's network behaviour is
 * exactly what it was before this file existed. It shows pushed notifications
 * and opens the app when one is tapped, nothing else.
 */

const DEFAULT_TITLE = "Footy Predictor";
/**
 * How much the news weighs, by background colour (server-utils/push/pushLevel.js).
 * iPhones ignore this and always show the app's own icon.
 */
const ICONS = new Map([
  ["info", "/icons/notify-info.png"],
  ["win", "/icons/notify-win.png"],
  ["top", "/icons/icon-192.png"]
]);
const BADGE = "/icons/badge-96.png";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

function readPayload(event) {
  if (!event.data) return {};
  try {
    const data = event.data.json();
    return data && typeof data === "object" ? data : {};
  } catch {
    return { body: event.data.text() };
  }
}

/** Only a same-origin path may be opened: a payload can never navigate elsewhere. */
function safePath(url) {
  if (typeof url !== "string" || !url.startsWith("/") || url.startsWith("//")) return "/";
  try {
    const resolved = new URL(url, self.location.origin);
    return resolved.origin === self.location.origin ? resolved.pathname + resolved.search + resolved.hash : "/";
  } catch {
    return "/";
  }
}

self.addEventListener("push", (event) => {
  const data = readPayload(event);
  const title = typeof data.title === "string" && data.title ? data.title.slice(0, 120) : DEFAULT_TITLE;
  const options = {
    body: typeof data.body === "string" ? data.body.slice(0, 300) : "",
    icon: ICONS.get(data.level) || ICONS.get("info"),
    badge: BADGE,
    tag: typeof data.tag === "string" ? data.tag.slice(0, 64) : undefined,
    renotify: Boolean(data.tag),
    data: { url: safePath(data.url) }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(safePath(event.notification.data && event.notification.data.url), self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if (new URL(client.url).origin === self.location.origin && "focus" in client) {
          if ("navigate" in client && client.url !== target) client.navigate(target).catch(() => {});
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    })
  );
});
