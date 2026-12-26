import type { ReactNode } from "react";
import PredictCta from "./PredictCta";
import DaySelector from "./DaySelector";
import type { PredictAction } from "./predictState";
import Tooltip from "../../design-system/Tooltip";
import { useLocale } from "../../context/LocaleContext";
import { PRIMARY_NAV_ITEMS, navTabFor, type AppNavView } from "./appNav";
import { NavIcon } from "./navIcons";

type Props = {
  activeNav: AppNavView;
  /** Forwarded to DaySelector — see its `forecastableDates`. */
  forecastableDates?: readonly string[];
  /** Forwarded to DaySelector — a plan-locked future day was activated. */
  onLockedDay?: (iso: string) => void;
  /** False hides the day strip on a day-scoped view; Today opens it from its own calendar button. */
  dayStripOpen?: boolean;
  onNavigate: (view: AppNavView) => void;
  date: string;
  onDateChange: (date: string) => void;
  /** Generate new predictions (quota). The one action that stays in the chrome. */
  /**
   * The shared Predict contract, built by the page. The shell renders it and
   * never recomputes it — see predictState.ts.
   */
  predictAction?: PredictAction;
  /** In-play fixtures right now — a count badge on Matches, never a destination. */
  liveCount?: number;
  /**
   * Permanent status/action content for the chrome — the plan card and referral
   * CTA. A SLOT rather than props, so the shell keeps knowing nothing about
   * entitlement: the dashboard already holds that state and renders it here.
   */
  statusSlot?: ReactNode;
  /**
   * Compact activity badge, rendered in its own mobile row BELOW the bar.
   *
   * Its own slot rather than more content inside `statusSlot`: that slot is the
   * plan card and referral CTA, it is `ml-auto` (so it lives at the RIGHT end of
   * the bar), and it is the zone documented as already overflowing at 390px.
   * Keeping them apart in the API is what stops the badge drifting back into the
   * 56px row the next time someone edits this file — which is exactly where it
   * started, and exactly why it did not fit.
   */
  activitySlot?: ReactNode;
  /**
   * The referral campaign strip, rendered BELOW the 56px bar.
   *
   * A separate slot rather than more content inside `statusSlot`, because the
   * two are different kinds of thing and the distinction is the whole point of
   * this layout: the bar is functional chrome — brand, date, plan, Predict —
   * and the campaign is an engagement surface that must not compete with it
   * for a 390px row. Keeping them apart in the API is what stops the campaign
   * drifting back into the bar the next time someone edits this file.
   */
  campaignSlot?: ReactNode;
  /**
   * The header avatar that opens the account sheet (4-tab IA, PR C): Account,
   * Notifications and Settings live there, not in the tab bar. A slot so the
   * shell stays ignorant of who is signed in.
   */
  accountSlot?: ReactNode;
  children: ReactNode;
};

/**
 * Consumer chrome (UX-B).
 *
 * One sticky bar, ≤ 56 px: brand · browsed date · Predict, plus — on desktop —
 * the primary tabs. The bottom bar on mobile carries the SAME tabs in the
 * same order, icon + label, 44 px+ targets. Account, Notifications and Settings
 * sit behind the avatar at the end of the bar (`accountSlot`); search, leagues,
 * refresh and the date range moved to Matches, where the list they act on lives.
 *
 * Today · Matches · Tickets · History — one name per concept,
 * the same on both bars. Live is a segment of Matches, shown here only as a
 * count. The command palette is a shortcut, never the way in.
 */
/** The only views the day strip belongs to: both are scoped to a single day. */
const DAY_SCOPED_VIEWS = new Set<AppNavView>(["home", "matches"]);

