import { useLocale } from "../../context/LocaleContext";
import type { MatchSuccess } from "../../types";
import { formatRecommendedPick } from "../../utils/formatRecommendation";

const BOX =
  "flex w-full items-start gap-3 rounded-[var(--fp-radius-lg)] bg-[var(--fp-success)] px-4 py-3 text-left text-[var(--fp-on-accent)]";

type Props = {
  success: MatchSuccess;
  /** The plan shows match tickets, so the card leads to the picks themselves and not just to the match. */
  ticket?: boolean;
  onOpen?: () => void;
};

/** A match we got right, as announced by push: what came out, out of how many. */
export default function MatchSuccessStrip({ success, ticket = false, onOpen }: Props) {
  const { t } = useLocale();
  const { teams, score, odd, legs, won, settled } = success;
  const pick = formatRecommendedPick(success.recommended, teams, t);
  const content = (
    <>
      <svg className="mt-0.5 h-6 w-6 shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" />
        <path d="m7.5 12.5 3 3 6-6.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="min-w-0">
        <span className="block text-lg font-bold leading-tight">
          {t("dash.successTitle", { match: `${teams.home} – ${teams.away}`, score: `${score.home}–${score.away}` })}
        </span>
        <span className="mt-1 block text-sm leading-snug">{t("dash.successBody", { pick: pick.label, odd: odd.toFixed(2), legs })}</span>
        <span className="mt-0.5 block text-sm font-semibold leading-snug tabular-nums">{t("dash.successCount", { won, settled })}</span>
        {onOpen && (
          <span className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--fp-on-accent)] px-4 text-sm font-bold text-[var(--fp-success)]">
            {t(ticket ? "dash.successSeePicks" : "dash.successSeeMatch")}
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M3.5 10h13m-5-5 5 5-5 5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        )}
      </span>
    </>
  );
  // A match outside the user's leagues has nothing to open.
  if (!onOpen) return <div className={BOX} data-testid="match-success">{content}</div>;
  return (
    <button
      type="button"
      onClick={onOpen}
      data-testid="match-success"
      className={`${BOX} focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fp-accent)]`}
    >
      {content}
    </button>
  );
}
