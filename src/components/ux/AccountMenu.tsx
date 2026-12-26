import { useId, useState } from "react";
import Overlay from "../../design-system/Overlay";
import IconButton from "../../design-system/IconButton";
import { useLocale } from "../../context/LocaleContext";
import { ACCOUNT_NAV_ITEMS, isAccountView, type AppNavView } from "./appNav";
import { NavIcon } from "./navIcons";
import type { UserTier } from "../../types";

type Props = {
  activeNav: AppNavView;
  onNavigate: (view: AppNavView) => void;
  /** Awaited: the sheet stays open and busy until it settles, so it cannot fire twice. */
  onLogout: () => Promise<unknown>;
  /** The signed-in address: the avatar initial and the sheet's identity line. */
  email: string | null | undefined;
  /**
   * Notifications the user has not seen (countUnseenNotifications). Notifications
   * live behind the avatar now, so the avatar carries the dot that says so.
   */
  unseenNotifications?: number;
  /**
   * The EFFECTIVE plan (entitlement), drawn as a ring round the avatar. Below
   * 360px the plan card yields its place in the bar, so the ring is what keeps
   * the plan visible at every width (navigation step 4).
   */
  tier?: UserTier | null;
  /** Present only for administrators: the way back to the panel. */
  onOpenAdmin?: () => void;
};

/** The same tier inks the plan card uses (tokens.css), as a 2px ring. */
const TIER_RING: Record<UserTier, string> = {
  free: "ring-2 ring-[var(--fp-tier-free)]",
  premium: "ring-2 ring-[var(--fp-tier-premium)]",
  ultra: "ring-2 ring-[var(--fp-tier-ultra)]"
};

/** Small counts read exactly; past nine the exact number stops mattering. */
const badgeText = (n: number) => (n > 9 ? "9+" : String(n));

function initialOf(email: string | null | undefined): string {
  const first = String(email ?? "").trim().charAt(0);
  return first ? first.toLocaleUpperCase() : "?";
}

const rowClass =
  "flex min-h-[var(--fp-touch)] w-full items-center gap-3 rounded-[var(--fp-radius-sm)] px-3 text-left text-sm transition-colors duration-fp ease-fp hover-fine:bg-[var(--fp-bg-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--fp-accent)]";

/**
 * The header avatar and the account sheet behind it (4-tab IA, PR C).
 *
 * Account, Notifications and Settings left the tab bar: they are places you
 * visit, not places you work in, and the bar now holds only the four working
 * tabs. The sheet is the same Overlay "drawer" the league filter uses (a
 * bottom sheet on phones, a right-hand panel from `sm` up), so focus trap,
 * Escape, scroll lock and focus restore are the shared engine's, not new code.
 *
 * Navigation goes through the same `onNavigate` as the tabs, so the routed
 * views and their slugs are unchanged; this component only adds a way in.
 */
