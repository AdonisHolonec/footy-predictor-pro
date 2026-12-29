import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Calls `onDone` once the element has been in view for `ms`.
 *
 * Only time in which it can be read counts: the clock stops while the element is off
 * screen, the app is in the background, or the user is on it (pointer or keyboard).
 * Stopping off screen also means it never disappears above the part being read.
 * Spread `hold` on the element; `running` is there to draw the time left.
 */
export function useAutoDismiss<T extends HTMLElement>(ms: number, onDone: () => void) {
  const ref = useRef<T>(null);
  const left = useRef(ms);
  const done = useRef(onDone);
  const [inView, setInView] = useState(() => typeof IntersectionObserver === "undefined");
  const [awake, setAwake] = useState(() => !document.hidden);
  const [held, setHeld] = useState(false);
  const running = inView && awake && !held;

  useEffect(() => {
    done.current = onDone;
  }, [onDone]);

  useEffect(() => {
    const onVisibility = () => setAwake(!document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => setInView(entries[entries.length - 1].isIntersecting), { threshold: 0.5 });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!running) return;
    const startedAt = Date.now();
    const timer = setTimeout(() => done.current(), left.current);
    return () => {
      clearTimeout(timer);
      left.current = Math.max(0, left.current - (Date.now() - startedAt));
    };
  }, [running]);

  const hold = {
    onPointerEnter: () => setHeld(true),
    onPointerLeave: () => setHeld(false),
    onFocus: () => setHeld(true),
    onBlur: () => setHeld(false)
  };
  return { ref, running, hold };
}

/** The fold itself (.fp-fold, --fp-dur-scene), after which the element is really gone. */
const FOLD_MS = 700;

/**
 * useAutoDismiss for an element with the `fp-fold` class: when its time is up, or `fold` is
 * called, it closes the gap it leaves, and only then reports `onGone`.
 */
export function useFoldAway<T extends HTMLElement>(ms: number, onGone: () => void) {
  const [folding, setFolding] = useState(false);
  const fold = useCallback(() => setFolding(true), []);
  const { ref, running, hold } = useAutoDismiss<T>(ms, fold);

  useEffect(() => {
    if (!folding) return;
    const timer = setTimeout(onGone, FOLD_MS);
    return () => clearTimeout(timer);
  }, [folding, onGone]);

  return { ref, running: running && !folding, hold, folding, fold };
}
