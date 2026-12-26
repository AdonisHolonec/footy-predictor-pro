import { useState } from "react";
import { useLiveFixtureScorePoll } from "../../hooks/useLiveFixtureScorePoll";
import { useMarketTotalsHydrate } from "../../hooks/useMarketTotalsHydrate";
import type { PredictionRow } from "../../types";
import type { GlobalSpecialBetSelection } from "../../types/globalSpecialBet";
import { MARKET_FAMILY, type FixtureLabel } from "../../utils/globalSpecialBetView";
import { demoteStaleLiveStatus } from "../../utils/liveState";
import { legActual } from "../../utils/pickActual";
import GlobalSpecialBetSelectionRow from "./GlobalSpecialBetSelectionRow";

type Props = {
  /** Fixed for the life of the list: give it a `key` when the ticket changes. */
  selections: GlobalSpecialBetSelection[];
  fixtureIndex?: Map<number, FixtureLabel>;
  isDeciding?: (selection: GlobalSpecialBetSelection) => boolean;
  isUnderway?: (selection: GlobalSpecialBetSelection) => boolean;
  className?: string;
};

/** The leg as the match the live poll already knows how to follow. */
function legRow(selection: GlobalSpecialBetSelection): PredictionRow {
  const row = {
    id: Number(selection.fixture_id),
    kickoff: selection.kickoff_at,
    status: selection.result?.status || "NS",
    score: selection.result?.score,
    marketResults: selection.result?.marketTotals,
    recommended: { pick: selection.selection, family: MARKET_FAMILY[String(selection.market).toLowerCase()] }
  } as unknown as PredictionRow;
  return demoteStaleLiveStatus(row);
}

/**
 * The matches of an open ticket, each with its number now or at the end. Mounted only
 * while the ticket is open, so a closed ticket asks for nothing.
 */
export default function TicketLegs({ selections, fixtureIndex, isDeciding, isUnderway, className = "" }: Props) {
  const [rows, setRows] = useState<PredictionRow[]>(() => selections.map(legRow));
  useLiveFixtureScorePoll(rows, setRows);
  useMarketTotalsHydrate(rows, setRows);

  return (
    <ul className={`divide-y divide-[var(--fp-border)] ${className}`}>
      {selections.map((selection, i) => (
        <GlobalSpecialBetSelectionRow
          key={selection.id ?? `${selection.fixture_id}-${selection.selection}`}
          selection={selection}
          fixtureIndex={fixtureIndex}
          deciding={isDeciding?.(selection)}
          underway={isUnderway?.(selection)}
          actual={rows[i] ? legActual(rows[i]) : null}
        />
      ))}
    </ul>
  );
}
