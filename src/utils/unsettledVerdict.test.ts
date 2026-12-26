import { describe, expect, it } from "vitest";
import type { HistoryEntry } from "../types";
import { isClosedWithoutResult, isResultWaitOver } from "../../server-utils/unsettledVerdict.js";
import { pickOutcome, pickStatsFromRows, tallyEntryCardMarkets } from "./historyStats";

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
const entry = (over: Partial<HistoryEntry>) =>
  ({ id: 1, status: "FT", kickoff: hoursAgo(5), validation: "pending", ...over }) as HistoryEntry;

describe("a pick that will never get a result", () => {
  it("waits three days, then closes", () => {
    expect(isClosedWithoutResult({ status: "FT", kickoff: hoursAgo(71) })).toBe(false);
    expect(isClosedWithoutResult({ status: "FT", kickoff: hoursAgo(73) })).toBe(true);
    expect(isResultWaitOver(hoursAgo(73))).toBe(true);
    expect(isResultWaitOver(null)).toBe(false);
  });

  it("closes at once when the match was not played to the end", () => {
    for (const status of ["CANC", "PST", "ABD"]) {
      expect(pickOutcome(entry({ status }))).toBe("void");
    }
  });

  it("never touches a real result, however old", () => {
    expect(pickOutcome(entry({ kickoff: hoursAgo(500), validation: "win" }))).toBe("win");
    expect(pickOutcome(entry({ status: "ABD", validation: "loss" }))).toBe("loss");
  });

  it("leaves both the record and the waiting count", () => {
    const rows = [entry({ kickoff: hoursAgo(100) }), entry({}), entry({ validation: "win" })];
    expect(pickStatsFromRows(rows)).toEqual({ wins: 1, settled: 1, pending: 1 });
    expect(tallyEntryCardMarkets(rows[0]).pending).toBe(0);
  });
});
