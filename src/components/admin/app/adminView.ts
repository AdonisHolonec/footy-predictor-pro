import type { ManagedProfile } from "../../../hooks/useAuth";
import type { UserTier } from "../../../types";

/** Pure reading rules for the admin screens: no fetching, no clock of their own. */

const DAY_MS = 86_400_000;
/** A plan ending within this many days is worth a message to its owner. */
export const SOON_DAYS = 7;
/** An older expiry is history, not a task: the person has moved on. */
export const RECENT_EXPIRY_DAYS = 30;

export const PLAN_LABEL: Record<UserTier, string> = { free: "Free", premium: "Premium", ultra: "Ultra" };

export type PlanKind = "free" | "active" | "soon" | "unlimited" | "expired";
export type PlanState = { kind: PlanKind; tier: UserTier; expiresAt: number | null; daysLeft: number | null };

export function planState(profile: Pick<ManagedProfile, "tier" | "subscriptionExpiresAt">, now: number): PlanState {
  const tier = profile.tier ?? "free";
  if (tier === "free") return { kind: "free", tier, expiresAt: null, daysLeft: null };
  const parsed = profile.subscriptionExpiresAt ? Date.parse(profile.subscriptionExpiresAt) : NaN;
  if (!Number.isFinite(parsed)) return { kind: "unlimited", tier, expiresAt: null, daysLeft: null };
  const daysLeft = Math.ceil((parsed - now) / DAY_MS);
  const kind = parsed <= now ? "expired" : daysLeft <= SOON_DAYS ? "soon" : "active";
  return { kind, tier, expiresAt: parsed, daysLeft };
}

/** Romanian count: "un mesaj", "2 mesaje", "20 de mesaje". */
export function counted(n: number, one: string, many: string): string {
  if (n === 1) return one;
  const tail = n % 100;
  return `${n} ${n >= 20 && (tail === 0 || tail >= 20) ? "de " : ""}${many}`;
}

export const days = (n: number) => counted(n, "o zi", "zile");

/** "3 ianuarie", with the year only when it is not this one. */
export function dayLabel(ms: number, now: number): string {
  const sameYear = new Date(ms).getFullYear() === new Date(now).getFullYear();
  return new Date(ms).toLocaleDateString("ro-RO", {
    day: "numeric",
    month: "long",
    ...(sameYear ? {} : { year: "numeric" })
  });
}

export function planSentence(state: PlanState, now: number): string {
  switch (state.kind) {
    case "free":
      return "Plan gratuit";
    case "unlimited":
      return "Fără dată de expirare";
    case "expired":
      return `A expirat pe ${dayLabel(state.expiresAt!, now)}`;
    default:
      return `Până pe ${dayLabel(state.expiresAt!, now)}, mai are ${days(state.daysLeft!)}`;
  }
}

/** Days are added to what is left, never taken from it: renewing early costs the user nothing. */
export function extendedExpiry(state: PlanState, addDays: number, now: number): string {
  const from = state.expiresAt && state.expiresAt > now ? state.expiresAt : now;
  return new Date(from + addDays * DAY_MS).toISOString();
}

/** The end of the chosen day on the admin's own clock, or null when the date is missing or past. */
export function endOfDayIso(date: string, now: number): string | null {
  const at = date ? new Date(`${date}T23:59:00`).getTime() : NaN;
  return Number.isFinite(at) && at > now ? new Date(at).toISOString() : null;
}

export type UserFilter = "all" | "soon" | "expired" | "paid" | "free";

export function matchesFilter(state: PlanState, filter: UserFilter): boolean {
  if (filter === "all") return true;
  if (filter === "paid") return state.kind === "active" || state.kind === "soon" || state.kind === "unlimited";
  return state.kind === filter;
}

/** Whoever needs a decision first: ending soon, then just expired, then everybody else. */
const URGENCY: Record<PlanKind, number> = { soon: 0, expired: 1, active: 2, unlimited: 3, free: 4 };

export function sortByUrgency(profiles: readonly ManagedProfile[], now: number): ManagedProfile[] {
  return profiles
    .map((profile) => ({ profile, state: planState(profile, now) }))
    .sort((a, b) => {
      const urgency = URGENCY[a.state.kind] - URGENCY[b.state.kind];
      if (urgency) return urgency;
      const at = a.state.expiresAt ?? 0;
      const bt = b.state.expiresAt ?? 0;
      if (at !== bt) return a.state.kind === "expired" ? bt - at : at - bt;
      return (a.profile.email ?? "").localeCompare(b.profile.email ?? "");
    })
    .map(({ profile }) => profile);
}

export function isRecentlyExpired(state: PlanState, now: number): boolean {
  return state.kind === "expired" && now - state.expiresAt! <= RECENT_EXPIRY_DAYS * DAY_MS;
}

/**
 * The server's alert rules (server-utils/observability/alertRules.js) in plain
 * words. The rule still decides whether to fire; this only says what it means.
 * An id with no sentence here falls back to the server's own message.
 */
const ALERT_COPY: Record<string, string> = {
  prediction_failures: "Unele pronosticuri nu s-au putut calcula azi",
  predict_error_rate: "Prea multe calcule de pronosticuri dau eroare",
  predict_latency: "Calculul pronosticurilor merge greu",
  api_failures: "Sursa de date despre meciuri a dat erori azi",
  api_latency: "Sursa de date despre meciuri răspunde greu",
  api_quota: "Consumul zilnic de date se apropie de limită",
  cache_failures: "Memoria rapidă a aplicației a dat erori azi",
  cache_hit_ratio: "Se consumă mai multe date decât de obicei",
  settlement_pending: "Meciuri terminate așteaptă încă rezultatul",
  settlement_stale: "Rezultatele nu s-au mai actualizat de o zi",
  benchmark_backlog: "Comparația cu alte surse a rămas în urmă",
  persist_failures: "Unele pronosticuri nu s-au salvat azi",
  ops_snapshot_stale: "Raportul zilnic de stare este vechi",
  cron_failing: "O sarcină automată a dat eroare",
  cron_stale: "O sarcină automată nu a mai rulat de o zi",
  kv_down: "Memoria rapidă a aplicației nu răspunde",
  supabase_down: "Baza de date nu răspunde"
};

export function alertSentence(alert: { id: string; message: string }): string {
  return ALERT_COPY[alert.id] ?? alert.message;
}
