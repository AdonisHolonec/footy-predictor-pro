/**
 * A page opened before a release still asks for the previous build's code when it
 * opens a new screen. Those files are gone, the import fails, and React is left
 * with nothing to draw: a blank page. Loading the page again fetches the current
 * build at the same address, so that is what happens, once.
 *
 * Once, because a file can also be missing for a reason a reload does not cure
 * (offline, a broken release). A second failure within the window is left to
 * surface as the error it is, instead of reloading for ever.
 *
 * The app's very first file cannot be watched from inside itself: index.html does
 * that, with this same key and window.
 */
export const RELOADED_AT_KEY = "fp.build.reloadedAt";
export const RELOAD_WINDOW_MS = 60_000;

export function installStaleBuildReload(
  reload: () => void = () => window.location.reload(),
  now: () => number = Date.now
): () => void {
  const onPreloadError = (event: Event) => {
    try {
      const last = Number(sessionStorage.getItem(RELOADED_AT_KEY)) || 0;
      if (now() - last < RELOAD_WINDOW_MS) return;
      sessionStorage.setItem(RELOADED_AT_KEY, String(now()));
    } catch {
      return; // Without storage there is no way to know it already happened.
    }
    event.preventDefault(); // Vite: do not throw, the page is being replaced.
    reload();
  };
  window.addEventListener("vite:preloadError", onPreloadError);
  return () => window.removeEventListener("vite:preloadError", onPreloadError);
}
