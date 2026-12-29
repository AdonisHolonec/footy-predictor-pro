import type { ReactNode } from "react";
import { Button, Card, SectionHeader, Skeleton } from "../../../design-system";
import type { ManagedProfile } from "../../../hooks/useAuth";
import { useSignupOffer } from "../../../hooks/useSignupOffer";
import { useAdminPresence } from "../../../hooks/useAdminPresence";
import { isTestAccount } from "../../../../server-utils/testAccounts.js";
import type { UsageSnapshot } from "../../../types/index";
import { bucharestDateKey } from "../../../utils/adminGlobalBetsView";
import { formatApiUsage, resolveApiUsage } from "../../../utils/apiUsage";
import PredictionsCard from "./PredictionsCard";
import { adminPath, technicalPath } from "./adminNav";
import { alertSentence, counted, dayLabel, isRecentlyExpired, matchesFilter, planState } from "./adminView";
import type { AdminOverview } from "./useAdminOverview";

export type AdminTask = { id: string; title: string; detail: string; action: string; to: string; urgent?: boolean };

const names = (profiles: ManagedProfile[]) => {
  const shown = profiles.slice(0, 2).map((p) => p.email ?? "cont fără email");
  const rest = profiles.length - shown.length;
  return rest > 0 ? `${shown.join(", ")} și încă ${rest}` : shown.join(", ");
};

/**
 * What needs a person today, most pressing first. Every entry names the thing,
 * says enough to decide, and carries the one button that deals with it.
 */
export function buildTasks(
  { messages, tickets, health }: Pick<AdminOverview, "messages" | "tickets" | "health">,
  profiles: readonly ManagedProfile[],
  now: number
): AdminTask[] {
  const tasks: AdminTask[] = [];

  for (const alert of health?.alerts ?? []) {
    if (alert.level !== "high" && alert.level !== "medium") continue;
    tasks.push({
      id: `alert-${alert.id}`,
      title: alertSentence(alert),
      detail: alert.level === "high" ? "Poate afecta aplicația acum" : "De urmărit",
      action: "Vezi starea",
      to: technicalPath("stare"),
      urgent: alert.level === "high"
    });
  }

  if (messages && messages !== "none") {
    tasks.push({
      id: "messages",
      title: counted(messages.count, "Un mesaj fără răspuns", "mesaje fără răspuns"),
      detail: `${messages.count === 1 ? "Primit" : "Cel mai vechi, primit"} pe ${dayLabel(Date.parse(messages.oldest), now)}`,
      action: "Răspunde",
      to: adminPath("messages", { tip: messages.kind })
    });
  }

  if (tickets) {
    const today = tickets.filter((t) => t.betDate === bucharestDateKey(now));
    const drafts = today.filter((t) => !t.publishedAt);
    if (!today.length) {
      tasks.push({
        id: "tickets",
        title: "Biletele de azi nu sunt făcute",
        detail: "Le creezi și le publici dintr-un singur loc",
        action: "Creează",
        to: adminPath("tickets")
      });
    } else if (drafts.length) {
      tasks.push({
        id: "tickets",
        title: counted(drafts.length, "Un bilet de azi așteaptă publicarea", "bilete de azi așteaptă publicarea"),
        detail: "Utilizatorii le văd abia după ce le publici",
        action: "Publică",
        to: adminPath("tickets")
      });
    }
    // Some sizes missing is not a task: on a thin day the larger ticket cannot be built at all.
  }

  const states = profiles.map((profile) => ({ profile, state: planState(profile, now) }));
  const soon = states.filter(({ state }) => state.kind === "soon").map(({ profile }) => profile);
  if (soon.length) {
    tasks.push({
      id: "soon",
      title: counted(soon.length, "Un abonament expiră în curând", "abonamente expiră în curând"),
      detail: names(soon),
      action: "Vezi",
      to: adminPath("users", { arata: "soon" })
    });
  }
  const expired = states.filter(({ state }) => isRecentlyExpired(state, now)).map(({ profile }) => profile);
  if (expired.length) {
    tasks.push({
      id: "expired",
      title: counted(expired.length, "Un abonament a expirat de curând", "abonamente au expirat de curând"),
      detail: names(expired),
      action: "Vezi",
      to: adminPath("users", { arata: "expired" })
    });
  }
  return tasks;
}

function Figure({ value, label, note }: { value: ReactNode; label: string; note?: string }) {
  return (
    <div>
      <dt className="text-sm text-[var(--fp-text-muted)]">{label}</dt>
      <dd className="font-display text-2xl font-bold tabular-nums">{value}</dd>
      {note && <dd className="text-sm text-[var(--fp-text-muted)]">{note}</dd>}
    </div>
  );
}

