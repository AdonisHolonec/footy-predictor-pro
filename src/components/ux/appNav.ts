/*
 * The consumer destination model (UX-B).
 *
 * Four primary tabs, one user-facing name each, the same set on mobile and
 * desktop:
 *
 *   Today · Matches · Tickets · History
 *
 * Account, Notifications and Settings are NOT tabs (4-tab IA, PR C): they sit
 * behind the avatar button in the header, which opens the account sheet. They
 * keep their own slugs (`/workspace/account`, `/notifications`, `/settings`),
 * so deep links and bookmarks still land on the right page.
 *
 * History (4-tab IA, PR A) is ONE tab over TWO views: Results (`history`) and
 * Performance (`statistics`), switched by a segment inside the page. Both keep
 * their own slug (`/workspace/results`, `/workspace/performance`), so every
 * existing deep link and bookmark lands on the right segment.
 *
 * Internal view ids keep their historical names (home / history / statistics /
 * profile) so nothing in state, prefs or tests has to be renamed for a label;
 * the URL slug and the i18n label are where the product vocabulary lives.
 *
 * What is deliberately NOT a destination:
 *  - "live": a filter on Matches (the Live segment), never a route. It used to
 *    be a tab that rendered the same list with a different heading and reset
 *    the user's filter on the way in and out.
 *  - "predictions": retired in UX-07n; its ranked list is the Matches "picks"
 *    filter.
 *
 * Tickets became a primary tab in 4-tab IA PR B (it used to be a desktop-only
 * secondary icon, unreachable from the bottom bar).
 */
export type AppNavView =
  | "home"
  | "matches"
  | "history"
  | "statistics"
  | "profile"
  | "tickets"
  | "notifications"
  | "settings";

/** Segment state of the Matches list. Local to the session, never a route. */
export type MatchesSubFilter = "all" | "live" | "favorites" | "picks";

export type NavItem = { id: AppNavView; labelKey: string; slug: string };

/** Every view, with its label key and URL slug (`/workspace/<slug>`). */
export const APP_NAV_ITEMS: NavItem[] = [
  { id: "home", labelKey: "nav.today", slug: "today" },
  { id: "matches", labelKey: "nav.matches", slug: "matches" },
  { id: "history", labelKey: "nav.results", slug: "results" },
  { id: "statistics", labelKey: "nav.performance", slug: "performance" },
  { id: "profile", labelKey: "nav.account", slug: "account" },
  { id: "tickets", labelKey: "nav.tickets", slug: "tickets" },
  { id: "notifications", labelKey: "nav.notifications", slug: "notifications" },
  { id: "settings", labelKey: "nav.settings", slug: "settings" }
];

const PRIMARY_IDS: AppNavView[] = ["home", "matches", "tickets", "history"];

/** The account sheet behind the header avatar, in this order. */
const ACCOUNT_IDS: AppNavView[] = ["profile", "notifications", "settings"];

/**
 * Tab label overrides: a tab that groups several views is named for the group,
 * while each view keeps its own label (command palette, page segments).
 */
const TAB_LABEL_KEYS: Partial<Record<AppNavView, string>> = { history: "nav.history" };

/** Views that live under another view's tab. Everything else is its own tab. */
const TAB_OF: Partial<Record<AppNavView, AppNavView>> = { statistics: "history" };

/** The bottom bar AND the desktop rail: exactly the primary tabs, in this order. */
export const PRIMARY_NAV_ITEMS: NavItem[] = PRIMARY_IDS.map((id) => {
  const item = APP_NAV_ITEMS.find((i) => i.id === id)!;
  return { ...item, labelKey: TAB_LABEL_KEYS[id] ?? item.labelKey };
});

/** The rows of the account sheet (the avatar menu), in order. */
export const ACCOUNT_NAV_ITEMS: NavItem[] = ACCOUNT_IDS.map((id) => APP_NAV_ITEMS.find((i) => i.id === id)!);

/** True for the views reached through the avatar rather than a tab. */
export function isAccountView(view: AppNavView): boolean {
  return ACCOUNT_IDS.includes(view);
}

/** The tab a view is shown under — what the bars mark as current. */
export function navTabFor(view: AppNavView): AppNavView {
  return TAB_OF[view] ?? view;
}

/** Back-compat aliases for the UX-0 names; both resolve to the primary set. */
export const MOBILE_TAB_ITEMS = PRIMARY_NAV_ITEMS;
export const DESKTOP_NAV_ITEMS = PRIMARY_NAV_ITEMS;

export const DEFAULT_VIEW: AppNavView = "home";

export function viewToSlug(view: AppNavView): string {
  return APP_NAV_ITEMS.find((i) => i.id === view)?.slug ?? "today";
}

/** Unknown or missing slugs land on Today — a deep link never 404s inside the workspace. */
export function slugToView(slug: string | undefined | null): AppNavView {
  const hit = APP_NAV_ITEMS.find((i) => i.slug === String(slug ?? "").toLowerCase());
  return hit ? hit.id : DEFAULT_VIEW;
}

export function workspacePath(view: AppNavView): string {
  return view === DEFAULT_VIEW ? "/workspace" : `/workspace/${viewToSlug(view)}`;
}
