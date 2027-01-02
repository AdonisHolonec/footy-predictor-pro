/**
 * YYYY-MM-DD calendar date in Europe/Bucharest for grouping /fixtures?date= calls.
 * Avoids UTC midnight shifting vs API-Football day buckets used elsewhere in the app (RO).
 */
export function calendarDateKeyEuropeBucharest(isoString) {
  if (!isoString) return null;
  try {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return null;
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Bucharest",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(d);
  } catch {
    return null;
  }
}

/** Current calendar date YYYY-MM-DD in Europe/Bucharest (for cron defaults). */
export function todayCalendarEuropeBucharest(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Bucharest",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(now);
}

/** The hour of the day (0-23) in Europe/Bucharest. */
export function hourEuropeBucharest(now = Date.now()) {
  return Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "Europe/Bucharest" }).format(new Date(now)));
}

/** The calendar date `days` after `date` (both YYYY-MM-DD). */
export function shiftCalendarDate(date, days) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
