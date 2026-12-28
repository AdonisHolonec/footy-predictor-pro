/** Marks <html data-zoomed> while the page is pinch-zoomed in, so index.css lets it be moved sideways. */
export function watchPageZoom(viewport: VisualViewport | null = window.visualViewport) {
  if (!viewport) return () => {};
  const mark = () => document.documentElement.toggleAttribute("data-zoomed", viewport.scale > 1.01);
  mark();
  viewport.addEventListener("resize", mark);
  return () => viewport.removeEventListener("resize", mark);
}
