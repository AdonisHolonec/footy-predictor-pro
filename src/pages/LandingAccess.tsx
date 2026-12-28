import { clockTime } from "../utils/clockTime";
import { Link } from "react-router-dom";
import PublicHeader, { ON_DARK_LINK } from "../components/PublicHeader";
import AuthLinkNotice from "../components/AuthLinkNotice";
import PricingCampaignBanner, { PlanCampaignPrice } from "../components/ux/PricingCampaignBanner";
import { SUBSCRIPTIONS_TEMPORARILY_DISABLED } from "../constants/featureGates";
import { CONTACT_EMAIL, contactLink } from "../constants/contact";
import { PRICING_CAMPAIGN } from "../constants/pricingCampaign";
import { useLocale } from "../context/LocaleContext";
import Badge from "../design-system/Badge";
import Card from "../design-system/Card";
import { useAuth } from "../hooks/useAuth";
import { usePublicRecommendedRecord } from "../hooks/usePublicRecommendedRecord";
import { fmtPct } from "../utils/trackRecordFormat";
import { relativeDayLabel, relativeDayOffset } from "../utils/relativeDay";
import { useSignupOffer } from "../hooks/useSignupOffer";
import { countOf } from "../utils/countWords";
import { useFeaturedMatch } from "../hooks/useFeaturedMatch";
import MatchPitch from "../components/match/MatchPitch";
import type { PredictionRow } from "../types";

