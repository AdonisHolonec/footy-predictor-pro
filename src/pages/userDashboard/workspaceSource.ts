import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * TEST-ONLY. The signed-in workspace's source as one string: UserDashboard.tsx
 * plus every non-test module under ./workspace, in a fixed order.
 *
 * Source-pin tests used to read UserDashboard.tsx alone. The workspace is now
 * the dashboard (provider + shell), its model hook and the views/banners/
 * overlays that read it, so a pin asks "does the workspace still do X" of all
 * of them — and a "must not appear" pin now covers every file, not one.
 */
export function readWorkspaceSource(): string {
  const workspaceDir = join(__dirname, "workspace");
  const modules = readdirSync(workspaceDir)
    .filter((name) => /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name))
    .sort()
    .map((name) => readFileSync(join(workspaceDir, name), "utf8"));
  return [readFileSync(join(__dirname, "..", "UserDashboard.tsx"), "utf8"), ...modules].join("\n");
}
