/**
 * Who shows each competition in Romania, on official channels only.
 *
 * Rights are sold by season, so the list is checked once a year and stops showing by
 * itself when the season ends: no answer is better than last year's. A competition we
 * could not confirm is left out. Checked 27 Dec 2026 against the channels' own pages
 * and at least one independent source where theirs does not name the competition.
 */
export type Broadcaster = {
  name: string;
  /** The official programme, or the platform's own page. */
  url: string;
  /** Shows only part of the matches, chosen round by round. */
  partial?: boolean;
};

const DIGI: Broadcaster = { name: "Digi Sport", url: "https://www.digisport.ro/program-tv", partial: true };
const PRIMA: Broadcaster = { name: "Prima Sport", url: "https://www.primaplay.ro/programtv", partial: true };
const VOYO: Broadcaster = { name: "VOYO", url: "https://voyo.protv.ro/" };
const APPLE_TV: Broadcaster = { name: "Apple TV", url: "https://tv.apple.com/" };

/** The last day the list holds for: the end of the 2026-27 season. */
const VALID_UNTIL = Date.parse("2027-06-30T23:59:59Z");

const BY_LEAGUE: Record<number, Broadcaster[]> = {
  2: [DIGI, PRIMA], // Champions League
  3: [DIGI, PRIMA], // Europa League
  848: [DIGI, PRIMA], // Conference League
  39: [VOYO], // Premier League
  40: [DIGI], // Championship
  61: [VOYO], // Ligue 1
  78: [DIGI, PRIMA], // Bundesliga
  88: [PRIMA], // Eredivisie
  94: [DIGI], // Liga Portugal
  135: [DIGI, PRIMA], // Serie A
  140: [DIGI, PRIMA], // La Liga
  141: [DIGI, PRIMA], // La Liga 2
  253: [APPLE_TV], // MLS
  283: [DIGI, PRIMA], // SuperLiga
  284: [DIGI, PRIMA], // Liga 2
  285: [DIGI, PRIMA] // Cupa României
};

/** The channels for a match, by competition and kickoff; empty when we do not know. */
export function broadcastersFor(leagueId: number | null | undefined, kickoff: string): Broadcaster[] {
  return Date.parse(kickoff) <= VALID_UNTIL ? (BY_LEAGUE[Number(leagueId)] ?? []) : [];
}
