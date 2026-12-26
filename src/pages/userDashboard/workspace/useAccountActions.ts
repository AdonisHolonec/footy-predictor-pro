import { EMAIL_ALERTS_LIVE } from "../../../constants/featureGates";
import { SAFE_CONFIDENCE } from "../../../../server-utils/predictionDisplayGate.js";
import { useEffect, useState } from "react";
import { loadBillingConfig } from "../../../services/billingService";
import type { PredictionRow, User } from "../../../types";
import { useLocale } from "../../../context/LocaleContext";
import { beatsMinimumPrice } from "../../../utils/priceComparison";

type NotificationPrefsPatch = Partial<{
  safe: boolean;
  value: boolean;
  email: boolean;
  emailConsentAcknowledged?: boolean;
}>;

type Args = {
  user: User | null;
  session: { access_token?: string | null } | null;
  preds: PredictionRow[];
  setStatus: (message: string) => void;
  updateNotificationPreferences: (prefs: NotificationPrefsPatch) => Promise<unknown>;
};

/**
 * The Account area's state: the notification-preferences draft, the alert
 * preview, trial/billing/export busy flags and the billing configuration.
 *
 * Its effects read only the user, the predictions and the billing service, and
 * nothing else in the workspace reads what they write except through the values
 * returned here — so grouping them changes no observable ordering.
 */
export function useAccountActions({ user, session, preds, setStatus, updateNotificationPreferences }: Args) {
  const { t } = useLocale();
  const [notifySafe, setNotifySafe] = useState<boolean>(user?.notificationPrefs?.safe ?? true);
  const [notifyValue, setNotifyValue] = useState<boolean>(user?.notificationPrefs?.value ?? true);
  const [notifyEmail, setNotifyEmail] = useState<boolean>(user?.notificationPrefs?.email ?? false);
  const [alertsPreview, setAlertsPreview] = useState<{ safe: number; value: number }>({ safe: 0, value: 0 });
  const [notifyEmailConsent, setNotifyEmailConsent] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [notifSaveBusy, setNotifSaveBusy] = useState(false);
  const [trialBusy, setTrialBusy] = useState<"premium" | "ultra" | null>(null);
  const [billingBusy, setBillingBusy] = useState<"premium" | "ultra" | "portal" | null>(null);
  const [billingConfigured, setBillingConfigured] = useState(false);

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
    setNotifySafe(user?.notificationPrefs?.safe ?? true);
    setNotifyValue(user?.notificationPrefs?.value ?? true);
    setNotifyEmail(user?.notificationPrefs?.email ?? false);
  }, [user?.id, user?.notificationPrefs?.safe, user?.notificationPrefs?.value, user?.notificationPrefs?.email]);

  useEffect(() => {
    if (!user?.id) return;
    setNotifyEmailConsent(Boolean(user.emailNotificationsConsentedAt && user.notificationPrefs?.email));
  }, [user?.id, user?.emailNotificationsConsentedAt, user?.notificationPrefs?.email]);

  useEffect(() => {
    const safeCount = preds.filter((row) => !row.insufficientData && Number(row.recommended?.confidence) >= SAFE_CONFIDENCE).length;
    const valueCount = preds.filter(beatsMinimumPrice).length;
    setAlertsPreview({ safe: safeCount, value: valueCount });
  }, [preds]);

  async function saveNotificationPrefs() {
    if (EMAIL_ALERTS_LIVE && notifyEmail && !notifyEmailConsent) {
      setStatus(t("account.emailConsentNeeded"));
      return;
    }
    setNotifSaveBusy(true);
    try {
      await updateNotificationPreferences({
        safe: notifySafe,
        value: notifyValue,
        // Not offered: leave the saved choice and its consent date alone.
        ...(EMAIL_ALERTS_LIVE ? { email: notifyEmail, emailConsentAcknowledged: notifyEmail ? true : undefined } : {})
      });
      setStatus(t("account.alertsSaved"));
    } catch (error) {
      setStatus((error as { message?: string })?.message || t("account.alertsFailed"));
    } finally {
      setNotifSaveBusy(false);
    }
  }

  async function downloadPersonalDataExport() {
    if (!session?.access_token) {
      setStatus(t("account.exportNoSession"));
      return;
    }
    setExportBusy(true);
    try {
      const res = await fetch(`/api/fixtures?gdprExport=1`, {
        headers: { Authorization: `Bearer ${session.access_token}` }
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(typeof json?.error === "string" ? json.error : t("account.exportFailed"));
      }
      const blob = new Blob([JSON.stringify(json, null, 2)], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `footy-date-personale-${user?.id?.slice(0, 8) ?? "user"}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatus(t("account.exportDone"));
    } catch (error: unknown) {
      setStatus(error instanceof Error ? error.message : t("account.exportFailed"));
    } finally {
      setExportBusy(false);
    }
  }

  /** Any account action in flight — one input to the workspace's loading pill. */
  const accountBusy = trialBusy !== null || billingBusy !== null || exportBusy || notifSaveBusy;

  return {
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
  };
}
