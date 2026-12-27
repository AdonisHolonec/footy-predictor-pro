import { useMemo, useState } from "react";
import { Badge, Banner, Button, EmptyState, ErrorState, Input, SectionHeader, SegmentedControl, Skeleton } from "../../../design-system";
import type { ManagedProfile } from "../../../hooks/useAuth";
import { isTestAccount } from "../../../../server-utils/testAccounts.js";
import AdminUserDialog, { type AccountChange } from "./AdminUserDialog";
import { PLAN_LABEL, matchesFilter, planSentence, planState, sortByUrgency, type PlanKind, type UserFilter } from "./adminView";

const FILTERS: { value: UserFilter; label: string }[] = [
  { value: "all", label: "Toți" },
  { value: "soon", label: "Expiră curând" },
  { value: "expired", label: "Expirați" },
  { value: "paid", label: "Cu abonament" },
  { value: "free", label: "Free" }
];

const TONE: Record<PlanKind, "neutral" | "success" | "warning" | "danger"> = {
  free: "neutral",
  active: "success",
  unlimited: "success",
  soon: "warning",
  expired: "danger"
};

export function toUserFilter(value: string | null): UserFilter {
  return FILTERS.find((f) => f.value === value)?.value ?? "all";
}

type Props = {
  profiles: readonly ManagedProfile[];
  loading: boolean;
  failed: boolean;
  onReload: () => void;
  filter: UserFilter;
  onFilter: (filter: UserFilter) => void;
  /** The open account, from the URL, so a message can link straight to its sender. */
  openId: string | null;
  onOpen: (userId: string | null) => void;
  selfId: string | null;
  now: number;
  onChange: (userId: string, change: AccountChange) => Promise<void>;
};

export default function AdminUsers({
  profiles,
  loading,
  failed,
  onReload,
  filter,
  onFilter,
  openId,
  onOpen,
  selfId,
  now,
  onChange
}: Props) {
  const [query, setQuery] = useState("");
  const [saved, setSaved] = useState<string | null>(null);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return sortByUrgency(profiles, now).filter(
      (p) =>
        matchesFilter(planState(p, now), filter) &&
        // The automatic checks' accounts show up only when looked for.
        (needle || !isTestAccount(p.email)) &&
        (!needle || (p.email ?? "").toLowerCase().includes(needle) || p.userId.startsWith(needle))
    );
  }, [profiles, filter, query, now]);

  const options = FILTERS.map((f) => ({
    value: f.value,
    label: `${f.label} (${profiles.filter((p) => !isTestAccount(p.email) && matchesFilter(planState(p, now), f.value)).length})`
  }));
  const open = openId ? (profiles.find((p) => p.userId === openId) ?? null) : null;

  return (
    <div className="space-y-4">
      <SectionHeader as="h1" size="page" title="Utilizatori" description="Apasă pe un cont ca să îi prelungești sau să îi schimbi abonamentul." />

      {saved && (
        <Banner tone="success" live="status">
          <span className="break-words text-base">Salvat. {saved}</span>
        </Banner>
      )}

      <Input
        type="search"
        label="Caută după email"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        autoComplete="off"
      />
      <SegmentedControl
        mode="toggle"
        size="touch"
        aria-label="Arată"
        options={options}
        value={filter}
        onChange={onFilter}
        optionClassName="px-3 text-sm"
      />

      {failed ? (
        <ErrorState title="Lista nu s-a încărcat" message="Nu am putut citi conturile." onRetry={onReload} retryLabel="Încearcă din nou" />
      ) : loading ? (
        <div className="space-y-2" aria-busy="true">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title="Niciun cont aici"
          description={query ? "Niciun email nu conține ce ai scris." : "Nimeni nu este în această situație acum."}
          actionLabel="Arată toate conturile"
          onAction={() => {
            setQuery("");
            onFilter("all");
          }}
        />
      ) : (
        <ul className="overflow-hidden rounded-[var(--fp-radius)] border border-[var(--fp-border)] bg-[var(--fp-bg-card)] shadow-fp-sm" aria-label="Conturi">
          {rows.map((profile) => {
            const state = planState(profile, now);
            return (
              <li key={profile.userId} className="border-b border-[var(--fp-border)] last:border-b-0">
                <button
                  type="button"
                  onClick={() => {
                    setSaved(null);
                    onOpen(profile.userId);
                  }}
                  className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-fp ease-fp hover-fine:bg-[var(--fp-bg-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--fp-accent)]"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-semibold">{profile.email ?? "Cont fără email"}</span>
                    <span className="block text-sm text-[var(--fp-text-muted)]">
                      {planSentence(state, now)}
                      {profile.role === "admin" ? " · administrator" : ""}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                    {isTestAccount(profile.email) && <Badge>Cont de test</Badge>}
                    {profile.isBlocked && <Badge tone="danger">Blocat</Badge>}
                    <Badge tone={TONE[state.kind]}>{state.kind === "expired" ? "Expirat" : PLAN_LABEL[state.tier]}</Badge>
                  </span>
                  <svg aria-hidden className="h-4 w-4 shrink-0 text-[var(--fp-text-muted)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                    <path d="m9 6 6 6-6 6" />
                  </svg>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {!loading && openId && !open && profiles.length > 0 && (
        <Banner tone="warning" action={<Button variant="ghost" onClick={() => onOpen(null)}>Închide</Button>}>
          Contul căutat nu mai există în listă.
        </Banner>
      )}
      {open && (
        <AdminUserDialog
          key={open.userId}
          profile={open}
          isSelf={open.userId === selfId}
          now={now}
          onClose={() => onOpen(null)}
          onSave={async (change, done) => {
            await onChange(open.userId, change);
            setSaved(done);
            onOpen(null);
          }}
        />
      )}
    </div>
  );
}
