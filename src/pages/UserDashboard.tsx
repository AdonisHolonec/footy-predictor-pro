import { useNavigate } from "react-router-dom";
import { ADMIN_ROOT, rememberAdminInApp } from "../components/admin/app/adminNav";
import ConsumerShell from "../components/ux/ConsumerShell";
import ActivityIndicator from "../components/presence/ActivityIndicator";
import PlanHeaderStrip from "../components/ux/PlanHeaderStrip";
import AccountMenu from "../components/ux/AccountMenu";
import { countUnseenNotifications } from "../utils/deriveNotifications";
import { normalizeSelectedDates } from "../utils/appUtils";
import { useWorkspaceModel } from "./userDashboard/workspace/useWorkspaceModel";
import { WorkspaceContext } from "./userDashboard/workspace/WorkspaceContext";
import WorkspaceBanners from "./userDashboard/workspace/WorkspaceBanners";
import WorkspaceViews from "./userDashboard/workspace/WorkspaceViews";
import WorkspaceOverlays from "./userDashboard/workspace/WorkspaceOverlays";

export default function UserDashboard() {
  const workspace = useWorkspaceModel();
  const navigate = useNavigate();
  const {
    user,
    userTier,
    entitlement,
    trialGrants,
    date,
    setDate,
    setSelectedDates,
    fetchDays,
    referralBonus,
    navView,
    homeLiveCount,
    dayStripOpen,
    forecastableDates,
    requestDayUpgrade,
    predictQuota,
    predictAction,
    handleNav,
    logout,
    notificationItems,
    prefs
  } = workspace;

  return (
    <WorkspaceContext.Provider value={workspace}>
      <ConsumerShell
        activeNav={navView}
        onNavigate={handleNav}
        date={date}
        onDateChange={(next) => {
          setDate(next);
          setSelectedDates(normalizeSelectedDates([next]));
          void fetchDays([next]);
        }}
        forecastableDates={forecastableDates}
        onLockedDay={requestDayUpgrade}
        dayStripOpen={navView !== "home" || dayStripOpen}
        predictAction={predictAction}
        liveCount={homeLiveCount}
        accountSlot={
          <AccountMenu
            activeNav={navView}
            onNavigate={handleNav}
            onLogout={logout}
            email={user?.email}
            unseenNotifications={countUnseenNotifications(notificationItems, prefs.notificationsSeenIds)}
            tier={userTier}
            onOpenAdmin={
              user?.role === "admin"
                ? () => {
                    rememberAdminInApp(false);
                    navigate(ADMIN_ROOT);
                  }
                : undefined
            }
          />
        }
        /*
          Mobile only, and the SHELL decides that: it renders this slot in an
          `lg:hidden` row below the bar, so the breakpoint lives with the layout
          rather than being repeated here. The desktop copy is the toolbar one
          below, next to the league/day controls — two badges on one screen would
          just be the same number twice.
        */
        activitySlot={navView === "home" ? null : <ActivityIndicator userId={user?.id ?? null} email={user?.email} variant="compact" />}
        statusSlot={
          /*
            The EFFECTIVE tier, straight from the server's entitlement. `user.tier`
            is deliberately not used here: it is the requested/paid tier and would
            show "Free" to somebody currently running on bonus Ultra.
          */
          <PlanHeaderStrip
            tier={userTier}
            requestedTier={entitlement?.requestedTier ?? userTier}
            hasActiveBonus={Boolean(entitlement?.hasActiveBonus)}
            bonusUntil={entitlement?.bonusUntil ?? null}
            /*
              The other two grants that can be running. All three are the server's
              own instants, forwarded unchanged — the card picks which one to show,
              it never decides what the user is entitled to.

              subscriptionUntil is gated on hasActiveSubscription because
              subscriptionExpiresAt outlives a lapsed plan: passing it unguarded
              would count down time that has already run out.
            */
            subscriptionUntil={entitlement?.hasActiveSubscription ? (entitlement?.subscriptionExpiresAt ?? null) : null}
            /*
              The GRANTS, not the collapsed instant. useAuth also exposes
              `trialExpiresAt`, a Math.max across both trial columns — pairing that
              with the effective tier is what let an Ultra trial ending in 1h
              render as 23h under an ULTRA card.
            */
            trials={trialGrants}
            /* A free plan does not expire; predictions left today is what it has. */
            /*
              THE SAME OBJECT the Predict gate reads — literally `predictQuota`,
              not a reshaping of it.

              This used to hand the card `null` for an exempt account and raw
              counters otherwise, so exemption was encoded in the SHAPE of the
              prop and the card had to hardcode `quotaExempt: false` to make sense
              of it. Two places expressing one rule, held together by a convention
              no type could check. The card now receives the exemption as a field
              and asks the shared predicate, so the plan card and the Predict
              button cannot reach different answers about one fact.
            */
            quota={predictQuota}
            /*
              The reward is announced in the chrome itself rather than in a
              separate toast: the DAYS belong to the plan card here, the PERSON to
              the campaign strip below the bar. Account › Notifications keeps the
              full sentence, and the spoken announcement in the plan strip still
              carries both halves as one sentence.
            */
            bonus={referralBonus}
          />
        }
        /*
          No campaign strip under the bar any more: the referral promo is the
          dialog that opens on an explicit Predict press (PredictPromoDialog), so
          the offer is made once, at the moment the user is waiting anyway.
        */
      >
        <WorkspaceBanners />
        <WorkspaceViews />
        <WorkspaceOverlays />
      </ConsumerShell>
    </WorkspaceContext.Provider>
  );
}
