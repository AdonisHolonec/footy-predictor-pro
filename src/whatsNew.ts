import type { Locale } from "./i18n/types";

/**
 * "Ce e nou": what people can see changed, newest first, in plain words. Add an entry in the
 * PR that brings something visible, at most three lines; anything smaller goes unannounced.
 * `date` is the day it goes live; several releases of one day share an entry.
 */
export type WhatsNewEntry = { date: string; lines: Record<Locale, string[]> };

export const WHATS_NEW: WhatsNewEntry[] = [
  {
    date: "2027-01-02",
    lines: {
      ro: ["Dimineața primești o notificare cu cea mai bună reușită de ieri și una cu meciurile de azi cu încredere ridicată."],
      en: ["In the morning you get one notification with yesterday's best success and one with today's high-confidence matches."]
    }
  },
  {
    date: "2026-12-31",
    lines: {
      ro: ["Vezi în timpul meciului cei mai buni jucători ai fiecărei echipe, cu nota fiecăruia."],
      en: ["During the match you can see each team's best players, with their ratings."]
    }
  },
  {
    date: "2026-12-30",
    lines: {
      ro: [
        "Sub fiecare meci live vezi ce se întâmplă: goluri, cartonașe, schimbări și statistici.",
        "Momentum arată acum, ca un val, cine apasă mai mult și de când.",
        "Golurile așteptate (xG) se actualizează în timpul meciului."
      ],
      en: [
        "Under every live match you can see what is happening: goals, cards, substitutions and statistics.",
        "Momentum now shows, as a wave, who is on top and since when.",
        "Expected goals (xG) update while the match is being played."
      ]
    }
  }
];
