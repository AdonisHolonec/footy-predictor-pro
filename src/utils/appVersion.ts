/**
 * Whether a newer build of the app is online than the one running.
 *
 * Every build names its entry files after their content (`/assets/index-<hash>.js`), and any
 * change a person could see changes that name. So the page itself says which build is current:
 * no version number to keep, and a release that only touches the server announces nothing.
 */
const ENTRY_FILES = /\/assets\/index-[\w-]+\.(?:js|css)/g;

const entriesIn = (html: string): string[] => html.match(ENTRY_FILES) ?? [];

/** The entry files this page was loaded with; empty in development, where nothing is hashed. */
export function runningBuild(doc: Document = document): string[] {
  const files = [...doc.querySelectorAll("script[src], link[rel='stylesheet'][href]")].map((el) => el.getAttribute("src") ?? el.getAttribute("href"));
  return entriesIn(files.join(" "));
}

/** Newer = the page online asks for an entry file this one does not have. Files a screen added later do not count. */
export async function newerBuildOnline(running: string[]): Promise<boolean> {
  if (!running.length) return false;
  try {
    const res = await fetch("/", { cache: "no-store", credentials: "omit" });
    return res.ok && entriesIn(await res.text()).some((file) => !running.includes(file));
  } catch {
    return false; // Offline or a passing failure: asked again later.
  }
}
