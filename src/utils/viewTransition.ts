/**
 * Set on <html> only while a view transition runs. The CSS gives the content
 * area its `view-transition-name` under this class, so the name — which makes
 * the element a separately captured layer — never affects normal rendering.
 */
export const VIEW_TRANSITION_CLASS = "fp-view-transition";

/**
 * The update a transition wraps. It may return a promise: the browser captures
 * the "after" state only once that promise settles, which is how a caller
 * whose commit is asynchronous (react-router 7 navigates inside
 * React.startTransition) makes sure the NEW view is what gets captured.
 */
export type ViewTransitionUpdate = () => void | Promise<void>;

type ViewTransitionDocument = {
  startViewTransition?: (update: ViewTransitionUpdate) => { finished: Promise<void> };
};

/** Identifies the newest transition, so an older one finishing cannot strip its class. */
let latestTransition = 0;

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Apply a navigation inside a View Transition: the old view fades out, the new
 * one settles in (index.css, on the motion tokens). Progressive enhancement —
 * with no API, or with reduced motion requested, the update just happens, as
 * it always did.
 */
export function runViewTransition(update: ViewTransitionUpdate): void {
  const doc = document as unknown as ViewTransitionDocument;
  if (typeof doc.startViewTransition !== "function" || prefersReducedMotion()) {
    void update();
    return;
  }
  const root = document.documentElement;
  const id = ++latestTransition;
  const release = () => {
    // A second tap skips the first transition, whose `finished` then settles
    // while the second is running: only the newest may remove the class.
    if (id === latestTransition) root.classList.remove(VIEW_TRANSITION_CLASS);
  };
  root.classList.add(VIEW_TRANSITION_CLASS);
  try {
    // `finished` rejects if the update throws; the navigation has its own
    // error handling, so the transition's outcome is only used to clean up.
    doc.startViewTransition(update).finished.then(release, release);
  } catch {
    release();
    void update();
  }
}
