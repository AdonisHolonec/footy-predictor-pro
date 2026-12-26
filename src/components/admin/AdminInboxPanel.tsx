import { useCallback, useEffect, useState } from "react";
import Badge from "../../design-system/Badge";
import Button from "../../design-system/Button";
import Card from "../../design-system/Card";
import SectionHeader from "../../design-system/SectionHeader";
import SegmentedControl from "../../design-system/SegmentedControl";
import EmptyState from "../../design-system/EmptyState";
import ErrorState from "../../design-system/ErrorState";
import Skeleton from "../../design-system/Skeleton";
import Select from "../../design-system/Select";
import Textarea from "../../design-system/Textarea";
import {
  AdminInboxError,
  INBOX_PAGE_SIZE,
  MAX_REPLY_LENGTH,
  TICKET_STATUSES,
  fetchInboxPage,
  isInboxTicket,
  needsAnswer,
  replyToTicket,
  updateTicketStatus,
  type InboxItem,
  type InboxKind,
  type InboxTicket,
  type TicketStatus
} from "../../services/adminInboxService";

/**
 * What users have sent us: support requests, prediction/GSB reports, and product feedback.
 *
 * TWO WRITES. A ticket can be answered, and its status moved between the five values
 * migration 051 defines. There is no delete, no priority editing and no bulk action, and
 * feedback carries no status or thread, so its cards have neither control.
 *
 * THE TABS ARE FILTERS, not routes — each is a separate server query for its own kind, and
 * they are separate because the kinds are genuinely different shapes. A support request and
 * a report share a table and therefore a status and a thread; feedback is write-once with
 * neither. Merging them into one list would mean inventing a status for feedback, and there
 * is no such column.
 *
 * EVERY USER-SUPPLIED VALUE IS TEXT. Subjects, message bodies and the context the client
 * attached are rendered as React children and nothing else — no dangerouslySetInnerHTML, no
 * markdown pass, no URL auto-linking. Migration 051 calls `context` "User-owned data — never
 * treat as trusted server metadata", and an admin screen is exactly where a crafted string
 * would most like to be interpreted.
 */

const TABS: { value: InboxKind; label: string }[] = [
  { value: "report", label: "Despre pronosticuri" },
  { value: "support", label: "Cereri de ajutor" },
  { value: "feedback", label: "Păreri" }
];

const EMPTY_COPY: Record<InboxKind, string> = {
  report: "Aici apar problemele semnalate la un pronostic sau la un bilet.",
  support: "Aici apar întrebările și problemele trimise de utilizatori.",
  feedback: "Aici apar părerile și ideile utilizatorilor."
};

/** The stored status in plain words. Whether an answer is due is a separate fact: needsAnswer. */
const STATUS_LABEL: Record<TicketStatus, string> = {
  open: "Deschis",
  in_progress: "Mă ocup",
  waiting_user: "Aștept răspunsul lui",
  resolved: "Rezolvat",
  closed: "Închis"
};

const CONTEXT_LABEL: Record<string, string> = {
  fixtureId: "Meci",
  leagueId: "Ligă",
  market: "Piață",
  recommendation: "Pronostic",
  kickoffAt: "Început",
  modelVersion: "Versiune model"
};

/** The five values migration 051 allows, mapped to tones the design system already has. */
function statusTone(status: string): "success" | "neutral" {
  if (status === "resolved" || status === "closed") return "success";
  return "neutral";
}

