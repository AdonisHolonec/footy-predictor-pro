import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readWorkspaceSource } from "./workspaceSource";

/**
 * The tierStatus poll is a background timer, and its cost is entirely
 * off-screen: each tick INCRs the shared `anonrl:fixtures-day:{ip}:{hour}`
 * rate-limit counter and reads the daily predict counter — 2 KV commands,
 * answering 200 or 402 alike. At 30s that was 121 requests/hour per open tab
 * against a default cap of 120/hour, so one workspace consumed an IP's whole
 * fixture-listing budget.
 *
 * Asserted against the SOURCE rather than observed timing: UserDashboard has
 * no render test and mounting it needs the whole auth/predictions/history
 * stack plus Supabase, so a timing test would be asserting the mocks. This
 * follows the guard-test pattern already used in
 * components/support/supportEntry.test.tsx.
 */

const src = (rel: string) => fs.readFileSync(path.join(process.cwd(), "src", rel), "utf8");

/** The poll lives in its own hook since the dashboard decomposition; the dashboard only calls it. */
const dashboard = () => src("pages/userDashboard/workspace/useTierStatusPoll.ts");

function listSources(dir: string, out: string[] = []): string[] {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) listSources(p, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}
// Everything in the workspace EXCEPT the poll hook itself.
const workspace = () => readWorkspaceSource().replace(dashboard(), "");

describe("tierStatus polling cadence", () => {
  it("still polls tier status from the workspace", () => {
    // The mechanism must survive: losing it silently would freeze the quota
    // readout at whatever the session refresh last saw.
    expect(dashboard()).toMatch(/setInterval\(\s*\(\)\s*=>\s*\{[\s\S]{0,80}refreshTierStatus\(\);?[\s\S]{0,40}\}/);
  });

  it("polls every five minutes, not every thirty seconds", () => {
    const code = dashboard();
    expect(code, "the poll interval must be a named constant").toMatch(
      /export const TIER_STATUS_POLL_MS = 5 \* 60_000;/
    );
    expect(code, "the interval must use the constant, not a literal").toMatch(/\}, TIER_STATUS_POLL_MS\);/);
    // The regression this exists to catch, in either spelling.
    expect(code, "30s polling is back").not.toMatch(/setInterval\([\s\S]{0,120}?\}, 30_?000\)/);
  });

  it("keeps exactly one polling timer", () => {
    // Two timers would double the KV cost invisibly.
    const code = dashboard();
    const polls = code.match(/refreshTierStatus\(\)/g) || [];
    expect(polls.length, `expected a single poll call site, found ${polls.length}`).toBe(1);
    expect((code.match(/TIER_STATUS_POLL_MS/g) || []).length, "constant declared once, used once").toBe(2);
    // ...and the dashboard has no timer of its own left over.
    expect(workspace()).not.toMatch(/refreshTierStatus\(\)|setInterval\(/);
    expect((workspace().match(/useTierStatusPoll\(/g) || []).length).toBe(1);
    // The exported constant must not seed a second timer anywhere else.
    const importers = listSources(path.join(process.cwd(), "src")).filter(
      (f) => !/\.test\.tsx?$/.test(f) && !f.endsWith("useTierStatusPoll.ts") && fs.readFileSync(f, "utf8").includes("TIER_STATUS_POLL_MS")
    );
    expect(importers).toEqual([]);
  });

  it("clears the timer when the session goes away", () => {
    // Without this a sign-out would keep spending the IP's rate-limit budget.
    const code = dashboard();
    expect(code).toMatch(/return \(\) => clearInterval\(tm\);/);
    expect(code).toMatch(/if \(!accessToken\) return;/);
    expect(workspace()).toMatch(/accessToken: session\?\.access_token \?\? null,/);
  });

  it("leaves the session-driven refresh in useAuth untouched", () => {
    // The initial read is a separate trigger and must keep firing on its own,
    // otherwise a fresh login would show no quota until the first poll.
    const auth = src("hooks/useAuth.ts");
    expect(auth).toMatch(/void refreshTierStatus\(\);/);
    expect(auth, "the session effect must not gain an interval").not.toMatch(/setInterval/);
  });
});
