import test from "node:test";
import assert from "node:assert/strict";

import { handleHistoryDetail, handleHistoryRead } from "../api/history.js";
import { USER_TIERS, maskPredictionForTier } from "../server-utils/accessTier.js";

/**
 * The two history reads that still returned the stored document unmasked.
 *
 * Storage holds the Ultra-tier document (Stage10 persists before Stage11 masks).
 * `view=prediction-list` was closed in #269; these two were not:
 *
 *   GET /api/history?fixtureId=N          the match modal's detail read
 *   GET /api/history?mine=1  (no `view`)  the full user-scoped list
 *
 * Both now go through the same helper `view=prediction-list` uses, so the rule
 * is the one /api/predict applies — nothing new is decided here. `view=list`
 * stays as it is: it is column-only, so the mask (which gates on `probs`) has
 * nothing to act on. It does still carry `recommended_confidence` and
 * `card_markets` for every tier; that is the History page's existing contract.
 *
 * These tests drive the real handlers against fakes. Asserting on
 * maskPredictionForTier alone would pass with the leak still open.
 */

const storedDocument = (over = {}) => ({
  id: 4242,
  modelVersion: "v3-dc-bp-shin-2026-04",
  league: "Liga I",
  teams: { home: "Dinamo Bucuresti", away: "Rapid" },
  recommended: { pick: "Sub 3.5", confidence: 76.6, odd: 1.27 },
  probs: {
    p1: 44.3,
    pX: 31.7,
    p2: 24.0,
    pO25: 31.7,
    corners: { total: { o8_5: 48.7 } },
    shotsOnTarget: { total: { o7_5: 59 } },
    shotsTotal: { total: { o22_5: 85.2 } },
    cards: { total: { o4_5: 41 } },
    firstHalf: { p1: 23.3, pX: 59.4, p2: 17.3 }
  },
  valueBet: { detected: true, type: "1", ev: 4.2, kelly: 1.3, stakePlan: "S:1.3% • E:4.2%" },
  modelMeta: { method: "strength-ratings", topPickLift: 15.2, elo: { home: 1500, away: 1500 }, debug: { internal: true } },
  ...over
});

const DB_ROW = { fixture_id: 4242, raw_payload: storedDocument() };

function fakeRes() {
  return {
    statusCode: null,
    payload: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.payload = body;
      return this;
    }
  };
}

function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}

const fakeSupabase = (row) => ({
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) }) })
});

function tierDeps({ tier, role = "user", exempt = false, entitlement, email = "u@example.com" } = {}) {
  const calls = { entitlement: 0 };
  return {
    calls,
    deps: {
      getRequester: async () => ({ ok: true, user: { id: "user-1", email } }),
      loadEntitlement:
        entitlement ??
        (async () => {
          calls.entitlement += 1;
          return { profile: { role }, tierInfo: { effectiveTier: tier } };
        }),
      isWarmPredictQuotaExempt: async () => exempt
    }
  };
}

async function readDetail(opts = {}, row = DB_ROW) {
  const { deps, calls } = tierDeps(opts);
  const res = fakeRes();
  await handleHistoryDetail({ method: "GET", query: {} }, res, 4242, {
    ...deps,
    getSupabaseAdmin: () => fakeSupabase(row),
    mapDbRowToHistoryEntry: (r) => ({ ...r.raw_payload, id: r.fixture_id })
  });
  return { res, calls };
}

async function readFullMine(opts = {}, rows = [storedDocument()]) {
  const { deps, calls } = tierDeps(opts);
  const res = fakeRes();
  await handleHistoryRead({ method: "GET", query: opts.query ?? { mine: "1", days: "30", limit: "500" } }, res, {
    ...deps,
    assertSupabaseConfigured: () => ({ ok: true }),
    readPredictionsHistoryForUser: async () => ({ items: rows, stats: { settled: 1 } }),
    readPredictionsHistoryListForUser: async () => ({ items: rows, stats: { settled: 1 } }),
    readPredictionsForHydration: async () => ({ items: rows, stats: { settled: 1 } })
  });
  return { res, calls };
}

// ---------------------------------------------------------------- detail: fixtureId=N

test("detail, FREE: the paid blocks, Kelly and model internals are gone from the body", async () => {
  const { res } = await readDetail({ tier: USER_TIERS.FREE });
  assert.equal(res.statusCode, 200);
  const { item } = res.payload;
  for (const key of ["firstHalf", "shotsOnTarget", "shotsTotal", "cards", "corners"]) {
    assert.equal(key in item.probs, false, `FREE must not receive probs.${key}`);
  }
  assert.equal(item.valueBet.kelly, 0);
  assert.equal(item.valueBet.stakePlan, "");
  assert.equal("topPickLift" in item.modelMeta, false);
  assert.equal("debug" in item.modelMeta, false);
});

test("detail, PREMIUM: the confidence and corners stay, Kelly goes", async () => {
  const { res } = await readDetail({ tier: USER_TIERS.PREMIUM });
  const { item } = res.payload;
  assert.equal(item.recommended.confidence, storedDocument().recommended.confidence);
  assert.ok(item.probs.corners);
  assert.equal("firstHalf" in item.probs, false);
  assert.equal(item.valueBet.kelly, 0);
  assert.equal(item.valueBet.stakePlan, "");
});

test("detail: the body is exactly what /api/predict's mask produces for that tier", async () => {
  for (const tier of [USER_TIERS.FREE, USER_TIERS.PREMIUM, USER_TIERS.ULTRA]) {
    const { res } = await readDetail({ tier });
    assert.deepEqual(res.payload.item, maskPredictionForTier(storedDocument(), tier), tier);
  }
});

