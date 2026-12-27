import { useEffect, useRef } from "react";

/**
 * A notification links to `/workspace/today?match=<id>`: opens that match once, as soon as
 * a loaded list holds it, and takes the parameter out so a reload does not open it again.
 */
export function useMatchFromUrl(findOpener: (fixtureId: number) => (() => void) | undefined) {
  const wanted = useRef(Number(new URLSearchParams(window.location.search).get("match")) || null);
  useEffect(() => {
    const open = wanted.current && findOpener(wanted.current);
    if (!open) return;
    wanted.current = null;
    const params = new URLSearchParams(window.location.search);
    params.delete("match");
    const rest = params.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${rest ? `?${rest}` : ""}`);
    open();
  }, [findOpener]);
}
