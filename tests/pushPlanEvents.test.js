import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

import {
  ACCOUNT_URL,
  ENDED_LOOKBACK_MS,
  buildPlanChangedPayload,
  buildPlanEndedPayload,
  notifyPlanChangedSafely,
  recentlyEnded,
  runPlanEndedSafely
} from "../server-utils/push/pushPlanEvents.js";

/** Plan push events reach only the user concerned, once, and never fail the edit or the cron. */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const at = (ms) => new Date(Date.now() + ms).toISOString();
const row = (tier, expiresIn = null) => ({ tier, subscription_expires_at: expiresIn == null ? null : at(expiresIn) });

test("a new plan names the plan and its last day, in Bucharest time", () => {
  const p = buildPlanChangedPayload(row("free"), { tier: "ultra", subscription_expires_at: "2099-01-31T22:30:00Z" });
  assert.equal(p.title, "Ai planul Ultra");
  assert.equal(p.body, "Este activ până pe 1 februarie 2099.");
  assert.equal(p.url, ACCOUNT_URL);
  assert.equal(buildPlanChangedPayload(row("premium", DAY), row("ultra")).body, "Este activ fără dată de expirare.");
});

test("extended, shortened, renewed after expiry and ended are told apart", () => {
  const title = (before, after) => buildPlanChangedPayload(before, after)?.title ?? null;
  assert.equal(title(row("ultra", 5 * DAY), row("ultra", 35 * DAY)), "Planul Ultra a fost prelungit");
  assert.equal(title(row("ultra", 5 * DAY), row("ultra")), "Planul Ultra a fost prelungit");
  assert.equal(title(row("ultra"), row("ultra", 5 * DAY)), "Planul Ultra are o dată nouă");
  assert.equal(title(row("ultra", -5 * DAY), row("ultra", 5 * DAY)), "Ai planul Ultra");
  assert.equal(title(row("ultra", 5 * DAY), row("free")), "Planul Ultra s-a încheiat");
});

test("an edit that changes nothing for the user says nothing", () => {
  const same = row("ultra", 5 * DAY);
  assert.equal(buildPlanChangedPayload(same, { ...same }), null);
  assert.equal(buildPlanChangedPayload(row("free"), row("free")), null);
  assert.equal(buildPlanChangedPayload(row("ultra", -DAY), row("free")), null, "it had already ended");
});

test("only an end inside the lookback counts, for paid plans and for the free days", () => {
  const now = Date.now();
  assert.equal(recentlyEnded(row("ultra", -HOUR), now).paid, "Ultra");
  assert.equal(recentlyEnded(row("ultra", HOUR), now), null);
  assert.equal(recentlyEnded(row("ultra", -ENDED_LOOKBACK_MS - HOUR), now), null);
  assert.equal(recentlyEnded(row("ultra"), now), null, "open-ended never ends");
  assert.equal(recentlyEnded({ tier: "free", created_at: at(-10 * DAY - HOUR) }, now).paid, null);
  assert.equal(recentlyEnded({ tier: "free", created_at: at(-9 * DAY) }, now), null);
  assert.equal(recentlyEnded({ tier: "free", role: "admin", created_at: at(-10 * DAY - HOUR) }, now), null);
  assert.equal(buildPlanEndedPayload({ paid: "Ultra" }).title, "Planul Ultra a expirat");
  assert.equal(buildPlanEndedPayload({ paid: null }).title, "Perioada gratuită s-a încheiat");
});

// ---- delivery ----

function fakeSupabase({ subs = [], profiles = [], grants = [] }) {
  const query = (table) => {
    let rows = { push_subscriptions: subs, profiles, time_grants: grants }[table];
    const q = {
      select: () => q,
      order: () => q,
      update: () => q,
      delete: () => q,
      eq: (col, val) => ((rows = rows.filter((r) => r[col] === val)), q),
      is: (col, val) => ((rows = rows.filter((r) => (r[col] ?? null) === val)), q),
      gt: (col, val) => ((rows = rows.filter((r) => r[col] > val)), q),
      lte: (col, val) => ((rows = rows.filter((r) => r[col] <= val)), q),
      in: (col, vals) => ((rows = rows.filter((r) => vals.includes(r[col]))), q),
      range: (from, to) => ((rows = rows.slice(from, to + 1)), q),
      then: (resolve) => resolve({ data: rows, error: null })
    };
    return q;
  };
  return { from: query };
}
const sub = (id, user_id) => ({ id, user_id, endpoint: `https://push/${id}`, p256dh: "k", auth: "a", failure_count: 0 });
const fakeKv = () => {
  const keys = new Set();
  return { keys, set: async (k) => (keys.has(k) ? null : (keys.add(k), "OK")), del: async (k) => keys.delete(k) };
};
function harness({ subs, profiles, grants, fail = false, bonus = null }) {
  const sent = [];
  return {
    sent,
    deps: {
      kv: fakeKv(),
      getVapidConfig: () => ({ subject: "s", publicKey: "p", privateKey: "q" }),
      getSupabaseAdmin: () => fakeSupabase({ subs, profiles, grants }),
      loadBonusUntil: async () => bonus,
      sendNotification: async (to, body, options) => {
        if (fail) throw Object.assign(new Error("down"), { statusCode: 500 });
        sent.push({ to: to.endpoint, ...JSON.parse(body), ttl: options.TTL });
      }
    }
  };
}

