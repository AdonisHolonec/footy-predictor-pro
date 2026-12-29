/**
 * Account: who you are, your plan, and your invitations. How the app looks and
 * behaves lives in Settings; what it tells you, in Notifications.
 */

import type { Dispatch, SetStateAction } from "react";
import type { AppNavView } from "../../components/ux/appNav";
import PricingCampaignBanner, { PlanCampaignPrice } from "../../components/ux/PricingCampaignBanner";
import { useLocale } from "../../context/LocaleContext";
import { countOf } from "../../utils/countWords";
import SectionHeader from "../../design-system/SectionHeader";
import Button from "../../design-system/Button";
import Card from "../../design-system/Card";
import ReferralCard from "../../components/ux/ReferralCard";
import DisplayNameCard from "../../components/ux/DisplayNameCard";
import type { useAuth } from "../../hooks/useAuth";
import { NavIcon } from "../../components/ux/navIcons";
import { openBillingPortal, startCheckout } from "../../services/billingService";
import SupportEntry from "../../components/support/SupportEntry";
import { CONTACT_EMAIL, contactLink } from "../../constants/contact";
import { SUBSCRIPTIONS_TEMPORARILY_DISABLED } from "../../constants/featureGates";

type AuthState = ReturnType<typeof useAuth>;

type ProfileViewProps = {
  user: AuthState["user"];
  userTier: AuthState["userTier"];
  isSubscriptionExpired: AuthState["isSubscriptionExpired"];
  freeExpired: boolean;
  trialRemainingTime: AuthState["trialRemainingTime"];
  tierQuotaExempt: AuthState["tierQuotaExempt"];
  predictCountToday: AuthState["predictCountToday"];
  predictLimitToday: AuthState["predictLimitToday"];
  dayMatchLimit: number | null;
  logout: AuthState["logout"];
  activate24hTrial: AuthState["activate24hTrial"];
  setStatus: Dispatch<SetStateAction<string>>;
  trialBusy: "premium" | "ultra" | null;
  setTrialBusy: Dispatch<SetStateAction<"premium" | "ultra" | null>>;
  billingBusy: "premium" | "ultra" | "portal" | null;
  setBillingBusy: Dispatch<SetStateAction<"premium" | "ultra" | "portal" | null>>;
  billingConfigured: boolean;
  formatRemaining: (ms: number) => string;
  handleNav: (view: AppNavView) => void;
  /** Opens Matches on the favourites segment. */
  onOpenFavourites: () => void;
};

const trialUsed = (user: AuthState["user"], tier: "premium" | "ultra") =>
  Boolean(tier === "premium" ? user?.premium_trial_activated_at : user?.ultra_trial_activated_at);

