import { useEffect, useState } from "react";

/**
 * True once the tab has been on screen, and from then on.
 *
 * Signing in on one tab signs in every other open tab, and each would load its
 * whole page at the same moment for nobody.
 */
export function usePageSeen(): boolean {
  const [seen, setSeen] = useState(() => !document.hidden);
  useEffect(() => {
    if (seen) return;
    const check = () => {
      if (!document.hidden) setSeen(true);
    };
    check();
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [seen]);
  return seen;
}