function formatWhen(value: string): string {
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return value;
  return new Date(ms).toLocaleString("ro-RO", {
    day: "numeric",
    month: "long",
    year: new Date(ms).getFullYear() === new Date().getFullYear() ? undefined : "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

type State =
  | { phase: "loading" }
  | { phase: "ready"; items: InboxItem[]; hasMore: boolean }
  | { phase: "error"; message: string };

type Props = {
  /** Which kind to open on: the one with something waiting, when the caller knows it. */
  initialKind?: InboxKind;
  /** Opens the sender's account. The inbox never carries an address, only the id. */
  onOpenUser?: (userId: string) => void;
  /** A reply was sent or a status moved, so counts shown elsewhere are stale. */
  onChanged?: () => void;
};

export default function AdminInboxPanel({ initialKind = "report", onOpenUser, onChanged }: Props) {
  const [kind, setKind] = useState<InboxKind>(initialKind);
  const [state, setState] = useState<State>({ phase: "loading" });
  const [offset, setOffset] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  /** The ticket whose status is in flight — one at a time, so the control can disable itself. */
  const [savingId, setSavingId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  /** Draft text per ticket, so switching rows does not lose what was typed. */
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);

  const load = useCallback(async (nextKind: InboxKind, nextOffset: number, append: boolean) => {
    if (append) setLoadingMore(true);
    else setState({ phase: "loading" });
    try {
      const page = await fetchInboxPage({ kind: nextKind, limit: INBOX_PAGE_SIZE, offset: nextOffset });
      setState((prev) => {
        const previous = append && prev.phase === "ready" ? prev.items : [];
        return { phase: "ready", items: [...previous, ...page.items], hasMore: page.hasMore };
      });
      setOffset(nextOffset);
    } catch (error) {
      // The server's message is deliberately generic; a 403 is worth naming because it is
      // actionable, and anything else is not the reader's problem to diagnose.
      const status = error instanceof AdminInboxError ? error.status : 0;
      setState({
        phase: "error",
        message:
          status === 401 || status === 403
            ? "Este necesar acces de administrator."
            : "Nu am putut încărca mesajele."
      });
    } finally {
      setLoadingMore(false);
    }
  }, []);

  /**
   * Save a status, then show what the server stored.
   *
   * NOT OPTIMISTIC. The row is replaced only once the server has confirmed it, and with the
   * server's own copy rather than the value that was requested — the database is what decides
   * whether the change happened, and this project has no optimistic-update pattern to follow.
   */
  const changeStatus = useCallback(
    async (ticket: InboxTicket, status: TicketStatus) => {
      if (status === ticket.status) return;
      setSavingId(ticket.id);
      setSaveError(null);
      try {
        const saved = await updateTicketStatus({ kind: ticket.kind, id: ticket.id, status });
        setState((prev) =>
          prev.phase === "ready"
            ? { ...prev, items: prev.items.map((item) => (item.id === saved.id ? saved : item)) }
            : prev
        );
        onChanged?.();
      } catch (error) {
        const httpStatus = error instanceof AdminInboxError ? error.status : 0;
        setSaveError(
          httpStatus === 401 || httpStatus === 403
            ? "Este necesar acces de administrator."
            : httpStatus === 404
              ? "Mesajul nu mai este în această listă."
              : "Nu am putut salva starea."
        );
      } finally {
        setSavingId(null);
      }
    },
    [onChanged]
  );

  /**
   * Send a reply, then show what the server stored.
   *
   * NOT OPTIMISTIC. The message appended to the thread is the row the database created —
   * never a locally built stand-in — so what is on screen is what a user will read.
   */
  const sendReply = useCallback(
    async (ticket: InboxTicket) => {
      const draft = (drafts[ticket.id] || "").trim();
      if (!draft) return;
      setSendingId(ticket.id);
      setSendError(null);
      try {
        const message = await replyToTicket({ kind: ticket.kind, id: ticket.id, body: draft });
        setState((prev) =>
          prev.phase === "ready"
            ? {
                ...prev,
                items: prev.items.map((item) =>
                  item.id === ticket.id && isInboxTicket(item)
                    ? { ...item, messages: [...item.messages, message] }
                    : item
                )
              }
            : prev
        );
        setDrafts((prev) => ({ ...prev, [ticket.id]: "" }));
        onChanged?.();
      } catch (error) {
        const httpStatus = error instanceof AdminInboxError ? error.status : 0;
        setSendError(
          httpStatus === 401 || httpStatus === 403
            ? "Este necesar acces de administrator."
            : httpStatus === 409
              ? "Conversația este închisă și nu mai primește răspunsuri."
              : httpStatus === 404
                ? "Mesajul nu mai este în această listă."
                : "Răspunsul nu s-a trimis. Textul a rămas scris."
        );
      } finally {
        setSendingId(null);
      }
    },
    [drafts, onChanged]
  );

  useEffect(() => {
    setExpandedId(null);
    setSaveError(null);
    setSendError(null);
    void load(kind, 0, false);
  }, [kind, load]);

  return (
    <div className="space-y-4">
      <SectionHeader as="h1" size="page" title="Mesaje" description="Ce ți-au scris utilizatorii. Răspunsul tău le apare în aplicație." />

      <SegmentedControl<InboxKind>
        mode="toggle"
        size="touch"
        aria-label="Ce mesaje arăt"
        options={TABS}
        value={kind}
        onChange={setKind}
        optionClassName="px-3 text-sm"
      />

      {state.phase === "loading" && (
        <div className="space-y-2" aria-busy="true">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      )}

      {state.phase === "error" && (
        <ErrorState title="Eroare" message={state.message} onRetry={() => void load(kind, 0, false)} retryLabel="Încearcă din nou" />
      )}

      {/* A failed save is its own message: the list is still valid, only the write failed. */}
      {saveError && <ErrorState title="Starea nu s-a salvat" message={saveError} />}
      {sendError && <ErrorState title="Răspunsul nu s-a trimis" message={sendError} />}

      {state.phase === "ready" && state.items.length === 0 && (
        <EmptyState title="Niciun mesaj" description={EMPTY_COPY[kind]} />
      )}

      {state.phase === "ready" && state.items.length > 0 && (
        <Card className="divide-y divide-[var(--fp-border)] overflow-hidden !p-0">
          {state.items.map((item) => {
            const expanded = expandedId === item.id;
            // Both bindings, so each branch is narrowed to the shape it actually renders —
            // a ternary on one of them would leave the other as the union.
            const ticket = isInboxTicket(item) ? item : null;
            const feedback = isInboxTicket(item) ? null : item;
            const context = ticket?.context
              ? Object.entries(ticket.context).filter(([key]) => key in CONTEXT_LABEL)
              : [];
            return (
              <div key={item.id}>
                <button
                  type="button"
                  onClick={() => setExpandedId(expanded ? null : item.id)}
                  aria-expanded={expanded}
                  className={`flex min-h-16 w-full flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 text-left transition-colors duration-fp ease-fp focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--fp-accent)] ${
                    expanded ? "" : "hover-fine:bg-[var(--fp-bg-muted)]"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="break-words text-base font-semibold text-[var(--fp-text)]">
                      {ticket ? ticket.subject : feedback?.message}
                    </p>
                    <p className="text-sm text-[var(--fp-text-muted)]">{formatWhen(item.created_at)}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.contact_requested && <Badge tone="warning">Vrea să fie contactat</Badge>}
                    {ticket &&
                      (needsAnswer(ticket) ? (
                        <Badge tone="warning">Fără răspuns</Badge>
                      ) : (
                        <Badge tone={statusTone(ticket.status)}>
                          {ticket.status === "open" ? "Ai răspuns" : (STATUS_LABEL[ticket.status] ?? ticket.status)}
                        </Badge>
                      ))}
                  </div>
                </button>

                {expanded && (
                  <div className="space-y-4 border-t border-[var(--fp-border)] px-4 py-4">
                    {ticket ? (
                      <>
                        <ul className="space-y-2">
                          {ticket.messages.map((message) => (
                            <li
                              key={message.id}
                              className={`rounded-[var(--fp-radius-sm)] p-3 ${
                                message.author_role === "admin" ? "ml-6 bg-[var(--fp-accent-muted)]" : "mr-6 bg-[var(--fp-bg-muted)]"
                              }`}
                            >
                              <p className="text-sm text-[var(--fp-text-muted)]">
                                {message.author_role === "admin" ? "Tu" : "Utilizatorul"}, {formatWhen(message.created_at)}
                                {message.is_internal_note ? " (notă internă)" : ""}
                              </p>
                              <p className="mt-1 whitespace-pre-wrap break-words text-base text-[var(--fp-text)]">
                                {message.body}
                              </p>
                            </li>
                          ))}
                        </ul>
                        {context.length > 0 && (
                          <dl className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                            {context.map(([key, value]) => (
                              <div key={key} className="flex gap-1.5">
                                <dt className="text-[var(--fp-text-muted)]">{CONTEXT_LABEL[key]}:</dt>
                                {/* Text. Never markup — this is whatever the client attached. */}
                                <dd className="break-all">{key === "kickoffAt" ? formatWhen(String(value)) : String(value)}</dd>
                              </div>
                            ))}
                          </dl>
                        )}
                        {/* Closed is final for both sides: handleSupportReply refuses a
                            user's reply on a closed ticket, and the server refuses ours the
                            same way. So there is no composer here at all — a disabled Send
                            would advertise a reply that cannot happen. Reopening is an
                            explicit status change below. */}
                        {ticket.status === "closed" ? (
                          <p className="text-base text-[var(--fp-text-muted)]">
                            Conversația este închisă. Ca să răspunzi, schimbă-i starea.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            <Textarea
                              label="Răspunsul tău"
                              rows={3}
                              maxLength={MAX_REPLY_LENGTH}
                              value={drafts[ticket.id] || ""}
                              disabled={sendingId === ticket.id}
                              onChange={(event) =>
                                setDrafts((prev) => ({ ...prev, [ticket.id]: event.target.value }))
                              }
                            />
                            <Button
                              disabled={sendingId === ticket.id || !(drafts[ticket.id] || "").trim()}
                              onClick={() => void sendReply(ticket)}
                            >
                              {sendingId === ticket.id ? "Se trimite…" : "Trimite răspunsul"}
                            </Button>
                          </div>
                        )}
                        <div className="flex flex-wrap items-end gap-3">
                          <Select
                            label="Starea mesajului"
                            className="w-full max-w-xs"
                            value={ticket.status}
                            disabled={savingId === ticket.id}
                            options={TICKET_STATUSES.map((value) => ({ value, label: STATUS_LABEL[value] }))}
                            onChange={(event) => void changeStatus(ticket, event.target.value as TicketStatus)}
                          />
                          {savingId === ticket.id && (
                            <p className="pb-3 text-sm text-[var(--fp-text-muted)]" role="status">
                              Se salvează…
                            </p>
                          )}
                        </div>
                      </>
                    ) : (
                      feedback && (
                        <>
                          <p className="whitespace-pre-wrap break-words text-base text-[var(--fp-text)]">{feedback.message}</p>
                          {/* Both are nullable in the schema; a dash would imply a score of none. */}
                          {feedback.rating !== null && <p className="text-sm">Nota dată: {feedback.rating} din 5</p>}
                          {feedback.would_recommend !== null && (
                            <p className="text-sm">Ar recomanda aplicația: {feedback.would_recommend} din 10</p>
                          )}
                        </>
                      )
                    )}
                    {onOpenUser && (
                      <Button variant="secondary" onClick={() => onOpenUser(item.user_id)}>
                        Vezi contul celui care a scris
                      </Button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </Card>
      )}

      {state.phase === "ready" && state.hasMore && (
        <Button
          variant="secondary"
          disabled={loadingMore}
          onClick={() => void load(kind, offset + INBOX_PAGE_SIZE, true)}
        >
          {loadingMore ? "Se încarcă…" : "Arată mai multe"}
        </Button>
      )}
    </div>
  );
}
