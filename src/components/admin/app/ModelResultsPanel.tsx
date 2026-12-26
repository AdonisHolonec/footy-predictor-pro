import { useEffect } from "react";
import { useBacktest } from "../../../hooks/useBacktest";
import { resolveApiUsage } from "../../../utils/apiUsage";
import EnterpriseDashboard from "../../analytics/EnterpriseDashboard";
import StatisticsPanel from "../../panels/StatisticsPanel";
import type { TechnicalPanelProps } from "./AdminTechnical";

/** Only an admin reaches this panel, so there is no sign-in to ask for. */
const signedIn = () => true;

export default function ModelResultsPanel({ usageSnapshot, onLoadUsage }: TechnicalPanelProps) {
  const backtest = useBacktest({ requireAuth: signedIn });

  useEffect(() => {
    void backtest.loadKpi(45);
    void backtest.loadAlerts(7);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opening; the hook's identity changes on every render
  }, []);

  return (
    <div className="space-y-5">
      <StatisticsPanel {...backtest} alertsCollapsible kpiMaxWidthClass="max-w-full" />
      <EnterpriseDashboard {...resolveApiUsage(usageSnapshot)} usageSnapshot={usageSnapshot} onLoadUsage={onLoadUsage} />
    </div>
  );
}
