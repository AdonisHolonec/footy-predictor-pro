import { describe, expect, it } from "vitest";
import type { HistoryEntry } from "../types";
import { MATCH_DURATION_MS, VISIT_GAP_MS, nextVisitState, parseVisitState, summarizeSinceVisit } from "./lastVisit";

const T0 = Date.UTC(2026, 11, 10, 12, 0, 0);
const iso = (ms: number) => new Date(ms).toISOString();

describe("nextVisitState", () => {
  it("first ever visit: no marker, activity recorded", () => {
    expect(nextVisitState(null, T0)).toEqual({ lastActiveAt: iso(T0), since: null, dismissed: false });
  });

  it("a return after the gap starts a new visit whose marker is the last activity", () => {
    const prev = { lastActiveAt: iso(T0), since: null, dismissed: true };
    const now = T0 + VISIT_GAP_MS + 1;
    expect(nextVisitState(prev, now)).toEqual({ lastActiveAt: iso(now), since: iso(T0), dismissed: false });
  });

  it("activity inside the gap continues the visit: marker and dismissal are kept", () => {
    const prev = { lastActiveAt: iso(T0), since: iso(T0 - 86_400_000), dismissed: true };
    const now = T0 + VISIT_GAP_MS - 1;
    expect(nextVisitState(prev, now)).toEqual({ lastActiveAt: iso(now), since: iso(T0 - 86_400_000), dismissed: true });
  });

  it("a clock that went backwards never produces a marker in the future", () => {
    const prev = { lastActiveAt: iso(T0 + 3_600_000), since: null, dismissed: false };
    expect(nextVisitState(prev, T0).since).toBeNull();
  });
});

describe("parseVisitState", () => {
  it("accepts a well-formed record", () => {
    expect(parseVisitState(JSON.stringify({ lastActiveAt: iso(T0), since: null, dismissed: false }))).toEqual({
      lastActiveAt: iso(T0),
      since: null,
      dismissed: false
    });
  });

  it.each([null, "", "nope", "{}", JSON.stringify({ lastActiveAt: "x" }), JSON.stringify([1])])(
    "treats %s as no record",
    (raw) => {
      expect(parseVisitState(raw)).toBeNull();
    }
  );

  it("drops an invalid marker but keeps the record", () => {
    expect(parseVisitState(JSON.stringify({ lastActiveAt: iso(T0), since: "garbage", dismissed: "yes" }))).toEqual({
      lastActiveAt: iso(T0),
      since: null,
      dismissed: false
    });
  });
});

const row = (kickoffMs: number, validation: string, extra: Partial<HistoryEntry> = {}) =>
  ({ id: kickoffMs, kickoff: iso(kickoffMs), validation, savedAt: iso(kickoffMs - 3_600_000), status: "FT", ...extra }) as unknown as HistoryEntry;

describe("summarizeSinceVisit", () => {
  const since = T0;
  const now = T0 + 2 * 86_400_000;

  it("counts matches that ended after the marker and are graded", () => {
    const rows = [
      row(T0 + 3_600_000, "win"),
      row(T0 + 7_200_000, "loss"),
      row(T0 + 86_400_000, "win"),
      row(T0 - MATCH_DURATION_MS + 60_000, "win"), // still in play at the marker, ended after it
      row(T0 - MATCH_DURATION_MS - 60_000, "loss"), // ended before the marker
      row(T0 + 3_600_000, "pending"), // not graded yet
      row(now + 3_600_000, "pending") // in the future
    ];
    const s = summarizeSinceVisit(rows, since, now);
    expect(s.finished).toBe(4);
    expect(s.stats.wins).toBe(3);
    expect(s.stats.losses).toBe(1);
  });

  it("a push or half result counts as finished, never as a win or a loss", () => {
    const s = summarizeSinceVisit([row(T0 + 3_600_000, "push"), row(T0 + 3_600_000, "half_win")], since, now);
    expect(s.finished).toBe(2);
    expect(s.stats.wins).toBe(0);
    expect(s.stats.losses).toBe(0);
    expect(s.stats.pushes).toBe(1);
    expect(s.stats.halfWins).toBe(1);
  });

  it("an unparseable kickoff is ignored", () => {
    expect(summarizeSinceVisit([row(T0, "win", { kickoff: "soon" } as Partial<HistoryEntry>)], since, now).finished).toBe(0);
  });
});