export default function ConsumerShell({
  activeNav,
  forecastableDates,
  onLockedDay,
  dayStripOpen = true,
  onNavigate,
  date,
  onDateChange,
  predictAction,
  liveCount = 0,
  statusSlot,
  activitySlot,
  campaignSlot,
  accountSlot,
  children
}: Props) {
  const { t } = useLocale();
  const activeTab = navTabFor(activeNav);
  /*
    Pressing the tab you are on takes you back to the top of that page — the
    reflex every large mobile app has (navigation step 5). It does NOT
    navigate, so an open segment stays open (Statistici stays Statistici).
    Reduced motion jumps instead of gliding.
  */
  const pressTab = (tab: AppNavView) => {
    if (tab !== activeTab) {
      onNavigate(tab);
      return;
    }
    const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  };

  const railBtn =
    "flex h-9 items-center gap-1.5 rounded-[var(--fp-radius-sm)] px-2.5 text-xs font-semibold transition-colors hover-fine:bg-[var(--fp-accent-muted)] hover-fine:text-[var(--fp-accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--fp-accent)]";

  const desktopNav = (
    <nav className="hidden items-center gap-0.5 lg:flex" aria-label={t("nav.primary")}>
      {PRIMARY_NAV_ITEMS.map((item) => {
        const label = t(item.labelKey);
        const isActive = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => pressTab(item.id)}
            aria-current={isActive ? "page" : undefined}
            data-nav={item.id}
            className={`${railBtn} ${
              isActive ? "bg-[var(--fp-accent-muted)] text-[var(--fp-accent)]" : "text-[var(--fp-text-muted)]"
            }`}
          >
            <NavIcon id={item.id} />
            <span>{label}</span>
            {item.id === "matches" && liveCount > 0 && (
              <span
                className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--fp-live)] px-1 font-mono text-[10px] font-bold leading-none text-[var(--fp-on-live)]"
                aria-label={t("nav.liveCount", { n: liveCount })}
              >
                {liveCount}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[var(--fp-bg)] text-[var(--fp-text)]">
      <header className="sticky top-0 z-40 border-b border-[var(--fp-border)] bg-fp-bg-card/95 shadow-fp-sm backdrop-blur-md">
        <div
          data-testid="context-bar"
          /* gap kept in step with PlanHeaderStrip's: see the note there. */
          /*
            gap-1.5 below sm, not gap-2. At 390 the sum of every zone's
            min-content width came to ~395px against 366px of usable row, and
            the referral card paid for it by overflowing its own wrapper into
            this gap — 3.5px clear of the Predict button, no overlap, but only
            by accident. Six pixels of gap is the cheapest lever the priority
            order allows: it costs no fixed copy, no brand characters and no
            type size, and the spec names padding before typography.
          */
          className="mx-auto flex h-14 max-w-[var(--fp-container)] items-center gap-1.5 px-3 sm:gap-2.5 sm:px-6 lg:px-8"
        >
          {/*
            The brand column. The date used to stack under the wordmark here, as a
            28px input; it is now the day strip directly below the bar (see
            DaySelector below and DESIGN.md), where a real day control fits.
          */}
          {/*
            min-w-[6.5rem], not min-w-0.

            min-w-0 let this column shrink to nothing, which made the BRAND the
            first thing the row sacrificed — "F…" — while a dynamic invitee name
            beside it kept a fixed width. The stated priority is the reverse:
            brand first, dynamic name last. The floor is the width the wordmark
            actually needs, so the truncate below is a backstop now rather than
            the row's normal behaviour, and the referral card yields instead.
          */}
          <div className="flex min-w-[6.5rem] shrink flex-col justify-center gap-0.5 overflow-hidden">
            <button
              type="button"
              onClick={() => onNavigate("home")}
              title={t("nav.today")}
              className="min-w-0 truncate text-left font-display text-sm font-bold leading-none tracking-tight text-[var(--fp-text)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--fp-accent)] sm:text-base"
              aria-label={t("shell.brandAria")}
            >
              Footy<span className="text-[var(--fp-accent)]">Predictor</span>
            </button>
          </div>

          {desktopNav}

          {/* The cards sit on the same line now — the stacked brand/date made room. */}
          {/*
            shrink-0: the cards size themselves to their own content and must
            not be squeezed past it — letting this wrapper shrink slid the
            referral card underneath Predict at 390px. The brand column, which
            is min-w-0 and truncates, absorbs a narrow viewport instead.
          */}
          {/*
            min-w-0 so the squeeze can REACH the strip. Everything inside it that
            must not be cut carries shrink-0 of its own, so the only thing this
            actually lets compress is the dynamic name.
          */}
          {/*
            max-[359px]:hidden — the account avatar (PR C) costs ~42px of this
            row, and below 360px that is exactly the room the plan card needed:
            measured at 320px it slid ~28px under Predict. The card is the one
            zone with a second home (Cont shows plan, countdown and quota, one
            tap away through the avatar, and Predict's own name and tooltip
            already say when the quota is spent), so it is the one that yields.
            From 360px up nothing changes.
          */}
          {statusSlot ? <div className="ml-auto flex min-w-0 shrink items-center max-[359px]:hidden">{statusSlot}</div> : null}

          <div className={`${statusSlot ? "max-[359px]:ml-auto" : "ml-auto"} flex shrink-0 items-center gap-1.5 sm:gap-2`}>
            {/*
              The wrapper's own tooltip is state-aware too. PredictCta fixes its
              `title`, but this Tooltip renders a second, visible bubble from its
              own label — leaving it as the idle hint meant a blocked button
              still displayed "Generează predicții pentru zilele selectate" on
              hover. Both strings now name the same state.
            */}
            {predictAction ? (
              <Tooltip
                /*
                  Busy first, matching predictState's own precedence — the
                  bubble used to test `disabled` first, so on the run that spent
                  the last prediction it said "you're out" while the button, its
                  title and its accessible name all said "generating".
                */
                label={predictAction.hint}
                hidden={!predictAction.bubble}
                align="end"
              >
                <span className="inline-flex">
                  {/*
                    PredictCta, not design-system/Button: this one control carries
                    a layered animated treatment that would be wrong on the fifty
                    other Buttons in the app. It owns no logic — the handler, the
                    busy flag and the quota rules all still live above it.
                  */}
                  {/*
                    The whole action, not five strings describing it. The five
                    props this used to take were re-composed inside PredictCta
                    into a name and a tooltip that predictState.ts had already
                    resolved — and the `??` fallbacks beside them were dead the
                    moment this block was wrapped in `predictAction ? …`, while
                    still reading as though the contract might be missing.
                  */}
                  <PredictCta action={predictAction} />
                </span>
              </Tooltip>
            ) : null}
            {accountSlot}
          </div>
        </div>

      </header>

      {/*
        ACTIVITY ROW — mobile only, below the bar and above the day strip.

        It used to sit beside the wordmark inside the 56px bar. That row's zones
        already summed to ~395px of min-content against 366px usable at 390px
        (the reason its gap is 1.5 rather than 2), so a badge there competed with
        the brand and the Predict button for space none of them had. Moving it
        one line down costs nothing: this strip is full-width, so the badge fits
        at any supported viewport without the bar having to give anything up.

        `lg:hidden` and not a second component: desktop renders the SAME slot
        content in the dashboard toolbar next to the league/day controls, so the
        two placements never drift and there is only ever one indicator on screen.

        Ordered before the day strip deliberately — it is ambient status about the
        page, and the day control is the thing the user came to touch.
      */}
      {activitySlot ? (
        <div className="mx-auto flex max-w-[var(--fp-container)] items-center px-3 pt-2 sm:px-6 lg:hidden">
          {activitySlot}
        </div>
      ) : null}

      {/*
        The day strip lives directly below the bar, outside <header>: the date
        used to be a 28px input squeezed under the wordmark (see DESIGN.md),
        and a real day control cannot fit inside the 56px contract. Same value,
        same onDateChange — only the representation moved.
      */}
      {/*
        The day strip belongs to the two surfaces that are ABOUT a day: Today and
        Matches. Results carries its own day navigation, and Performance, Cont,
        Bilete, Notificări and Setări are not day-scoped at all — a strip there
        offered a control that changed nothing visible on the page.

        Gated on `activeNav`, the shell's existing page identity, so there is no
        second route parser and DaySelector itself stays reusable.
      */}
      {dayStripOpen && DAY_SCOPED_VIEWS.has(activeNav) ? (
        <DaySelector
          value={date}
          onChange={onDateChange}
          forecastableDates={forecastableDates}
          onLockedDay={onLockedDay}
        />
      ) : null}

      {/*
        Directly below the bar and above the content — the first thing after the
        chrome, so it is on the first viewport at 390px without a scroll, a
        menu, a toast or a modal. It is outside <header> deliberately: it is not
        part of the navigation control group, and the sticky bar must keep its
        own 56px height whatever the campaign does.
      */}
      {campaignSlot}

      <main data-fp-view-root className="mx-auto max-w-[var(--fp-container)] px-4 py-4 pb-[calc(5rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-5 lg:px-8 lg:pb-5">
        {children}
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-[var(--fp-border)] bg-fp-bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
        aria-label={t("nav.primary")}
      >
        {PRIMARY_NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => pressTab(item.id)}
              data-nav={item.id}
              className="relative flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-xs font-semibold transition-colors duration-fp ease-fp focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--fp-accent)]"
              aria-current={isActive ? "page" : undefined}
            >
              <span
                className={`relative flex items-center justify-center rounded-[var(--fp-radius-sm)] px-3.5 py-1 transition-colors duration-fp ease-fp ${
                  isActive ? "bg-[var(--fp-accent-muted)] text-[var(--fp-accent)]" : "text-[var(--fp-text-muted)]"
                }`}
              >
                <NavIcon id={item.id} />
                {item.id === "matches" && liveCount > 0 && (
                  <span
                    className="absolute -right-0.5 -top-0.5 inline-flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[var(--fp-live)] px-0.5 font-mono text-[10px] font-bold leading-none text-[var(--fp-on-live)]"
                    aria-label={t("nav.liveCount", { n: liveCount })}
                  >
                    {liveCount}
                  </span>
                )}
              </span>
              <span className={isActive ? "text-[var(--fp-accent)]" : "text-[var(--fp-text-muted)]"}>
                {t(item.labelKey)}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
