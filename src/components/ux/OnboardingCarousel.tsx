import { useState } from "react";
import { useLocale } from "../../context/LocaleContext";
import Button from "../../design-system/Button";
import Overlay from "../../design-system/Overlay";

type LeagueOption = { id: number; name: string; country: string };

type Props = {
  leagueOptions: LeagueOption[];
  initialLeagueIds: number[];
  onComplete: (leagueIds: number[]) => void;
};

const LINK = "min-h-11 text-[var(--fp-accent)] hover:underline";

/** The one question a new account answers: which leagues. The first predictions start right after it. */
export default function OnboardingCarousel({ leagueOptions, initialLeagueIds, onComplete }: Props) {
  const { t } = useLocale();
  const [leagueIds, setLeagueIds] = useState<number[]>(initialLeagueIds);

  const toggleLeague = (id: number) => {
    setLeagueIds((prev) => (prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id]));
  };
  // Skipping declines the question: it must not wipe an existing league selection.
  const skip = () => onComplete(initialLeagueIds);

  return (
    <Overlay
      open
      /* Blocking by design: Escape and backdrop never dismiss it. The exits are Skip and the main button. */
      onClose={skip}
      closeOnEscape={false}
      closeOnBackdrop={false}
      aria-label={t("flow.onboardingLeaguesTitle")}
      zClassName="z-[var(--fp-z-overlay)]"
      backdropClassName="bg-fp-navy/60 backdrop-blur-sm"
      panelClassName="flex max-h-[calc(100dvh-2rem)] w-full max-w-md flex-col rounded-[var(--fp-radius-lg)] bg-[var(--fp-bg-card)] p-6 shadow-fp sm:p-8"
    >
      <h1 className="font-display text-[length:var(--fp-hero)] font-extrabold leading-tight tracking-tight text-[var(--fp-text)]">
        {t("flow.onboardingLeaguesTitle")}
      </h1>
      <p className="mt-2 text-base text-[var(--fp-text-muted)]">{t("flow.onboardingLeaguesBody")}</p>

      <div className="mt-2 flex items-center justify-between gap-3 text-sm font-semibold">
        <button type="button" onClick={() => setLeagueIds(leagueOptions.map((l) => l.id))} className={LINK}>
          {t("flow.onboardingLeaguesSelectAll")}
        </button>
        <span className="text-[var(--fp-text-muted)]" aria-live="polite">
          {t("flow.onboardingLeaguesCount", { n: leagueIds.length })}
        </span>
        <button type="button" onClick={() => setLeagueIds([])} className={LINK}>
          {t("flow.onboardingLeaguesClear")}
        </button>
      </div>

      <div className="mt-1 grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-2 overflow-y-auto p-0.5">
        {leagueOptions.map((league) => {
          const active = leagueIds.includes(league.id);
          return (
            <button
              key={league.id}
              type="button"
              onClick={() => toggleLeague(league.id)}
              aria-pressed={active}
              className={`min-h-12 rounded-[var(--fp-radius-sm)] border px-3 py-2 text-left text-sm font-semibold leading-tight transition-colors duration-fp-fast ease-fp focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--fp-accent)] ${
                active
                  ? "border-[var(--fp-accent)] bg-[var(--fp-accent-muted)] text-[var(--fp-accent)]"
                  : "border-[var(--fp-border)] text-[var(--fp-text)] hover:border-[var(--fp-border-strong)]"
              }`}
            >
              {league.name}
            </button>
          );
        })}
      </div>

      <Button className="mt-5 w-full" disabled={leagueIds.length === 0} onClick={() => onComplete(leagueIds)}>
        {t("flow.onboardingGetStarted")}
      </Button>
      <Button variant="ghost" className="mt-1 w-full" onClick={skip}>
        {t("flow.onboardingSkip")}
      </Button>
    </Overlay>
  );
}
