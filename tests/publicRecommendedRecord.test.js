import test from "node:test";
import assert from "node:assert/strict";
import {
  PUBLIC_RECORD_SELECT,
  buildRecommendedRecord,
  readRecommendedRecord
} from "../server-utils/publicRecommendedRecord.js";

const NOW = Date.parse("2026-12-20T12:00:00Z");
const row = (o = {}) => ({
  fixture_id: 1,
  kickoff_at: "2026-12-19T18:00:00+00:00",
  validation: "win",
  recommended_family: "Corners",
  recommended_confidence: "80",
  recommended_odd: "1.5",
  recommended_market_valid: true,
  ...o
});

test("flat-stake ROI, hit rate and break-even come from the quoted odds", () => {
  const r = buildRecommendedRecord([row(), row({ validation: "loss", recommended_odd: "2" })], { days: 7, now: NOW });
  assert.equal(r.settled, 2);
  assert.equal(r.hitRate, 50);
  assert.equal(r.roi, -25); // (+0.5 - 1) / 2
  assert.equal(r.pnlUnits, -0.5);
  assert.equal(r.breakEvenRate, 58.3); // mean(66.67, 50)
  assert.equal(r.promisedRate, 80);
  assert.ok(r.roiCi95 > 0);
});

test("pushes and half outcomes are paid honestly and listed, not counted as wins", () => {
  const r = buildRecommendedRecord(
    [row(), row({ validation: "push" }), row({ validation: "half_win" }), row({ validation: "half_loss" })],
    { days: 7, now: NOW }
  );
  assert.deepEqual([r.wins, r.losses, r.pushes, r.halfWins, r.halfLosses], [1, 0, 1, 1, 1]);
  assert.equal(r.pnlUnits, 0.25); // .5 + 0 + .25 - .5
  assert.equal(r.hitRate, 100);
});

test("exclusions: invalid market and impossible price are counted; hidden and pending rows are not picks", () => {
  const r = buildRecommendedRecord(
    [
      row(),
      row({ recommended_market_valid: false }),
      row({ recommended_odd: "26" }),
      row({ recommended_odd: "1.1" }),
      row({ recommended_odd: null }),
      row({ validation: "pending" })
    ],
    { days: 7, now: NOW }
  );
  assert.equal(r.settled, 1);
  assert.deepEqual(r.excluded, { invalidMarket: 1, implausibleOdds: 1 });
});

test("a legitimate long price and an unclassified (NULL validity) row still count", () => {
  const r = buildRecommendedRecord([row({ recommended_odd: "4.5", recommended_market_valid: null })], { days: 7, now: NOW });
  assert.equal(r.settled, 1);
  assert.equal(r.roiCi95, null);
});

test("families reconcile with the total", () => {
  const r = buildRecommendedRecord(
    [
      row({ kickoff_at: "2026-12-18T18:00:00+00:00", validation: "loss", recommended_family: "Shots" }),
      row(),
      row({ validation: "loss" })
    ],
    { days: 7, now: NOW }
  );
  assert.deepEqual(r.byFamily.map((f) => [f.family, f.settled]), [["Corners", 2], ["Shots", 1]]);
  assert.equal(r.byFamily.reduce((s, f) => s + f.pnlUnits, 0), r.pnlUnits);
});

test("a stretch without predictions is disclosed, including at the start of the window", () => {
  const r = buildRecommendedRecord([row({ kickoff_at: "2026-12-16T18:00:00+00:00" })], { days: 30, now: NOW });
  assert.deepEqual(r.gaps, [{ from: "2026-11-20", to: "2026-12-16", days: 26 }]);
  assert.deepEqual(buildRecommendedRecord([row()], { days: 7, now: NOW }).gaps, []);
});

test("an empty window reports no data, never a zero result", () => {
  const r = buildRecommendedRecord([], { days: 7, now: NOW });
  assert.deepEqual([r.settled, r.hitRate, r.roi, r.breakEvenRate], [0, null, null, null]);
});

test("the reader pages the full window and never selects raw_payload", async () => {
  const all = [row({ fixture_id: 1 }), row({ fixture_id: 2 }), row({ fixture_id: 3 })];
  const ranges = [];
  const q = {
    select: (s) => (assert.equal(s, PUBLIC_RECORD_SELECT), q),
    gte: () => q,
    lte: () => q,
    order: () => q,
    range: async (a, b) => (ranges.push([a, b]), { data: all.slice(a, b + 1), error: null })
  };
  const r = await readRecommendedRecord({ from: () => q }, { days: 7, now: NOW, pageSize: 2 });
  assert.equal(r.settled, 3);
  assert.deepEqual(ranges, [[0, 1], [2, 3]]);
  assert.doesNotMatch(PUBLIC_RECORD_SELECT, /raw_payload/);
});

test("a failed page throws instead of publishing a partial window", async () => {
  const q = { select: () => q, gte: () => q, lte: () => q, order: () => q, range: async () => ({ data: null, error: new Error("x") }) };
  await assert.rejects(readRecommendedRecord({ from: () => q }, { days: 7, now: NOW }), /x/);
});
