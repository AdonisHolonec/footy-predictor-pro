import assert from "node:assert/strict";
import { test } from "node:test";
import { correctLateVoids, settlePendingGlobalSpecialBets } from "../server-utils/globalSpecialBets.js";
import { bestReturn, gradeTicket } from "../server-utils/ticketMath.js";
import { fakeSettlementClient } from "./globalSpecialBetsFixtureState.test.js";

/**
 * A leg voided at 48 h because its corners had not arrived, and the corners arrive
 * later: the leg gets its real result and the ticket its real odds.
 */

const KICKOFF = "2026-10-18T16:00:00.000Z";
const LATER = Date.parse("2026-12-27T10:00:00.000Z");
const SETTLED_AT = "2026-10-20T18:44:00.000Z";

const match = (fixture_id, corners, kickoff_at = KICKOFF) => ({
  fixture_id, kickoff_at, match_status: "FT", score_home: 1, score_away: 0,
  corners_total: corners, shots_total: null, shots_on_target_total: null
});
const leg = (id, bet, fixture_id, status, odds) => ({
  id, special_bet_id: bet, fixture_id, market: "corners", selection: "Under 10.5", side: "under", line: 10.5, odds, status, kickoff_at: KICKOFF
});
const combo = (extra) => ({ id: "b", bet_kind: "combo", system_k: null, bet_type: "GLOBAL", published_at: SETTLED_AT, settled_at: SETTLED_AT, ...extra });

test("a void ticket becomes won at its real odds, keeps its date and is not announced", async () => {
  const sb = fakeSettlementClient({
    bets: [combo({ status: "void", settled_total_odds: 1 })],
    selections: [leg("1", "b", 1, "void", 1.5), leg("2", "b", 2, "void", 2)],
    fixtureRows: [match(1, 4), match(2, 9)]
  });
  const summary = await settlePendingGlobalSpecialBets({ now: LATER, supabase: sb });
  assert.deepEqual([summary.lateLegsCorrected, summary.lateTicketsRepriced, summary.failures], [2, 1, []]);
  assert.deepEqual([sb.betsTable[0].status, sb.betsTable[0].settled_total_odds, sb.betsTable[0].settled_at], ["won", 3, SETTLED_AT]);
  assert.deepEqual(summary.wonGlobal, []);
  assert.deepEqual(await correctLateVoids({ now: LATER, supabase: sb }), { corrected: 0, repriced: 0, failures: [] });
});

test("a won ticket whose void leg turns out lost is lost, with no odds", async () => {
  const sb = fakeSettlementClient({
    bets: [combo({ status: "won", settled_total_odds: 1.5 })],
    selections: [leg("1", "b", 1, "won", 1.5), leg("2", "b", 2, "void", 2)],
    fixtureRows: [match(1, 4), match(2, 14)]
  });
  await correctLateVoids({ now: LATER, supabase: sb });
  assert.deepEqual([sb.betsTable[0].status, sb.betsTable[0].settled_total_odds], ["lost", null]);
});

test("a postponed match stays void, and so does one without statistics", async () => {
  const sb = fakeSettlementClient({
    bets: [combo({ status: "won", settled_total_odds: 1.5 })],
    selections: [leg("1", "b", 1, "won", 1.5), leg("2", "b", 2, "void", 2), leg("3", "b", 3, "void", 2)],
    fixtureRows: [match(1, 4), match(2, 4, "2026-10-22T16:00:00.000Z"), match(3, null)]
  });
  assert.deepEqual(await correctLateVoids({ now: LATER, supabase: sb }), { corrected: 0, repriced: 0, failures: [] });
  assert.equal(sb.writes.length, 0);
});

test("a published win is never reopened, even if the match now reads otherwise", async () => {
  const sb = fakeSettlementClient({
    bets: [combo({ status: "won", settled_total_odds: 3 })],
    selections: [leg("1", "b", 1, "won", 1.5), leg("2", "b", 2, "won", 2)],
    fixtureRows: [match(1, 14), match(2, 14)]
  });
  await correctLateVoids({ now: LATER, supabase: sb });
  assert.equal(sb.writes.length, 0);
});

test("the running odds of an open ticket meet the settled figure when the last match ends", () => {
  const system = { bet_kind: "system", system_k: 3 };
  const at = (...statuses) => statuses.map((status) => ({ status, odds: 2 }));
  assert.equal(bestReturn(system, at("pending", "pending", "pending", "pending", "pending")), 8);
  // One lost: 4 of the 10 combinations are left. One void instead: 6 combinations pay 4 and 4 pay 8.
  assert.equal(bestReturn(system, at("lost", "pending", "pending", "pending", "pending")), 3.2);
  assert.equal(bestReturn(system, at("void", "pending", "pending", "pending", "pending")), 5.6);
  assert.equal(bestReturn(system, at("lost", "lost", "lost", "pending", "pending")), null);
  const done = at("lost", "won", "won", "void", "won");
  assert.equal(bestReturn(system, done), gradeTicket(system, done).returnMultiple);
  assert.equal(bestReturn({ bet_kind: "combo" }, at("void", "won", "pending")), 4);
});
