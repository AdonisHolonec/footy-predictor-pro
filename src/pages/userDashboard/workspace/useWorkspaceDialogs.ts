import { useState } from "react";
import type { UpgradeTier } from "../../../design-system/UpgradePrompt";
import { usePushNotifications } from "../../../hooks/usePushNotifications";
import { usePushPrompt } from "../../../hooks/usePushPrompt";
import type { PredictionRow, User } from "../../../types";
import { shouldShowOnboarding } from "../helpers";
import { usePostLoginReferralInvite } from "../usePostLoginReferralInvite";

export type UpgradePromptState = { feature: string; requiredTier: UpgradeTier } | null;

type Args = {
  user: User | null;
  session: { access_token?: string | null } | null;
  /** A match has been opened before, and none is open now: the first pick comes before any request of ours. */
  mayAsk: boolean;
  /** Toast shown when the post-login referral invitation is accepted. */
  onReferralAccepted: () => void;
  /** Toast shown when the arrival prompt turns push notifications on. */
  onPushEnabled: () => void;
};

/**
 * Every workspace dialog's open state, in one place.
 *
 * They live together because of one rule: the push-notification arrival prompt
 * waits until the referral invitation, the Predict promo, a prediction report
 * and onboarding are all out of the way, and until a first match was opened. Split across hooks, that rule would
 * have to read state it does not own.
 *
 * Hook order inside is the order the dashboard used before extraction, so the
 * effects of the referral invite and the push hooks still run in the same
 * sequence relative to the rest of the workspace.
 */
export function useWorkspaceDialogs({ user, session, mayAsk, onReferralAccepted, onPushEnabled }: Args) {
  // Support and Feedback are owned by SupportEntry inside SettingsView; only the
  // prediction report stays here, because it is opened from a card in a list.
  const [reportRow, setReportRow] = useState<PredictionRow | null>(null);
  /*
    The referral promo shown while a Predict run loads. Opened by the EXPLICIT
    press — the `run` of the shared Predict action — and by nothing else.
  */
  const [predictPromoOpen, setPredictPromoOpen] = useState(false);
  /*
    THE POST-LOGIN INVITATION: the pending `?ref=` code, asked about once per
    signed-in user through the shared claim hook. Not coupled to Predict.
  */
  const referralInvite = usePostLoginReferralInvite({
    userId: user?.id ?? null,
    accessToken: session?.access_token ?? null,
    onAccepted: onReferralAccepted
  });
  /*
    Arrival prompt for push notifications: waits for onboarding and the other
    arrival dialogs to be out of the way; "later" snoozes it for 14 days.
  */
  const push = usePushNotifications(user?.id ?? null);
  const pushPrompt = usePushPrompt({
    userId: user?.id ?? null,
    status: push.status,
    blocked: !mayAsk || referralInvite.open || predictPromoOpen || reportRow !== null || shouldShowOnboarding(user),
    onEnabled: onPushEnabled
  });
  const [perfCounterModalOpen, setPerfCounterModalOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [upgradePrompt, setUpgradePrompt] = useState<UpgradePromptState>(null);

  return {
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
  };
}
