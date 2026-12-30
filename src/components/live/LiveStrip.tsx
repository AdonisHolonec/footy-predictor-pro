import { useMemo } from "react";
import { useLocale } from "../../context/LocaleContext";
import CollapsiblePanel from "../../design-system/CollapsiblePanel";
import type { PredictionRow } from "../../types";
import { isFixtureInPlay } from "../../utils/appUtils";
import { liveSummary } from "../../utils/liveEvents";
import { mergeReadings, momentumWave } from "../../utils/momentumWave";
import LiveDetails from "./LiveDetails";

/**
 * The live card of a match, closed: its last event, or who is pressing. Open, it holds
 * events, statistics and momentum. In the list it is the bottom of the match's own card
 * (`inRow`); in the match sheet it is a panel of its own.
 */
export default function LiveStrip({ match, inRow = false }: { match: PredictionRow; inRow?: boolean }) {
  const { t } = useLocale();
  const history = match.momentum?.history;
  const wave = useMemo(() => momentumWave(mergeReadings(history)), [history]);
  if (!isFixtureInPlay(match.status)) return null;
  const summary = liveSummary(match, t, wave);
  if (!summary) return null;
  const line = summary.icon ? `${summary.icon} ${summary.text}` : summary.text;
  return (
    <CollapsiblePanel
      compact
      flush={inRow}
      title={inRow ? line : t("detail.liveTitle")}
      subtitle={inRow ? undefined : line}
      action={{ open: t("detail.seeStats"), close: t("detail.hideStats") }}
    >
      <LiveDetails match={match} wide={inRow} />
    </CollapsiblePanel>
  );
}
