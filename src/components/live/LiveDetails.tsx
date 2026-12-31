import { useMemo, useState, type ReactNode } from "react";
import { useLocale } from "../../context/LocaleContext";
import type { MomentumRawStats, PredictionRow } from "../../types";
import { useLiveHistory } from "../../hooks/useLiveHistory";
import { eventIcon, eventLabel, eventLines, formatMinute } from "../../utils/liveEvents";
import { mergeReadings } from "../../utils/momentumWave";
import MomentumWave from "./MomentumWave";
import StatRow from "./StatRow";
import TopPlayersList from "./TopPlayersList";

/** The first ones shown; the rest are one press away, in place. */
const FIRST_EVENTS = 5;
const FIRST_STATS = 6;
/** A compile error here until a new statistic gets a name. */
const STATS: Record<keyof MomentumRawStats, { key: string; suffix?: string; digits?: number }> = {
  expectedGoals: { key: "match.xgTitle", digits: 2 },
  possession: { key: "match.momentumPossession", suffix: "%" },
  shotsTotal: { key: "match.momentumShots" },
  shotsOnTarget: { key: "match.momentumShotsOnTarget" },
  shotsInsideBox: { key: "match.statShotsInsideBox" },
  corners: { key: "match.momentumCorners" },
  yellowCards: { key: "match.momentumYellowCards" },
  redCards: { key: "match.momentumRedCards" },
  fouls: { key: "match.statFouls" },
  offsides: { key: "match.statOffsides" },
  saves: { key: "match.statSaves" },
  passAccuracy: { key: "match.statPassAccuracy", suffix: "%" }
};

function Section({ title, className = "", children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <section className={`min-w-0 ${className}`}>
      <h3 className="mb-2 text-base font-semibold text-[var(--fp-text)]">{title}</h3>
      {children}
    </section>
  );
}

/** A list cut to its first items, with the rest behind one button. */
function Shortened<T>({ items, first, children }: { items: T[]; first: number; children: (shown: T[]) => ReactNode }) {
  const { t } = useLocale();
  const [all, setAll] = useState(false);
  return (
    <>
      {children(all ? items : items.slice(0, first))}
      {items.length > first && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll((v) => !v)}
          className="min-h-[var(--fp-touch)] text-sm font-semibold text-[var(--fp-accent-text)] underline underline-offset-4"
        >
          {all ? t("detail.showLess") : t("detail.showAllCount", { n: items.length })}
        </button>
      )}
    </>
  );
}

/**
 * What is happening in a match being played: events, statistics, momentum, players. One card, the same
 * under a match in the list and in the match's own sheet. A part without data is left out.
 */
export default function LiveDetails({ match, wide = false }: { match: PredictionRow; wide?: boolean }) {
  const { t } = useLocale();
  const recorded = useLiveHistory(Number(match.id));
  const own = match.momentum?.history;
  const readings = useMemo(() => mergeReadings(recorded, own), [recorded, own]);
  const events = useMemo(() => [...(match.liveEvents ?? [])].reverse(), [match.liveEvents]);
  const raw = match.momentum?.raw;
  const stats = (Object.keys(STATS) as Array<keyof MomentumRawStats>).filter((key) => raw && (raw.home[key] != null || raw.away[key] != null));

  return (
    <div data-slot="live-details" className={`grid gap-5 ${wide ? "lg:grid-cols-3 lg:gap-8" : ""}`}>
      {events.length > 0 && (
        <Section title={t("detail.eventsTitle")}>
          <Shortened items={events} first={FIRST_EVENTS}>
            {(shown) => (
              <ol data-slot="live-events" className="m-0 list-none space-y-2 p-0 text-sm">
                {shown.map((event, i) => {
                  const { main, more } = eventLines(event, t);
                  return (
                    <li key={`${event.minute}-${event.type}-${i}`} className="grid grid-cols-[3rem_1.25rem_minmax(0,1fr)] gap-x-1.5 leading-snug">
                      <span className="tabular-nums text-[var(--fp-text-muted)]">{formatMinute(event.minute, event.extra)}</span>
                      <span role="img" aria-label={eventLabel(t, event.type)}>{eventIcon(event.type)}</span>
                      <span className="min-w-0">
                        <span className="font-semibold text-[var(--fp-text)]">{main}</span>{" "}
                        <span className="text-[var(--fp-text-muted)]">({match.teams[event.team]})</span>
                        {more && <span className="block text-[var(--fp-text-muted)] first-letter:uppercase">{more}</span>}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </Shortened>
        </Section>
      )}
      {raw && stats.length > 0 && (
        <Section title={t("detail.statsTitle")}>
          <Shortened items={stats} first={FIRST_STATS}>
            {(shown) => (
              <div data-slot="live-stats" className="space-y-1.5">
                {shown.map((key) => (
                  <StatRow key={key} label={t(STATS[key].key)} home={raw.home[key] ?? null} away={raw.away[key] ?? null} suffix={STATS[key].suffix} digits={STATS[key].digits} />
                ))}
              </div>
            )}
          </Shortened>
        </Section>
      )}
      {match.momentum && (
        <Section title={t("card.momentum")}>
          <MomentumWave match={match} readings={readings} />
        </Section>
      )}
      {match.topPlayers && (
        <Section title={t("match.playersTitle")} className={wide ? "lg:col-span-full" : ""}>
          <TopPlayersList players={match.topPlayers} teams={match.teams} wide={wide} />
        </Section>
      )}
    </div>
  );
}
