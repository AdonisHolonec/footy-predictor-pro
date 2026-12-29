import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

import { PUSH_LEVEL } from "../server-utils/push/pushLevel.js";

/** Runs the real service worker and returns the icon it shows for a payload. */
async function iconFor(payload) {
  const on = {};
  let shown;
  const self = {
    addEventListener: (name, handler) => (on[name] = handler),
    location: { origin: "https://app.test" },
    registration: { showNotification: async (_, options) => (shown = options) }
  };
  vm.runInNewContext(readFileSync("public/sw.js", "utf8"), { self, URL });
  let done;
  on.push({ data: { json: () => payload }, waitUntil: (promise) => (done = promise) });
  await done;
  return shown.icon;
}

test("every level has its own icon, and the file exists", async () => {
  const icons = await Promise.all(Object.values(PUSH_LEVEL).map((level) => iconFor({ title: "x", level })));
  assert.equal(new Set(icons).size, 3);
  for (const icon of icons) assert.ok(existsSync(`public${icon}`), icon);
});

test("an unknown level shows the plain icon, never a path from the message", async () => {
  const plain = await iconFor({ title: "x", level: "info" });
  for (const level of [undefined, "constructor", "/evil.png", 3]) assert.equal(await iconFor({ title: "x", level }), plain);
});