test("detail, ULTRA: every block survives", async () => {
  const { res } = await readDetail({ tier: USER_TIERS.ULTRA });
  const { item } = res.payload;
  assert.ok(item.probs.firstHalf && item.probs.cards && item.probs.shotsTotal);
  assert.equal(item.valueBet.kelly, 1.3);
  assert.equal(item.recommended.confidence, 76.6);
});

test("detail: admin and quota-exempt callers get the stored document unmasked", async () => {
  const byRole = await readDetail({ tier: USER_TIERS.FREE, role: "admin" });
  assert.deepEqual(byRole.res.payload.item, storedDocument());
  const byEmail = await readDetail({ tier: USER_TIERS.FREE, exempt: true });
  assert.deepEqual(byEmail.res.payload.item, storedDocument());
});

test("detail: an unknown tier is FREE", async () => {
  const { res } = await readDetail({ entitlement: async () => ({ profile: null, tierInfo: null }) });
  assert.deepEqual(res.payload.item, maskPredictionForTier(storedDocument(), USER_TIERS.FREE));
});

test("detail: a FAILED entitlement read is a 500, never an unmasked 200", async () => {
  const { res } = await readDetail({
    entitlement: async () => {
      throw new Error("entitlement unavailable");
    }
  });
  assert.equal(res.statusCode, 500);
  assert.equal("item" in res.payload, false);
  assert.equal(JSON.stringify(res.payload).includes("firstHalf"), false);
});

test("detail: the envelope and the 404 are unchanged, and a missing row costs no entitlement read", async () => {
  const found = await readDetail({ tier: USER_TIERS.FREE });
  assert.deepEqual(Object.keys(found.res.payload), ["ok", "scope", "item"]);
  assert.equal(found.res.payload.scope, "fixture_detail");

  const missing = await readDetail({ tier: USER_TIERS.FREE }, null);
  assert.equal(missing.res.statusCode, 404);
  assert.equal(missing.calls.entitlement, 0);
});

test("detail: the stored row is never mutated", async () => {
  const row = deepFreeze({ fixture_id: 4242, raw_payload: storedDocument() });
  const before = JSON.stringify(row);
  for (const tier of [USER_TIERS.FREE, USER_TIERS.PREMIUM]) {
    const { res } = await readDetail({ tier }, row);
    assert.equal(res.statusCode, 200);
  }
  assert.equal(JSON.stringify(row), before);
});

test("detail reached through handleHistoryRead (?fixtureId=N) is masked too", async () => {
  const { deps } = tierDeps({ tier: USER_TIERS.FREE });
  const res = fakeRes();
  await handleHistoryRead({ method: "GET", query: { fixtureId: "4242" } }, res, {
    ...deps,
    assertSupabaseConfigured: () => ({ ok: true }),
    getSupabaseAdmin: () => fakeSupabase(DB_ROW),
    mapDbRowToHistoryEntry: (r) => ({ ...r.raw_payload, id: r.fixture_id })
  });
  assert.equal(res.statusCode, 200);
  assert.equal("firstHalf" in res.payload.item.probs, false);
});

// ---------------------------------------------------------------- mine=1, no view

test("mine=1 without view, FREE: rows are masked like the prediction list", async () => {
  const { res } = await readFullMine({ tier: USER_TIERS.FREE });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.payload.items, [maskPredictionForTier(storedDocument(), USER_TIERS.FREE)]);
  assert.equal(JSON.stringify(res.payload.items).includes("firstHalf"), false);
});

test("mine=1 without view, PREMIUM and ULTRA get their own tier's mask", async () => {
  for (const tier of [USER_TIERS.PREMIUM, USER_TIERS.ULTRA]) {
    const { res } = await readFullMine({ tier });
    assert.deepEqual(res.payload.items, [maskPredictionForTier(storedDocument(), tier)], tier);
  }
});

test("mine=1 without view: admin is unmasked, a failed entitlement read is a 500", async () => {
  const admin = await readFullMine({ tier: USER_TIERS.FREE, role: "admin" });
  assert.deepEqual(admin.res.payload.items, [storedDocument()]);

  const failed = await readFullMine({
    entitlement: async () => {
      throw new Error("entitlement unavailable");
    }
  });
  assert.equal(failed.res.statusCode, 500);
  assert.equal("items" in failed.res.payload, false);
  assert.equal(JSON.stringify(failed.res.payload).includes("firstHalf"), false, "no document in the 500 body");
});

test("mine=1 with an unknown view falls to the full shape, and is masked", async () => {
  const { res } = await readFullMine({ tier: USER_TIERS.FREE, query: { mine: "1", view: "bogus" } });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.payload.items, [maskPredictionForTier(storedDocument(), USER_TIERS.FREE)]);
});

test("mine=1 without view: envelope and stats unchanged", async () => {
  const { res } = await readFullMine({ tier: USER_TIERS.FREE });
  assert.deepEqual(Object.keys(res.payload), ["ok", "mine", "days", "stats", "items"]);
  assert.deepEqual(res.payload.stats, { settled: 1 });
});

test("view=list still resolves no tier: it is column-only, the mask has nothing to act on", async () => {
  const { res, calls } = await readFullMine({
    tier: USER_TIERS.FREE,
    query: { mine: "1", view: "list", days: "30", limit: "2000" }
  });
  assert.equal(res.statusCode, 200);
  assert.equal(calls.entitlement, 0);
});
