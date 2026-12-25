import type { PredictionReason } from "../types";
import type { TranslateFn } from "./types";

const STRENGTH = new Set(["home_attack", "away_attack", "home_defense", "away_defense", "home_advantage"]);

/**
 * A pick's reason in the reader's language. The engine writes English labels for its
 * logs; the code and value are enough to say the same thing plainly. An unknown code
 * keeps its label, so a new reason is never silently dropped.
 */
export function reasonText(t: TranslateFn, reason: Pick<PredictionReason, "code" | "label" | "value">): string {
  const value = reason.value == null ? Number.NaN : Number(reason.value);
  if (!Number.isFinite(value)) return reason.label;
  if (STRENGTH.has(reason.code)) {
    const size = Math.round(Math.abs(value));
    return t(`reason.${reason.code}.${size === 0 ? "same" : value > 0 ? "up" : "down"}`, { n: size });
  }
  switch (reason.code) {
    case "expected_goals":
    case "referee_avg_goals":
      return t(`reason.${reason.code}`, { n: value.toFixed(1) });
    case "btts_model":
    case "ou25_prob":
      return t(`reason.${reason.code}`, { n: Math.round(value) });
    case "odds_support":
    case "odds_against":
    case "odds_aligned":
      return t(`reason.${reason.code}`);
    default:
      return reason.label;
  }
}

/** "WWDL" as the reader's own initials (RO: V, E, Î). */
export function localForm(form: string | null | undefined, t: TranslateFn): string {
  const initial: Record<string, string> = { W: t("reason.formWin"), D: t("reason.formDraw"), L: t("reason.formLoss") };
  return String(form ?? "").replace(/[WDL]/g, (c) => initial[c]);
}
