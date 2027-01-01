import { lazy, Suspense, useEffect, useRef } from "react";
import { BrowserRouter, Navigate, Route, Routes, useParams } from "react-router-dom";
import { ADMIN_ROOT, isAdminInApp, rememberRole, wasAdmin } from "./components/admin/app/adminNav";
import ThemeBoot from "./design-system/ThemeBoot";
import { AuthProvider, useAuth } from "./hooks/useAuth";
import { usePageSeen } from "./hooks/usePageSeen";

// Route-level code splitting: every page is its own chunk, so a visitor on the
// marketing landing no longer downloads the authenticated workspace (the main
// bundle carried MatchModal, both dashboards and all panels before this).
const LandingAccess = lazy(() => import("./pages/LandingAccess"));
const TrackRecordPage = lazy(() => import("./pages/TrackRecordPage"));
const Login = lazy(() => import("./pages/Login"));
const Privacy = lazy(() => import("./pages/Privacy"));
const UserDashboard = lazy(() => import("./pages/UserDashboard"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));

/** Same visual language as the session-loading state below — reads native. */
function RouteFallback() {
  return (
    <div className="lab-page grid min-h-screen place-items-center">
      <div className="lab-bg" aria-hidden />
      <div className="relative z-10 tabular-nums text-sm font-semibold text-[var(--fp-accent)]">
        Se încarcă…
      </div>
    </div>
  );
}

/**
 * Which dashboard a user gets is decided by the DB profile role, and only by a
 * role that actually came from a loaded profile.
 *
 * useAuth deliberately publishes the user BEFORE enriching it with the profile
 * (login must not hang on a slow profile read), and every later
 * `getSession()` — saving favourite leagues, a predict — republishes that same
 * placeholder: `role: "user"`, `authStatus: "profile-pending"`. For a non-admin
 * the placeholder equals the real role and nothing moves. For an admin it read
 * as a demotion: AdminDashboard unmounted, UserDashboard mounted, the profile
 * arrived, AdminDashboard mounted again — and its mount-time favourite-leagues
 * save called getSession() once more. That was the Admin ↔ Today flicker.
 *
 * The placeholder role is therefore not authoritative. While the profile is
 * pending (or its read failed) the tree the user last had from a RESOLVED
 * profile is kept; a resolved profile — including a genuine admin → user or
 * user → admin change — switches exactly once. Nothing is persisted and no
 * second source of truth exists: with no prior resolved role (first load) the
 * published role is used as before, so nobody is ever guessed into Admin.
 */
function useResolvedRole(user: { id: string; role: string } | null, authStatus: string): string | null {
  const lastResolved = useRef<{ id: string; role: string } | null>(null);
  const isResolved = authStatus === "authenticated";
  useEffect(() => {
    if (!user) {
      lastResolved.current = null;
      return;
    }
    if (!isResolved) return;
    lastResolved.current = { id: user.id, role: user.role };
    rememberRole(user.id, user.role);
  }, [user, isResolved]);
  if (!user) return null;
  if (isResolved) return user.role;
  const remembered = lastResolved.current;
  return remembered && remembered.id === user.id ? remembered.role : user.role;
}

/**
 * One gate for both signed-in areas.
 *
 * `app` is the product at /workspace, `admin` the panel at /admin. An admin who
 * opens plain /workspace is taken to the panel, unless they chose "Vezi
 * aplicația" in this browser session; a link to a specific page inside the app
 * always opens that page. Nobody else can stay on /admin, and the data behind it
 * is authorised on the server regardless of what renders here.
 */
export function AuthGate({ area = "app" }: { area?: "app" | "admin" }) {
  const { user, loading, session, authStatus } = useAuth();
  const { view } = useParams<{ view?: string }>();
  const role = useResolvedRole(user, authStatus);
  const seen = usePageSeen();

  /*
    `!user` used to mean five different things at once, and this gate read all of
    them as "signed out". A 503 on getUser() therefore bounced a user holding a
    valid, unexpired session to /login, which then bounced back the moment the
    profile arrived — the /workspace -> /login -> /workspace loop.

    A session is the authority on whether someone is signed in. A missing profile
    is a degraded session, not an anonymous one.
  */
  if (loading || authStatus === "unresolved") {
    return (
      <div className="lab-page grid min-h-screen place-items-center">
        <div className="lab-bg" aria-hidden />
        <div className="relative z-10 tabular-nums text-sm font-semibold text-[var(--fp-accent)]">
          Se încarcă sesiunea…
        </div>
      </div>
    );
  }

  // Only a confirmed-absent session sends anyone to /login.
  if (!session && !user) return <Navigate to="/login" replace />;
  // Session present but the profile has not resolved yet: hold, never redirect.
  if (!user) return <RouteFallback />;
  if (user.isBlocked) {
    return (
      <div className="lab-page grid min-h-screen place-items-center p-6">
        <div className="lab-bg" aria-hidden />
        <div className="relative z-10 max-w-md rounded-[var(--fp-radius)] border border-fp-danger/35 bg-fp-danger/10 p-6 text-center text-[var(--fp-text)]">
          <h1 className="font-display text-xl font-semibold text-[var(--fp-danger)]">Account blocat</h1>
          <p className="mt-2 text-sm text-[var(--fp-text-muted)]">
            Contul tau este momentan blocat. Contacteaza un administrator pentru reactivare.
          </p>
        </div>
      </div>
    );
  }
  if (area === "admin") {
    if (role === "admin") return seen ? <AdminDashboard /> : <RouteFallback />;
    // The first profile read has not answered yet: wait, a reload of /admin must not leave it.
    if (authStatus === "profile-pending") return <RouteFallback />;
    return <Navigate to="/workspace" replace />;
  }
  if (!view && !isAdminInApp()) {
    if (role === "admin") return <Navigate to={ADMIN_ROOT} replace />;
    // Opening the app for the moment it takes to read the role loads a month of matches for nothing.
    if (authStatus === "profile-pending" && wasAdmin(user.id)) return <RouteFallback />;
  }
  return <UserDashboard />;
}

export default function RootRouter() {
  return (
    <BrowserRouter>
      {/* One auth lifecycle for the whole app. This is the narrowest boundary
          that still covers every consumer: ThemeBoot sits outside the routes,
          and AuthGate below decides which dashboard renders — so anything
          higher (main.tsx) would be wider for no gain, and anything lower
          would leave ThemeBoot with a second instance, which is the
          duplication this exists to remove. */}
      <AuthProvider>
        {/* Theme is an application responsibility: applied for every route,
            before any page decides anything — never owned by a dashboard. */}
        <ThemeBoot />
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<LandingAccess />} />
            <Route path="/track-record" element={<TrackRecordPage />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/login" element={<Login />} />
            {/* One route per destination: /workspace, /workspace/matches, /results, /performance, /account, /tickets … UserDashboard reads the slug. */}
            <Route path="/workspace" element={<AuthGate />} />
            <Route path="/workspace/:view" element={<AuthGate />} />
            <Route path={ADMIN_ROOT} element={<AuthGate area="admin" />} />
            <Route path={`${ADMIN_ROOT}/:section`} element={<AuthGate area="admin" />} />
            <Route path={`${ADMIN_ROOT}/:section/:panel`} element={<AuthGate area="admin" />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}
