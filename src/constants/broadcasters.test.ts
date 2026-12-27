import { describe, expect, it } from "vitest";
import { ELITE_LEAGUES } from "./appConstants";
import { broadcastersFor } from "./broadcasters";

const THIS_SEASON = "2027-01-02T20:00:00Z";

describe("where a match is shown", () => {
  it("knows the channel of every main competition, on secure official pages", () => {
    for (const id of ELITE_LEAGUES) {
      const channels = broadcastersFor(id, THIS_SEASON);
      expect(channels.length, `league ${id}`).toBeGreaterThan(0);
      for (const c of channels) expect(c.url).toMatch(/^https:\/\/(www\.digisport\.ro|www\.primaplay\.ro|voyo\.protv\.ro|tv\.apple\.com)\//);
    }
  });

  it("says nothing about a competition it does not know, or once the season's rights end", () => {
    expect(broadcastersFor(9999, THIS_SEASON)).toEqual([]);
    expect(broadcastersFor(undefined, THIS_SEASON)).toEqual([]);
    expect(broadcastersFor(39, "2027-08-15T14:00:00Z")).toEqual([]);
    expect(broadcastersFor(39, "")).toEqual([]);
  });
});
