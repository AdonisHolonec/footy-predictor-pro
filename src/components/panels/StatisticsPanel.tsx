import { BacktestKpi, RiskAlert } from "../../types";
import { StatTile } from "../../design-system";

export type StatisticsPanelProps = {
  kpi: BacktestKpi | null;
  kpiLoading: boolean;
  riskAlerts: RiskAlert[];
  alertsSeverity: "none" | "medium" | "high";
  draftDrawdownThreshold: number;
  setDraftDrawdownThreshold: (value: number) => void;
  draftDriftThreshold: number;
  setDraftDriftThreshold: (value: number) => void;
  draftLowDataThreshold: number;
  setDraftLowDataThreshold: (value: number) => void;
  alertDrawdownThreshold: number;
  alertDriftThreshold: number;
  alertLowDataThreshold: number;
  hasThresholdDraftChanges: boolean;
  thresholdsSaved: "idle" | "saved" | "reset";
  applyAlertThresholds: () => void;
  resetAlertThresholds: () => void;
  /** Guest header uses max-w-[760px]; observatory uses max-w-full. */
  kpiMaxWidthClass?: string;
  /** Observatory wraps alerting in a <details> disclosure. */
  alertsCollapsible?: boolean;
};

function KpiTiles({
  kpi,
  kpiLoading,
  maxWidthClass
}: {
  kpi: BacktestKpi | null;
  kpiLoading: boolean;
  maxWidthClass: string;
}) {
  return (
    <div className={`mt-3 grid ${maxWidthClass} grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-2.5`}>
      <StatTile
        label="Randament"
        value={`${(kpi?.roi || 0).toFixed(2)}%`}
        loading={kpiLoading}
        tone={(kpi?.roi || 0) >= 0 ? "success" : "danger"}
      />
      <StatTile label="Cât nimerim" value={`${(kpi?.hitRate || 0).toFixed(2)}%`} loading={kpiLoading} />
      <StatTile
        label="Cea mai mare scădere"
        value={`${(kpi?.drawdown || 0).toFixed(2)} unități`}
        loading={kpiLoading}
        tone="warning"
      />
      <StatTile label="Verificate" value={`${kpi?.settled || 0}`} loading={kpiLoading} />
    </div>
  );
}

