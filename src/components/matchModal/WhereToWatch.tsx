import { broadcastersFor } from "../../constants/broadcasters";
import { useLocale } from "../../context/LocaleContext";
import type { PredictionRow } from "../../types";

/** The official channels for this match, each a link to its own programme. */
export default function WhereToWatch({ match }: { match: PredictionRow }) {
  const { t } = useLocale();
  const channels = broadcastersFor(match.leagueId, match.kickoff);
  if (!channels.length) return null;
  const partial = channels.some((c) => c.partial);

  return (
    <section data-layer="watch" aria-labelledby="where-to-watch">
      <h3 id="where-to-watch" className="text-base font-bold text-[var(--fp-text)]">
        {t("watch.title")}
      </h3>
      <ul className="mt-2 flex flex-wrap gap-2">
        {channels.map((channel) => (
          <li key={channel.name}>
            <a
              href={channel.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t("watch.open", { channel: channel.name })}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--fp-border)] bg-[var(--fp-bg-elevated)] px-4 text-base font-semibold text-[var(--fp-text)] transition-colors duration-fp ease-fp hover-fine:border-[var(--fp-border-strong)] hover-fine:bg-[var(--fp-bg-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fp-accent)]"
            >
              <svg aria-hidden className="h-5 w-5 shrink-0 text-[var(--fp-accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="5" width="18" height="12" rx="2" />
                <path d="M8 21h8" />
              </svg>
              {channel.name}
            </a>
          </li>
        ))}
      </ul>
      {partial && <p className="mt-2 text-sm text-[var(--fp-text-muted)]">{t(channels.length > 1 ? "watch.checkMany" : "watch.checkOne")}</p>}
    </section>
  );
}
