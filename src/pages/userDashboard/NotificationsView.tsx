/** Notifications: what happened, then where and about what the app tells you. */

import { EMAIL_ALERTS_LIVE } from "../../constants/featureGates";
import type { Dispatch, SetStateAction } from "react";
import { Link } from "react-router-dom";
import NotificationsSection from "../../components/ux/NotificationsSection";
import { useLocale } from "../../context/LocaleContext";
import Button from "../../design-system/Button";
import Card from "../../design-system/Card";
import SectionHeader from "../../design-system/SectionHeader";
import type { useUiPrefs } from "../../hooks/useUiPrefs";
import type { HistoryEntry, PredictionRow } from "../../types";
import type { deriveNotifications } from "../../utils/deriveNotifications";

import PushNotificationsCard from "../../components/ux/PushNotificationsCard";
import ReferralBonusHistory from "../../components/ux/ReferralBonusHistory";

type NotificationItems = ReturnType<typeof deriveNotifications>;

type NotificationsViewProps = {
  userId: string | null;
  notificationItems: NotificationItems;
  alertsPreview: { safe: number; value: number };
  preds: PredictionRow[];
  prefs: ReturnType<typeof useUiPrefs>["prefs"];
  openMatch: (row: PredictionRow | HistoryEntry) => void;
  history: HistoryEntry[];
  markNotificationsSeen: (ids: string[]) => void;
  /** In-app pref (useUiPrefs) — applies instantly, unlike the server-saved trio below. */
  onToggleLiveSwing: (enabled: boolean) => void;
  saveNotificationPrefs: () => void;
  notifSaveBusy: boolean;
  notifySafe: boolean;
  setNotifySafe: Dispatch<SetStateAction<boolean>>;
  notifyValue: boolean;
  setNotifyValue: Dispatch<SetStateAction<boolean>>;
  notifyEmail: boolean;
  setNotifyEmail: Dispatch<SetStateAction<boolean>>;
  notifyEmailConsent: boolean;
  setNotifyEmailConsent: Dispatch<SetStateAction<boolean>>;
};

export default function NotificationsView(props: NotificationsViewProps) {
  const {
    userId,
    notificationItems,
    alertsPreview,
    preds,
    prefs,
    openMatch,
    history,
    markNotificationsSeen,
    onToggleLiveSwing,
    saveNotificationPrefs,
    notifSaveBusy,
    notifySafe,
    setNotifySafe,
    notifyValue,
    setNotifyValue,
    notifyEmail,
    setNotifyEmail,
    notifyEmailConsent,
    setNotifyEmailConsent
  } = props;
  const { t } = useLocale();
  const alerts: { key: string; checked: boolean; onChange: (on: boolean) => void }[] = [
    { key: "dash.notifyLiveSwing", checked: prefs.notifyLiveSwing, onChange: onToggleLiveSwing },
    { key: "dash.notifyLowRisk", checked: notifySafe, onChange: setNotifySafe },
    { key: "dash.notifyValue", checked: notifyValue, onChange: setNotifyValue }
  ];
  if (EMAIL_ALERTS_LIVE) {
    alerts.push({
      key: "dash.notifyEmail",
      checked: notifyEmail,
      onChange: (on) => {
        setNotifyEmail(on);
        if (!on) setNotifyEmailConsent(false);
      }
    });
  }

  return (
    <section className="space-y-6">
      <NotificationsSection
        items={notificationItems}
        seenIds={prefs.notificationsSeenIds}
        onMarkAllSeen={() => markNotificationsSeen(notificationItems.map((n) => n.id))}
        onOpenFixture={(fixtureId) => {
          const row = preds.find((p) => Number(p.id) === fixtureId) || history.find((h) => Number(h.id) === fixtureId);
          if (row) openMatch(row);
        }}
      />

      {/* The full sentence of a referral reward the header only flashed. Nothing for accounts without one. */}
      <ReferralBonusHistory />

      <PushNotificationsCard userId={userId} />

      <Card className="space-y-3">
        <SectionHeader
          as="h2"
          size="section"
          title={t("dash.alertsTitle")}
          description={t("dash.alertsPreview", { low: alertsPreview.safe, value: alertsPreview.value })}
        />
        <div className="divide-y divide-[var(--fp-border)]">
          {alerts.map(({ key, checked, onChange }) => (
            <label key={key} className="flex min-h-14 cursor-pointer items-center justify-between gap-4 py-2 text-base text-[var(--fp-text)]">
              {t(key)}
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => onChange(e.target.checked)}
                className="h-6 w-6 shrink-0 accent-[var(--fp-accent)]"
              />
            </label>
          ))}
        </div>
        {EMAIL_ALERTS_LIVE && notifyEmail && (
          <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm text-[var(--fp-text)]">
            <input
              type="checkbox"
              checked={notifyEmailConsent}
              onChange={(e) => setNotifyEmailConsent(e.target.checked)}
              className="h-6 w-6 shrink-0 accent-[var(--fp-accent)]"
            />
            <span>
              {t("dash.emailConsent")}{" "}
              <Link to="/privacy" className="font-semibold text-[var(--fp-accent)] underline">
                {t("dash.privacyPolicy")}
              </Link>
            </span>
          </label>
        )}
        <Button loading={notifSaveBusy} onClick={() => void saveNotificationPrefs()}>
          {t("dash.saveAlerts")}
        </Button>
      </Card>
    </section>
  );
}