function AlertingBlock(props: StatisticsPanelProps) {
  const {
    riskAlerts,
    alertsSeverity,
    draftDrawdownThreshold,
    setDraftDrawdownThreshold,
    draftDriftThreshold,
    setDraftDriftThreshold,
    draftLowDataThreshold,
    setDraftLowDataThreshold,
    alertDrawdownThreshold,
    alertDriftThreshold,
    alertLowDataThreshold,
    hasThresholdDraftChanges,
    thresholdsSaved,
    applyAlertThresholds,
    resetAlertThresholds
  } = props;

  return (
    <div
      className={`${props.alertsCollapsible ? "mt-3" : "mt-2 max-w-[760px]"} rounded-[var(--fp-radius)] border px-3 py-2.5 ${
        alertsSeverity === "high"
          ? "border-fp-danger/35 bg-fp-danger/10"
          : alertsSeverity === "medium"
            ? "border-fp-warning/40 bg-fp-warning/10"
            : "border-fp-success/30 bg-fp-success/10"
      }`}
    >
      <div className="font-sans text-sm font-semibold text-[var(--fp-text-muted)]">
        Avertismente
      </div>
      <div className="mt-1 text-sm font-medium text-[var(--fp-text)]">
        {riskAlerts.length ? riskAlerts.map((a) => a.message).join(" • ") : "Niciun avertisment activ"}
      </div>
      <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <label className="flex items-center gap-2 text-sm font-semibold text-[var(--fp-text-muted)]">
          Scădere
          <input
            type="number"
            min={0.5}
            max={20}
            step={0.1}
            value={draftDrawdownThreshold}
            onChange={(e) => setDraftDrawdownThreshold(Number(e.target.value))}
            className="w-full rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] px-2 py-1.5 text-sm text-[var(--fp-text)]"
          />
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold text-[var(--fp-text-muted)]">
          Abatere
          <input
            type="number"
            min={5}
            max={100}
            step={1}
            value={draftDriftThreshold}
            onChange={(e) => setDraftDriftThreshold(Number(e.target.value))}
            className="w-full rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] px-2 py-1.5 text-sm text-[var(--fp-text)]"
          />
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold text-[var(--fp-text-muted)]">
          Date puține
          <input
            type="number"
            min={0.05}
            max={0.95}
            step={0.01}
            value={draftLowDataThreshold}
            onChange={(e) => setDraftLowDataThreshold(Number(e.target.value))}
            className="w-full rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] px-2 py-1.5 text-sm text-[var(--fp-text)]"
          />
        </label>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <button
          onClick={() => void applyAlertThresholds()}
          disabled={!hasThresholdDraftChanges}
          className="rounded-lg bg-[var(--fp-accent)] px-3 min-h-11 py-1.5 text-sm font-semibold text-[var(--fp-on-accent)] hover:bg-[var(--fp-accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          Aplică pragurile
        </button>
        <button
          onClick={() => void resetAlertThresholds()}
          className="rounded-lg border border-[var(--fp-border)] bg-[var(--fp-bg-muted)] px-3 py-1.5 text-sm font-semibold text-[var(--fp-text)] hover:bg-[var(--fp-bg-card)]"
        >
          Revino la cele inițiale
        </button>
        {thresholdsSaved !== "idle" && (
          <span className="rounded-lg border border-fp-success/30 bg-fp-success/10 px-2 py-1.5 text-sm font-semibold text-[var(--fp-success)]">
            {thresholdsSaved === "saved" ? "Salvat" : "Revenit la cele inițiale"}
          </span>
        )}
      </div>
      <div className="mt-2 text-sm font-medium text-[var(--fp-text-muted)]">
        Praguri active: scădere {alertDrawdownThreshold.toFixed(2)} · abatere {alertDriftThreshold.toFixed(0)}% · date puține{" "}
        {(alertLowDataThreshold * 100).toFixed(0)}%
      </div>
    </div>
  );
}

export default function StatisticsPanel(props: StatisticsPanelProps) {
  const kpiMaxWidthClass = props.kpiMaxWidthClass ?? "max-w-[760px]";
  const kpiTiles = (
    <KpiTiles kpi={props.kpi} kpiLoading={props.kpiLoading} maxWidthClass={kpiMaxWidthClass} />
  );

  if (props.alertsCollapsible) {
    return (
      <>
        <div className="mt-4 grid max-w-full grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-2.5">
          <StatTile
            label="Randament"
            value={`${(props.kpi?.roi || 0).toFixed(2)}%`}
            loading={props.kpiLoading}
            tone={(props.kpi?.roi || 0) >= 0 ? "success" : "danger"}
          />
          <StatTile label="Cât nimerim" value={`${(props.kpi?.hitRate || 0).toFixed(2)}%`} loading={props.kpiLoading} />
          <StatTile
            label="Cea mai mare scădere"
            value={`${(props.kpi?.drawdown || 0).toFixed(2)} unități`}
            loading={props.kpiLoading}
            tone="warning"
          />
          <StatTile label="Verificate" value={`${props.kpi?.settled || 0}`} loading={props.kpiLoading} />
        </div>
        <details className="mt-3 rounded-[var(--fp-radius)] border border-[var(--fp-border)] bg-[var(--fp-bg-card)] p-3 shadow-fp-sm">
          <summary className="cursor-pointer font-sans text-sm font-semibold text-[var(--fp-text-muted)]">
            Avertismente și praguri
          </summary>
          <AlertingBlock {...props} />
        </details>
      </>
    );
  }

  return (
    <>
      {kpiTiles}
      <AlertingBlock {...props} />
    </>
  );
}
