/**
 * StakePlanPanel — the Ultra stake plan under the Value Engine card, moved out of
 * AnalysisPanels so its labels can be tested.
 *
 * valueBet.kelly is finalKelly: the stake AFTER applyStakePolicyV2. ensemble.baseKelly
 * (legacy rows only; the current pipeline no longer writes a breakdown) is the
 * fractional Kelly the old ensemble stake started from. Each figure names its stage.
 * FREE and PREMIUM receive stakePlan "" (accessTier mask), so nothing renders for them.
 * stakePlan itself ("S:x% • E:y%") only gates the panel: its figures are the stake and
 * EV already shown with labels, so it is not echoed.
 */
import type { TranslateFn } from "../../i18n";
import type { ValueBet } from "../../types";

type StakePlanPanelProps = {
  valueBet: ValueBet | undefined;
  tr: TranslateFn;
};

export default function StakePlanPanel({ valueBet, tr }: StakePlanPanelProps) {
  if (!valueBet?.detected || !valueBet.stakePlan) return null;
  const { ensemble } = valueBet;
  return (
    <div className="mt-3 rounded-xl border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] px-3 py-2 font-mono text-[10px] text-[var(--fp-text-muted)]">
      <div className="text-[10px] uppercase tracking-wider text-[var(--fp-text-muted)]">{tr("match.stakePlan")}</div>
      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
        <span>{valueBet.type}</span>
        <span>
          {tr("panels.colEv")} +{valueBet.ev ?? 0}%
        </span>
        <span>
          {tr("panels.kelly")} {valueBet.kelly ?? 0}%
        </span>
      </div>
      {ensemble ? (
        <div className="mt-2 grid gap-1 text-[var(--fp-text-muted)] sm:grid-cols-2">
          <span>
            {tr("match.stakeBaseKelly")} · {ensemble.baseKelly != null ? `${ensemble.baseKelly}%` : "—"}
          </span>
          {ensemble.adjustment != null ? (
            <span>
              {tr("match.stakeAdjustment")} ×{ensemble.adjustment.toFixed(3)}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
