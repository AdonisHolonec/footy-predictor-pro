import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * `accessTier` is not decoration: it mirrors the server's masking, so feeding it
 * the REQUESTED plan (`user.tier`) instead of the effective one hides markets the
 * user is entitled to, or shows ones they are not.
 */
describe("no access decision reads the plan field", () => {
  it("no src file routes user.tier into an access prop", () => {
    // A blunt sweep, deliberately: this class of bug is invisible in review
    // precisely because `user.tier` reads like the right thing.
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
          const text = fs.readFileSync(full, "utf8");
          if (/accessTier=\{[^}]*\buser\??\.?\??\.tier\b/.test(text)) offenders.push(full);
        }
      }
    };
    walk(path.join(process.cwd(), "src"));
    expect(offenders).toEqual([]);
  });
});
