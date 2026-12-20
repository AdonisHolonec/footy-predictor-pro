import { act, cleanup, render, screen } from "@testing-library/react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useWorkspaceRoute } from "./useWorkspaceRoute";

/*
  The real router (BrowserRouter, react-router 7) applies navigation inside
  React.startTransition, so the new view is NOT committed when navigate()
  returns — flushSync cannot force it. A view transition must therefore wait
  for the commit itself, or the browser captures the OLD view as the "new"
  state and the animation plays old → old.

  This stand-in behaves like the browser: it runs the update callback, waits
  for the promise it returns, then captures the DOM.
*/
type Update = () => void | Promise<void>;
const doc = document as unknown as { startViewTransition?: (cb: Update) => { finished: Promise<void> } };
let captured: string[] = [];

function Probe() {
  const { navView, setNavView } = useWorkspaceRoute();
  return (
    <div>
      <p data-testid="view">{navView}</p>
      <button type="button" onClick={() => setNavView("matches")}>
        go
      </button>
    </div>
  );
}

beforeEach(() => {
  captured = [];
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query }));
  doc.startViewTransition = (cb) => {
    const finished = Promise.resolve(cb()).then(() => {
      captured.push(screen.getByTestId("view").textContent ?? "");
    });
    return { finished };
  };
  window.history.replaceState({}, "", "/workspace");
});

afterEach(() => {
  cleanup();
  delete doc.startViewTransition;
  vi.unstubAllGlobals();
});

describe("useWorkspaceRoute view transition", () => {
  it("the browser captures the NEW view, not the old one", async () => {
    render(
      <BrowserRouter>
        <Routes>
          <Route path="/workspace" element={<Probe />} />
          <Route path="/workspace/:view" element={<Probe />} />
        </Routes>
      </BrowserRouter>
    );
    expect(screen.getByTestId("view").textContent).toBe("home");
    await act(async () => {
      screen.getByText("go").click();
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(captured).toEqual(["matches"]);
    expect(window.location.pathname).toBe("/workspace/matches");
  });
});