function UsageCard({ snapshot, onDetails }: { snapshot: UsageSnapshot | null; onDetails: () => void }) {
  const { usageCount, usageLimit, usagePct } = resolveApiUsage(snapshot);
  const known = usageLimit > 0;
  // A day with no record yet is left out instead of drawn as zero.
  const week = (snapshot?.history ?? []).filter((row) => row.date && row.updatedAt).slice(0, 7).reverse();
  const top = Math.max(1, ...week.map((row) => row.count));
  return (
    <Card padding="lg">
      <SectionHeader title="Consum API azi" />
      <p className="mt-2 font-display text-2xl font-bold tabular-nums">{formatApiUsage(usageCount, usageLimit)}</p>
      <p className="text-sm text-[var(--fp-text-muted)]">
        {known ? `${Math.round(usagePct)}% din cota zilei` : "Încă niciun consum înregistrat azi"}
      </p>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[var(--fp-bg-muted)]" aria-hidden>
        <div
          className={`h-full rounded-full ${usagePct > 80 ? "bg-[var(--fp-danger)]" : "bg-[var(--fp-accent)]"}`}
          style={{ width: `${known ? Math.max(2, usagePct) : 0}%` }}
        />
      </div>
      {week.length > 1 && (
        <ol className="mt-5 flex items-end gap-2" aria-label="Consumul din ultimele zile">
          {week.map((row) => (
            <li key={row.date} className="flex min-w-0 flex-1 flex-col items-center gap-1 text-sm">
              <span className="tabular-nums text-[var(--fp-text-muted)]">{row.count}</span>
              <span
                className="w-full max-w-10 rounded-t-md bg-[var(--fp-accent)] opacity-60"
                style={{ height: `${Math.max(4, Math.round((row.count / top) * 56))}px` }}
                aria-hidden
              />
              <span className="tabular-nums text-[var(--fp-text-muted)]">{Number(row.date!.slice(8))}</span>
            </li>
          ))}
        </ol>
      )}
      <Button variant="secondary" className="mt-4" onClick={onDetails}>
        Cum merge serviciul
      </Button>
    </Card>
  );
}

type Props = {
  overview: AdminOverview;
  profiles: readonly ManagedProfile[];
  profilesFailed: boolean;
  usageSnapshot: UsageSnapshot | null;
  now: number;
  onGo: (path: string) => void;
};

export default function AdminHome({ overview, profiles: allProfiles, profilesFailed, usageSnapshot, now, onGo }: Props) {
  const profiles = allProfiles.filter((p) => !isTestAccount(p.email));
  const { data: presence } = useAdminPresence(true);
  const offer = useSignupOffer();
  const tasks = buildTasks(overview, profiles, now);
  const unread = [
    overview.messages === null && "mesajele",
    overview.tickets === null && "biletele",
    overview.health === null && "starea serviciului",
    profilesFailed && "utilizatorii"
  ].filter(Boolean);
  const guests = presence ? presence.accessesToday - presence.accountsToday : 0;
  const paying = profiles.filter((p) => matchesFilter(planState(p, now), "paid")).length;

  const headline = overview.loading
    ? "Verific ce e nou"
    : tasks.length
      ? counted(tasks.length, "Un lucru de făcut", "lucruri de făcut")
      : unread.length
        ? "Nu am putut verifica tot"
        : "Totul merge bine";

  return (
    <div className="space-y-5">
      <Card padding="lg" className="bg-[image:var(--fp-gradient-primary)]">
        <SectionHeader as="h1" size="page" title={headline} />
        {!overview.loading && !tasks.length && !unread.length && (
          <p className="mt-1 text-base text-[var(--fp-text-muted)]">Nimic de rezolvat acum.</p>
        )}
        {overview.loading ? (
          <div className="mt-4 space-y-2" aria-busy="true">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : (
          tasks.length > 0 && (
            <ul className="mt-4 space-y-2" aria-label="De făcut">
              {tasks.map((task) => (
                <li
                  key={task.id}
                  data-testid={`task-${task.id}`}
                  className="flex items-center justify-between gap-3 rounded-[var(--fp-radius-sm)] border border-[var(--fp-border)] bg-[var(--fp-bg-card)] p-3 sm:px-4"
                >
                  <div className="min-w-0">
                    <p className={`text-base font-semibold ${task.urgent ? "text-[var(--fp-danger)]" : ""}`}>{task.title}</p>
                    <p className="break-words text-sm text-[var(--fp-text-muted)]">{task.detail}</p>
                  </div>
                  <Button className="shrink-0" onClick={() => onGo(task.to)} aria-label={`${task.action}: ${task.title}`}>
                    {task.action}
                  </Button>
                </li>
              ))}
            </ul>
          )
        )}
        {!overview.loading && unread.length > 0 && (
          <p role="status" className="mt-3 flex flex-wrap items-center gap-x-2 text-sm text-[var(--fp-text-muted)]">
            Nu am putut citi {unread.join(", ")}.
            <Button variant="ghost" onClick={() => void overview.refresh()}>
              Încearcă din nou
            </Button>
          </p>
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <PredictionsCard now={now} />
        <Card padding="lg">
          <SectionHeader title="Oameni" />
          <dl className="mt-3 grid grid-cols-2 gap-4">
            <Figure value={presence?.onlineCount ?? "—"} label="Online acum" />
            <Figure
              value={presence?.accountsToday ?? "—"}
              label="Conturi care au intrat azi"
              note={guests > 0 ? `și ${counted(guests, "un vizitator", "vizitatori")} fără cont` : undefined}
            />
            <Figure value={profiles.length || "—"} label="Conturi" />
            <Figure value={profiles.length ? paying : "—"} label="Abonamente active" />
            {offer && (
              <Figure
                value={`${offer.places - offer.left} din ${offer.places}`}
                label={`Conturi noi cu ${offer.days} zile Ultra`}
                note={offer.open ? undefined : "Oferta s-a încheiat"}
              />
            )}
          </dl>
          {presence?.users.length ? (
            <p className="mt-4 break-words text-sm text-[var(--fp-text-muted)]">
              Acum în aplicație: {presence.users.map((u) => u.name).join(", ")}
            </p>
          ) : null}
          <Button variant="secondary" className="mt-4" onClick={() => onGo(adminPath("users"))}>
            Toți utilizatorii
          </Button>
        </Card>
        <UsageCard snapshot={usageSnapshot} onDetails={() => onGo(technicalPath("stare"))} />
      </div>
    </div>
  );
}
