import { useCallback, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { useDateRollover } from "../../../hooks/useDateRollover";
import { normalizeSelectedDates } from "../../../utils/appUtils";
import { buildTierDates, clampTierDates } from "../helpers";

type Args = {
  date: string;
  setDate: Dispatch<SetStateAction<string>>;
  selectedDates: string[];
  setSelectedDates: Dispatch<SetStateAction<string[]>>;
  userTier: string;
  /** Today's local calendar key; the forecast window is anchored on it. */
  todayKey: string;
};

/**
 * The browsed day and the days a Predict run covers, derived from the persisted
 * date selection and the plan — plus the midnight / cross-tab rollover and the
 * short "date synced" badge it raises.
 *
 * The persisted `date` / `selectedDates` stay with the caller: league selection
 * reads them before this point in the workspace.
 */
export function useWorkspaceDates({ date, setDate, selectedDates, setSelectedDates, userTier, todayKey }: Args) {
  const [dateSyncBadgeUntil, setDateSyncBadgeUntil] = useState(0);

  const activePredictDates = useMemo(() => {
    const seedDate = normalizeSelectedDates(selectedDates.length ? selectedDates : [date])[0] || date;
    return clampTierDates(seedDate, userTier, selectedDates.length ? selectedDates : [seedDate]);
  }, [selectedDates, date, userTier]);

  /*
    The days this plan may FORECAST, anchored on TODAY rather than on the browsed
    day. `clampTierDates` above anchors on the seed date, which is right for
    trimming a multi-day range but cannot answer "may this account go to
    tomorrow at all" — walked forward a day at a time it would keep saying yes.
    `buildTierDates` is the same rule (tierPredictWindowDays: free 1, premium 2,
    ultra 3) read from today, which is the question the day strip asks.
  */
  const forecastableDates = useMemo(() => buildTierDates(todayKey, userTier), [todayKey, userTier]);

  const rollToDate = useCallback(
    (nextDate: string) => {
      setDate(nextDate);
      setSelectedDates((prev) => {
        const normalized = normalizeSelectedDates(prev?.length ? prev : [nextDate]);
        const anchored = [nextDate, ...normalized.filter((d) => d !== nextDate)];
        return clampTierDates(nextDate, userTier, anchored);
      });
      setDateSyncBadgeUntil(Date.now() + 6000);
    },
    [setDate, setSelectedDates, userTier]
  );
  useDateRollover({
    date,
    onRollToDate: rollToDate,
    storageKeys: ["footy.date", "footy.user.date"]
  });

  useEffect(() => {
    if (dateSyncBadgeUntil <= Date.now()) return;
    const tm = setTimeout(() => setDateSyncBadgeUntil(0), Math.max(0, dateSyncBadgeUntil - Date.now()));
    return () => clearTimeout(tm);
  }, [dateSyncBadgeUntil]);

  return { activePredictDates, forecastableDates, rollToDate, dateSyncBadgeUntil };
}
