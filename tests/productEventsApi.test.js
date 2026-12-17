import assert from "node:assert/strict";
import { test } from "node:test";

import {
  FUNNELS,
  MAX_EVENTS_PER_REQUEST,
  PRODUCT_EVENTS,
  handleProductEventsApi,
  sanitizeEvents
} from "../server-utils/productEventsApi.js";

/**
 * Product events (variant A, migration 073): first-party, service-role-only table,
 * written through /api/alerts?view=events like presence. These tests pin the
 * contract: only allow-listed events and props are stored, identity comes from the
 * server (never the body), anonymous writes are rate-limited, and the endpoint
 * answers 204 whatever happens to the write.
 */

function fakeRes() {
  return {
    statusCode: 0,
    body: undefined,
    headers: {},
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    end() {
      return this;
    }
  };
}

function fakeSupabase({ insertError = null } = {}) {
  const inserted = [];
  const rpcCalls = [];
  return {
    inserted,
    rpcCalls,
    from(table) {
      return {
        insert: async (rows) => {
          inserted.push({ table, rows });
          return { error: insertError };
        }
      };
    },
    rpc: async (name, args) => {
      rpcCalls.push({ name, args });
      return { error: null };
    }
  };
}

function deps(overrides = {}) {
  const supabase = overrides.supabase ?? fakeSupabase();
  return {
    supabase,
    getRequester: async () => ({ ok: false }),
    getSupabaseAdmin: () => supabase,
    checkAnonymousRateLimit: async () => ({ ok: true }),
    checkUserRateLimit: async () => ({ ok: true }),
    shouldSweep: () => false,
    ...overrides
  };
}

const VISITOR = "0123456789abcdef0123456789abcdef";

function req({ method = "POST", body, headers = {} } = {}) {
  return { method, query: { view: "events" }, headers: { "x-fp-visitor": VISITOR, ...headers }, body };
}

test("sanitizeEvents keeps allow-listed events and props only", () => {
  const out = sanitizeEvents([
    { event: "match_open", props: { fixtureId: 123, source: "home", email: "x@y.z" } },
    { event: "drop_table", props: {} },
    { event: "upgrade_click", props: { plan: "ultra", source: "pricing" } },
    "garbage",
    null
  ]);
  assert.deepEqual(out, [
    { event: "match_open", props: { fixtureId: 123, source: "home" } },
    { event: "upgrade_click", props: { plan: "ultra", source: "pricing" } }
  ]);
});

test("sanitizeEvents drops malformed prop values instead of storing them", () => {
  const out = sanitizeEvents([
    { event: "match_open", props: { fixtureId: "123; drop", source: "x".repeat(65) } },
    { event: "upgrade_click", props: { plan: "Ultra Plan!", source: "pricing" } },
    { event: "predict_run", props: { count: Number.POSITIVE_INFINITY } }
  ]);
  assert.deepEqual(out, [
    { event: "match_open", props: {} },
    { event: "upgrade_click", props: { source: "pricing" } },
    { event: "predict_run", props: {} }
  ]);
});

test("sanitizeEvents caps the batch size", () => {
  const many = Array.from({ length: MAX_EVENTS_PER_REQUEST + 5 }, () => ({ event: "pricing_view", props: {} }));
  assert.equal(sanitizeEvents(many).length, MAX_EVENTS_PER_REQUEST);
});

test("every allow-listed event declares its props", () => {
  for (const [name, props] of Object.entries(PRODUCT_EVENTS)) {
    assert.match(name, /^[a-z_]+$/);
    assert.ok(Array.isArray(props), name);
  }
});

test("POST from a signed-in user stores rows under the server-resolved user, not the body", async () => {
  const d = deps({ getRequester: async () => ({ ok: true, user: { id: "user-1" } }) });
  const res = fakeRes();
  await handleProductEventsApi(
    req({ body: { events: [{ event: "match_open", props: { fixtureId: 9 }, userId: "someone-else" }] } }),
    res,
    d
  );
  assert.equal(res.statusCode, 204);
  assert.equal(d.supabase.inserted.length, 1);
  assert.equal(d.supabase.inserted[0].table, "product_events");
  assert.deepEqual(d.supabase.inserted[0].rows, [
    { event: "match_open", user_id: "user-1", visitor_key: "u:user-1", props: { fixtureId: 9 } }
  ]);
});

