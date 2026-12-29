import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import type { AppNavView, MatchesSubFilter } from "../../../components/ux/appNav";
import type { MarketFilter } from "../../../utils/marketProbabilityFilter";
import { useWorkspaceRoute } from "../useWorkspaceRoute";
import { useWorkspaceDialogs } from "./useWorkspaceDialogs";
import { useAccountActions } from "./useAccountActions";
import { useTierStatusPoll } from "./useTierStatusPoll";
import { useWorkspaceDates } from "./useWorkspaceDates";
import { USER_PREDICT_FLOW_MESSAGES } from "../../../constants/predictFlowMessages";
import { useAuth } from "../../../hooks/useAuth";
import { useLeaguePanelState } from "../../../hooks/useLeaguePanelState";
import { CONTACT_EMAIL } from "../../../constants/contact";
import { usePredictFlow } from "../../../hooks/usePredictFlow";
import { useLiveFixtureScorePoll } from "../../../hooks/useLiveFixtureScorePoll";
import { useMarketTotalsHydrate } from "../../../hooks/useMarketTotalsHydrate";
import { useOpenToday } from "./useOpenToday";
import { useHistoryDetailSource } from "../../../hooks/useHistoryDetailSource";
import { useLastVisit } from "../../../hooks/useLastVisit";
import { summarizeSinceVisit } from "../../../utils/lastVisit";
import { useUiPrefs } from "../../../hooks/useUiPrefs";
import { PredictionRow } from "../../../types";
import { useNavigateAndReveal } from "../../../hooks/useNavigateAndReveal";
import { useLocale } from "../../../context/LocaleContext";
import { inferSeason, isoToday, kickoffLocalDateKey, localCalendarDateKey, mergePredictionRows, normalizeSelectedDates, useLocalStorageState } from "../../../utils/appUtils";
import { syncHistoryAfterPredict } from "../../../utils/predictFlowUtils";
import { buildFixtureLabelIndex } from "../../../utils/globalSpecialBetView";
import { requiredTierForDay, firstUnforecastableDay, canShowSpecialBet as canShowSpecialBetFor, hasLegacyPredictionShape, shouldShowOnboarding } from "../helpers";
import { REFERRAL_REWARD_DAYS } from "../../../utils/referralCopy";
import { useDashboardHistory } from "../useDashboardHistory";
import { usePredictionsCache } from "../usePredictionsCache";
import { useMatchFromUrl } from "../useMatchFromUrl";
import { useLeagueSelection } from "../useLeagueSelection";
import { useLeagueCatalog } from "../../../hooks/useLeagueCatalog";
import { useDerivedPredictions } from "../useDerivedPredictions";
import { useTrackerAnimations } from "../useTrackerAnimations";
import { estimatePredictMs, MATCHES_PER_DAY, type PredictRun } from "../../../components/ux/predictRun";
import { countOf } from "../../../utils/countWords";
import { buildPredictAction, isPastDaySelection, isPredictBlocked, resolvePredictState } from "../../../components/ux/predictState";

/**
 * Everything the signed-in workspace knows and can do, in the order the hooks
 * have always run. The views, banners and overlays read it through
 * WorkspaceContext instead of through a component they were nested in.
 */
