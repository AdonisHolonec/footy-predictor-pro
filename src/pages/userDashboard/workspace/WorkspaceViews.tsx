import SuccessRateTracker from "../../../components/SuccessRateTracker";
import TicketsSection from "../../../components/ux/TicketsSection";
import ActivityIndicator from "../../../components/presence/ActivityIndicator";
import TodayActiveTicket from "../../../components/ux/TodayActiveTicket";
import HomeSection from "../../../components/ux/HomeSection";
import BonusWelcome from "../../../components/ux/BonusWelcome";
import MatchesSection from "../../../components/ux/MatchesSection";
import HistorySection from "../../../components/ux/HistorySection";
import StatisticsSection from "../../../components/ux/StatisticsSection";
import IstoricSection from "../../../components/ux/IstoricSection";
import { formatRemaining } from "../helpers";
import ProfileView from "../ProfileView";
import NotificationsView from "../NotificationsView";
import SettingsView from "../SettingsView";
import { useWorkspace } from "./WorkspaceContext";

/** The active destination, chosen by the route — one view at a time. */
export default function WorkspaceViews() {
  const {
    user,
    userTier,
    entitlement,
    isSubscriptionExpired,
    trialRemainingTime,
    tierQuotaExempt,
    predictCountToday,
    predictLimitToday,
    dayMatchLimit,
    logout,
    activate24hTrial,
    date,
    setIsLeaguesOpen,
    setStatus,
    setToast,
    setUpgradePrompt,
    warmPredictBusy,
    openingToday,
    navView,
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
    history,
    marketValidationsByFixtureId,
    userPerformanceByLeague,
    sinceLastVisit,
    matchSuccess,
    openMatchById,
    canShowSpecialBet,
    trackerStats,
    preds,
    visiblePreds,
    marketBaseCount,
    homePreds,
    homeCounts,
    homeLiveCount,
    notificationItems,
    dayStripOpen,
    setDayStripOpen,
    activePredictDates,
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
    predictAction,
    restoreOrPredict,
    openMatch,
    handleNav,
    goLive,
    setPerfCounterModalOpen,
    isHistorySyncing,
    pendingHistoryCount,
    pendingAmongDisplayedPreds,
    isWinRatePulsing,
    animatedWins,
    animatedLosses,
    animatedWinRate
  } = useWorkspace();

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
    <>
    {/*
      Desktop toolbar row: the activity badge sits above the match list, on the
      same line the league/day controls occupy, right-aligned so it reads as
      ambient status rather than a control. lg:flex only — below that the badge
      is already in the app bar beside the brand.

      Matches only: Today opens on its title and carries the badge at its foot.
    */}
    {navView === "matches" && (
      <div className="mb-2 hidden justify-end lg:flex">
        <ActivityIndicator userId={user?.id ?? null} email={user?.email} variant="toolbar" />
      </div>
    )}

    {navView === "home" && (
      <HomeSection
        matches={homePreds}
        loading={warmPredictBusy || openingToday}
        counts={homeCounts}
        dayStripOpen={dayStripOpen}
        onToggleDayStrip={() => setDayStripOpen((open) => !open)}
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
        ticketSlot={<TodayActiveTicket enabled={Boolean(user)} onOpen={() => handleNav("tickets")} />}
        predictAction={predictAction}
        trackerStats={trackerStats}
        selectedDate={activePredictDates[0] ?? date}
        accountNews={
          user && entitlement?.hasActiveBonus && entitlement.bonusUntil && entitlement.requestedTier !== "ultra" ? (
            <BonusWelcome key={user.id} userId={user.id} until={entitlement.bonusUntil} />
          ) : null
        }
        sinceLastVisit={sinceLastVisit}
        success={
          matchSuccess && {
            match: matchSuccess,
            ticket: canShowSpecialBet,
            onOpen: openMatchById(matchSuccess.fixtureId, { ticket: canShowSpecialBet })
          }
        }
      />
    )}
    {/* At the foot of Today, not hidden: this component also sends the visit heartbeat. */}
    {navView === "home" && (
      <div className="mt-6 flex justify-center">
        <ActivityIndicator userId={user?.id ?? null} email={user?.email} variant="toolbar" />
      </div>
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
        loading={(warmPredictBusy || openingToday) && !visiblePreds.length}
      />
    )}

    {/* History: one tab over two routed segments, Results (/results) and Performance (/performance). */}
    {(navView === "history" || navView === "statistics") && (
      <IstoricSection
        view={navView}
        onSelect={handleNav}
        results={<HistorySection history={history} onOpenMatch={openMatch} onGoTickets={() => handleNav("tickets")} />}
        performance={
          <StatisticsSection
            trackerSlot={trackerSlot}
            history={history}
            leagueBreakdown={userPerformanceByLeague}
            onStartPredicting={() => handleNav("home")}
            onViewResults={() => handleNav("history")}
          />
        }
      />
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

    {navView === "notifications" && (
      <NotificationsView
        userId={user?.id ?? null}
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
        freeExpired={entitlement?.freeExpired ?? false}
        trialRemainingTime={trialRemainingTime}
        tierQuotaExempt={tierQuotaExempt}
        predictCountToday={predictCountToday}
        predictLimitToday={predictLimitToday}
        dayMatchLimit={dayMatchLimit}
        logout={logout}
        activate24hTrial={activate24hTrial}
        setStatus={setStatus}
        trialBusy={trialBusy}
        setTrialBusy={setTrialBusy}
        billingBusy={billingBusy}
        setBillingBusy={setBillingBusy}
        billingConfigured={billingConfigured}
        formatRemaining={formatRemaining}
        handleNav={handleNav}
        onOpenFavourites={() => {
          setMatchesFilter("favorites");
          handleNav("matches");
        }}
      />
    )}

    {navView === "settings" && (
      <SettingsView
        prefs={prefs}
        updateFilters={updateFilters}
        setTheme={setTheme}
        onOpenLeagues={() => setIsLeaguesOpen(true)}
        downloadPersonalDataExport={downloadPersonalDataExport}
        exportBusy={exportBusy}
        onSupportSubmitted={(key) => setToast(t(key))}
      />
    )}
    </>
  );
}