export default function ProfileView(props: ProfileViewProps) {
  const {
    user,
    userTier,
    isSubscriptionExpired,
    freeExpired,
    trialRemainingTime,
    tierQuotaExempt,
    predictCountToday,
    predictLimitToday,
    dayMatchLimit,
    logout,
    activate24hTrial,
    setStatus,
    trialBusy,
    setTrialBusy,
    billingBusy,
    setBillingBusy,
    billingConfigured,
    formatRemaining,
    handleNav,
    onOpenFavourites
  } = props;
  const { t } = useLocale();
  // Free reads what is already calculated, so it has no runs to count.
  const showQuota = !tierQuotaExempt && userTier !== "free" && predictLimitToday != null;
  const trials = (["premium", "ultra"] as const).filter((tier) => tier !== userTier && userTier !== "ultra" && !trialUsed(user, tier));
  const running = (["premium", "ultra"] as const)
    .map((tier) => ({ tier, ms: tier === "premium" ? trialRemainingTime.premiumMs : trialRemainingTime.ultraMs }))
    .filter(({ ms }) => ms > 0);

  const go = async (key: "premium" | "ultra" | "portal", open: () => Promise<string>) => {
    setBillingBusy(key);
    try {
      window.location.href = await open();
    } catch (e: unknown) {
      setStatus(e instanceof Error ? e.message : t("account.billingFailed"));
      setBillingBusy(null);
    }
  };
  const startTrial = async (tier: "premium" | "ultra") => {
    setTrialBusy(tier);
    try {
      await activate24hTrial(tier);
      setStatus(t("account.trial.started", { tier: t(`account.header.tier.${tier}`) }));
    } catch (e: unknown) {
      setStatus(e instanceof Error ? e.message : t("account.trial.failed"));
    } finally {
      setTrialBusy(null);
    }
  };

  return (
        <section className="space-y-6">
          <header>
            <SectionHeader as="h1" size="page" title={t("nav.account")} />
          </header>

          {/* Who you are, on which plan, and what is left of today. */}
          <div className="rounded-[var(--fp-radius-lg)] bg-[var(--fp-accent)] p-5 text-[var(--fp-on-accent)] shadow-fp" data-testid="account-summary">
            <div className="flex items-center gap-3.5">
              <span aria-hidden className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-[var(--fp-on-accent)] font-display text-2xl font-extrabold text-[var(--fp-accent)]">
                {(user?.email?.[0] || "?").toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="font-display text-xl font-extrabold leading-tight">{t("account.header.planAria", { tier: t(`account.header.tier.${userTier}`) })}</p>
                <p className="mt-0.5 text-base [overflow-wrap:anywhere]">{user?.email}</p>
              </div>
            </div>
            {!freeExpired && dayMatchLimit != null && (
              <p className="mt-5 text-base">{t("account.dayMatches", { matches: countOf(dayMatchLimit, "matches", t) })}</p>
            )}
            {showQuota && (
              <div className="mt-2">
                <p className="text-base">
                  {t("account.quotaToday")}{" "}
                  <strong className="font-extrabold tabular-nums">{t("account.quotaCount", { used: predictCountToday, limit: predictLimitToday })}</strong>
                </p>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-[color-mix(in_srgb,currentColor_25%,transparent)]" aria-hidden>
                  <div
                    className="h-full rounded-full bg-current"
                    style={{ width: `${Math.max(0, Math.min(100, (predictCountToday / predictLimitToday) * 100))}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <nav aria-label={t("nav.account")} className="overflow-hidden rounded-[var(--fp-radius-lg)] bg-[var(--fp-bg-card)] shadow-fp-sm">
            <ul className="divide-y divide-[var(--fp-border)]">
              {(
                [
                  ["matches", t("account.favouriteMatches"), onOpenFavourites],
                  ["notifications", t("nav.notifications"), () => handleNav("notifications")],
                  ["settings", t("nav.settings"), () => handleNav("settings")]
                ] as const
              ).map(([icon, label, open]) => (
                <li key={icon}>
                  <button
                    type="button"
                    onClick={open}
                    className="flex min-h-14 w-full items-center gap-3 px-4 text-left text-base font-semibold text-[var(--fp-text)] transition-colors duration-fp ease-fp hover-fine:bg-[var(--fp-bg-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--fp-accent)]"
                  >
                    <span className="text-[var(--fp-accent)]"><NavIcon id={icon} /></span>
                    <span className="flex-1">{label}</span>
                    <span aria-hidden className="text-2xl leading-none text-[var(--fp-text-muted)]">›</span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          {!tierQuotaExempt && (
            <Card id="upgrade" className="scroll-mt-28 space-y-3" data-testid="subscription-card">
              <h2 className="font-display text-[length:var(--fp-section)] font-bold text-[var(--fp-text)]">{t("dash.subscription")}</h2>
              {(isSubscriptionExpired || freeExpired) && (
                <p className="rounded-[var(--fp-radius-sm)] bg-fp-danger/10 px-3 py-2.5 text-base font-semibold text-[var(--fp-danger)]">
                  {t(isSubscriptionExpired ? "dash.subscriptionExpired" : "dash.freeExpired")}
                </p>
              )}
              {SUBSCRIPTIONS_TEMPORARILY_DISABLED ? (
                /*
                  TEMPORARY PRODUCT GATE, see constants/featureGates.ts. No price and
                  no purchase control is rendered while it is on: something you cannot
                  buy is not shown blurred behind a message. The gate is not
                  entitlement; the plan above stays the account's real plan.
                */
                <div className="space-y-3" data-testid="subscription-gate">
                  <p className="text-base font-semibold text-[var(--fp-text)]">{t("account.subscriptionUnavailable.title")}</p>
                  <p className="text-base text-[var(--fp-text-muted)]">
                    {t("account.subscriptionUnavailable.message")}{" "}
                    <a href={contactLink(t("dash.subscription"))} className="font-semibold text-[var(--fp-accent)] underline underline-offset-4 [overflow-wrap:anywhere]">
                      {CONTACT_EMAIL}
                    </a>
                  </p>
                  <SupportEntry variant="cta" label={t("account.subscriptionUnavailable.cta")} />
                </div>
              ) : (
                <div className="space-y-3" data-testid="subscription-content">
                  <p className="text-base text-[var(--fp-text-muted)]">{t("dash.subscriptionSub")}</p>
                  <PricingCampaignBanner />
                  <div className="grid gap-3 sm:grid-cols-2">
                    {(["premium", "ultra"] as const).map((tier) => (
                      <div key={tier} className="rounded-[var(--fp-radius-sm)] bg-[var(--fp-bg-muted)] p-3">
                        <p className="text-base font-bold text-[var(--fp-text)]">{t(`account.header.tier.${tier}`)}</p>
                        <PlanCampaignPrice tier={tier} />
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button disabled={!billingConfigured || billingBusy !== null} loading={billingBusy === "premium"} onClick={() => void go("premium", () => startCheckout("premium"))}>
                      {t("pricing.subscribePremium")}
                    </Button>
                    <Button variant="secondary" disabled={!billingConfigured || billingBusy !== null} loading={billingBusy === "ultra"} onClick={() => void go("ultra", () => startCheckout("ultra"))}>
                      {t("pricing.subscribeUltra")}
                    </Button>
                    <Button variant="ghost" disabled={!billingConfigured || billingBusy !== null} loading={billingBusy === "portal"} onClick={() => void go("portal", openBillingPortal)}>
                      {t("dash.manageBilling")}
                    </Button>
                  </div>
                  {!billingConfigured && <p className="text-sm text-[var(--fp-text-muted)]">{t("dash.stripeMissing")}</p>}
                </div>
              )}
            </Card>
          )}

          {/* Only what this account can still try, or is trying now. */}
          {!tierQuotaExempt && (trials.length > 0 || running.length > 0) && (
            <Card className="space-y-3" data-testid="trial-card">
              <SectionHeader as="h2" size="section" title={t("dash.trial24h")} description={t("dash.trial24hSub")} />
              {running.map(({ tier, ms }) => (
                <p key={tier} className="text-base font-semibold text-[var(--fp-text)]">
                  {t(tier === "premium" ? "dash.trialPremiumActive" : "dash.trialUltraActive")}:{" "}
                  <span className="tabular-nums">{formatRemaining(ms)}</span>
                </p>
              ))}
              {running.length === 0 && (
                <div className="flex flex-wrap gap-2">
                  {trials.map((tier) => (
                    <Button key={tier} variant="secondary" disabled={trialBusy !== null} loading={trialBusy === tier} onClick={() => void startTrial(tier)}>
                      {t(tier === "premium" ? "dash.trialActivatePremium" : "dash.trialActivateUltra")}
                    </Button>
                  ))}
                </div>
              )}
            </Card>
          )}

          {/* PR3d2: between billing and preferences — referral is an account concern
              adjacent to plan and bonus time, not a workspace feature. */}
          {/* Immediately above the referral card: the name is only meaningful
              because of referrals, and this is where a user goes looking for it. */}
          <DisplayNameCard userId={user?.id ?? null} />

          <ReferralCard userId={user?.id ?? null} />

          <Button variant="danger" className="w-full sm:w-auto" onClick={() => void logout()}>
            {t("dash.logout")}
          </Button>
        </section>
  );
}