import { describe, expect, it } from "vitest";
import type { ManagedProfile } from "../../../hooks/useAuth";
import { counted, endOfDayIso, extendedExpiry, matchesFilter, planSentence, planState, sortByUrgency } from "./adminView";

const NOW = Date.parse("2026-12-26T09:00:00Z");
const at = (days: number) => new Date(NOW + days * 86_400_000).toISOString();
const profile = (o: Partial<ManagedProfile>): ManagedProfile => ({
  userId: "u",
  email: "a@example.com",
  role: "user",
  tier: "ultra",
  subscriptionExpiresAt: null,
  favoriteLeagues: [],
  isBlocked: false,
  ...o
});

describe("plan state", () => {
  it("tells free, running, ending soon, expired and open-ended apart", () => {
    const kind = (o: Partial<ManagedProfile>) => planState(profile(o), NOW).kind;
    expect(kind({ tier: "free", subscriptionExpiresAt: at(30) })).toBe("free");
    expect(kind({ subscriptionExpiresAt: at(30) })).toBe("active");
    expect(kind({ subscriptionExpiresAt: at(7) })).toBe("soon");
    expect(kind({ subscriptionExpiresAt: at(7.1) })).toBe("active");
    expect(kind({ subscriptionExpiresAt: at(-0.01) })).toBe("expired");
    expect(kind({ subscriptionExpiresAt: null })).toBe("unlimited");
  });

  it("says the date and what is left", () => {
    expect(planSentence(planState(profile({ subscriptionExpiresAt: at(3) }), NOW), NOW)).toBe(
      "Până pe 29 decembrie, mai are 3 zile"
    );
    expect(planSentence(planState(profile({ subscriptionExpiresAt: at(24) }), NOW), NOW)).toContain("19 ianuarie 2027, mai are 24 de zile");
  });

  it("counts an expired plan as neither paid nor free", () => {
    const state = planState(profile({ subscriptionExpiresAt: at(-3) }), NOW);
    expect(matchesFilter(state, "paid")).toBe(false);
    expect(matchesFilter(state, "free")).toBe(false);
    expect(matchesFilter(state, "expired")).toBe(true);
  });
});

describe("extending", () => {
  it("adds to the days left", () => {
    expect(extendedExpiry(planState(profile({ subscriptionExpiresAt: at(3) }), NOW), 30, NOW)).toBe(at(33));
  });

  it("starts from now when the plan has ended, however long ago", () => {
    expect(extendedExpiry(planState(profile({ subscriptionExpiresAt: at(-70) }), NOW), 30, NOW)).toBe(at(30));
    expect(extendedExpiry(planState(profile({ tier: "free" }), NOW), 7, NOW)).toBe(at(7));
  });

  it("refuses a missing or past date instead of granting without an end", () => {
    expect(endOfDayIso("", NOW)).toBeNull();
    expect(endOfDayIso("2026-12-20", NOW)).toBeNull();
    expect(endOfDayIso("2027-01-10", NOW)).toMatch(/^2027-01-1/);
  });
});

it("puts whoever needs a decision first", () => {
  const list = [
    profile({ email: "free@x", tier: "free" }),
    profile({ email: "long@x", subscriptionExpiresAt: at(90) }),
    profile({ email: "old@x", subscriptionExpiresAt: at(-60) }),
    profile({ email: "recent@x", subscriptionExpiresAt: at(-2) }),
    profile({ email: "soon@x", subscriptionExpiresAt: at(2) })
  ];
  expect(sortByUrgency(list, NOW).map((p) => p.email)).toEqual(["soon@x", "recent@x", "old@x", "long@x", "free@x"]);
});

it("uses the Romanian plural", () => {
  const say = (n: number) => counted(n, "un mesaj", "mesaje");
  expect([1, 2, 19, 20, 101, 120].map(say)).toEqual([
    "un mesaj",
    "2 mesaje",
    "19 mesaje",
    "20 de mesaje",
    "101 mesaje",
    "120 de mesaje"
  ]);
});