export function useWorkspaceModel() {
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
  /** Today shows the week strip on demand; Matches always has it. */
  const [dayStripOpen, setDayStripOpen] = useState(false);
  const [status, setStatus] = useState("");
  /** What a run or a refresh brought: shown for a few seconds. `status` keeps what the user still has to act on. */
  const [doneNotice, setDoneNotice] = useState<string | null>(null);
  const dismissDoneNotice = useCallback(() => setDoneNotice(null), []);
  const [selectedMatch, setSelectedMatch] = useState<PredictionRow | null>(null);
  const [openOnTicket, setOpenOnTicket] = useState(false);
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
    selectedMatchCount,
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
  const [toast, setToast] = useState<string | null>(null);
  // The five-minute tier/quota poll, and the referral bonus queue that rides it.
  const { referralBonus, bumpReferralBonuses } = useTierStatusPoll({
    userId: user?.id ?? null,
    accessToken: session?.access_token ?? null,
    refreshTierStatus
  });
  const {
    prefs,
    setLocale: setPrefsLocale,
    setTheme,
    toggleWatchlist,
    updateFilters,
    isWatched,
    markNotificationsSeen
  } = useUiPrefs(user?.id);
  const {
    reportRow,
    setReportRow,
    predictPromoOpen,
    setPredictPromoOpen,
    referralInvite,
    push,
    pushPrompt,
    perfCounterModalOpen,
    setPerfCounterModalOpen,
    commandOpen,
    setCommandOpen,
    upgradePrompt,
    setUpgradePrompt
  } = useWorkspaceDialogs({
    user,
    session,
    mayAsk: prefs.openedMatch && !selectedMatch,
    onReferralAccepted: () => setToast(t("account.referral.inviteAccepted", { days: REFERRAL_REWARD_DAYS })),
    onPushEnabled: () => setToast(t("account.push.prompt.enabled"))
  });
  const [predictRun, setPredictRun] = useState<PredictRun | null>(null);
  const warmPredictBusy = predictRun !== null;
  /** Synchronous mirror of `warmPredictBusy` — see the guard in warmAndPredict. */
  const predictRunningRef = useRef(false);
  // Destination = URL (/workspace/<slug>): deep links, Back/Forward, reload. See useWorkspaceRoute.
  const { navView, setNavView } = useWorkspaceRoute();
  /*
   * Matches segment + search are a way of LOOKING at the slate, not an
   * account preference: they live for the session and survive tab switches,
   * but a new session starts on "all" with an empty search.
   */
  const [matchesFilter, setMatchesFilter] = useState<MatchesSubFilter>("all");
  // Same lifetime as the segment beside it: the session, never storage. The
  // ranking itself is derived from `preds`, so a new day or league re-ranks
  // the rows that are actually loaded — nothing stale is kept between them.
  const [marketFilter, setMarketFilter] = useState<MarketFilter>("all");
  const [matchSearch, setMatchSearch] = useState("");
  const { t, setLocale, locale } = useLocale();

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
    matchSuccess,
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
    notificationItems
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
  // The browsed day, the days a Predict run covers, rollover and the sync badge.
  const { activePredictDates, forecastableDates, dateSyncBadgeUntil } = useWorkspaceDates({
    date,
    setDate,
    selectedDates,
    setSelectedDates,
    userTier,
    todayKey
  });

  /*
    A locked day raises the upgrade prompt this app already uses for plan-locked
    controls, and changes nothing else: the date does not move, so no prediction
    is generated for a day the plan does not cover. Which plan is required comes
    from the window itself — the first day outside a premium window is +2, which
    only ultra reaches.
  */
  const requestDayUpgrade = useCallback(
    (iso: string) => {
      setUpgradePrompt({ feature: t("shell.dayLockedFeature"), requiredTier: requiredTierForDay(iso, todayKey) });
    },
    [todayKey, t, setUpgradePrompt]
  );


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
    onPredictCompleted: async (deduped, token, _dates, dayFull) => {
      // Nothing new must not clear the matches already on screen.
      if (deduped.length) setPreds(deduped);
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
      if (deduped.length) {
        const generated = t("dash.generated", { predictions: countOf(deduped.length, "predictions", t) });
        const limit = entitlement?.dayMatchLimit;
        setDoneNotice(dayFull && limit ? `${generated} ${t("dash.dayFull", { matches: countOf(limit, "matches", t) })}` : generated);
      } else setStatus(t("dash.generatedNone"));
      await syncHistoryAfterPredict(token, 7);
      await loadHistory();
    }
  });


  /**
   * Readable labels for Global Special Bet snapshots.
   *
   * `special_bet_selections` stores fixture_id and league_id only, so the names
   * are joined here from rows the app already loaded. Presentation only — it
   * never influences which selections a bet contains — and a fixture missing
   * from both sources degrades to its id rather than to an invented name.
   */
  const gsbFixtureIndex = useMemo(() => buildFixtureLabelIndex([preds, history]), [preds, history]);

  const {
    notifySafe,
    setNotifySafe,
    notifyValue,
    setNotifyValue,
    notifyEmail,
    setNotifyEmail,
    notifyEmailConsent,
    setNotifyEmailConsent,
    alertsPreview,
    notifSaveBusy,
    saveNotificationPrefs,
    exportBusy,
    downloadPersonalDataExport,
    trialBusy,
    setTrialBusy,
    billingBusy,
    setBillingBusy,
    billingConfigured,
    accountBusy
  } = useAccountActions({ user, session, preds, setStatus, updateNotificationPreferences });

  async function warm() {
    if (!selectedLeagueIds.length) return setStatus(t("dash.selectLeague"));
    await runWarm(activePredictDates);
  }

  async function predict() {
    if (!selectedLeagueIds.length) return setStatus(t("dash.selectLeague"));
    await runPredict(activePredictDates);
  }


  /*
    ONE quota input for every Predict surface. Same three server fields
    ProfileView reads; the rule itself lives in predictState.ts so no caller has
    to restate it.
  */
  // Free days over: nothing is left to generate, and every surface says whom to write to.
  const freeExpired = entitlement?.freeExpired ?? false;
  const blockedReason = freeExpired ? t("flow.freeExpired", { email: CONTACT_EMAIL }) : t("shell.predictQuotaSpent");
  const predictQuota = {
    quotaExempt: tierQuotaExempt,
    limit: freeExpired ? 0 : predictLimitToday,
    used: freeExpired ? 0 : predictCountToday
  };
  useEffect(() => {
    if (freeExpired) setStatus(blockedReason);
  }, [freeExpired, blockedReason, setStatus]);
  /*
    A day that is over can be BROWSED — it reads like Results — but not
    predicted: a run would spend quota and persist predictions for matches
    whose results are already known, which settlement would then count. The
    same state and the same gate as the quota carry it to every surface.
  */
  const pastDaySelected = isPastDaySelection(activePredictDates, todayKey);
  const openingToday = useOpenToday({
    userId: user?.id ?? null,
    accessToken: session?.access_token,
    ready: entitlementResolved && !freeExpired && !shouldShowOnboarding(user),
    today: todayKey,
    days: activePredictDates.map((day) => forecastableDates.indexOf(day)).filter((day) => day >= 0),
    leagueIds: selectedLeagueIds,
    reload: () => rehydratePredictionsFromHistory({ silent: true })
  });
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
    progress: predictRun,
    explainedOnPage: freeExpired,
    blockedBy: freeExpired ? "quota" : pastDaySelected ? "pastDay" : lockedDay ? "dayLocked" : "quota",
    labels: {
      label: t("shell.predict"),
      hint: t("shell.predictTip"),
      busy: t("shell.predictBusy"),
      quotaSpent: blockedReason,
      pastDay: t("shell.predictPastDay"),
      dayLocked: t("shell.predictDayLocked")
    },
    run: () => {
      /*
        Not before the first opened match: a newcomer waits for matches, not for an offer.
        Promo first, request second, same tick. The dialog is a side effect of
        the press, not of the result: a run that fails or returns nothing still
        had its promo, and dismissing the promo cancels nothing.
      */
      if (prefs.openedMatch) setPredictPromoOpen(true);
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
    if (freeExpired) {
      setStatus(blockedReason);
      return;
    }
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
      setStatus(blockedReason);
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
    // Free reads what is already calculated: preparing match data for it would only spend API calls.
    const savedOnly = userTier === "free" && !tierQuotaExempt;
    const days = activePredictDates.length;
    const matches = savedOnly ? 0 : Math.min(selectedMatchCount, days * (entitlement?.dayMatchLimit ?? MATCHES_PER_DAY));
    setPredictRun({ startedAt: Date.now(), estimateMs: estimatePredictMs({ matches, days, savedOnly }), matches });
    // The last run's outcome says nothing about this one.
    setStatus("");
    setDoneNotice(null);
    try {
      if (!savedOnly) await warm();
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
      setPredictRun(null);
    }
  }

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
      setDoneNotice(t("dash.showingSaved", { predictions: countOf(fromCache.length, "predictions", t) }));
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

  const openMatch = useCallback(
    (match: PredictionRow, { ticket = false }: { ticket?: boolean } = {}) => {
      setOpenOnTicket(ticket);
      setSelectedMatch(match);
      updateFilters({ openedMatch: true });
    },
    [updateFilters]
  );

  /** Opens a match known only by id; undefined when it is in none of the loaded lists. */
  const openMatchById = useCallback(
    (fixtureId: number, options?: { ticket?: boolean }) => {
      const row = preds.find((p) => Number(p.id) === fixtureId) ?? history.find((h) => Number(h.id) === fixtureId);
      return row ? () => openMatch(row, options) : undefined;
    },
    [preds, history, openMatch]
  );
  useMatchFromUrl(openMatchById);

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


  return {
    user,
    userTier,
    entitlement,
    isSubscriptionExpired,
    trialRemainingTime,
    tierQuotaExempt,
    predictCountToday,
    predictLimitToday,
    dayMatchLimit: entitlement?.dayMatchLimit ?? null,
    trialGrants,
    session,
    logout,
    activate24hTrial,
    markOnboardingComplete,
    date,
    setDate,
    setSelectedDates,
    isLeaguesOpen,
    setIsLeaguesOpen,
    status,
    setStatus,
    doneNotice,
    dismissDoneNotice,
    predictRun,
    setSelectedMatch,
    leagueCatalogStatus,
    selectedLeagueIds,
    setSelectedLeagueIdsLimited,
    searchLeague,
    setSearchLeague,
    leaguesSorted,
    allCatalogLeagueIds,
    fetchDays,
    toast,
    setToast,
    referralBonus,
    reportRow,
    setReportRow,
    predictPromoOpen,
    setPredictPromoOpen,
    referralInvite,
    push,
    pushPrompt,
    perfCounterModalOpen,
    setPerfCounterModalOpen,
    commandOpen,
    setCommandOpen,
    upgradePrompt,
    setUpgradePrompt,
    warmPredictBusy,
    openingToday,
    navView,
    setNavView,
    matchesFilter,
    setMatchesFilter,
    marketFilter,
    setMarketFilter,
    matchSearch,
    setMatchSearch,
    t,
    prefs,
    setTheme,
    toggleWatchlist,
    updateFilters,
    isWatched,
    markNotificationsSeen,
    todayKey,
    canShowSpecialBet,
    history,
    isHistorySyncing,
    pendingHistoryCount,
    marketValidationsByFixtureId,
    userPerformanceByLeague,
    historySearchLabels,
    sinceLastVisit,
    matchSuccess,
    openMatchById,
    openOnTicket,
    modalMatch,
    modalDetailError,
    awaitingDetail,
    trackerStats,
    preds,
    rehydratedNotice,
    pendingAmongDisplayedPreds,
    visiblePreds,
    marketBaseCount,
    homePreds,
    homeCounts,
    homeLiveCount,
    notificationItems,
    dayStripOpen,
    setDayStripOpen,
    isWinRatePulsing,
    animatedWins,
    animatedLosses,
    animatedWinRate,
    activePredictDates,
    forecastableDates,
    dateSyncBadgeUntil,
    requestDayUpgrade,
    gsbFixtureIndex,
    notifySafe,
    setNotifySafe,
    notifyValue,
    setNotifyValue,
    notifyEmail,
    setNotifyEmail,
    notifyEmailConsent,
    setNotifyEmailConsent,
    alertsPreview,
    notifSaveBusy,
    saveNotificationPrefs,
    exportBusy,
    downloadPersonalDataExport,
    trialBusy,
    setTrialBusy,
    billingBusy,
    setBillingBusy,
    billingConfigured,
    accountBusy,
    predictQuota,
    pastDaySelected,
    predictAction,
    restoreOrPredict,
    openMatch,
    handleNav,
    navigateAndReveal,
    goLive
  };
}

export type Workspace = ReturnType<typeof useWorkspaceModel>;
