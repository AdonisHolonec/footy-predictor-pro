import { useCallback, useEffect, useState } from "react";
import { fetchInboxPage, isInboxTicket, needsAnswer, type InboxKind, type InboxTicket } from "../../../services/adminInboxService";
import { fetchGlobalTickets, type GlobalTicket } from "../../../services/globalTicketAdminService";
import { loadHealthDashboard } from "../../../services/healthService";
import type { HealthDashboardBundle } from "../../../types";

/** Conversations where the user wrote last. */
export type WaitingMessages = { count: number; oldest: string; kind: InboxKind };

export type AdminOverview = {
  loading: boolean;
  /** null means "could not be read", which is never shown as "nothing to do". */
  messages: WaitingMessages | "none" | null;
  tickets: GlobalTicket[] | null;
  health: HealthDashboardBundle | null;
  refresh: () => Promise<void>;
};

/** The server's largest inbox page. */
const PAGE = 50;

async function loadWaitingMessages(): Promise<WaitingMessages | "none"> {
  const pages = await Promise.all(
    (["support", "report"] as const).map((kind) => fetchInboxPage({ kind, limit: PAGE }))
  );
  const open = pages
    .flatMap((page) => page.items)
    .filter((item): item is InboxTicket => isInboxTicket(item) && needsAnswer(item))
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  return open.length ? { count: open.length, oldest: open[0].created_at, kind: open[0].kind } : "none";
}

/**
 * What Acasă needs, from the endpoints the individual panels already use. Each
 * source fails on its own, so one slow read never hides the others.
 */
export function useAdminOverview(): AdminOverview {
  const [state, setState] = useState<Omit<AdminOverview, "refresh">>({
    loading: true,
    messages: null,
    tickets: null,
    health: null
  });

  const refresh = useCallback(async () => {
    const [messages, tickets, health] = await Promise.allSettled([
      loadWaitingMessages(),
      fetchGlobalTickets(),
      loadHealthDashboard()
    ]);
    setState({
      loading: false,
      messages: messages.status === "fulfilled" ? messages.value : null,
      tickets: tickets.status === "fulfilled" ? tickets.value : null,
      health: health.status === "fulfilled" ? health.value : null
    });
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { ...state, refresh };
}