test("anonymous POST stores a hashed visitor key and no user id", async () => {
  const d = deps();
  const res = fakeRes();
  await handleProductEventsApi(req({ body: { events: [{ event: "pricing_view", props: {} }] } }), res, d);
  assert.equal(res.statusCode, 204);
  const [row] = d.supabase.inserted[0].rows;
  assert.equal(row.user_id, null);
  assert.match(row.visitor_key, /^a:[0-9a-f]{32}$/);
  assert.ok(!row.visitor_key.includes(VISITOR), "the raw token is never stored");
});

test("anonymous POST over the rate limit is accepted but not stored", async () => {
  const d = deps({ checkAnonymousRateLimit: async () => ({ ok: false }) });
  const res = fakeRes();
  await handleProductEventsApi(req({ body: { events: [{ event: "pricing_view" }] } }), res, d);
  assert.equal(res.statusCode, 204);
  assert.equal(d.supabase.inserted.length, 0);
});

test("no identity and no visitor token: nothing is stored", async () => {
  const d = deps();
  const res = fakeRes();
  await handleProductEventsApi(
    { method: "POST", query: {}, headers: {}, body: { events: [{ event: "pricing_view" }] } },
    res,
    d
  );
  assert.equal(res.statusCode, 204);
  assert.equal(d.supabase.inserted.length, 0);
});

test("a body of only unknown events writes nothing", async () => {
  const d = deps();
  const res = fakeRes();
  await handleProductEventsApi(req({ body: { events: [{ event: "nope" }] } }), res, d);
  assert.equal(res.statusCode, 204);
  assert.equal(d.supabase.inserted.length, 0);
});

test("a JSON string body is parsed; malformed JSON is a 400", async () => {
  const d = deps();
  const ok = fakeRes();
  await handleProductEventsApi(req({ body: JSON.stringify({ events: [{ event: "pricing_view" }] }) }), ok, d);
  assert.equal(ok.statusCode, 204);
  assert.equal(d.supabase.inserted.length, 1);
  const bad = fakeRes();
  await handleProductEventsApi(req({ body: "{not json" }), bad, d);
  assert.equal(bad.statusCode, 400);
});

test("a failed insert still answers 204 (tracking never breaks the page)", async () => {
  const d = deps({ supabase: fakeSupabase({ insertError: { message: "boom" } }) });
  const res = fakeRes();
  await handleProductEventsApi(req({ body: { events: [{ event: "pricing_view" }] } }), res, d);
  assert.equal(res.statusCode, 204);
});

test("only POST records; a GET without scope=admin is refused", async () => {
  const res = fakeRes();
  await handleProductEventsApi(req({ method: "GET" }), res, deps());
  assert.equal(res.statusCode, 405);
});

test("retention sweep runs when sampled, bounded to 90 days", async () => {
  const d = deps({ shouldSweep: () => true });
  await handleProductEventsApi(req({ body: { events: [{ event: "pricing_view" }] } }), fakeRes(), d);
  assert.equal(d.supabase.rpcCalls[0].name, "cleanup_product_events");
  assert.equal(d.supabase.rpcCalls[0].args.p_retention_days, 90);
  assert.ok(d.supabase.rpcCalls[0].args.p_max_rows > 0);
});

test("signed-in POST over the per-user limit is accepted but not stored", async () => {
  const seen = [];
  const d = deps({
    getRequester: async () => ({ ok: true, user: { id: "user-1" } }),
    checkUserRateLimit: async (userId, opts) => {
      seen.push({ userId, opts });
      return { ok: false };
    }
  });
  const res = fakeRes();
  await handleProductEventsApi(req({ body: { events: [{ event: "pricing_view" }] } }), res, d);
  assert.equal(res.statusCode, 204);
  assert.equal(d.supabase.inserted.length, 0);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].userId, "user-1");
  assert.equal(seen[0].opts.namespace, "product-events");
});

