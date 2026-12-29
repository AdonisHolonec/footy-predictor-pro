import { useLocale } from "../../context/LocaleContext";
import StatusBadge from "../../design-system/StatusBadge";
import MarketFamilyIcon from "../icons/MarketFamilyIcon";
import { TeamMark } from "../match/MatchTeams";
import {
  formatConfidencePercent,
  formatDateTime,
  formatOdds,
  formatProbabilityPercent,
  formatValueScore,
  legPickLabel,
  marketIconKey,
  resolveSelectionLabel,
  statusLabelKey,
  statusTone,
  teamsOfLabel,
  type FixtureLabel
} from "../../utils/globalSpecialBetView";
import PickCount from "../match/PickCount";
import type { PickActual } from "../../utils/pickActual";
import type { GlobalSpecialBetSelection } from "../../types/globalSpecialBet";

type Props = {
  selection: GlobalSpecialBetSelection;
  /**
   * fixture_id -> readable labels, from rows the app already loaded. Only used
   * for selections stored before migration 048, which carry no names of their
   * own; newer ones name themselves and never need the lookup.
   */
  fixtureIndex?: Map<number, FixtureLabel>;
  /**
   * This leg is one of those that ended the bet. Draws the eye straight to the
   * failure instead of making the user scan eight badges to find it.
   */
  deciding?: boolean;
  /**
   * This leg has kicked off and is not graded yet. The status badge cannot say
   * it: "În așteptare" is what every pending leg reads, kicked off or not.
   */
  underway?: boolean;
  /** What the pick is about, as it stands now or as it ended. */
  actual?: PickActual | null;
};

/**
 * One leg of a Global Special Bet.
 *
 * Every number rendered here comes straight off the snapshot. A field the API
 * did not send is shown as a dash, never as a zero — `value_score` is optional
 * and a missing one must not read as "no value".
 */
export default function GlobalSpecialBetSelectionRow({
  selection,
  fixtureIndex,
  deciding = false,
  underway = false,
  actual = null
}: Props) {
  const { t, locale } = useLocale();

  const label: FixtureLabel = resolveSelectionLabel(selection, fixtureIndex);
  const title = label.title ?? t("gsb.matchFallback", { id: selection.fixture_id });
  const league = label.league ?? t("gsb.leagueFallback", { id: selection.league_id });

  const odds = formatOdds(selection.odds);
  const confidence = formatConfidencePercent(selection.confidence);
  const value = formatValueScore(selection.value_score);
  // The leg's own P(full win) — the number the ranking used (migration 050).
  // Null for pre-050 snapshots: a dash, never a fake 0%.
  const probability = formatProbabilityPercent(selection.probability);
  const dash = "—";

  const kickoff = formatDateTime(selection.kickoff_at, locale);

  const teams = teamsOfLabel(label.title);
  const facts: [string, string, string?][] = [
    [t("gsb.probability"), probability ?? dash, probability ? t("gsb.legProbabilityAria", { value: probability.replace("%", "") }) : undefined],
    [t("gsb.odds"), odds ?? dash],
    [t("gsb.confidence"), confidence ?? dash],
    [t("gsb.value"), value ?? dash]
  ];

  return (
    <li className="py-3.5">
      {/* Both can never be true: a leg that lost the ticket is settled. */}
      {deciding && <p className="mb-1.5 text-sm font-semibold text-[var(--fp-danger)]">{t("gsb.decidingLeg")}</p>}
      {!deciding && underway && (
        <p className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-[var(--fp-live)]">
          <span aria-hidden className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--fp-live)] motion-reduce:animate-none" />
          {t("gsb.legUnderway")}
        </p>
      )}
      <div className="flex items-start gap-3">
        {teams && (
          <span className="flex shrink-0 gap-0.5 pt-0.5" data-slot="leg-shirts">
            {teams.map((team, i) => (
              <span key={team} className="w-7">
                <TeamMark team={team} logo={i === 0 ? label.logos?.home : label.logos?.away} />
              </span>
            ))}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold leading-tight text-[var(--fp-text)]">{title}</p>
          <p className="mt-0.5 text-sm text-[var(--fp-text-muted)]">
            {league}
            {kickoff ? ` · ${kickoff}` : ""}
          </p>
        </div>
        <StatusBadge
          status={selection.status}
          tone={statusTone(selection.status)}
          label={t(statusLabelKey(selection.status))}
        />
      </div>
      <p className="mt-2 flex flex-wrap items-center gap-1.5 text-base font-bold text-[var(--fp-accent)]">
        <MarketFamilyIcon familyKey={marketIconKey(selection.market)} className="shrink-0" />
        {legPickLabel(selection, teams, t)}
        {actual && <PickCount actual={actual} />}
      </p>
      {/* Probability leads: it is what the leg was ranked on. The rest is context. */}
      <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-sm">
        {facts.map(([name, shown, spoken]) => (
          <div key={name} className="flex gap-1.5">
            <dt className="text-[var(--fp-text-muted)]">{name}</dt>
            <dd className="font-semibold tabular-nums text-[var(--fp-text)]" aria-label={spoken}>{shown}</dd>
          </div>
        ))}
      </dl>
    </li>
  );
}