test("an admin edit reaches every device of that user and nobody else", async () => {
  const h = harness({ subs: [sub(1, "u1"), sub(2, "u1"), sub(3, "u2")], profiles: [] });
  const result = await notifyPlanChangedSafely({ userId: "u1", before: row("free"), after: row("ultra", 30 * DAY) }, h.deps);
  assert.equal(result.sent, 2);
  assert.deepEqual(h.sent.map((s) => s.to).sort(), ["https://push/1", "https://push/2"]);
  assert.ok(h.sent[0].ttl > 6 * 3600, "a phone that was off for a day still gets it");
});

test("a blocked account, a missing push setup and a broken read never throw", async () => {
  const h = harness({ subs: [sub(1, "u1")], profiles: [] });
  const change = { userId: "u1", before: row("free"), after: row("ultra") };
  await notifyPlanChangedSafely({ ...change, after: { ...change.after, is_blocked: true } }, h.deps);
  assert.equal(h.sent.length, 0);
  assert.equal((await notifyPlanChangedSafely(change, { ...h.deps, getVapidConfig: () => null })).skipped, true);
  const broken = { ...h.deps, getSupabaseAdmin: () => { throw new Error("db"); } };
  assert.equal((await notifyPlanChangedSafely(change, broken)).ok, false);
  assert.equal((await runPlanEndedSafely(broken)).ok, false);
});

test("the cron announces each end once, across runs", async () => {
  const h = harness({
    subs: [sub(1, "u1"), sub(2, "u2"), sub(3, "u3")],
    profiles: [
      { user_id: "u1", ...row("ultra", -HOUR) },
      { user_id: "u2", ...row("ultra", 5 * DAY) },
      { user_id: "u3", ...row("premium", -HOUR), is_blocked: true }
    ]
  });
  assert.equal((await runPlanEndedSafely(h.deps)).notified, 1);
  assert.equal((await runPlanEndedSafely(h.deps)).notified, 0);
  assert.deepEqual(h.sent.map((s) => [s.to, s.title]), [["https://push/1", "Planul Ultra a expirat"]]);
});

test("a failed delivery is tried again at the next run", async () => {
  const data = { subs: [sub(1, "u1")], profiles: [{ user_id: "u1", ...row("ultra", -HOUR) }] };
  const h = harness({ ...data, fail: true });
  assert.equal((await runPlanEndedSafely(h.deps)).notified, 0);
  assert.equal(h.deps.kv.keys.size, 0);
});

test("nothing has ended while a bonus still gives access", async () => {
  const h = harness({ subs: [sub(1, "u1")], profiles: [{ user_id: "u1", ...row("premium", -HOUR) }], bonus: at(DAY) });
  assert.equal((await runPlanEndedSafely(h.deps)).due, 0);
  assert.equal(h.sent.length, 0);
});

test("bonus Ultra days that ran out are announced, though the free days ended earlier", async () => {
  const until = at(-HOUR);
  const h = harness({
    subs: [sub(1, "u1"), sub(2, "u2"), sub(3, "u3"), sub(4, "u4")],
    profiles: [
      { user_id: "u1", tier: "free", created_at: at(-14 * DAY - HOUR) },
      { user_id: "u2", tier: "free", created_at: at(-5 * DAY - HOUR) },
      { user_id: "u3", ...row("premium", 5 * DAY) },
      { user_id: "u4", tier: "free", created_at: at(-14 * DAY) }
    ],
    grants: [
      ...["u1", "u2", "u3"].map((user_id) => ({ user_id, effective_until: until })),
      { user_id: "u4", effective_until: until, revoked_at: at(-DAY) }
    ]
  });
  await runPlanEndedSafely(h.deps);
  await runPlanEndedSafely(h.deps);
  assert.deepEqual(
    h.sent.map((s) => [s.to, s.title, s.body]),
    [
      ["https://push/1", "Zilele Ultra gratuite s-au încheiat", "Pentru un abonament, contactează administratorul."],
      ["https://push/2", "Zilele Ultra gratuite s-au încheiat", "Rămâi cu planul Free."]
    ],
    "a paid plan goes on; a revoked grant gave nothing"
  );
});

test("the schedule points at the mode the cron handles, and stays in the daytime", () => {
  const job = JSON.parse(fs.readFileSync("vercel.json", "utf8")).schedules["plan-ended"];
  assert.equal(job.path, "/api/cron/daily-ml?mode=plan-ended");
  assert.match(fs.readFileSync("api/cron/daily-ml.js", "utf8"), /mode === "plan-ended"/);
  assert.equal(job.schedule, "0 7-18 * * *");
});
