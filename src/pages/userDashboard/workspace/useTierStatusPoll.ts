import { useCallback, useEffect, useState } from "react";
import { useReferralBonusToasts } from "../../../hooks/useReferralBonusToasts";

/** How often the workspace re-reads server tier/quota state. See the effect below. */
export const TIER_STATUS_POLL_MS = 5 * 60_000;

type Args = {
  userId: string | null;
  accessToken: string | null;
  refreshTierStatus: () => Promise<unknown>;
};

/**
 * The workspace's one background timer: server tier/quota state, and the
 * referral bonus queue that rides the same cadence.
 */
export function useTierStatusPoll({ userId, accessToken, refreshTierStatus }: Args) {
  /*
    The referral bonus queue rides the workspace's existing five-minute tier-status
    cadence instead of polling on its own: a reward is not urgent enough to justify
    a second timer, and the app already pays for that one. Bumping this key is what
    tells the hook to look again.
  */
  const [bonusRefreshKey, setBonusRefreshKey] = useState(0);
  const bumpReferralBonuses = useCallback(() => setBonusRefreshKey((k) => k + 1), []);
  // Dismissal is automatic after 5s inside the hook; the cards have no close control.
  const { current: referralBonus } = useReferralBonusToasts(userId, bonusRefreshKey);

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
    if (!accessToken) return;
    const tm = setInterval(() => {
      bumpReferralBonuses();
      void refreshTierStatus();
    }, TIER_STATUS_POLL_MS);
    return () => clearInterval(tm);
  }, [accessToken, refreshTierStatus, bumpReferralBonuses]);

  return { referralBonus, bumpReferralBonuses };
}
