import { useMemo } from "react";
import type { PredictionRow } from "../../types";
import type { TranslateFn } from "../../i18n/types";
import CollapsiblePanel from "../../design-system/CollapsiblePanel";
import LiveStrip from "../live/LiveStrip";
import LiveWinProbabilityStrip from "../ux/LiveWinProbabilityStrip";
import { isFixtureInPlay } from "../../utils/appUtils";
import { buildMatchStory } from "../../utils/liveStory";

type Props = {
  match: PredictionRow;
  tr: TranslateFn;
  /** Existing predicate (useMatchModalModel): score strip visibility. Unchanged here. */
  hasLiveScore: boolean;
};

/**
 * The Live layer of Match Detail: how the chances moved, then the same live card the list has
 * under the match (events, statistics, momentum), closed, for whoever arrives from a
 * notification or a ticket; then the story, closed.
 *
 * The chances follow `hasLiveScore`; everything else follows `isFixtureInPlay`. A part whose
 * data is absent is left out; only a match without any live statistics says so.
 */
export default function LiveLayer({ match, tr, hasLiveScore }: Props) {
  const inPlay = isFixtureInPlay(match.status);
  const momentum = match.momentum ?? null;
  const story = useMemo(
    () => (momentum ? buildMatchStory(tr, momentum, match.liveEvents ?? [], match.teams.home, match.teams.away) : []),
    [tr, momentum, match.liveEvents, match.teams.home, match.teams.away]
  );

  return (
    <section data-layer="live" aria-label={tr("detail.liveTitle")} className="space-y-2">
      {hasLiveScore && <LiveWinProbabilityStrip match={match} compact />}
      {inPlay && <LiveStrip match={match} />}
      {inPlay && !momentum && (
        <p data-slot="momentum-unavailable" className="text-sm text-[var(--fp-text-muted)]">
          {tr("match.momentumUnavailable")}
        </p>
      )}
      {inPlay && story.length > 0 && (
        <CollapsiblePanel compact title={tr("match.storyTitle")}>
          <ul data-slot="live-story" className="space-y-1.5">
            {story.map((line, i) => (
              <li key={i} className="flex gap-2 text-sm leading-relaxed text-[var(--fp-text)]">
                <span aria-hidden className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[var(--fp-accent)]" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </CollapsiblePanel>
      )}
    </section>
  );
}
