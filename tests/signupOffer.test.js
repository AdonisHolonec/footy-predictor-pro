import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";

import { handleSignupOffer } from "../server-utils/signupOffer.js";
import { GRANT_SOURCES } from "../server-utils/timeGrants.js";

const answer = async (rpc) => {
  const res = { headers: {}, setHeader: (k, v) => (res.headers[k] = v), status: (c) => ((res.code = c), res), json: (b) => ((res.body = b), res) };
  await handleSignupOffer(res, { supabase: rpc && { rpc } });
  return res;
};

test("the public answer carries counts only, and is cached briefly", async () => {
  const row = { code: "ultra-14", days: 14, max_users: 50, seats_left: 47, open: true };
  const res = await answer(async () => ({ data: [row], error: null }));
  assert.deepEqual(res.body, { ok: true, offer: { days: 14, places: 50, left: 47, open: true } });
  assert.match(res.headers["Cache-Control"], /s-maxage=60$/);
  assert.deepEqual((await answer(async () => ({ data: [], error: null }))).body, { ok: true, offer: null });
});

test("an unreadable offer is never cached and never invented", async () => {
  for (const rpc of [async () => ({ data: null, error: { message: "secret detail" } }), null]) {
    const res = await answer(rpc);
    assert.equal(res.code, 503);
    assert.deepEqual(res.body, { ok: false });
    assert.equal(res.headers["Cache-Control"], "no-store");
  }
});

test("migration 078: given at email confirmation, limited, and unable to break a sign-up", () => {
  const sql = fs.readFileSync("supabase/migrations/078_signup_campaign.sql", "utf8");
  assert.match(sql, /values \('ultra-14', 14, 50\)/);
  assert.match(sql, /after insert or update of email_confirmed_at on auth\.users/);
  assert.match(sql, /for update;/, "two confirmations at the last place wait for each other");
  assert.match(sql, /exception when others then/);
  assert.match(sql, /revoke all on table public\.signup_campaigns from public, anon, authenticated/);
  assert.ok(GRANT_SOURCES.includes("promo_campaign"));
});
