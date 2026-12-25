import type { Locale } from "../i18n/types";

/** Kickoff in the viewer's own time zone, always on the 24-hour clock, whatever the browser's language. */
export function clockTime(kickoff: string | Date, locale: Locale): string {
  return new Date(kickoff).toLocaleTimeString(locale === "ro" ? "ro-RO" : "en-GB", { hour: "2-digit", minute: "2-digit" });
}
