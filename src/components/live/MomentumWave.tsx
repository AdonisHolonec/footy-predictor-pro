import { useId, useMemo } from "react";
import { useLocale } from "../../context/LocaleContext";
import type { MomentumHistoryPoint, PredictionRow } from "../../types";
import { eventLabel, formatMinute, isGoal, pressingSentence } from "../../utils/liveEvents";
import { lastOf, momentumWave, smoothPath, waveNow } from "../../utils/momentumWave";

const HOME = "var(--fp-accent)";
const AWAY = "var(--fp-danger)";
const FULL_TIME = 90;

/**
 * The match as a wave around a middle line: above it the home side presses, below it the
 * away side. Goals stand on the same time line. Minutes nobody observed are a dotted line.
 */
export default function MomentumWave({ match, readings }: { match: PredictionRow; readings: MomentumHistoryPoint[] }) {
  const { t } = useLocale();
  const clip = useId();
  const wave = useMemo(() => momentumWave(readings), [readings]);
  const sentence = pressingSentence(match, wave, t);
  const minute = match.score?.minute ?? lastOf(readings)?.minute ?? 0;
  const end = minute > FULL_TIME ? 120 : FULL_TIME;
  const at = (m: number) => `${Math.min(100, (m / end) * 100)}%`;
  const y = (value: number) => 50 - value * 50;
  const now = waveNow(wave, minute);
  const observed = wave.reduce((sum, run) => sum + (lastOf(run)!.minute - run[0].minute), 0);
  const goals = (match.liveEvents ?? []).filter((event) => isGoal(event.type));

  return (
    <figure data-testid="momentum-root" className="m-0">
      {sentence && (
        <figcaption data-slot="momentum-sentence" className="text-sm text-[var(--fp-text)]">
          {sentence}
        </figcaption>
      )}
      {match.momentumNarrative && <p className="mt-1 text-sm text-[var(--fp-text-muted)]">{match.momentumNarrative}</p>}
      <p className="mt-2 truncate text-sm font-semibold" style={{ color: HOME }}>
        {match.teams.home}
      </p>
      <div className="relative h-36">
        <div className="absolute inset-x-0 inset-y-6">
          <svg aria-hidden viewBox={`0 0 ${end} 100`} preserveAspectRatio="none" className="fp-wave-in h-full w-full overflow-visible">
            <defs>
              <clipPath id={`${clip}-home`}><rect width={end} height="50" /></clipPath>
              <clipPath id={`${clip}-away`}><rect y="50" width={end} height="50" /></clipPath>
            </defs>
            <g fill="none" stroke="var(--fp-border-strong, var(--fp-border))" vectorEffect="non-scaling-stroke">
              <line x1="45" x2="45" y1="0" y2="100" vectorEffect="non-scaling-stroke" strokeDasharray="2 4" />
              <line x1={minute} x2={end} y1="50" y2="50" stroke="var(--fp-border)" vectorEffect="non-scaling-stroke" />
              <line data-slot="unobserved" x1="0" x2={minute} y1="50" y2="50" vectorEffect="non-scaling-stroke" strokeDasharray="2 4" />
            </g>
            {wave.map((run) => {
              const line = smoothPath(run.map((p) => [p.minute, y(p.value)] as const));
              const [from, to] = [run[0].minute, lastOf(run)!.minute];
              return (
                <g key={from} data-slot="wave">
                  {([["home", HOME], ["away", AWAY]] as const).map(([side, colour]) => (
                    <g key={side} clipPath={`url(#${clip}-${side})`}>
                      <path d={`${line} L${to},50 L${from},50 Z`} fill={colour} fillOpacity="0.2" />
                      <path d={line} fill="none" stroke={colour} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
                    </g>
                  ))}
                  <line x1={from} x2={to} y1="50" y2="50" stroke="var(--fp-text-muted)" vectorEffect="non-scaling-stroke" />
                </g>
              );
            })}
          </svg>
          {now && (
            <span
              aria-hidden
              data-slot="wave-now"
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: at(now.minute), top: `${y(now.value)}%` }}
            >
              <span data-pulse="dot" className="fp-live-pulse block h-3 w-3 rounded-full bg-[var(--fp-live)] ring-2 ring-[var(--fp-bg-card)]" />
            </span>
          )}
        </div>
        {goals.map((goal, i) => (
          <span
            key={`${goal.minute}-${i}`}
            role="img"
            aria-label={`${eventLabel(t, goal.type)} ${match.teams[goal.team]} ${formatMinute(goal.minute, goal.extra)}`}
            className={`absolute flex h-1/2 -translate-x-1/2 items-center gap-1 text-sm leading-none ${goal.team === "home" ? "top-0 flex-col" : "bottom-0 flex-col-reverse"}`}
            style={{ left: at(goal.minute) }}
          >
            <span aria-hidden>⚽</span>
            <span aria-hidden className="w-px flex-1 bg-[var(--fp-border-strong,var(--fp-border))]" />
          </span>
        ))}
      </div>
      <p className="truncate text-sm font-semibold" style={{ color: AWAY }}>
        {match.teams.away}
      </p>
      <div aria-hidden className="relative mt-1 flex justify-between text-sm tabular-nums text-[var(--fp-text-muted)]">
        <span>0'</span>
        <span className="absolute -translate-x-1/2" style={{ left: at(45) }}>{t("match.momentumHalfTime")}</span>
        <span>{end}'</span>
      </div>
      {observed < minute - 1 && <p data-slot="wave-gap" className="mt-1 text-sm text-[var(--fp-text-muted)]">{t("match.waveGap")}</p>}
    </figure>
  );
}
