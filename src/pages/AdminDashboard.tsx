import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import AdminLayout from "../components/admin/app/AdminLayout";
import AdminHome from "../components/admin/app/AdminHome";
import AdminTechnical from "../components/admin/app/AdminTechnical";
import type { AccountChange } from "../components/admin/app/AdminUserDialog";
import AdminUsers, { toUserFilter } from "../components/admin/app/AdminUsers";
import { adminPath, rememberAdminInApp, slugToAdminTab } from "../components/admin/app/adminNav";
import { useAdminOverview } from "../components/admin/app/useAdminOverview";
import AdminInboxPanel from "../components/admin/AdminInboxPanel";
import AdminGlobalBetsPanel from "../components/panels/AdminGlobalBetsPanel";
import { Button } from "../design-system";
import { useAuth } from "../hooks/useAuth";
import { useCallsCounter } from "../hooks/useCallsCounter";
import { INBOX_KINDS, type InboxKind } from "../services/adminInboxService";

const ignore = () => undefined;

/**
 * The admin panel. It composes; each screen owns its own reading rules, and
 * every number comes from the endpoint that already produced it.
 */
export default function AdminDashboard() {
  const auth = useAuth();
  const { user, session, managedProfiles, refreshManagedProfiles } = auth;
  const { section, panel } = useParams<{ section?: string; panel?: string }>();
  const [search, setSearch] = useSearchParams();
  const navigate = useNavigate();
  const tab = slugToAdminTab(section);
  const now = Date.now();

  const overview = useAdminOverview();
  const calls = useCallsCounter({ day: null, isAdmin: true, setStatus: ignore });
  const [profiles, setProfiles] = useState<"loading" | "ready" | "failed">("loading");

  const loadProfiles = useCallback(async () => {
    try {
      await refreshManagedProfiles();
      setProfiles("ready");
    } catch {
      setProfiles("failed");
    }
  }, [refreshManagedProfiles]);

  useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  const go = useCallback(
    (path: string) => {
      navigate(path);
      window.scrollTo({ top: 0 });
    },
    [navigate]
  );

  const setParam = (key: string, value: string | null) =>
    setSearch(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true }
    );

  const changeAccount = async (userId: string, change: AccountChange) => {
    if (change.plan) await auth.updateProfileMonetization(userId, change.plan);
    if (change.isBlocked !== undefined) await auth.toggleProfileBlock(userId, change.isBlocked);
    if (change.role) await auth.updateProfileRole(userId, change.role);
  };

  const openApp = () => {
    rememberAdminInApp(true);
    navigate("/workspace");
  };

  const messages = overview.messages;
  const askedKind = INBOX_KINDS.find((kind) => kind === search.get("tip")) as InboxKind | undefined;

  return (
    <AdminLayout
      tab={tab}
      onTab={(next) => go(adminPath(next))}
      onOpenApp={openApp}
      waitingMessages={messages && messages !== "none" ? messages.count : 0}
    >
      {tab === "home" && (
        <>
          <AdminHome
            overview={overview}
            profiles={managedProfiles}
            profilesFailed={profiles === "failed"}
            usageSnapshot={calls.usageSnapshot}
            now={now}
            onGo={go}
          />
          <p className="mt-6 flex flex-wrap items-center justify-center gap-x-3 text-sm text-[var(--fp-text-muted)]">
            {user?.email}
            <Button variant="secondary" onClick={() => void auth.logout()}>
              Ieși din cont
            </Button>
          </p>
        </>
      )}
      {tab === "users" && (
        <AdminUsers
          profiles={managedProfiles}
          loading={profiles === "loading" && !managedProfiles.length}
          failed={profiles === "failed"}
          onReload={() => void loadProfiles()}
          filter={toUserFilter(search.get("arata"))}
          onFilter={(filter) => setParam("arata", filter === "all" ? null : filter)}
          openId={search.get("cont")}
          onOpen={(id) => setParam("cont", id)}
          selfId={user?.id ?? null}
          now={now}
          onChange={changeAccount}
        />
      )}
      {tab === "messages" && (
        <AdminInboxPanel
          initialKind={askedKind}
          onOpenUser={(id) => go(adminPath("users", { cont: id }))}
          onChanged={() => void overview.refresh()}
        />
      )}
      {tab === "tickets" && <AdminGlobalBetsPanel onChanged={() => void overview.refresh()} />}
      {tab === "technical" && (
        <AdminTechnical
          panelId={panel}
          onGo={go}
          accessToken={session?.access_token ?? null}
          usageSnapshot={calls.usageSnapshot}
          onLoadUsage={() => void calls.loadUsageSnapshot()}
        />
      )}
    </AdminLayout>
  );
}
