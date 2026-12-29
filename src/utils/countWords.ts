import type { TranslateFn } from "../i18n/types";

export type CountNoun = "goals" | "matches" | "finished" | "wins" | "draws" | "losses" | "places" | "predictions";

/**
 * A number with its noun, in the reader's grammar: "a goal", "7 goals". Romanian puts
 * "de" in between from 20 up, except after 01–19: "19 goluri", "20 de goluri", "103 goluri".
 */
export function countOf(n: number, noun: CountNoun, t: TranslateFn): string {
  if (n === 0) return t(`count.${noun}.none`);
  if (n === 1) return t(`count.${noun}.one`);
  const tail = n % 100;
  return t(`count.${noun}.${n >= 20 && (tail === 0 || tail >= 20) ? "of" : "many"}`, { n });
}

/** One decimal at most, with the reader's decimal mark. */
export const decimal = (n: number, locale: string) =>
  Number(n).toLocaleString(locale === "ro" ? "ro-RO" : "en-GB", { maximumFractionDigits: 1 });
