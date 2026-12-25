import PublicHeader from "../components/PublicHeader";
import TrackRecordSection from "../components/TrackRecordSection";
import { useLocale } from "../context/LocaleContext";

/** The public results: what our picks did, losses included. */
export default function TrackRecordPage() {
  const { t, locale } = useLocale();
  return (
    <div className="min-h-screen bg-[var(--fp-bg)] text-[var(--fp-text)]">
      <div className="bg-[var(--fp-navy)] text-white">
        <PublicHeader />
      </div>
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <TrackRecordSection days={45} showLinkToFull={false} />
        <a
          href={locale === "en" ? "/en/matches" : "/meciuri"}
          className="mt-8 flex min-h-14 items-center justify-center rounded-full bg-[var(--fp-accent)] px-6 text-lg font-bold text-[var(--fp-on-accent)] transition-colors duration-fp ease-fp hover:bg-[var(--fp-accent-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fp-accent)]"
        >
          {t("landing.ctaNextMatches")}
        </a>
      </main>
    </div>
  );
}
