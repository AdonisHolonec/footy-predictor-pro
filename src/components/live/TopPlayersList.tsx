import { useLocale } from "../../context/LocaleContext";
import type { TranslateFn } from "../../i18n/types";
import type { TopPlayer, TopPlayers } from "../../types";

const SIDES = ["home", "away"] as const;
/** The same two colours as the statistics above: ours for the home side, the other for the visitors. */
const TONE = { home: "text-[var(--fp-accent-text)]", away: "text-[var(--fp-danger)]" };

function contribution({ goals, assists }: TopPlayer, t: TranslateFn): string {
  return [
    goals > 0 && (goals === 1 ? t("match.playerGoal") : t("match.playerGoals", { n: goals })),
    assists > 0 && (assists === 1 ? t("match.playerAssist") : t("match.playerAssists", { n: assists }))
  ]
    .filter(Boolean)
    .join(", ");
}

function Rating({ value, className }: { value: number; className: string }) {
  const { t } = useLocale();
  const shown = value.toFixed(1);
  return (
    <span role="img" aria-label={t("match.playerRating", { n: shown })} className={`shrink-0 rounded-lg text-center font-semibold tabular-nums ${className}`}>
      {shown}
    </span>
  );
}

/** Who plays best so far: the best of all, then the first three of each side. */
export default function TopPlayersList({ players, teams, wide }: { players: TopPlayers; teams: { home: string; away: string }; wide: boolean }) {
  const { t } = useLocale();
  const best = players[players.best][0];
  return (
    <div data-slot="top-players" className={`grid gap-4 text-sm ${wide ? "lg:grid-cols-3 lg:gap-8" : ""}`}>
      <div className="flex items-center gap-3 self-start rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-card)] p-3">
        <svg className="h-6 w-6 shrink-0 text-[var(--fp-accent-text)]" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        </svg>
        <div className="min-w-0 flex-1">
          <p className="text-[var(--fp-text-muted)]">{t("match.playersBest")}</p>
          <p className="break-words text-base font-semibold text-[var(--fp-text)]">{best.name}</p>
          <p className="break-words text-[var(--fp-text-muted)]">{[teams[players.best], contribution(best, t)].filter(Boolean).join(", ")}</p>
        </div>
        <Rating value={best.rating} className="bg-[var(--fp-accent)] px-2.5 py-1.5 text-lg text-[var(--fp-on-accent)]" />
      </div>
      <div className={`grid grid-cols-2 gap-3 ${wide ? "lg:col-span-2 lg:gap-8" : ""}`}>
        {SIDES.map((side) => (
          <div key={side} className="min-w-0">
            <h4 className={`mb-1 truncate font-semibold ${TONE[side]}`}>{teams[side]}</h4>
            <ol className="m-0 list-none space-y-2 p-0">
              {players[side].map((player) => (
                <li key={player.name} className="flex items-start gap-2 leading-snug">
                  <Rating value={player.rating} className={`w-10 border border-[var(--fp-border)] bg-[var(--fp-bg-card)] py-0.5 ${TONE[side]}`} />
                  <span className="min-w-0 pt-0.5">
                    <span className="block break-words text-[var(--fp-text)]">{player.name}</span>
                    <span className="block text-[var(--fp-text-muted)]">{contribution(player, t)}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
      <p className={`text-[var(--fp-text-muted)] ${wide ? "lg:col-span-full" : ""}`}>{t("match.playersNote")}</p>
    </div>
  );
}