test("a signed-in user is limited per account, never through the anonymous IP bucket", async () => {
  let anonCalls = 0;
  const d = deps({
    getRequester: async () => ({ ok: true, user: { id: "user-1" } }),
    checkAnonymousRateLimit: async () => {
      anonCalls += 1;
      return { ok: true };
    }
  });
  await handleProductEventsApi(req({ body: { events: [{ event: "pricing_view" }] } }), fakeRes(), d);
  assert.equal(anonCalls, 0);
  assert.equal(d.supabase.inserted.length, 1);
});

test("a rate-limited drop is logged so abuse is visible", async () => {
  const warnings = [];
  const original = console.warn;
  console.warn = (...args) => warnings.push(args.join(" "));
  try {
    const d = deps({ checkAnonymousRateLimit: async () => ({ ok: false }) });
    await handleProductEventsApi(req({ body: { events: [{ event: "pricing_view" }] } }), fakeRes(), d);
  } finally {
    console.warn = original;
  }
  assert.ok(warnings.some((w) => w.includes("[product_events.rate_limited]")));
});

test("prototype keys are never accepted as event names", () => {
  const out = sanitizeEvents([
    { event: "__proto__", props: {} },
    { event: "constructor", props: {} },
    { event: "toString", props: {} }
  ]);
  assert.deepEqual(out, []);
});

// ---- GET ?view=events&scope=admin: the admin funnel summary (migration 074) ----

function summarySupabase({ totals = [], funnel = () => [], error = null } = {}) {
  const calls = [];
  return {
    calls,
    from() {
      throw new Error("the summary must never read rows");
    },
    rpc: async (name, args) => {
      calls.push({ name, args });
      if (error) return { data: null, error };
      if (name === "product_events_totals") return { data: totals, error: null };
      if (name === "product_events_funnel") return { data: funnel(args), error: null };
      return { data: null, error: { message: "unknown rpc" } };
    }
  };
}

const adminReq = (query = {}) => ({ method: "GET", query: { view: "events", scope: "admin", ...query }, headers: {} });
const adminDeps = (supabase, overrides = {}) =>
  deps({ supabase, assertAdmin: async () => ({ ok: true, user: { id: "admin-1" } }), ...overrides });

test("admin summary is authorised before anything is read", async () => {
  const supabase = summarySupabase();
  const res = fakeRes();
  await handleProductEventsApi(
    adminReq(),
    res,
    adminDeps(supabase, { assertAdmin: async () => ({ ok: false, status: 403, error: "Acces interzis" }) })
  );
  assert.equal(res.statusCode, 403);
  assert.equal(supabase.calls.length, 0);
});

test("admin summary returns every allow-listed event, zero-filled, plus each funnel", async () => {
  const supabase = summarySupabase({
    totals: [{ event: "match_open", events: 12, visitors: 5, signed_in_visitors: 2 }],
    funnel: ({ p_steps }) => p_steps.map((event, i) => ({ step: i + 1, event, visitors: 10 - i }))
  });
  const res = fakeRes();
  await handleProductEventsApi(adminReq({ days: "7" }), res, adminDeps(supabase));

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.days, 7);
  assert.deepEqual(
    res.body.totals.map((t) => t.event),
    Object.keys(PRODUCT_EVENTS),
    "one row per allow-listed event, in allow-list order"
  );
  assert.deepEqual(res.body.totals.find((t) => t.event === "match_open"), {
    event: "match_open",
    events: 12,
    visitors: 5,
    signedInVisitors: 2
  });
  assert.deepEqual(res.body.totals.find((t) => t.event === "ticket_build"), {
    event: "ticket_build",
    events: 0,
    visitors: 0,
    signedInVisitors: 0
  });
  assert.deepEqual(
    res.body.funnels.map((f) => f.id),
    FUNNELS.map((f) => f.id)
  );
  const first = res.body.funnels[0];
  assert.deepEqual(first.steps[0], { event: FUNNELS[0].steps[0], visitors: 10 });
  for (const call of supabase.calls.filter((c) => c.name === "product_events_funnel")) {
    assert.equal(call.args.p_days, 7);
  }
});

