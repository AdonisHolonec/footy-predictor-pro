import { AdminModelMetricsPanel } from "../AdminModelMetricsPanel";
import type { TechnicalPanelProps } from "./AdminTechnical";

export default function ModelTrainingPanel({ accessToken }: TechnicalPanelProps) {
  return <AdminModelMetricsPanel accessToken={accessToken ?? undefined} days={45} />;
}
