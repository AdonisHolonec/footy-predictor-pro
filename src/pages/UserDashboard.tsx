import { lazy, Suspense, useCallback, useEffect, useMemo, useState, useRef } from "react";
import LeaguePanel from "../components/LeaguePanel";
import PerformanceCounterModal from "../components/PerformanceCounterModal";
import SuccessRateTracker from "../components/SuccessRateTracker";
import type { AppNavView, MatchesSubFilter } from "../components/ux/appNav";
import type { MarketFilter } from "../utils/marketProbabilityFilter";
import { useWorkspaceRoute } from "./userDashboard/useWorkspaceRoute";
import TicketsSection from "../components/ux/TicketsSection";
import CommandPalette from "../components/ux/CommandPalette";
import ConsumerShell from "../components/ux/ConsumerShell";
import ActivityIndicator from "../components/presence/ActivityIndicator";
import HomeSection from "../components/ux/HomeSection";
import MatchesSection from "../components/ux/MatchesSection";
import OnboardingCarousel from "../components/ux/OnboardingCarousel";
import HistorySection from "../components/ux/HistorySection";
import StatisticsSection from "../components/ux/StatisticsSection";
import { ELITE_LEAGUES, ELITE_LEAGUE_META } from "../constants/appConstants";
import { USER_PREDICT_FLOW_MESSAGES } from "../constants/predictFlowMessages";
import { useAuth } from "../hooks/useAuth";
import { useDateRollover } from "../hooks/useDateRollover";
import { useLeaguePanelState } from "../hooks/useLeaguePanelState";
import { usePredictFlow } from "../hooks/usePredictFlow";
import { useLiveFixtureScorePoll } from "../hooks/useLiveFixtureScorePoll";
import { useMarketTotalsHydrate } from "../hooks/useMarketTotalsHydrate";
import { useHistoryDetailSource } from "../hooks/useHistoryDetailSource";
import { useLastVisit } from "../hooks/useLastVisit";
import { summarizeSinceVisit } from "../utils/lastVisit";
import { useUiPrefs } from "../hooks/useUiPrefs";
import { PredictionRow } from "../types";
import Button from "../design-system/Button";
import Banner from "../design-system/Banner";
import Toast from "../design-system/Toast";
import PlanHeaderStrip from "../components/ux/PlanHeaderStrip";
import { REFERRAL_CARD_ID } from "../components/ux/ReferralCard";
import { useNavigateAndReveal } from "../hooks/useNavigateAndReveal";
import { useReferralBonusToasts } from "../hooks/useReferralBonusToasts";
import UpgradePrompt, { type UpgradeTier } from "../design-system/UpgradePrompt";
import Overlay from "../design-system/Overlay";
import { useLocale } from "../context/LocaleContext";


// The modal is the keystone split: it renders only when a match is opened, it is
// imported nowhere else, and five heavy panels ride in its static subtree. Making
// it lazy is what lets the panel splits below actually take effect.
const MatchModal = lazy(() => import("../components/MatchModal"));
import {
  hashColor,
  inferSeason,
  isoToday,
  kickoffLocalDateKey,
  localCalendarDateKey,
  mergePredictionRows,
  normalizeSelectedDates,
  useLocalStorageState
} from "../utils/appUtils";
import { syncHistoryAfterPredict } from "../utils/predictFlowUtils";
import { buildFixtureLabelIndex } from "../utils/globalSpecialBetView";
import { loadBillingConfig } from "../services/billingService";
// Pure helpers extracted verbatim in Sprint 6 — the component keeps the
// wiring, ./userDashboard/helpers keeps the arithmetic.
import {
  buildTierDates,
  firstUnforecastableDay,
  canShowSpecialBet as canShowSpecialBetFor,
  clampTierDates,
  hasLegacyPredictionShape,
  shouldShowOnboarding
} from "./userDashboard/helpers";
import ProfileView from "./userDashboard/ProfileView";
import NotificationsView from "./userDashboard/NotificationsView";
import SettingsView from "./userDashboard/SettingsView";
import ReportPredictionDialog from "../components/support/ReportPredictionDialog";
import PredictPromoDialog from "../components/ux/PredictPromoDialog";
import ReferralInviteDialog from "../components/ux/ReferralInviteDialog";
import PushPromptDialog from "../components/ux/PushPromptDialog";
import { usePushNotifications } from "../hooks/usePushNotifications";
import { usePushPrompt } from "../hooks/usePushPrompt";
import { usePostLoginReferralInvite } from "./userDashboard/usePostLoginReferralInvite";
import { REFERRAL_REWARD_DAYS } from "../utils/referralCopy";
import MatchModalErrorBoundary, { MatchDetailUnavailable } from "../components/matchModal/MatchModalErrorBoundary";
import { useDashboardHistory } from "./userDashboard/useDashboardHistory";
import { usePredictionsCache } from "./userDashboard/usePredictionsCache";
import { useLeagueSelection } from "./userDashboard/useLeagueSelection";
import { useLeagueCatalog } from "../hooks/useLeagueCatalog";
import { useDerivedPredictions } from "./userDashboard/useDerivedPredictions";
import { useTrackerAnimations } from "./userDashboard/useTrackerAnimations";
import {
  buildPredictAction,
  isPastDaySelection,
  isPredictBlocked,
  predictSurfaceProps,
  resolvePredictState
} from "../components/ux/predictState";

/** How often the workspace re-reads server tier/quota state. See the effect below. */
const TIER_STATUS_POLL_MS = 5 * 60_000;

