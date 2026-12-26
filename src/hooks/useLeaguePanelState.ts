import { useState } from "react";

export function isDesktopViewport() {
  return typeof window !== "undefined" ? window.innerWidth >= 1024 : true;
}

export function isCompactViewport() {
  return typeof window !== "undefined" ? window.innerWidth < 768 : false;
}

type LeaguePanelStateOptions = {
  /**
   * Whether the panel starts open. The workspace renders it through the modal
   * Overlay, where "open" means an actual dialog with `#root` inert, scroll
   * locked and focus trapped. A modal nobody asked for is never correct, so it
   * starts CLOSED. Seeding it from the viewport once auto-opened it on every
   * desktop mount and left the workspace unreachable behind it.
   */
  initialOpen?: boolean;
};

export function useLeaguePanelState({ initialOpen = false }: LeaguePanelStateOptions = {}) {
  // Deliberately NOT re-derived from the viewport on resize. The listener that
  // did so overwrote user intent: closing the drawer and then resizing at all
  // — window drag, devtools, zoom — reopened it, so on desktop it could not be
  // dismissed. Open state belongs to the user; only the caller seeds it.
  const [isLeaguesOpen, setIsLeaguesOpen] = useState(initialOpen);

  return { isLeaguesOpen, setIsLeaguesOpen };
}
