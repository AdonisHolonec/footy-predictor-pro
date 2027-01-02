import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

import { buildDatabaseBackPayload, runDatabaseWatchSafely } from "../server-utils/observability/databaseWatch.js";

/** The owner is told when the database stops answering, although his phone's address lives in it. */

const START = Date.parse("2027-01-02T06:16:00Z"); // 08:16 in Bucharest
const MIN = 60_000;

function setup({ env = { OUTAGE_ALERT_USER_IDS: "me, " }, push = async () => {} } = {}) {
  const world = { up: true, answers: null, now: START, asked: [], recorded: 0, waits: 0, sent: [], expiry: new Map(), store: new Map() };
  const live = (k) => world.store.has(k) && !(world.expiry.get(k) <= world.now);
  const table = {
    select: () => table,
    in: (_c, ids) => (world.asked.push(ids), table),
    abortSignal: () => table,
    update: () => (world.recorded++, table),
    delete: () => (world.recorded++, table),
    eq: () => table,
    then: (ok, bad) => {
      const up = world.answers?.length ? world.answers.shift() : world.up;
      const reply = up ? { data: [{ user_id: "me", endpoint: "https://phone/1", p256dh: "k", auth: "a" }], error: null } : { data: null, error: { message: "522" } };
      return Promise.resolve(reply).then(ok, bad);
    }
  };
  world.run = () =>
    runDatabaseWatchSafely({
      env,
      supabase: { from: () => table },
      kv: {
        get: async (k) => (live(k) ? world.store.get(k) : null),
        set: async (k, v, o = {}) => {
          if (o.nx && live(k)) return null;
          world.store.set(k, v);
          world.expiry.set(k, world.now + o.ex * 1000);
          return "OK";
        },
        del: async (k) => Number(world.store.delete(k))
      },
      getVapidConfig: () => ({ subject: "s", publicKey: "p", privateKey: "q" }),
      sendNotification: async (to, body) => {
        await push();
        world.sent.push({ to: to.endpoint, ...JSON.parse(body) });
      },
      now: () => world.now,
      wait: async () => void world.waits++
    });
  return world;
}

test("down: told once with what to do, from the copy kept while it was well, then told it is back", async () => {
  const w = setup();
  assert.deepEqual(await w.run(), { ok: true, down: false });
  assert.deepEqual([w.sent.length, w.asked[0]], [0, ["me"]], "only the configured account");

  w.up = false;
  assert.equal((await w.run()).told, true);
  assert.equal(w.recorded, 0, "nothing is written to a database that is down");
  assert.equal(w.sent[0].to, "https://phone/1");
  assert.equal(w.sent[0].title, "⚠️ Baza de date nu răspunde");
  assert.match(w.sent[0].body, /^Nu răspunde de la 08:16\.\n.*Restart project \(nu Pause\)/);

  w.now += 15 * MIN;
  assert.equal((await w.run()).told, false, "not every quarter of an hour");
  w.now += 105 * MIN;
  assert.equal((await w.run()).told, true, "but again after two hours");
  assert.match(w.sent[1].body, /de la 08:16/, "since it began, not since the reminder");

  w.up = true;
  w.now += 5 * MIN;
  assert.equal((await w.run()).back, true);
  assert.deepEqual([w.sent[2].title, w.sent[2].body], ["✅ Baza de date răspunde din nou", "Nu a răspuns aproximativ 2 h 5 min."]);
  await w.run();
  assert.equal(w.sent.length, 3);

  w.up = false;
  assert.equal((await w.run()).told, true, "a new outage is news again");
});

test("one failed answer is asked again and is not an outage", async () => {
  const w = setup();
  w.answers = [false, true];
  assert.equal((await w.run()).down, false);
  assert.deepEqual([w.waits, w.sent.length], [1, 0]);
});

test("when the phone cannot be reached the next look tries again", async () => {
  let reachable = false;
  const w = setup({ push: async () => { if (!reachable) throw new Error("network"); } });
  await w.run();
  w.up = false;
  assert.equal((await w.run()).told, false);
  reachable = true;
  assert.equal((await w.run()).told, true);
});

test("without an account to tell it asks nothing, and a failing KV never reaches the cron", async () => {
  const w = setup({ env: {} });
  assert.equal((await w.run()).skipped, true);
  assert.equal(w.asked.length, 0);
  const broken = { get: async () => { throw new Error("kv"); }, set: async () => { throw new Error("kv"); } };
  const supabase = { from: () => { throw new Error("down"); } };
  const result = await runDatabaseWatchSafely({ kv: broken, supabase, env: { OUTAGE_ALERT_USER_IDS: "me" }, getVapidConfig: () => null, wait: async () => {} });
  assert.equal(result.ok, false);
});

test("the length of an outage is said in hours and minutes", () => {
  const body = (min) => buildDatabaseBackPayload(START, START + min * MIN).body;
  assert.match(body(0), /aproximativ 1 min/);
  assert.match(body(60), /aproximativ 1 h\./);
  assert.match(body(363), /aproximativ 6 h 3 min/);
});

test("it rides the quarter-hourly slot", () => {
  const job = JSON.parse(fs.readFileSync("vercel.json", "utf8")).schedules["lineup-shadow"];
  assert.equal(job.schedule, "*/15 * * * *");
  assert.match(fs.readFileSync("api/cron/daily-ml.js", "utf8"), /mode === "lineup-shadow"\) \{\s+const databaseWatch = await runDatabaseWatchSafely/);
});
