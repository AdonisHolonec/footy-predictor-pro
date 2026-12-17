import { afterEach, describe, expect, it, vi } from "vitest";
import { createTracker, type ProductEvent } from "./productEvents";

/**
 * The client half of product events: track() only queues; events leave in
 * batches, one request per burst, and a page leaving flushes with keepalive.
 * Measurement must never throw into the UI.
 */
describe("createTracker", () => {
  afterEach(() => vi.useRealTimers());

  function setup(sendImpl?: () => Promise<void>) {
    vi.useFakeTimers();
    const sent: Array<{ events: ProductEvent[]; keepalive: boolean }> = [];
    const send = vi.fn(async (events: ProductEvent[], opts: { keepalive: boolean }) => {
      sent.push({ events, keepalive: opts.keepalive });
      if (sendImpl) await sendImpl();
    });
    return { tracker: createTracker({ send, delayMs: 1000, maxBatch: 3 }), sent, send };
  }

  it("batches a burst of events into one request after the delay", () => {
    const { tracker, sent } = setup();
    tracker.track("match_open", { fixtureId: 1, source: "home" });
    tracker.track("value_engine_view", { fixtureId: 1 });
    expect(sent).toHaveLength(0);
    vi.advanceTimersByTime(1000);
    expect(sent).toEqual([
      {
        events: [
          { event: "match_open", props: { fixtureId: 1, source: "home" } },
          { event: "value_engine_view", props: { fixtureId: 1 } }
        ],
        keepalive: false
      }
    ]);
  });

  it("sends at once when the batch is full", () => {
    const { tracker, sent } = setup();
    tracker.track("pricing_view");
    tracker.track("pricing_view");
    tracker.track("pricing_view");
    expect(sent).toHaveLength(1);
    expect(sent[0].events).toHaveLength(3);
    vi.advanceTimersByTime(1000);
    expect(sent).toHaveLength(1);
  });

  it("flush() sends what is pending with keepalive, and nothing when empty", () => {
    const { tracker, sent, send } = setup();
    tracker.flush();
    expect(send).not.toHaveBeenCalled();
    tracker.track("upgrade_click", { plan: "ultra", source: "pricing" });
    tracker.flush();
    expect(sent).toEqual([
      { events: [{ event: "upgrade_click", props: { plan: "ultra", source: "pricing" } }], keepalive: true }
    ]);
    vi.advanceTimersByTime(1000);
    expect(sent).toHaveLength(1);
  });

  it("a failing transport never throws into the caller", async () => {
    const { tracker } = setup(() => Promise.reject(new Error("offline")));
    expect(() => {
      tracker.track("predict_run", { count: 5 });
      tracker.flush();
    }).not.toThrow();
    await vi.runAllTimersAsync();
  });

  it("a synchronously throwing transport never throws into the caller", () => {
    vi.useFakeTimers();
    const tracker = createTracker({
      send: () => {
        throw new Error("boom");
      },
      delayMs: 1000,
      maxBatch: 3
    });
    tracker.track("predict_run", { count: 1 });
    expect(() => tracker.flush()).not.toThrow();
  });
});