export default function AccountMenu({
  activeNav,
  onNavigate,
  onLogout,
  email,
  unseenNotifications = 0,
  tier = null,
  onOpenAdmin
}: Props) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const titleId = useId();
  const isActive = isAccountView(activeNav);
  const initial = initialOf(email);
  const current = ACCOUNT_NAV_ITEMS.find((item) => item.id === activeNav);
  // No tab is aria-current on an account view, so the avatar names where you are.
  const hasUnseen = unseenNotifications > 0;
  const buttonLabel = [
    current ? `${t("shell.accountMenu")} — ${t(current.labelKey)}` : t("shell.accountMenu"),
    tier ? t("account.header.planAria", { tier: t(`account.header.tier.${tier}`) }) : null,
    hasUnseen ? t("shell.unreadNotifications", { n: unseenNotifications }) : null
  ]
    .filter(Boolean)
    .join(" · ");

  const logout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await onLogout();
      setOpen(false);
    } catch {
      // useAuth already surfaced the error; leave the sheet open to retry.
    } finally {
      setLoggingOut(false);
    }
  };

  const go = (view: AppNavView) => {
    setOpen(false);
    onNavigate(view);
  };

  return (
    <>
      <IconButton
        aria-label={buttonLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-testid="account-button"
        data-active={isActive ? "true" : "false"}
        size="sm"
        shape="round"
        variant="ghost"
        onClick={() => setOpen(true)}
        /* 36px in the row (it is measured against 320px), 44px to the thumb. */
        className="relative shrink-0 before:absolute before:-inset-1 before:content-['']"
      >
        <span
          data-testid="account-avatar-face"
          data-tier={tier ?? undefined}
          className={`flex h-8 w-8 items-center justify-center rounded-full font-display text-sm font-bold ring-offset-2 ring-offset-[var(--fp-bg-card)] transition-colors duration-fp ease-fp ${
            isActive ? "bg-[var(--fp-accent)] text-[var(--fp-on-accent)]" : "bg-[var(--fp-accent-muted)] text-[var(--fp-accent)]"
          } ${tier ? TIER_RING[tier] : ""}`}
        >
          {initial}
        </span>
        {hasUnseen ? (
          <span
            data-testid="account-unread-dot"
            className="absolute right-0.5 top-0.5 h-2.5 w-2.5 rounded-full bg-[var(--fp-live)] ring-2 ring-[var(--fp-bg-card)]"
          />
        ) : null}
      </IconButton>

      <Overlay
        open={open}
        onClose={() => setOpen(false)}
        presentation="drawer"
        closeOnBackdrop
        busy={loggingOut}
        zClassName="z-[var(--fp-z-drawer)]"
        aria-labelledby={titleId}
        backdropClassName="bg-fp-navy/30 backdrop-blur-[1px]"
        panelClassName="w-full sm:max-w-sm rounded-t-[var(--fp-radius-lg)] border border-[var(--fp-border)] bg-[var(--fp-bg-card)] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-fp-lg sm:h-full sm:rounded-none sm:border-l sm:pb-4"
      >
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--fp-accent-muted)] font-display text-base font-bold text-[var(--fp-accent)]"
          >
            {initial}
          </span>
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="font-display text-base font-semibold text-[var(--fp-text)]">
              {t("shell.accountMenuTitle")}
            </h2>
            {email ? <p className="truncate text-xs text-[var(--fp-text-muted)]">{email}</p> : null}
          </div>
          <IconButton aria-label={t("dash.close")} variant="ghost" shape="round" onClick={() => setOpen(false)}>
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </IconButton>
        </div>

        <ul className="mt-4 flex flex-col gap-1">
            {ACCOUNT_NAV_ITEMS.map((item) => {
              const current = activeNav === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => go(item.id)}
                    aria-current={current ? "page" : undefined}
                    className={`${rowClass} font-semibold ${
                      current ? "bg-[var(--fp-accent-muted)] text-[var(--fp-accent)]" : "text-[var(--fp-text)]"
                    }`}
                  >
                    <NavIcon id={item.id} />
                    <span className="flex-1">{t(item.labelKey)}</span>
                    {item.id === "notifications" && hasUnseen ? (
                      <span
                        data-testid="account-unread-count"
                        aria-label={t("shell.unreadNotifications", { n: unseenNotifications })}
                        className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--fp-live)] px-1.5 font-mono text-[11px] font-bold leading-none text-[var(--fp-on-live)]"
                      >
                        {badgeText(unseenNotifications)}
                      </span>
                    ) : null}
                    <svg aria-hidden="true" className="h-4 w-4 text-[var(--fp-text-muted)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                      <path d="m9 6 6 6-6 6" />
                    </svg>
                  </button>
                </li>
              );
            })}
            {onOpenAdmin ? (
              <li>
                <button type="button" onClick={onOpenAdmin} className={`${rowClass} font-semibold text-[var(--fp-text)]`}>
                  <svg aria-hidden="true" className="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                    <path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5" />
                  </svg>
                  <span className="flex-1">{t("shell.adminPanel")}</span>
                </button>
              </li>
            ) : null}
        </ul>

        <div className="mt-3 border-t border-[var(--fp-border)] pt-3">
          <button
            type="button"
            onClick={() => void logout()}
            disabled={loggingOut}
            aria-busy={loggingOut}
            className={`${rowClass} font-bold text-[var(--fp-danger)] disabled:cursor-wait disabled:opacity-60`}
          >
            <svg aria-hidden="true" className="h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
              <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10" />
            </svg>
            {t("dash.logout")}
          </button>
        </div>
      </Overlay>
    </>
  );
}