test("admin summary accepts only 7, 30 or 90 days; anything else is 30", async () => {
  for (const [days, expected] of [["7", 7], ["90", 90], ["365", 30], ["abc", 30], [undefined, 30]]) {
    const supabase = summarySupabase();
    const res = fakeRes();
    await handleProductEventsApi(adminReq(days === undefined ? {} : { days }), res, adminDeps(supabase));
    assert.equal(res.body.days, expected, String(days));
    assert.equal(supabase.calls[0].args.p_days, expected);
  }
});

test("every funnel step is an allow-listed event", () => {
  for (const funnel of FUNNELS) {
    assert.ok(funnel.steps.length >= 2 && funnel.steps.length <= 8, funnel.id);
    for (const step of funnel.steps) assert.ok(Object.hasOwn(PRODUCT_EVENTS, step), `${funnel.id}: ${step}`);
  }
});

test("a failed summary read is a 500 with no database detail", async () => {
  const supabase = summarySupabase({ error: { message: "relation secret_internal does not exist" } });
  const res = fakeRes();
  await handleProductEventsApi(adminReq(), res, adminDeps(supabase));
  assert.equal(res.statusCode, 500);
  assert.equal(res.body.ok, false);
  assert.ok(!JSON.stringify(res.body).includes("secret_internal"));
});

test("admin summary responses are never cacheable, refusals included", async () => {
  const refused = fakeRes();
  await handleProductEventsApi(
    adminReq(),
    refused,
    adminDeps(summarySupabase(), { assertAdmin: async () => ({ ok: false, status: 403, error: "x" }) })
  );
  assert.equal(refused.headers["cache-control"], "no-store");
  const ok = fakeRes();
  await handleProductEventsApi(adminReq(), ok, adminDeps(summarySupabase()));
  assert.equal(ok.headers["cache-control"], "no-store");
});

test("an admin check that fails server-side does not echo its message", async () => {
  const res = fakeRes();
  await handleProductEventsApi(
    adminReq(),
    res,
    adminDeps(summarySupabase(), { assertAdmin: async () => ({ ok: false, status: 500, error: "permission denied for table profiles" }) })
  );
  assert.equal(res.statusCode, 500);
  assert.ok(!JSON.stringify(res.body).includes("profiles"));
});

test("only an exact GET scope=admin reaches the summary; nothing else calls assertAdmin", async () => {
  let checks = 0;
  const d = adminDeps(summarySupabase(), {
    assertAdmin: async () => {
      checks += 1;
      return { ok: true };
    }
  });
  for (const r of [
    { method: "GET", query: { view: "events", scope: "ADMIN" }, headers: {} },
    { method: "HEAD", query: { view: "events", scope: "admin" }, headers: {} },
    { method: "OPTIONS", query: { view: "events", scope: "admin" }, headers: {} }
  ]) {
    const res = fakeRes();
    await handleProductEventsApi(r, res, d);
    assert.equal(res.statusCode, 405, `${r.method} ${r.query.scope}`);
  }
  assert.equal(checks, 0);
});

test("a POST with scope=admin is still just a recording", async () => {
  let checks = 0;
  const d = deps({
    assertAdmin: async () => {
      checks += 1;
      return { ok: true };
    }
  });
  const res = fakeRes();
  await handleProductEventsApi(
    { method: "POST", query: { view: "events", scope: "admin" }, headers: { "x-fp-visitor": VISITOR }, body: { events: [{ event: "pricing_view" }] } },
    res,
    d
  );
  assert.equal(res.statusCode, 204);
  assert.equal(checks, 0);
  assert.equal(d.supabase.inserted.length, 1);
});
