import Button from "../../../design-system/Button";
import Banner from "../../../design-system/Banner";
import { hasLegacyPredictionShape } from "../helpers";
import { predictSurfaceProps } from "../../../components/ux/predictState";
import AppNews from "../../../components/news/AppNews";
import { useAuth } from "../../../hooks/useAuth";
import { PredictDone, PredictProgress } from "../../../components/ux/PredictNotices";
import { useWorkspace } from "./WorkspaceContext";

/** Busy, sync, status and re-predict notices above the active view. */
export default function WorkspaceBanners() {
  const {
    userTier,
    status,
    navView,
    doneNotice,
    dismissDoneNotice,
    predictRun,
    t,
    preds,
    rehydratedNotice,
    dateSyncBadgeUntil,
    accountBusy,
    pastDaySelected,
    predictAction
  } = useWorkspace();

  const { session } = useAuth();

  // The Account card states the end of the free days itself, in full.
  const saidByAccountCard = navView === "profile" && !predictAction.bubble && status === predictAction.reason;

  return (
    <>
    <AppNews accountCreatedAt={session?.user.created_at} />
    {predictRun && <PredictProgress run={predictRun} />}
    {accountBusy && !predictRun && (
      <span className="mb-3 inline-flex items-center gap-1 rounded-full border border-fp-accent/30 bg-[var(--fp-accent-muted)] px-2 py-1 tabular-nums text-sm text-[var(--fp-accent)]">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--fp-accent)] motion-reduce:animate-none" />
        {t("dash.loading")}
      </span>
    )}
    {dateSyncBadgeUntil > Date.now() && (
      <span className="mb-3 ml-2 inline-flex items-center gap-1 rounded-full border border-fp-success/35 bg-fp-success/10 px-2 py-1 tabular-nums text-sm text-[var(--fp-success)]">
        {t("dash.dataSynced")}
      </span>
    )}
    {status && !saidByAccountCard && (
      <Banner tone="info" live="status" className="mb-3 font-semibold">
        {status}
      </Banner>
    )}
    {doneNotice && <PredictDone key={doneNotice} message={doneNotice} onDismiss={dismissDoneNotice} />}
    {rehydratedNotice && (
      <Banner tone="info" className="mb-3 !text-sm">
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
    </>
  );
}
