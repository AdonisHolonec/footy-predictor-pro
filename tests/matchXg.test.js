import test from "node:test";
import assert from "node:assert/strict";

import { matchXg } from "../server-utils/matchXg.js";

const stats = (values) => Object.entries(values).map(([type, value]) => ({ type, value }));

test("xG: the provider's figure when both sides have one", () => {
  assert.deepEqual(matchXg(stats({ expected_goals: "1.24", "Shots insidebox": 9 }), stats({ expected_goals: 0 })), { home: 1.24, away: 0 });
});

test("xG: one side missing means our estimate for both, never one of each", () => {
  const home = stats({ expected_goals: "2.10", "Shots insidebox": 5, "Shots outsidebox": 2, "Corner Kicks": 4 });
  assert.deepEqual(matchXg(home, stats({ expected_goals: null, "Shots insidebox": 1 })), { home: 0.83, away: 0.14 });
});

test("xG: a side without shots yet counts as zero once shots are reported at all", () => {
  assert.deepEqual(matchXg(stats({ "Shots insidebox": 1 }), stats({ "Shots insidebox": null })), { home: 0.14, away: 0 });
});

test("xG: without any shot data there is no estimate", () => {
  assert.equal(matchXg(stats({ "Corner Kicks": 6 }), stats({ "Ball Possession": "40%" })), null);
  assert.equal(matchXg(undefined, null), null);
});
