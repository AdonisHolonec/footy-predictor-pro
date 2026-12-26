import { useCallback, useEffect, useState } from "react";
import { loadPerfAdmin } from "../../../services/performanceService";
import type { PerfAdminSnapshot } from "../../../types/index";
import AdminPerformanceTables from "../../panels/AdminPerformanceTables";
import type { TechnicalPanelProps } from "./AdminTechnical";

export default function UserResultsPanel({ accessToken }: TechnicalPanelProps) {
  const [snapshot, setSnapshot] = useState<PerfAdminSnapshot | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      setSnapshot(await loadPerfAdmin(accessToken));
    } catch {
      // Keep the previous reading; the reload button stays available.
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void load();
  }, [load]);

  return <AdminPerformanceTables perfAdminSnapshot={snapshot} perfAdminLoading={loading} onReload={() => void load()} />;
}
