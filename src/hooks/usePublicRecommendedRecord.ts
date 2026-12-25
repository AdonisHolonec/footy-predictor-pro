import { useEffect, useState } from "react";
import { loadPublicTrackRecord, type RecommendedRecord } from "../services/trackRecordService";

/** Last-30-days record of the recommended pick for the public pages; null until loaded or when unavailable. */
export function usePublicRecommendedRecord(): RecommendedRecord | null {
  const [record, setRecord] = useState<RecommendedRecord | null>(null);
  useEffect(() => {
    let alive = true;
    void loadPublicTrackRecord(30)
      .then((json) => {
        if (alive) setRecord(json.recommended ?? null);
      })
      .catch(() => null);
    return () => {
      alive = false;
    };
  }, []);
  return record;
}
