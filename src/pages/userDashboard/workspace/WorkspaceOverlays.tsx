import { lazy, Suspense } from "react";
import LeaguePanel from "../../../components/LeaguePanel";
import PerformanceCounterModal from "../../../components/PerformanceCounterModal";
import CommandPalette from "../../../components/ux/CommandPalette";
import OnboardingCarousel from "../../../components/ux/OnboardingCarousel";
import { ELITE_LEAGUES, ELITE_LEAGUE_META } from "../../../constants/appConstants";
import Button from "../../../design-system/Button";
import Toast from "../../../design-system/Toast";
import { REFERRAL_CARD_ID } from "../../../components/ux/ReferralCard";
import UpgradePrompt from "../../../design-system/UpgradePrompt";
import Overlay from "../../../design-system/Overlay";
import { hashColor } from "../../../utils/appUtils";
import { shouldShowOnboarding } from "../helpers";
import ReportPredictionDialog from "../../../components/support/ReportPredictionDialog";
import PredictPromoDialog from "../../../components/ux/PredictPromoDialog";
import ReferralInviteDialog from "../../../components/ux/ReferralInviteDialog";
import PushPromptDialog from "../../../components/ux/PushPromptDialog";
import MatchModalErrorBoundary, { MatchDetailUnavailable } from "../../../components/matchModal/MatchModalErrorBoundary";
import { useWorkspace } from "./WorkspaceContext";

// The modal is the keystone split: it renders only when a match is opened, it is
// imported nowhere else, and five heavy panels ride in its static subtree. Making
// it lazy is what lets the panel splits below actually take effect.
const MatchModal = lazy(() => import("../../../components/MatchModal"));

/** Every modal, dialog, drawer and toast the workspace can raise. */
export default function WorkspaceOverlays() {
  const {
    user,
    userTier,
    session,
    markOnboardingComplete,
    isLeaguesOpen,
    setIsLeaguesOpen,
    setSelectedMatch,
    leagueCatalogStatus,
    selectedLeagueIds,
    setSelectedLeagueIdsLimited,
    searchLeague,
    setSearchLeague,
    leaguesSorted,
    allCatalogLeagueIds,
    toast,
    setToast,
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
    setOnboardingAutoPredict,
    setNavView,
    t,
    prefs,
    toggleWatchlist,
    updateFilters,
    isWatched,
    canShowSpecialBet,
    userPerformanceByLeague,
    historySearchLabels,
    modalMatch,
    modalDetailError,
    awaitingDetail,
    preds,
    predictAction,
    openMatch,
    handleNav,
    navigateAndReveal
  } = useWorkspace();

  return (
    <>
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
    </>
  );
}
