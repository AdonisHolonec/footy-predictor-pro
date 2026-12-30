import type { ReactNode } from "react";
import Button from "../../../design-system/Button";
import { UpdateCard } from "../../news/AppNews";
import { ADMIN_TABS, type AdminTab } from "./adminNav";

const ICON_PATHS: Record<AdminTab, ReactNode> = {
  home: <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5Z" />,
  users: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c1-3.5 3.5-5 6.5-5s5.5 1.5 6.5 5M16 4.8a3.5 3.5 0 0 1 0 6.4M18 15.3c1.8.8 3 2.3 3.5 4.7" />
    </>
  ),
  messages: <path d="M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-8l-5 4v-4H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" />,
  tickets: (
    <>
      <path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V8Z" />
      <path d="M10 6v12" strokeDasharray="2 2" />
    </>
  ),
  technical: <path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5" />
};

function TabIcon({ id }: { id: AdminTab }) {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      {ICON_PATHS[id]}
    </svg>
  );
}

type Props = {
  tab: AdminTab;
  onTab: (tab: AdminTab) => void;
  onOpenApp: () => void;
  /** Unanswered messages: the one number worth carrying on the bar. */
  waitingMessages: number;
  children: ReactNode;
};

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--fp-accent)]";

/** The admin chrome: the consumer app's bar and bottom tabs, with the admin's five places in them. */
export default function AdminLayout({ tab, onTab, onOpenApp, waitingMessages, children }: Props) {
  const count = (id: AdminTab) =>
    id === "messages" && waitingMessages > 0 ? (
      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--fp-live)] px-1 text-xs font-bold leading-none text-[var(--fp-on-live)]">
        <span className="sr-only">, fără răspuns: </span>
        {waitingMessages}
      </span>
    ) : null;

  return (
    <div className="min-h-screen bg-[var(--fp-bg)] text-[var(--fp-text)]">
      <header className="sticky top-0 z-40 border-b border-[var(--fp-border)] bg-fp-bg-card/95 shadow-fp-sm backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[var(--fp-container)] items-center gap-3 px-4 sm:px-6 lg:px-8">
          <p className="font-display text-base font-bold tracking-tight">
            Footy<span className="text-[var(--fp-accent)]">Predictor</span>
            <span className="ml-2 rounded-full bg-[var(--fp-accent-muted)] px-2 py-0.5 text-sm text-[var(--fp-accent)]">Admin</span>
          </p>
          <nav className="ml-4 hidden items-center gap-1 lg:flex" aria-label="Panou admin">
            {ADMIN_TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onTab(item.id)}
                aria-current={tab === item.id ? "page" : undefined}
                className={`flex min-h-[var(--fp-touch)] items-center gap-2 rounded-[var(--fp-radius-sm)] px-3 text-sm font-semibold transition-colors duration-fp ease-fp hover-fine:bg-[var(--fp-accent-muted)] hover-fine:text-[var(--fp-accent)] ${FOCUS} ${
                  tab === item.id ? "bg-[var(--fp-accent-muted)] text-[var(--fp-accent)]" : "text-[var(--fp-text-muted)]"
                }`}
              >
                <TabIcon id={item.id} />
                {item.label}
                {count(item.id)}
              </button>
            ))}
          </nav>
          <Button variant="secondary" className="ml-auto" onClick={onOpenApp}>
            Vezi aplicația
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-[var(--fp-container)] px-4 py-5 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:pb-10">
        <UpdateCard />
        {children}
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-[var(--fp-border)] bg-fp-bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
        aria-label="Panou admin"
      >
        {ADMIN_TABS.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTab(item.id)}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-[60px] flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-xs font-semibold transition-colors duration-fp ease-fp ${FOCUS} ${
                active ? "text-[var(--fp-accent)]" : "text-[var(--fp-text-muted)]"
              }`}
            >
              <span className={`relative rounded-[var(--fp-radius-sm)] px-3.5 py-1 ${active ? "bg-[var(--fp-accent-muted)]" : ""}`}>
                <TabIcon id={item.id} />
                <span className="absolute -right-1.5 -top-1.5">{count(item.id)}</span>
              </span>
              {item.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