export default function UserDashboard() {
  const {
    user,
    userTier,
    entitlement,
    entitlementResolved,
    isSubscriptionExpired,
    trialRemainingTime,
    tierQuotaExempt,
    predictCountToday,
    predictLimitToday,
    /** Furthest-out active 24h trial expiry, or null. Already computed by useAuth. */
    trialGrants,
    session,
    logout,
    activate24hTrial,
    getSession,
    refreshTierStatus,
    updateFavoriteLeagues,
    updateNotificationPreferences,
    markOnboardingComplete,
    authStatus
  } = useAuth();
  const [date, setDate] = useLocalStorageState<string>("footy.user.date", isoToday());
  const [selectedDates, setSelectedDates] = useLocalStorageState<string[]>("footy.user.selectedDates", [isoToday()]);
  // The consumer surface renders LeaguePanel through the modal Overlay, so
  // "open" means an inert, scroll-locked, focus-trapped workspace behind a
  // dialog. It opens from the shell's "Selectează ligi" trigger — never on
  // arrival, and never again because the window was resized.
  const { isLeaguesOpen, setIsLeaguesOpen } = useLeaguePanelState({ initialOpen: false });
  const [status, setStatus] = useState("");
  const [selectedMatch, setSelectedMatch] = useState<PredictionRow | null>(null);
  // Full league catalog: one cached load per session, only once a user is signed in
  // (the selector is auth-gated). null until loaded → elite-only fallback, no pruning.
  const { catalog: leagueCatalog, status: leagueCatalogStatus } = useLeagueCatalog(Boolean(user));
  const {
    selectedLeagueIds,
    setSelectedLeagueIdsLimited,
    searchLeague,
    setSearchLeague,
    leaguesSorted,
    allCatalogLeagueIds,
    fetchDays
  } = useLeagueSelection({
    user,
    accessToken: session?.access_token,
    date,
    selectedDates,
    updateFavoriteLeagues,
    setStatus,
    catalog: leagueCatalog
  });
  const [dateSyncBadgeUntil, setDateSyncBadgeUntil] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  /*
    The referral bonus queue rides the workspace's existing five-minute tier-status
    cadence instead of polling on its own: a reward is not urgent enough to justify
    a second timer, and the app already pays for that one. Bumping this key is what
    tells the hook to look again.
  */
  const [bonusRefreshKey, setBonusRefreshKey] = useState(0);
  const bumpReferralBonuses = useCallback(() => setBonusRefreshKey((k) => k + 1), []);
  // Dismissal is automatic after 5s inside the hook; the cards have no close control.
  const { current: referralBonus } = useReferralBonusToasts(
    user?.id ?? null,
    bonusRefreshKey
  );
  // Support and Feedback are owned by SupportEntry inside SettingsView; only the
  // prediction report stays here, because it is opened from a card in a list.
  const [reportRow, setReportRow] = useState<PredictionRow | null>(null);
  /*
    The referral promo shown while a Predict run loads. Opened by the EXPLICIT
    press — the `run` of the shared Predict action, which every Predict surface
    activates through — and by nothing else: the onboarding auto-run and the
    Refresh path call warmAndPredict directly and never see it. It reads no
    prediction data and waits for nothing; the request starts in the same tick.
  */
  const [predictPromoOpen, setPredictPromoOpen] = useState(false);
  /*
    THE POST-LOGIN INVITATION. `?ref=` is captured at boot into the pending
    referral (referralLink.ts); until now the only thing that ever read it was
    the Account › Referral card, which a referred user has no reason to open.
    This asks the same question the card asks — pending code, not already
    attributed — once per signed-in user, and shows the same prompt through
    the shared claim hook. Accepting is explicit; dismissing keeps the code
    for its remaining 30 days. Not coupled to Predict in any way.
  */
  const referralInvite = usePostLoginReferralInvite({
    userId: user?.id ?? null,
    accessToken: session?.access_token ?? null,
    onAccepted: () => setToast(t("account.referral.inviteAccepted", { days: REFERRAL_REWARD_DAYS }))
  });
  /*
    Arrival prompt for push notifications: explains what they bring and turns
    them on in one tap. Waits for onboarding and the referral invite to be out
    of the way, and "later" snoozes it for 14 days (usePushPrompt).
  */
  const push = usePushNotifications(user?.id ?? null);
  const pushPrompt = usePushPrompt({
    userId: user?.id ?? null,
    status: push.status,
    blocked: referralInvite.open || predictPromoOpen || reportRow !== null || shouldShowOnboarding(user),
    onEnabled: () => setToast(t("account.push.prompt.enabled"))
  });
  const [notifySafe, setNotifySafe] = useState<boolean>(user?.notificationPrefs?.safe ?? true);
  const [notifyValue, setNotifyValue] = useState<boolean>(user?.notificationPrefs?.value ?? true);
  const [notifyEmail, setNotifyEmail] = useState<boolean>(user?.notificationPrefs?.email ?? false);
  const [alertsPreview, setAlertsPreview] = useState<{ safe: number; value: number }>({ safe: 0, value: 0 });
  const [notifyEmailConsent, setNotifyEmailConsent] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [warmPredictBusy, setWarmPredictBusy] = useState(false);
  /** Synchronous mirror of `warmPredictBusy` — see the guard in warmAndPredict. */
  const predictRunningRef = useRef(false);
  const [notifSaveBusy, setNotifSaveBusy] = useState(false);
  /** Set when onboarding finished with leagues picked — the effect below fires the first predict once the selection state has propagated. */
  const [onboardingAutoPredict, setOnboardingAutoPredict] = useState(false);
  const [perfCounterModalOpen, setPerfCounterModalOpen] = useState(false);
  const [trialBusy, setTrialBusy] = useState<"premium" | "ultra" | null>(null);
  const [billingBusy, setBillingBusy] = useState<"premium" | "ultra" | "portal" | null>(null);
  const [billingConfigured, setBillingConfigured] = useState(false);
  // Destination = URL (/workspace/<slug>): deep links, Back/Forward, reload. See useWorkspaceRoute.
  const { navView, setNavView } = useWorkspaceRoute();
  /*
   * Matches segment + search are a way of LOOKING at the slate, not an
   * account preference: they live for the session and survive tab switches,
   * but a new session starts on "all" with an empty search. (valueOnly /
   * minConfidence stay persistent — Settings calls them "saved filters".)
   */
  const [matchesFilter, setMatchesFilter] = useState<MatchesSubFilter>("all");
  // Same lifetime as the segment beside it: the session, never storage. The
  // ranking itself is derived from `preds`, so a new day or league re-ranks
  // the rows that are actually loaded — nothing stale is kept between them.
  const [marketFilter, setMarketFilter] = useState<MarketFilter>("all");
  const [matchSearch, setMatchSearch] = useState("");
  const [commandOpen, setCommandOpen] = useState(false);
  const [upgradePrompt, setUpgradePrompt] = useState<{ feature: string; requiredTier: UpgradeTier } | null>(null);
  const { t, setLocale, locale } = useLocale();
  const {
    prefs,
    setLocale: setPrefsLocale,
    cycleTheme,
    toggleWatchlist,
    updateFilters,
    isWatched,
    markNotificationsSeen
  } = useUiPrefs(user?.id);

  useEffect(() => {
    if (prefs.locale && prefs.locale !== locale) setLocale(prefs.locale);
  }, [prefs.locale]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (locale !== prefs.locale) setPrefsLocale(locale);
  }, [locale]); // eslint-disable-line react-hooks/exhaustive-deps
  const showSettledMarketsOnly = prefs.settledOnly;
  const todayKey = localCalendarDateKey();
  // One predicate for both Special Bet surfaces (list modal + history) — see helpers.
  const canShowSpecialBet = canShowSpecialBetFor(userTier, tierQuotaExempt);
  const {
    history,
    historyStats,
    loadHistory,
    isHistorySyncing,
    pendingHistoryCount,
    marketValidationsByFixtureId,
    userPerformanceByLeague,
    historySearchLabels
  } = useDashboardHistory({ userId: user?.id, accessToken: session?.access_token });

  // "Since your last visit" (Home). The marker lives in this browser; the counts
  // come from the history already loaded here, so this costs no request.
  const lastVisit = useLastVisit(user?.id ?? null);
  const sinceLastVisit = useMemo(() => {
    const sinceMs = lastVisit.since ? Date.parse(lastVisit.since) : NaN;
    if (lastVisit.dismissed || !Number.isFinite(sinceMs)) return null;
    const nowMs = Date.now();
    const summary = summarizeSinceVisit(history, sinceMs, nowMs);
    if (summary.finished === 0) return null;
    return { since: lastVisit.since as string, nowMs, summary, onDismiss: lastVisit.dismiss };
  }, [history, lastVisit.since, lastVisit.dismissed, lastVisit.dismiss]);
  /*
    The modal's data source. For a fixture that exists in history this resolves
    to the by-fixture detail row; for anything else — and for any failure — it
    stays on `selectedMatch`, so the modal is never worse off than before.
    See useHistoryDetailSource for why membership, not the opening section,
    decides whether a request happens.
  */
  const { match: modalMatch, error: modalDetailError, awaitingDetail } = useHistoryDetailSource(selectedMatch, history);
  const trackerStats = historyStats;
  const {
    preds,
    setPreds,
    predictionsByUser,
    setPredictionsByUser,
    setUserPredictionMap,
    rehydratedNotice,
    rehydratePredictionsFromHistory
  } = usePredictionsCache({
    user,
    userTier,
    authStatus,
    entitlementResolved,
    accessToken: session?.access_token,
    date,
    selectedDates,
    setSelectedDates,
    setDate,
    selectedLeagueIds,
    history,
    setStatus
  });
  useLiveFixtureScorePoll(preds, setPreds, { enabled: Boolean(user) });
  useMarketTotalsHydrate(preds, setPreds, {
    enabled: Boolean(user),
    userId: user?.id ?? null,
    setPredictionsByUser
  });
  useEffect(() => {
    setSelectedMatch((cur) => {
      if (!cur) return cur;
      const next = preds.find((p) => p.id === cur.id);
      return next ?? cur;
    });
  }, [preds]);
  const {
    pendingAmongDisplayedPreds,
    visiblePreds,
    marketBaseCount,
    homePreds,
    homeCounts,
    homeLiveCount,
    notificationItems,
    analysisMatch
  } = useDerivedPredictions({
    preds,
    history,
    prefs,
    matchesFilter,
    matchSearch,
    showSettledMarketsOnly,
    marketFilter
  });
  const { isWinRatePulsing, animatedWins, animatedLosses, animatedWinRate } = useTrackerAnimations(trackerStats);
  const activePredictDates = useMemo(() => {
    const seedDate = normalizeSelectedDates(selectedDates.length ? selectedDates : [date])[0] || date;
    return clampTierDates(seedDate, userTier, selectedDates.length ? selectedDates : [seedDate]);
  }, [selectedDates, date, userTier]);
  /*
    The days this plan may FORECAST, anchored on TODAY rather than on the browsed
    day. `clampTierDates` above anchors on the seed date, which is right for
    trimming a multi-day range but cannot answer "may this account go to
    tomorrow at all" — walked forward a day at a time it would keep saying yes.
    `buildTierDates` is the same rule (tierPredictWindowDays: free 1, premium 2,
    ultra 3) read from today, which is the question the day strip asks.
  */
  const forecastableDates = useMemo(() => buildTierDates(todayKey, userTier), [todayKey, userTier]);

  /*
    A locked day raises the upgrade prompt this app already uses for plan-locked
    controls, and changes nothing else: the date does not move, so no prediction
    is generated for a day the plan does not cover. Which plan is required comes
    from the window itself — the first day outside a premium window is +2, which
    only ultra reaches.
  */
  const requestDayUpgrade = useCallback(
    (iso: string) => {
      // Derived from the same rule, not a second copy of "premium ends at +1":
      // whatever premium's window is, a day beyond its last day needs ultra.
      const premiumWindow = buildTierDates(todayKey, "premium");
      const premiumLastDay = premiumWindow[premiumWindow.length - 1];
      const requiredTier: UpgradeTier = iso > premiumLastDay ? "ultra" : "premium";
      setUpgradePrompt({ feature: t("shell.dayLockedFeature"), requiredTier });
    },
    [todayKey, t]
  );

  const rollToDate = useCallback(
    (nextDate: string) => {
      setDate(nextDate);
      setSelectedDates((prev) => {
        const normalized = normalizeSelectedDates(prev?.length ? prev : [nextDate]);
        const anchored = [nextDate, ...normalized.filter((d) => d !== nextDate)];
        return clampTierDates(nextDate, userTier, anchored);
      });
      setDateSyncBadgeUntil(Date.now() + 6000);
    },
    [setDate, setSelectedDates, userTier]
  );
  useDateRollover({
    date,
    onRollToDate: rollToDate,
    storageKeys: ["footy.date", "footy.user.date"]
  });
  const formatRemaining = (ms: number) => {
    if (!ms || ms <= 0) return "00:00:00";
    const total = Math.floor(ms / 1000);
    const h = String(Math.floor(total / 3600)).padStart(2, "0");
    const m = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
    const s = String(total % 60).padStart(2, "0");
    return `${h}:${m}:${s}`;
  };

  useEffect(() => {
    let cancelled = false;
    loadBillingConfig()
      .then((cfg) => {
        if (!cancelled) setBillingConfigured(Boolean(cfg.configured));
      })
      .catch(() => {
        if (!cancelled) setBillingConfigured(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const billing = params.get("billing");
    if (!billing) return;
    if (billing === "success") {
      setStatus(t("dash.billingSuccess"));
      setNavView("settings");
    } else if (billing === "cancel") {
      setStatus(t("dash.billingCancelled"));
    }
    params.delete("billing");
    params.delete("tier");
    const next = `${window.location.pathname}${params.toString() ? `?${params}` : ""}`;
    window.history.replaceState({}, "", next);
    // Runs once on mount (the URL param is consumed and stripped); `t` is read at
    // that moment only, so it is deliberately not a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-shot URL consumption
  }, [setStatus]);

  const { warm: runWarm, predict: runPredict } = usePredictFlow<PredictionRow>({
    accessToken: session?.access_token,
    getSession,
    selectedLeagueIds,
    inferSeason,
    usageDay: todayKey,
    setStatus,
    predictLimit: "50",
    messages: USER_PREDICT_FLOW_MESSAGES,
    onWarmCompleted: async () => {
      setStatus("Warm finalizat pentru ligile favorite.");
    },
    onPredictCompleted: async (deduped, token) => {
      setPreds(deduped);
      if (user?.id) {
        setPredictionsByUser((prev) => ({
          ...prev,
          [user.id]: mergePredictionRows(prev[user.id] || [], deduped)
        }));
        setUserPredictionMap((prev) => {
          const existing = prev[user.id] || [];
          const merged = Array.from(new Set([...existing, ...deduped.map((item) => Number(item.id))]));
          return { ...prev, [user.id]: merged };
        });
      }
      setStatus(t("dash.generated", { n: deduped.length }));
      await syncHistoryAfterPredict(token, 7);
      await loadHistory();
    }
  });

  useEffect(() => {
    setNotifySafe(user?.notificationPrefs?.safe ?? true);
    setNotifyValue(user?.notificationPrefs?.value ?? true);
    setNotifyEmail(user?.notificationPrefs?.email ?? false);
  }, [user?.id, user?.notificationPrefs?.safe, user?.notificationPrefs?.value, user?.notificationPrefs?.email]);

  useEffect(() => {
    if (!user?.id) return;
    setNotifyEmailConsent(Boolean(user.emailNotificationsConsentedAt && user.notificationPrefs?.email));
  }, [user?.id, user?.emailNotificationsConsentedAt, user?.notificationPrefs?.email]);

  useEffect(() => {
    if (dateSyncBadgeUntil <= Date.now()) return;
    const tm = setTimeout(() => setDateSyncBadgeUntil(0), Math.max(0, dateSyncBadgeUntil - Date.now()));
    return () => clearTimeout(tm);
  }, [dateSyncBadgeUntil]);

  /*
    Every tick is a real request: /api/fixtures?tierStatus=1 INCRs the shared
    `anonrl:fixtures-day:{ip}:{hour}` rate-limit counter and reads the daily
    predict counter — 2 KV commands, whether it answers 200 or 402.

    At 30s that was 121 requests/hour per open tab, against a default cap of
    120/hour for that namespace: one workspace left open consumed an IP's
    entire fixture-listing budget, and everyone behind the same NAT shared it.

    Nothing on Home, Matches or the prediction flow reads this. It feeds
    predictCountToday / predictLimitToday / tierQuotaExempt, and those reach
    ProfileView alone — a screen you have to navigate to, which re-runs the
    session refresh on the way in. Five minutes is fresh enough for a quota
    line there, and drops the tab to ~10% of the budget.
  */
  useEffect(() => {
    if (!session?.access_token) return;
    const tm = setInterval(() => {
      bumpReferralBonuses();
      void refreshTierStatus();
    }, TIER_STATUS_POLL_MS);
    return () => clearInterval(tm);
  }, [session?.access_token, refreshTierStatus, bumpReferralBonuses]);

  /**
   * Readable labels for Global Special Bet snapshots.
   *
   * `special_bet_selections` stores fixture_id and league_id only, so the names
   * are joined here from rows the app already loaded. Presentation only — it
   * never influences which selections a bet contains — and a fixture missing
   * from both sources degrades to its id rather than to an invented name.
   */
  const gsbFixtureIndex = useMemo(() => buildFixtureLabelIndex([preds, history]), [preds, history]);

  useEffect(() => {
    const safeCount = preds.filter((row) => !row.insufficientData && Number(row.recommended?.confidence) >= 70).length;
    const valueCount = preds.filter((row) => row.valueBet?.detected).length;
    setAlertsPreview({ safe: safeCount, value: valueCount });
  }, [preds]);

  async function warm() {
    if (!selectedLeagueIds.length) return setStatus(t("dash.selectLeague"));
    await runWarm(activePredictDates);
  }

  async function predict() {
    if (!selectedLeagueIds.length) return setStatus(t("dash.selectLeague"));
    await runPredict(activePredictDates);
  }

  async function saveNotificationPrefs() {
    if (notifyEmail && !notifyEmailConsent) {
      setStatus("Pentru e-mail trebuie sa bifezi confirmarea din politica de confidentialitate.");
      return;
    }
    setNotifSaveBusy(true);
    try {
      await updateNotificationPreferences({
        safe: notifySafe,
        value: notifyValue,
        email: notifyEmail,
        emailConsentAcknowledged: notifyEmail ? true : undefined
      });
      setStatus("Preferintele de notificare au fost salvate.");
    } catch (error) {
      setStatus((error as { message?: string })?.message || "Nu am putut salva preferintele de notificare.");
    } finally {
      setNotifSaveBusy(false);
    }
  }

  async function downloadPersonalDataExport() {
    if (!session?.access_token) {
      setStatus("Export indisponibil: nu exista sesiune activa.");
      return;
    }
    setExportBusy(true);
    try {
      const res = await fetch(`/api/fixtures?gdprExport=1`, {
        headers: { Authorization: `Bearer ${session.access_token}` }
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(typeof json?.error === "string" ? json.error : "Export esuat.");
      }
      const blob = new Blob([JSON.stringify(json, null, 2)], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `footy-date-personale-${user?.id?.slice(0, 8) ?? "user"}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatus("Am descarcat exportul JSON cu datele disponibile pe server.");
    } catch (error: unknown) {
      setStatus(error instanceof Error ? error.message : "Export esuat.");
    } finally {
      setExportBusy(false);
    }
  }

  /*
    ONE quota input for every Predict surface. Same three server fields
    ProfileView reads; the rule itself lives in predictState.ts so no caller has
    to restate it.
  */
  const predictQuota = {
    quotaExempt: tierQuotaExempt,
    limit: predictLimitToday,
    used: predictCountToday
  };
  /*
    A day that is over can be BROWSED — it reads like Results — but not
    predicted: a run would spend quota and persist predictions for matches
    whose results are already known, which settlement would then count. The
    same state and the same gate as the quota carry it to every surface.
  */
  const pastDaySelected = isPastDaySelection(activePredictDates, todayKey);
  /*
    The same question the gate in warmAndPredict asks, asked once here so every
    Predict surface renders the refusal instead of discovering it on activation:
    an "available" button opens the promo dialog and promises predictions that
    the gate then refuses to generate.
  */
  const lockedDay = firstUnforecastableDay(activePredictDates, todayKey, userTier);
  const predictState = resolvePredictState(warmPredictBusy, predictQuota, pastDaySelected, Boolean(lockedDay));

  /*
    ONE action object for every Predict surface. Nothing below decides for
    itself what state Predict is in, what to say about it, or whether pressing
    does anything — see predictState.ts.
  */
  const predictAction = buildPredictAction({
    state: predictState,
    blockedBy: pastDaySelected ? "pastDay" : lockedDay ? "dayLocked" : "quota",
    labels: {
      label: t("shell.predict"),
      hint: t("shell.predictTip"),
      busy: t("shell.predictBusy"),
      quotaSpent: t("shell.predictQuotaSpent"),
      pastDay: t("shell.predictPastDay"),
      dayLocked: t("shell.predictDayLocked")
    },
    run: () => {
      /*
        Promo first, request second, same tick. The dialog is a side effect of
        the press, not of the result: a run that fails or returns nothing still
        had its promo, and dismissing the promo cancels nothing.
      */
      setPredictPromoOpen(true);
      void warmAndPredict();
    }
  });

  async function warmAndPredict() {
    /*
      THE AUTHORITATIVE GATE.

      It is inside the function, not on a button, because there are seven ways
      to reach here: the header CTA, the Banner retry, HomeSection,
      MatchesSection, the command palette, the onboarding effect and
      restoreOrPredict. Gating a prop gated exactly one of them and left the
      other six firing runs the server would reject.

      Every caller routes through this, so blocking here blocks all of them —
      including the ones that render no state and cannot be told about it. The
      status line is how a user who arrived from one of those learns why
      nothing happened.
    */
    // A day that is over is never predicted, whichever surface asked (see pastDaySelected).
    if (pastDaySelected) {
      setStatus(t("shell.predictPastDay"));
      return;
    }
    /*
      THE ENTITLEMENT HALF OF THE SAME GATE.

      Locking the day strip stops a user CHOOSING an unauthorised day; it does
      not stop them already being on one. `date`/`selectedDates` are persisted
      in localStorage, so a premium account browsing tomorrow that lapses to
      free comes back still pointed at tomorrow — the strip then draws it
      locked, but nothing moved the selection, and this function would have
      spent real quota on it. Cross-tab sync through useDateRollover's storage
      listener reaches the same state.

      clampTierDates cannot catch it: its window is anchored on the very day it
      is being asked about. This asks the question from TODAY.
    */
    const unauthorizedDay = firstUnforecastableDay(activePredictDates, todayKey, userTier);
    if (unauthorizedDay) {
      requestDayUpgrade(unauthorizedDay);
      return;
    }
    if (isPredictBlocked(predictQuota)) {
      setStatus(t("shell.predictQuotaSpent"));
      return;
    }
    /*
      RE-ENTRANCY, guarded by a ref rather than the busy STATE.

      `warmPredictBusy` is React state read through this render's closure, so
      two activations in the same tick both see `false` — which is exactly what
      happened: Ctrl+K during a run, arrow to the Predict row, Enter, and a
      second metered prediction started because the palette's keyboard path had
      no guard of its own and this function had none either. A ref flips
      synchronously, so the second caller sees `true` however it arrived.

      This is the execution boundary for every entry point. Surfaces may also
      refuse earlier for their own reasons; none of them may be the only guard.
    */
    if (predictRunningRef.current) {
      setStatus(t("shell.predictBusy"));
      return;
    }
    predictRunningRef.current = true;
    setWarmPredictBusy(true);
    try {
      await warm();
      await predict();
      /*
        An INVITEE's referral reward is granted inside this very request: the
        server's post-persistence hook runs attemptQualificationForUser before
        responding. The grant therefore exists by the time predict() resolves, and
        re-checking here is what makes their notice immediate rather than
        whenever the five-minute timer next fires.
      */
      bumpReferralBonuses();
    } finally {
      predictRunningRef.current = false;
      setWarmPredictBusy(false);
    }
  }

  useEffect(() => {
    if (!onboardingAutoPredict || !selectedLeagueIds.length) return;
    setOnboardingAutoPredict(false);
    void warmAndPredict();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- warmAndPredict is a stable-in-practice component function; the effect must fire exactly once per onboarding completion
  }, [onboardingAutoPredict, selectedLeagueIds]);

  /** Refresh: reload saved picks. Runs Predict when saved rows are under-masked for the plan. */
  async function restoreOrPredict() {
    if (!selectedLeagueIds.length) {
      setStatus(t("dash.selectLeague"));
      return;
    }
    const cached = user?.id ? predictionsByUser[user.id] || [] : [];
    const effectiveDates = normalizeSelectedDates(selectedDates.length ? selectedDates : [date]);
    const selectedDateSet = new Set(effectiveDates);
    const selectedLeagueSet = new Set(selectedLeagueIds.map((id) => Number(id)));
    const fromCache = cached.filter((row) => {
      const kickoffDate = kickoffLocalDateKey(row.kickoff);
      if (!selectedDateSet.has(kickoffDate)) return false;
      return selectedLeagueSet.has(Number(row.leagueId));
    });

    if (fromCache.length && !hasLegacyPredictionShape(fromCache, userTier)) {
      setPreds(fromCache);
      setStatus(t("dash.showingSaved", { n: fromCache.length }));
      return;
    }

    const hydrated = await rehydratePredictionsFromHistory();
    if (hydrated.length && !hasLegacyPredictionShape(hydrated, userTier)) return;

    if (fromCache.length || hydrated.length) {
      setStatus(t("dash.needPredictForMarkets"));
      await warmAndPredict();
      return;
    }
    await warmAndPredict();
  }

  const openMatch = useCallback((match: PredictionRow) => setSelectedMatch(match), []);

  // Navigation changes the destination and nothing else: the Matches segment
  // a user chose is still there when they come back (it used to reset to "all").
  const handleNav = useCallback((view: AppNavView) => setNavView(view), [setNavView]);

  /*
    NAVIGATE, THEN REVEAL. The scroll needs a later turn of the loop than the
    navigation that makes its target exist — see useNavigateAndReveal for why
    doing it in the click handler cannot work.
  */
  const { reveal: navigateAndReveal } = useNavigateAndReveal(navView, setNavView);
  const goLive = useCallback(() => {
    setMatchesFilter("live");
    setNavView("matches");
  }, [setNavView]);

  const trackerSlot = (
    <SuccessRateTracker
      stats={trackerStats}
      animatedWins={animatedWins}
      animatedLosses={animatedLosses}
      animatedWinRate={animatedWinRate}
      isWinRatePulsing={isWinRatePulsing}
      isHistorySyncing={isHistorySyncing}
      pendingHistoryCount={pendingHistoryCount}
      displayedPredsCount={visiblePreds.length}
      pendingAmongDisplayedPreds={pendingAmongDisplayedPreds}
      onBreakdownClick={() => setPerfCounterModalOpen(true)}
      variant="hero"
    />
  );

  return (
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
      predictAction={predictAction}
      liveCount={homeLiveCount}
      /*
        Mobile only, and the SHELL decides that: it renders this slot in an
        `lg:hidden` row below the bar, so the breakpoint lives with the layout
        rather than being repeated here. The desktop copy is the toolbar one
        below, next to the league/day controls — two badges on one screen would
        just be the same number twice.
      */
      activitySlot={<ActivityIndicator userId={user?.id ?? null} variant="compact" />}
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
      {(warmPredictBusy || trialBusy !== null || billingBusy !== null || exportBusy || notifSaveBusy) && (
        <span className="mb-3 inline-flex items-center gap-1 rounded-full border border-fp-accent/30 bg-[var(--fp-accent-muted)] px-2 py-1 font-mono text-[10px] uppercase tracking-wide text-[var(--fp-accent)]">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--fp-accent)] motion-reduce:animate-none" />
          {t("dash.loading")}
        </span>
      )}
      {dateSyncBadgeUntil > Date.now() && (
        <span className="mb-3 ml-2 inline-flex items-center gap-1 rounded-full border border-fp-success/35 bg-fp-success/10 px-2 py-1 font-mono text-[10px] uppercase tracking-wide text-[var(--fp-success)]">
          {t("dash.dataSynced")}
        </span>
      )}
      {status && (
        <Banner tone="info" live="status" className="mb-3 font-semibold">
          {status}
        </Banner>
      )}
      {rehydratedNotice && (
        <Banner tone="info" className="mb-3 !text-xs">
          <span className="font-semibold text-[var(--fp-accent)]">{t("dash.rehydratedLabel")}</span>{" "}
          <span className="text-[var(--fp-text-muted)]">{rehydratedNotice}</span>
        </Banner>
      )}
      {/* Not on a past day: its rows may come from the list-shaped history, and it cannot be predicted anyway. */}
      {!pastDaySelected && userTier !== "free" && preds.length > 0 && hasLegacyPredictionShape(preds, userTier) && (
        <Banner
          tone="warning"
          className="mb-3"
          action={
            <Button
              size="sm"
              loading={predictAction.busy}
              /*
                aria-disabled via the shared surface, NOT the native attribute:
                the control stays focusable so the reason is reachable. The
                surface also supplies the guard, so a press while inert is a
                no-op even though the button is still clickable.
              */
              {...predictSurfaceProps(predictAction)}
            >
              {t("shell.predict")}
            </Button>
          }
        >
          <span className="font-semibold text-[var(--fp-text)]">
            {predictAction.reason ?? t("dash.needPredictForMarkets")}
          </span>
        </Banner>
      )}

      {/*
        Desktop toolbar row: the activity badge sits above the match list, on the
        same line the league/day controls occupy, right-aligned so it reads as
        ambient status rather than a control. lg:flex only — below that the badge
        is already in the app bar beside the brand.

        Rendered for the two day-scoped views, the same pair DaySelector uses, so
        the two never disagree about which surfaces are "about a day".
      */}
      {(navView === "home" || navView === "matches") && (
        <div className="mb-2 hidden justify-end lg:flex">
          <ActivityIndicator userId={user?.id ?? null} variant="toolbar" />
        </div>
      )}

      {navView === "home" && (
        <HomeSection
          matches={homePreds}
          counts={homeCounts}
          analysisMatch={analysisMatch}
          liveCount={homeLiveCount}
          accessTier={userTier}
          marketValidationsByFixtureId={marketValidationsByFixtureId}
          isWatched={isWatched}
          onToggleWatch={toggleWatchlist}
          onOpenMatch={openMatch}
          onUpgradeRequired={(feature, requiredTier) => setUpgradePrompt({ feature, requiredTier })}
          onGoMatches={() => handleNav("matches")}
          onGoLive={goLive}
          onGoHistory={() => handleNav("history")}
          onGoStatistics={() => handleNav("statistics")}
          onGoTickets={() => handleNav("tickets")}
          predictAction={predictAction}
          trackerStats={trackerStats}
          selectedDate={activePredictDates[0] ?? date}
          sinceLastVisit={sinceLastVisit}
        />
      )}

      {navView === "matches" && (
        <MatchesSection
          matches={visiblePreds}
          accessTier={userTier}
          marketValidationsByFixtureId={marketValidationsByFixtureId}
          isWatched={isWatched}
          onToggleWatch={toggleWatchlist}
          onOpenMatch={openMatch}
          onUpgradeRequired={(feature, requiredTier) => setUpgradePrompt({ feature, requiredTier })}
          predictAction={predictAction}
          matchesFilter={matchesFilter}
          onSetFilter={setMatchesFilter}
          marketFilter={marketFilter}
          onSetMarketFilter={setMarketFilter}
          marketBaseCount={marketBaseCount}
          search={matchSearch}
          onSearchChange={setMatchSearch}
          onOpenLeagues={() => setIsLeaguesOpen(true)}
          onRefresh={() => void restoreOrPredict()}
          refreshBusy={warmPredictBusy}
          loading={warmPredictBusy && !visiblePreds.length}
        />
      )}

      {navView === "history" && (
        <HistorySection history={history} onOpenMatch={openMatch} onGoTickets={() => handleNav("tickets")} />
      )}

      {navView === "tickets" && (
        <TicketsSection
          betDate={todayKey}
          favoriteLeagueIds={user?.favoriteLeagues ?? []}
          fixtureIndex={gsbFixtureIndex}
          /* No tier gate exists for /api/special-bets, so the UI adds none (UX-G). */
          canUseGlobalSpecialBet={Boolean(user)}
          onUpgradeRequired={(feature) => setUpgradePrompt({ feature, requiredTier: "ultra" })}
        />
      )}

      {navView === "statistics" && (
        <StatisticsSection
          trackerSlot={trackerSlot}
          history={history}
          leagueBreakdown={userPerformanceByLeague}
          onStartPredicting={() => handleNav("home")}
          onViewResults={() => handleNav("history")}
        />
      )}

      {navView === "notifications" && (
        <NotificationsView
          notificationItems={notificationItems}
          alertsPreview={alertsPreview}
          preds={preds}
          prefs={prefs}
          openMatch={openMatch}
          history={history}
          markNotificationsSeen={markNotificationsSeen}
          onToggleLiveSwing={(enabled) => updateFilters({ notifyLiveSwing: enabled })}
          saveNotificationPrefs={saveNotificationPrefs}
          notifSaveBusy={notifSaveBusy}
          notifySafe={notifySafe}
          setNotifySafe={setNotifySafe}
          notifyValue={notifyValue}
          setNotifyValue={setNotifyValue}
          notifyEmail={notifyEmail}
          setNotifyEmail={setNotifyEmail}
          notifyEmailConsent={notifyEmailConsent}
          setNotifyEmailConsent={setNotifyEmailConsent}
        />
      )}

      {navView === "profile" && (
        <ProfileView
          user={user}
          userTier={userTier}
          isSubscriptionExpired={isSubscriptionExpired}
          trialRemainingTime={trialRemainingTime}
          tierQuotaExempt={tierQuotaExempt}
          predictCountToday={predictCountToday}
          predictLimitToday={predictLimitToday}
          logout={logout}
          activate24hTrial={activate24hTrial}
          updateFilters={updateFilters}
          setStatus={setStatus}
          trialBusy={trialBusy}
          setTrialBusy={setTrialBusy}
          billingBusy={billingBusy}
          setBillingBusy={setBillingBusy}
          billingConfigured={billingConfigured}
          formatRemaining={formatRemaining}
          handleNav={handleNav}
          onOpenLeagues={() => setIsLeaguesOpen(true)}
          showModelInternals={prefs.showModelInternals}
        />
      )}

      {navView === "settings" && (
        <SettingsView
          prefs={prefs}
          updateFilters={updateFilters}
          logout={logout}
          cycleTheme={cycleTheme}
          downloadPersonalDataExport={downloadPersonalDataExport}
          exportBusy={exportBusy}
          onSupportSubmitted={(key) => setToast(t(key))}
        />
      )}

      <PerformanceCounterModal
        open={perfCounterModalOpen}
        onClose={() => setPerfCounterModalOpen(false)}
        days={30}
        globalByLeague={userPerformanceByLeague}
        accessToken={session?.access_token ?? null}
        isAdmin={false}
        leagueTableHeading="Predicțiile tale · pe ligă (ultimele 30 zile)"
      />
      {/* UX-J: a detail that could not be loaded for a list-only row gets a
          small, closable notice — never a modal fed a partial row, never a
          crash that takes Results with it. */}
      {awaitingDetail && modalDetailError && (
        <MatchDetailUnavailable message={modalDetailError} onClose={() => setSelectedMatch(null)} />
      )}
      {modalMatch && (
        // Null fallback: the first open pays one cached network roundtrip; a
        // spinner for that beat would flash more than it informs. The boundary
        // keeps any render failure inside the modal from unmounting the
        // workspace around it (UX-J).
        <MatchModalErrorBoundary onClose={() => setSelectedMatch(null)}>
        <Suspense fallback={null}>
          <MatchModal
            match={modalMatch}
            logoColors={{}}
            hashColor={hashColor}
            canShowSpecialBet={canShowSpecialBet}
            accessTier={userTier}
            presentation="focus"
            onClose={() => setSelectedMatch(null)}
            onUpgradeRequired={(feature, requiredTier) => setUpgradePrompt({ feature, requiredTier })}
            onReport={() => setReportRow(modalMatch)}
            watched={isWatched(Number(modalMatch.id))}
            onToggleWatch={() => toggleWatchlist(Number(modalMatch.id))}
            showModelInternals={prefs.showModelInternals}
          />
        </Suspense>
        </MatchModalErrorBoundary>
      )}
      <UpgradePrompt
        open={Boolean(upgradePrompt)}
        feature={upgradePrompt?.feature ?? ""}
        requiredTier={upgradePrompt?.requiredTier ?? "premium"}
        onClose={() => setUpgradePrompt(null)}
        onGoUpgrade={() => {
          setSelectedMatch(null);
          setNavView("profile");
          window.setTimeout(() => {
            document.getElementById("upgrade")?.scrollIntoView({ behavior: "smooth", block: "start" });
          }, 80);
        }}
      />
      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onOpen={() => setCommandOpen(true)}
        matches={preds}
        historyLabels={historySearchLabels}
        onSelectMatch={openMatch}
        onNavigate={handleNav}
        predictAction={predictAction}
      />
      <Toast message={toast} onDismiss={() => setToast(null)} dismissLabel={t("common.close")} />
      <ReferralInviteDialog
        open={referralInvite.open}
        claiming={referralInvite.claiming}
        error={referralInvite.error}
        canAccept={referralInvite.pendingCode !== null}
        onAccept={() => void referralInvite.accept()}
        onDecline={referralInvite.dismiss}
      />
      <PushPromptDialog
        open={pushPrompt.open}
        status={push.status}
        busy={push.busy}
        error={push.error}
        onEnable={() => void push.enable()}
        onLater={pushPrompt.later}
      />
      <PredictPromoDialog
        open={predictPromoOpen}
        onClose={() => setPredictPromoOpen(false)}
        /*
          THE EXISTING REFERRAL ACTION, unchanged: navigate to Account and reveal
          the referral card — the same call the campaign strip made. Copy, share
          and the link itself stay inside ReferralCard.
        */
        onRecommend={() => {
          setPredictPromoOpen(false);
          navigateAndReveal("profile", REFERRAL_CARD_ID);
        }}
      />
      <ReportPredictionDialog
        open={Boolean(reportRow)}
        row={reportRow}
        onClose={() => setReportRow(null)}
        onSubmitted={() => setToast(t("predictionReport.successMessage"))}
      />
      <Overlay
        open={isLeaguesOpen}
        onClose={() => setIsLeaguesOpen(false)}
        presentation="drawer"
        closeOnBackdrop
        zClassName="z-[var(--fp-z-drawer)]"
        aria-label="League filter"
        backdropClassName="bg-fp-navy/30 backdrop-blur-[1px]"
        panelClassName="max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-[var(--fp-radius-lg)] border border-[var(--fp-border)] bg-[var(--fp-bg-card)] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-fp-lg sm:h-full sm:max-h-none sm:rounded-none sm:border-l sm:pb-4"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold">{t("dash.leaguesTitle")}</h2>
          <Button variant="ghost" size="sm" onClick={() => setIsLeaguesOpen(false)}>
            {t("dash.close")}
          </Button>
        </div>
        <LeaguePanel
          leaguesSorted={leaguesSorted}
          selectedSet={new Set(selectedLeagueIds)}
          selectedLeagueIds={selectedLeagueIds}
          isLeaguesOpen
          searchLeague={searchLeague}
          eliteLeagues={ELITE_LEAGUES}
          setIsLeaguesOpen={setIsLeaguesOpen}
          setSearchLeague={setSearchLeague}
          setSelectedLeagueIds={setSelectedLeagueIdsLimited}
          selectEliteLeagues={() => setSelectedLeagueIdsLimited(ELITE_LEAGUES.map((id) => Number(id)))}
          catalogStatus={{ count: allCatalogLeagueIds.length, state: leagueCatalogStatus }}
          clearLeagueSelection={() => setSelectedLeagueIdsLimited([])}
        />
      </Overlay>
      {shouldShowOnboarding(user) && (
        <OnboardingCarousel
          leagueOptions={ELITE_LEAGUE_META}
          initialLeagueIds={selectedLeagueIds}
          onComplete={({ leagueIds, markets }) => {
            setSelectedLeagueIdsLimited(leagueIds);
            updateFilters({ preferredMarkets: markets });
            void markOnboardingComplete().catch(() => {});
            // First value moment: generate predictions right away instead of dropping
            // the new user on an empty dashboard. Deferred via effect — warm/predict
            // read selectedLeagueIds, which hasn't propagated yet in this handler.
            setOnboardingAutoPredict(leagueIds.length > 0);
          }}
        />
      )}
    </ConsumerShell>
  );
}
