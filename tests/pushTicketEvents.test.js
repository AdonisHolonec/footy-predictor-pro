import assert from "node:assert/strict";
import { test } from "node:test";

import {
  broadcastPush,
  buildTicketPublishedPayload,
  buildTicketWonPayload,
  notifyTicketEventSafely,
  TICKETS_URL
} from "../server-utils/push/pushTicketEvents.js";

/**
 * Ticket push events: one notification to every subscribed, non-blocked user
 * when the admin publishes a GLOBAL ticket and when a published GLOBAL ticket
 * settles as won. Published tickets are visible to every signed-in user (068
 * RLS), so there is no tier filter. The text never lists the picks.
 */

const combo = (over = {}) => ({
  id: "b1",
  bet_type: "GLOBAL",
  bet_kind: "combo",
  variant: 3,
  system_k: null,
  total_odds: 4.256,
  settled_total_odds: null,
  published_at: "2026-12-18T09:00:00Z",
  ...over
});

// ---- payloads ----

test("published payload names the ticket shape and odds, links to Tickets, no picks", () => {
  const p = buildTicketPublishedPayload(combo());
  assert.equal(p.title, "🎟️ Bilet nou, cota 4.26");
  assert.equal(p.body, "Combo 3 meciuri\nVezi selecțiile în aplicație.");
  assert.equal(p.url, TICKETS_URL);
  assert.equal(p.url, "/workspace/tickets");
  assert.equal(p.tag, "ticket-published-b1");
});

test("a system ticket reads as k/n", () => {
  const p = buildTicketPublishedPayload(combo({ bet_kind: "system", variant: 5, system_k: 3 }));
  assert.match(p.body, /^Sistem 3\/5\n/);
});

test("won payload uses the settled odds when present, else the ticket odds", () => {
  const won = buildTicketWonPayload(combo({ settled_total_odds: 3.1 }));
  assert.equal(won.title, "🎟️ Bilet câștigător, cota 3.10");
  assert.equal(won.body, "✅ Biletul Combo 3 meciuri a ieșit\nVezi-l complet în aplicație.");
  assert.equal(won.tag, "ticket-won-b1");
  assert.equal(won.url, TICKETS_URL);
  assert.match(buildTicketWonPayload(combo()).title, /cota 4\.26$/);
});

test("a ticket won at odds of 10 or more is top news, on every phone", () => {
  const won = (settled_total_odds) => buildTicketWonPayload(combo({ settled_total_odds }));
  assert.deepEqual([won(9.99).level, won(10).level, won(21.289).level], ["win", "top", "top"]);
  assert.equal(won(21.289).title, "🏆 Bilet câștigător, cota 21.29");
  assert.equal(won(9.99).title, "🎟️ Bilet câștigător, cota 9.99");
  assert.equal(won(9.996).title, "🏆 Bilet câștigător, cota 10.00", "judged on the odds shown");
  assert.equal(buildTicketWonPayload(combo({ total_odds: null })).level, "win");
  assert.equal(buildTicketPublishedPayload(combo({ total_odds: 21 })).level, "info");
});

test("missing odds are left out rather than printed as NaN", () => {
  assert.equal(buildTicketPublishedPayload(combo({ total_odds: null })).title, "🎟️ Bilet nou");
  assert.equal(buildTicketWonPayload(combo({ total_odds: null })).title, "🎟️ Bilet câștigător");
});

// ---- broadcast ----

function fakeSupabase({ subs, profiles }) {
  const query = (data) => {
    const q = {
      select: () => q,
      eq: () => q,
      in: () => q,
      order: () => q,
      range: () => q,
      then: (resolve) => Promise.resolve({ data, error: null }).then(resolve)
    };
    return q;
  };
  return {
    from(name) {
      if (name === "push_subscriptions") {
        const q = query(subs);
        q.update = () => ({ eq: async () => ({ error: null }) });
        q.delete = () => ({ eq: async () => ({ error: null }) });
        return q;
      }
      if (name === "profiles") return query(profiles);
      throw new Error(`unexpected table ${name}`);
    }
  };
}

const VAPID = { publicKey: "P", privateKey: "K", subject: "https://example.test" };
const sub = (user, n = 1) => ({ id: n, user_id: user, endpoint: `https://fcm.googleapis.com/fcm/send/${user}-${n}`, p256dh: "k", auth: "a", failure_count: 0 });

test("every device of every non-blocked subscriber gets the payload once", async () => {
  const sent = [];
  const supabase = fakeSupabase({
    subs: [sub("u1", 1), sub("u1", 2), sub("u2", 3), sub("u3", 4)],
    profiles: [{ user_id: "u1" }, { user_id: "u2", is_blocked: false }, { user_id: "u3", is_blocked: true }]
  });
  const result = await broadcastPush({
    supabase,
    vapid: VAPID,
    payload: { title: "T", body: "B", url: "/", tag: "x" },
    sendNotification: async (s, body) => {
      sent.push({ endpoint: s.endpoint, body: JSON.parse(body) });
      return { statusCode: 201 };
    }
  });
  assert.deepEqual(
    sent.map((s) => s.endpoint).sort(),
    [sub("u1", 1), sub("u1", 2), sub("u2", 3)].map((s) => s.endpoint).sort()
  );
  assert.equal(sent[0].body.title, "T");
  assert.deepEqual(result, { users: 2, devices: 3, removed: 0, failed: 0 });
});

