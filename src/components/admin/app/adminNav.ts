/**
 * The admin destination model: five places, named for the job done there.
 *
 * Everything an owner does in an ordinary week is in the first four. The
 * instruments (model metrics, benchmarks, diagnostics) are one tap further, in
 * Tehnic, each on its own page so none of them loads unless it is opened.
 *
 * The destination lives in the URL (`/admin/<slug>`), like the workspace's, so
 * Back, reload and bookmarks work.
 */
export type AdminTab = "home" | "users" | "messages" | "tickets" | "technical";

export const ADMIN_ROOT = "/admin";

export const ADMIN_TABS: { id: AdminTab; label: string; slug: string }[] = [
  { id: "home", label: "Acasă", slug: "" },
  { id: "users", label: "Utilizatori", slug: "utilizatori" },
  { id: "messages", label: "Mesaje", slug: "mesaje" },
  { id: "tickets", label: "Bilete", slug: "bilete" },
  { id: "technical", label: "Tehnic", slug: "tehnic" }
];

/** An unknown slug opens Acasă rather than an error page. */
export function slugToAdminTab(slug: string | undefined): AdminTab {
  return ADMIN_TABS.find((tab) => tab.slug === (slug ?? ""))?.id ?? "home";
}

export function adminPath(tab: AdminTab, query?: Record<string, string>): string {
  const slug = ADMIN_TABS.find((item) => item.id === tab)!.slug;
  const path = slug ? `${ADMIN_ROOT}/${slug}` : ADMIN_ROOT;
  return query ? `${path}?${new URLSearchParams(query)}` : path;
}

export function technicalPath(panel: string): string {
  return `${adminPath("technical")}/${panel}`;
}

/**
 * Where an admin lands on /workspace.
 *
 * An admin account opens on the panel, as it always has. The app itself is one
 * tap away, and the choice is remembered for the browser session so a reload
 * inside the app does not throw the admin back out of it.
 */
const IN_APP_KEY = "fp.admin.inApp";

export function rememberAdminInApp(inApp: boolean): void {
  try {
    if (inApp) sessionStorage.setItem(IN_APP_KEY, "1");
    else sessionStorage.removeItem(IN_APP_KEY);
  } catch {
    // Storage blocked: the choice lasts until the next reload.
  }
}

export function isAdminInApp(): boolean {
  try {
    return sessionStorage.getItem(IN_APP_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * The account last confirmed as an administrator in this browser.
 *
 * A hint for waiting, never a permission: it only lets /workspace hold for the role
 * instead of starting the whole app for an admin who is about to leave it.
 */
const KNOWN_ADMIN_KEY = "fp.admin.account";

export function rememberRole(userId: string, role: string): void {
  try {
    if (role === "admin") localStorage.setItem(KNOWN_ADMIN_KEY, userId);
    else if (localStorage.getItem(KNOWN_ADMIN_KEY) === userId) localStorage.removeItem(KNOWN_ADMIN_KEY);
  } catch {
    // Storage blocked: the app starts first, as it does for everyone.
  }
}

export function wasAdmin(userId: string): boolean {
  try {
    return localStorage.getItem(KNOWN_ADMIN_KEY) === userId;
  } catch {
    return false;
  }
}
