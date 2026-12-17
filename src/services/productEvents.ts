import { fetchWithAuth } from "../utils/apiAuth";
import { visitorHeaders } from "./presenceService";

/**
 * First-party product measurement (migration 073, server-utils/productEventsApi.js).
 *
 * track() only queues. Events leave in batches — one request per burst, or at
 * once when the batch is full — and whatever is pending is flushed with
 * `keepalive` when the page is hidden, so a closing tab still reports.
 * The server allow-lists every event and prop again; this list exists so call
 * sites are typed, not as the security boundary.
 * Measurement never throws into the UI and never retries.
 */
export type ProductEventName =
  | "match_open"
  | "predict_run"
  | "value_engine_view"
  | "watchlist_add"
  | "watchlist_remove"
  | "ticket_build"
  | "pricing_view"
  | "upgrade_click"
  | "referral_share";

export type ProductEventProps = Partial<{
  fixtureId: number;
  count: number;
  legs: number;
  source: string;
  plan: string;
  channel: string;
  variant: string;
}>;

export type ProductEvent = { event: ProductEventName; props: ProductEventProps };

type Send = (events: ProductEvent[], opts: { keepalive: boolean }) => Promise<void> | void;

const ENDPOINT = "/api/alerts?view=events";
/** Matches MAX_EVENTS_PER_REQUEST on the server. */
const MAX_BATCH = 20;
const FLUSH_DELAY_MS = 5000;

export function createTracker({
  send,
  delayMs = FLUSH_DELAY_MS,
  maxBatch = MAX_BATCH
}: {
  send: Send;
  delayMs?: number;
  maxBatch?: number;
}) {
  let queue: ProductEvent[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;

  function dispatch(keepalive: boolean) {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (queue.length === 0) return;
    const batch = queue;
    queue = [];
    try {
      void Promise.resolve(send(batch, { keepalive })).catch(() => undefined);
    } catch {
      /* measurement never breaks the page */
    }
  }

  function track(event: ProductEventName, props: ProductEventProps = {}) {
    queue = [...queue, { event, props }];
    if (queue.length >= maxBatch) {
      dispatch(false);
      return;
    }
    if (timer === null) timer = setTimeout(() => dispatch(false), delayMs);
  }

  return { track, flush: () => dispatch(true) };
}

async function sendToApi(events: ProductEvent[], { keepalive }: { keepalive: boolean }) {
  // Unit tests render real components; they must never reach the network.
  if (import.meta.env.MODE === "test") return;
  await fetchWithAuth(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...visitorHeaders() },
    body: JSON.stringify({ events }),
    keepalive
  });
}

const tracker = createTracker({ send: sendToApi });

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => tracker.flush());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") tracker.flush();
  });
}

/** Record a product event. Fire-and-forget; safe to call from render handlers. */
export const trackEvent = tracker.track;