test("a user with a subscription but no profile row gets nothing", async () => {
  const sent = [];
  const supabase = fakeSupabase({ subs: [sub("ghost")], profiles: [] });
  const result = await broadcastPush({
    supabase,
    vapid: VAPID,
    payload: { title: "T", body: "B" },
    sendNotification: async (s) => {
      sent.push(s);
      return {};
    }
  });
  assert.equal(sent.length, 0);
  assert.equal(result.users, 0);
});

test("no subscriptions means profiles are never read", async () => {
  const supabase = {
    from(name) {
      if (name === "profiles") throw new Error("profiles must not be read");
      const q = { select: () => q, order: () => q, range: () => q, then: (r) => Promise.resolve({ data: [], error: null }).then(r) };
      return q;
    }
  };
  const result = await broadcastPush({ supabase, vapid: VAPID, payload: { title: "T" }, sendNotification: async () => ({}) });
  assert.deepEqual(result, { users: 0, devices: 0, removed: 0, failed: 0 });
});

test("the broadcast stops starting new batches once its deadline passes", async () => {
  const supabase = fakeSupabase({
    subs: [sub("u1", 1), sub("u2", 2)],
    profiles: [{ user_id: "u1" }, { user_id: "u2" }]
  });
  const result = await broadcastPush({
    supabase,
    vapid: VAPID,
    payload: { title: "T" },
    deadlineAt: Date.now() - 1,
    sendNotification: async () => ({})
  });
  assert.equal(result.devices, 0);
  assert.equal(result.truncated, true);
});

// ---- safe wrapper ----

test("the safe wrapper skips when push is not configured", async () => {
  const r = await notifyTicketEventSafely(
    { kind: "published", bet: combo() },
    { getVapidConfig: () => null, getSupabaseAdmin: () => ({}) }
  );
  assert.deepEqual(r, { skipped: true, reason: "push_not_configured" });
});

test("the safe wrapper refuses a USER or unpublished ticket and unknown kinds", async () => {
  const deps = { getVapidConfig: () => VAPID, getSupabaseAdmin: () => fakeSupabase({ subs: [], profiles: [] }) };
  assert.equal((await notifyTicketEventSafely({ kind: "won", bet: combo({ bet_type: "USER" }) }, deps)).reason, "not_published_global");
  assert.equal((await notifyTicketEventSafely({ kind: "won", bet: combo({ published_at: null }) }, deps)).reason, "not_published_global");
  assert.equal((await notifyTicketEventSafely({ kind: "other", bet: combo() }, deps)).reason, "unknown_kind");
});

test("the safe wrapper never throws", async () => {
  const r = await notifyTicketEventSafely(
    { kind: "published", bet: combo() },
    {
      getVapidConfig: () => VAPID,
      getSupabaseAdmin: () => ({
        from: () => {
          throw new Error("db down");
        }
      })
    }
  );
  assert.equal(r.ok, false);
  assert.match(r.error, /db down/);
});

test("the safe wrapper sends the right payload for each kind", async () => {
  const bodies = [];
  const deps = {
    getVapidConfig: () => VAPID,
    getSupabaseAdmin: () => fakeSupabase({ subs: [sub("u1")], profiles: [{ user_id: "u1" }] }),
    sendNotification: async (_s, body) => {
      bodies.push(JSON.parse(body));
      return {};
    }
  };
  const published = await notifyTicketEventSafely({ kind: "published", bet: combo() }, deps);
  const won = await notifyTicketEventSafely({ kind: "won", bet: combo() }, deps);
  assert.equal(published.ok, true);
  assert.equal(won.devices, 1);
  assert.deepEqual(bodies.map((b) => b.title), ["🎟️ Bilet nou, cota 4.26", "🎟️ Bilet câștigător, cota 4.26"]);
});

// ---- won announcements from the settlement cron ----

import { announceWonTickets } from "../server-utils/push/pushTicketEvents.js";

test("announceWonTickets sends one notification per newly won ticket, in order", async () => {
  const bodies = [];
  const deps = {
    getVapidConfig: () => VAPID,
    getSupabaseAdmin: () => fakeSupabase({ subs: [sub("u1")], profiles: [{ user_id: "u1" }] }),
    sendNotification: async (_s, body) => {
      bodies.push(JSON.parse(body));
      return {};
    }
  };
  const r = await announceWonTickets([combo({ id: "a" }), combo({ id: "b", settled_total_odds: 2 })], deps);
  assert.deepEqual(bodies.map((b) => b.tag), ["ticket-won-a", "ticket-won-b"]);
  assert.equal(r.length, 2);
  assert.ok(r.every((x) => x.ok));
});

test("announceWonTickets with nothing won reads nothing and returns an empty list", async () => {
  const r = await announceWonTickets([], {
    getVapidConfig: () => {
      throw new Error("must not be called");
    },
    getSupabaseAdmin: () => null
  });
  assert.deepEqual(r, []);
  assert.deepEqual(await announceWonTickets(undefined, {}), []);
});
