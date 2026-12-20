import { useCallback, useLayoutEffect, useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { slugToView, workspacePath, type AppNavView } from "../../components/ux/appNav";
import { runViewTransition } from "../../utils/viewTransition";

/**
 * The workspace destination lives in the URL — `/workspace/<slug>` — not in
 * component state (UX-B §19).
 *
 *  - deep links open the right view (`/workspace/results`)
 *  - Back / Forward move between views, because every navigation is a history
 *    entry
 *  - a reload lands where the user was
 *  - an unknown slug resolves to Today rather than 404-ing inside the app
 *
 * Navigation changes the destination and nothing else: no filter, search or
 * selection is touched here, so the Matches segment a user chose is still
 * there when they come back.
 */
/** How long a view transition waits for the destination to commit before capturing anyway. */
export const VIEW_COMMIT_TIMEOUT_MS = 300;

export function useWorkspaceRoute(): { navView: AppNavView; setNavView: (view: AppNavView) => void } {
  const { view: slug } = useParams<{ view?: string }>();
  const navigate = useNavigate();
  const navView = slugToView(slug);

  /*
    A transition must capture the NEW view. react-router 7 applies navigation
    inside React.startTransition, so it is not committed when navigate()
    returns (and flushSync cannot force it). The update therefore returns a
    promise that settles here, in the layout effect of the commit that shows
    the destination — after the DOM changed, before the browser paints.
  */
  const pendingCommit = useRef<{ view: AppNavView; settle: () => void } | null>(null);
  useLayoutEffect(() => {
    const pending = pendingCommit.current;
    if (pending && pending.view === navView) pending.settle();
  }, [navView]);

  const setNavView = useCallback(
    (view: AppNavView) => {
      if (view === navView) return;
      // The single navigation seam, so every in-app destination change animates
      // the same way (Back/Forward stay instant: the browser owns those).
      runViewTransition(
        () =>
          new Promise<void>((resolve) => {
            pendingCommit.current?.settle();
            // Never hold the page frozen: past this, capture whatever is there.
            const timer = window.setTimeout(() => settle(), VIEW_COMMIT_TIMEOUT_MS);
            const settle = () => {
              window.clearTimeout(timer);
              if (pendingCommit.current?.settle === settle) pendingCommit.current = null;
              resolve();
            };
            pendingCommit.current = { view, settle };
            navigate(workspacePath(view));
          })
      );
    },
    [navigate, navView]
  );
  return { navView, setNavView };
}
