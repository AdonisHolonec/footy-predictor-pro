import type { TranslateFn } from "../i18n/types";
import type { MatchLiveEvent, MatchLiveEventType, PredictionRow } from "../types";
import { lastOf, pressingNow, type WavePoint } from "./momentumWave";

/** Everything the live card says in words: events, their reasons, and who is pressing. */

const ICONS: Record<MatchLiveEventType, string> = {
  goal: "⚽",
  penalty: "⚽",
  ownGoal: "⚽",
  penaltyMissed: "❌",
  yellow: "🟨",
  red: "🟥",
  substitution: "🔁",
  var: "📺"
};
const LABEL_KEYS: Record<MatchLiveEventType, string> = {
  goal: "match.eventGoal",
  ownGoal: "match.eventOwnGoal",
  penalty: "match.eventPenalty",
  penaltyMissed: "match.eventPenaltyMissed",
  yellow: "match.eventYellow",
  red: "match.eventRed",
  substitution: "match.eventSubstitution",
  var: "match.eventVar"
};

export const eventIcon = (kind: MatchLiveEventType) => ICONS[kind];
export const eventLabel = (t: TranslateFn, kind: MatchLiveEventType) => t(LABEL_KEYS[kind]);
export const isGoal = (kind: MatchLiveEventType) => ICONS[kind] === "⚽";

/** "45'" or, when extra time is known, "45+2'". */
export const formatMinute = (minute: number, extra?: number | null) => (extra ? `${minute}+${extra}'` : `${minute}'`);

/** The provider writes in English and in its own words; what is not recognised is not shown. */
const REASONS: ReadonlyArray<[RegExp, string]> = [
  [/offside/i, "match.reasonOffside"],
  [/hand\s?ball/i, "match.reasonHandball"],
  [/argument|dissent/i, "match.reasonDissent"],
  [/time\s?wasting|delay/i, "match.reasonTimeWasting"],
  [/simulation|diving/i, "match.reasonSimulation"],
  [/holding/i, "match.reasonHolding"],
  [/tripping/i, "match.reasonTripping"],
  [/violent|fight/i, "match.reasonViolent"],
  [/unsport|unallowed|celebration/i, "match.reasonUnsporting"],
  [/serious\s?foul/i, "match.reasonSeriousFoul"],
  [/foul/i, "match.reasonFoul"]
];
const DECISIONS: ReadonlyArray<[RegExp, string]> = [
  [/goal.*(cancel|disallow)/i, "match.varGoalCancelled"],
  [/goal.*confirm/i, "match.varGoalConfirmed"],
  [/penalty.*(cancel|disallow)/i, "match.varPenaltyCancelled"],
  [/penalty.*(confirm|award)/i, "match.varPenaltyConfirmed"],
  [/card.*cancel/i, "match.varCardCancelled"],
  [/card.*(upgrade|given|confirm)/i, "match.varCardGiven"]
];
const read = (t: TranslateFn, table: ReadonlyArray<[RegExp, string]>, text?: string) => {
  const key = text && table.find(([pattern]) => pattern.test(text))?.[1];
  return key ? t(key) : null;
};

/** An event in two lines: who or what, then what else is known about it. */
export function eventLines(event: MatchLiveEvent, t: TranslateFn): { main: string; more: string | null } {
  const label = eventLabel(t, event.type);
  const reason = read(t, REASONS, event.reason) ?? read(t, REASONS, event.detail);
  if (event.type === "substitution") {
    if (event.playerIn && event.playerOut) {
      return { main: t("match.subIn", { player: event.playerIn }), more: t("match.subOut", { player: event.playerOut }) };
    }
    return { main: [event.player, event.assist].filter(Boolean).join(" ↔ ") || label, more: null };
  }
  if (event.type === "var") {
    return { main: read(t, DECISIONS, event.detail) ?? label, more: [event.player, reason].filter(Boolean).join(", ") || null };
  }
  const more = [
    event.player && event.type !== "goal" && event.type !== "yellow" && event.type !== "red" ? label : null,
    isGoal(event.type) && event.assist ? `${t("match.eventAssist")}: ${event.assist}` : null,
    reason
  ];
  return { main: event.player || label, more: more.filter(Boolean).join(", ") || null };
}

const teamName = (match: PredictionRow, side: "home" | "away") => match.teams[side];

/** One sentence on who is pressing; from the whole match when the last minutes were not observed. */
export function pressingSentence(match: PredictionRow, wave: WavePoint[][], t: TranslateFn): string | null {
  const now = pressingNow(wave, match.score?.minute ?? 0);
  if (now?.side === "level") return t("match.pressingLevel");
  if (now) return t(now.since ? "match.pressingSince" : "match.pressingTeam", { team: teamName(match, now.side), m: now.since ?? "" });
  const overall = match.momentum?.dominantTeam;
  if (!overall) return null;
  return overall === "balanced" ? t("match.pressingLevel") : t("match.pressingOverall", { team: teamName(match, overall) });
}

/** The closed card in one line: the last thing that happened, else who is pressing. */
export function liveSummary(match: PredictionRow, t: TranslateFn, wave: WavePoint[][]): { icon: string | null; text: string } | null {
  const last = lastOf(match.liveEvents);
  if (last) {
    const who = last.playerIn ?? last.player;
    const text = `${formatMinute(last.minute, last.extra)} ${eventLabel(t, last.type)} ${teamName(match, last.team)}`;
    return { icon: eventIcon(last.type), text: who ? `${text}, ${who}` : text };
  }
  const pressing = pressingSentence(match, wave, t);
  return pressing ? { icon: null, text: pressing } : null;
}
