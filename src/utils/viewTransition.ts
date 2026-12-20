import { flushSync } from "react-dom";

/**
 * Set on <html> only while a view transition runs. The CSS gives the content
 * area its `view-transition-name` under this class, so the name — which makes
 * the element a separately captured layer — never affects normal rendering.
 */
export const VIEW_TRANSITION_CLASS = "fp-view-transition";

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => { finished: Promise<void> };
};

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Apply a navigation inside a View Transition: the old view fades out, the new
 * one settles in (index.css, on the motion tokens). Progressive enhancement —
 * with no API, or with reduced motion requested, the update just happens, as
 * it always did.
 *
 * `flushSync` makes React commit the new view inside the callback, which is
 * the moment the browser captures the "after" state.
 */
export function runViewTransition(update: () => void): void {
  const doc = document as ViewTransitionDocument;
  if (typeof doc.startViewTransition !== "function" || prefersReducedMotion()) {
    update();
    return;
  }
  const root = document.documentElement;
  root.classList.add(VIEW_TRANSITION_CLASS);
  try {
    const transition = doc.startViewTransition(() => flushSync(update));
    void transition.finished.finally(() => root.classList.remove(VIEW_TRANSITION_CLASS));
  } catch {
    root.classList.remove(VIEW_TRANSITION_CLASS);
    update();
  }
}