export default function LandingAccess() {
  const { t, locale } = useLocale();
  const { user, loading } = useAuth();
  const record = usePublicRecommendedRecord();
  const offer = useSignupOffer();
  const featured = useFeaturedMatch(locale);
  const kickoff = featured ? new Date(featured.kickoffAt) : null;
  /** Server-rendered pages outside the router, so these are real navigations. */
  const dayPage = locale === "en" ? "/en/matches" : "/meciuri";
  // The button opens the day of the match shown: today may have none.
  const isToday = !kickoff || relativeDayOffset(kickoff) === 0;

  const login = "/login";
  const signup = "/login?mode=signup";

  const linkPrimary =
    "inline-flex min-h-[var(--fp-touch)] items-center justify-center rounded-[var(--fp-radius-sm)] bg-[var(--fp-accent)] px-4 text-sm font-semibold text-[var(--fp-on-accent)] transition-colors hover:bg-[var(--fp-accent-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fp-accent)]";
  const linkSecondary =
    "inline-flex min-h-[var(--fp-touch)] items-center justify-center rounded-[var(--fp-radius-sm)] border border-[var(--fp-border)] bg-[var(--fp-bg-card)] px-4 text-sm font-semibold text-[var(--fp-text)] transition-colors hover:border-[var(--fp-border-strong)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fp-accent)]";

  return (
    <div className="min-h-screen bg-[var(--fp-bg)] text-[var(--fp-text)]">
      <div className="bg-[var(--fp-navy)] text-white">
        <PublicHeader />

        <section className="mx-auto max-w-5xl lg:grid lg:grid-cols-2 lg:items-center lg:gap-12 lg:px-5 lg:py-12">
          {/* A real match, never an invented one. The thirds are the pitch before it opens. */}
          <div className="overflow-hidden lg:order-2 lg:rounded-[var(--fp-radius-lg)]" data-testid="landing-pitch">
            {featured ? (
              <MatchPitch
                size="poster"
                match={{ teams: { home: featured.home, away: featured.away }, probs: { p1: featured.ours.home, pX: featured.ours.draw, p2: featured.ours.away } as PredictionRow["probs"] }}
              />
            ) : featured === undefined ? (
              <div aria-hidden className="grid h-[24.5rem] grid-cols-3">
                <span className="bg-white/10" />
                <span className="bg-white/20" />
                <span className="bg-white/10" />
              </div>
            ) : null}
          </div>

          <div className="space-y-4 px-5 pb-8 pt-6 lg:p-0">
            {/*
              `emailRedirectTo` is window.location.origin, so THIS is where a failed
              confirmation lands, not /login. It renders nothing otherwise.
            */}
            <AuthLinkNotice />
            <h1 className="text-balance font-display text-[2.625rem] font-extrabold leading-none tracking-tight lg:text-6xl">
              {t("landing.headline")}
            </h1>
            <p className="text-lg leading-snug text-[#e0d5fa]">
              {featured && kickoff
                ? t("landing.heroMatch", {
                    match: `${featured.home} – ${featured.away}`,
                    day: (isToday ? t("nav.today") : relativeDayLabel(kickoff, t)).toLocaleLowerCase(locale),
                    time: clockTime(kickoff, locale)
                  })
                : t("landing.sub")}
            </p>
            {!user && offer?.open && (
              <Link
                to={signup}
                data-testid="landing-offer"
                className="flex items-center gap-3 rounded-[var(--fp-radius-lg)] bg-white px-4 py-3 text-[var(--fp-navy)] transition-opacity duration-fp ease-fp hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-2xl font-extrabold leading-tight">{t("landing.offerTitle", { days: offer.days })}</span>{" "}
                  <span className="mt-0.5 block text-base leading-snug">
                    {t("landing.offerBody", { places: offer.places, left: countOf(offer.left, "places", t) })}
                  </span>
                </span>
                <svg className="h-6 w-6 shrink-0" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path d="M3.5 10h13m-5-5 5 5-5 5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Link>
            )}
            <a
              href={featured && !isToday ? featured.dayPath : dayPage}
              className="flex min-h-14 items-center justify-center rounded-full bg-[var(--fp-highlight)] px-6 text-lg font-bold text-[var(--fp-on-highlight)] transition-opacity duration-fp ease-fp hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              {t(isToday ? "landing.ctaMatches" : "landing.ctaNextMatches")}
            </a>
            {!user && (
              <Link to={signup} className={`${ON_DARK_LINK} w-full justify-center font-semibold`}>
                {t("landing.finalCta")}
              </Link>
            )}
            {record && record.settled > 0 && (
              <p className="text-base leading-snug text-[#e0d5fa]" data-testid="landing-record">
                {t("landing.honest")} {t("auth.recordLine", { won: fmtPct(record.hitRate), needed: fmtPct(record.breakEvenRate) })}{" "}
                <Link to="/track-record" className="font-semibold text-white underline underline-offset-4">
                  {t("landing.trackRecord")}
                </Link>
              </p>
            )}
            <p className="text-sm text-[#e0d5fa]">
              <strong className="text-white">18+</strong> {t("landing.responsible")}
            </p>
          </div>
        </section>
      </div>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        {/* Pricing */}
        <section id="pricing" className="scroll-mt-20 space-y-4" data-testid={SUBSCRIPTIONS_TEMPORARILY_DISABLED ? "landing-plans-closed" : undefined}>
          <header>
            <h2 className="font-display text-3xl font-extrabold tracking-tight">{t("landing.pricingTitle")}</h2>
            <p className="mt-1 max-w-2xl text-lg leading-snug text-[var(--fp-text-muted)]">{t(SUBSCRIPTIONS_TEMPORARILY_DISABLED ? "landing.plansClosedBody" : "landing.pricingSub", { email: CONTACT_EMAIL })}</p>
          </header>

          {PRICING_CAMPAIGN.active ? <PricingCampaignBanner /> : null}

          <div className="grid gap-3 md:grid-cols-3">
            {(
              [
                {
                  key: "free",
                  title: t("landing.freeTitle"),
                  desc: t("landing.freeDesc"),
                  features: [1, 2, 3, 4, 5].map((n) => t(`landing.freeM${n}`)),
                  priceNode: <p className="mt-1 font-display text-2xl font-bold">{t("landing.freePrice")}</p>,
                  cta: (
                    <Link to={signup} className={`${linkSecondary} w-full`}>
                      {t("landing.freeCta")}
                    </Link>
                  )
                },
                {
                  key: "premium",
                  title: t("landing.premiumTitle"),
                  desc: t("landing.premiumDesc"),
                  features: [1, 2, 3, 4].map((n) => t(`landing.premiumM${n}`)),
                  priceNode: <PlanCampaignPrice tier="premium" />,
                  cta: (
                    <Link
                      to={`${login}?from=pricing&tier=premium`}
                      className={`${linkPrimary} w-full`}
                    >
                      {PRICING_CAMPAIGN.active ? t("pricing.subscribePremium") : t("landing.premiumTitle")}
                    </Link>
                  )
                },
                {
                  key: "ultra",
                  title: t("landing.ultraTitle"),
                  desc: t("landing.ultraDesc"),
                  features: [1, 2, 3, 4, 5].map((n) => t(`landing.ultraM${n}`)),
                  priceNode: <PlanCampaignPrice tier="ultra" />,
                  cta: (
                    <Link
                      to={`${login}?from=pricing&tier=ultra`}
                      className={`${linkSecondary} w-full`}
                    >
                      {PRICING_CAMPAIGN.active ? t("pricing.subscribeUltra") : t("landing.ultraTitle")}
                    </Link>
                  )
                }
              ] as const
            ).map((plan) => (
              <Card
                key={plan.key}
                className="relative flex h-full flex-col !rounded-[var(--fp-radius-lg)]"
              >
                {plan.key !== "free" && PRICING_CAMPAIGN.active ? (
                  <Badge tone="warning" className="absolute right-2 top-2">
                    −{PRICING_CAMPAIGN.discountPercent}%
                  </Badge>
                ) : null}
                <h3 className="font-display text-xl font-bold">{plan.title}</h3>
                {plan.priceNode}
                <p className="mt-1 text-base text-[var(--fp-text-muted)]">{plan.desc}</p>
                <ul className="mt-3 space-y-2 text-base leading-snug text-[var(--fp-text)]">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex gap-2">
                      <span className="shrink-0 font-bold text-[var(--fp-accent-text)]" aria-hidden>
                        ✓
                      </span>
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-auto pt-3">
                  {plan.key !== "free" && SUBSCRIPTIONS_TEMPORARILY_DISABLED ? (
                    <a href={contactLink(t("landing.contactSubject", { plan: plan.title }))} className={`${linkSecondary} w-full`}>
                      {t("landing.contactCta")}
                    </a>
                  ) : (
                    plan.cta
                  )}
                </div>
              </Card>
            ))}
          </div>
        </section>

        <footer className="flex flex-col gap-3 border-t border-[var(--fp-border)] py-4 text-center sm:flex-row sm:items-center sm:justify-between sm:text-left">
          <p className="text-sm text-[var(--fp-text-muted)]">
            {loading
              ? t("landing.sessionLoading")
              : user
                ? t("landing.sessionActive", { email: user.email || "" })
                : t("landing.sessionGuest")}
          </p>
          <nav aria-label={t("landing.footerNav")} className="flex flex-wrap justify-center gap-x-5 sm:justify-end">
            <Link to="/track-record" className="inline-flex min-h-[var(--fp-touch)] items-center text-sm font-semibold text-[var(--fp-accent-text)] hover:underline">
              {t("landing.trackRecord")}
            </Link>
            <a href={dayPage} className="inline-flex min-h-[var(--fp-touch)] items-center text-sm font-semibold text-[var(--fp-accent-text)] hover:underline">
              {t("landing.dailyMatches")}
            </a>
            <Link to="/privacy" className="inline-flex min-h-[var(--fp-touch)] items-center text-sm font-semibold text-[var(--fp-accent-text)] hover:underline">
              {t("landing.privacy")}
            </Link>
            <Link to={login} className="inline-flex min-h-[var(--fp-touch)] items-center text-sm font-semibold text-[var(--fp-accent-text)] hover:underline">
              {t("landing.login")}
            </Link>
          </nav>
        </footer>
      </main>
    </div>
  );
}
