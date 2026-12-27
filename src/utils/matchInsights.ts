import type { TranslateFn } from "../i18n/types";
import type { PerMatchStats, PoissonMarketProbs, PredictionRow, TeamSeasonStats } from "../types";
import { formatRecommendedPick, type MarketFamilyKey } from "./formatRecommendation";
import { favouriteSide, readChances } from "./matchChances";
import { countOf, decimal } from "./countWords";

/** What we expect on a market, as a chance. */
export type Estimate = { label: string; pct: number };
export type Insight = {
  key: "goals" | "opponent" | "firstHalf" | "corners" | "shots" | "cards" | "h2h" | "missing";
  icon: MarketFamilyKey;
  title: string;
  estimates: Estimate[];
  facts: string[];
};

type Side = "home" | "away";
const SIDES: Side[] = ["home", "away"];
const FACTS_SHOWN = 2;
/** A line is worth naming only from this chance on; below it the match could go either way. */
const LIKELY = 60;
/** How far above an ordinary team a figure must be to count as a strength. */
const STANDS_OUT = 0.05;
/** For the two-way goal markets a smaller lean is still news. */
const LEANING = 55;

const pickWords = (match: PredictionRow, t: TranslateFn, pick: string, family: string, period?: string) =>
  formatRecommendedPick({ pick, family, period } as PredictionRow["recommended"], match.teams, t).label;

const known = (n: unknown): n is number => n !== null && n !== undefined && Number.isFinite(Number(n));

/** The likelier side of a yes/no market, when it leans enough to mention. */
function leaning(chance: number | undefined, yes: string, no: string, name: (pick: string) => string): Estimate[] {
  if (!known(chance)) return [];
  const pick = chance >= 50 ? { pick: yes, pct: chance } : { pick: no, pct: 100 - chance };
  return pick.pct >= LEANING ? [{ label: name(pick.pick), pct: Math.round(pick.pct) }] : [];
}

/** Shots saved before their estimate had a competition average stopped at this many per team. */
const TEAM_CEILING = 14;
/** Without the teams' own numbers, or with a team at the ceiling, the estimate says nothing true about this match. */
const reliable = (m: PoissonMarketProbs | undefined): m is PoissonMarketProbs =>
  Boolean(m) && !m!.usedFallback && (known(m!.leagueBaseline) || Math.max(m!.lambdaHome, m!.lambdaAway) < TEAM_CEILING);

/** The estimate is the competition's average, the same for every match in it: it says nothing about this one. */
const isLeagueAverage = (m: PoissonMarketProbs) => known(m.leagueBaseline) && Math.abs(m.expectedTotal - m.leagueBaseline) < 0.05;

/**
 * The most telling line that is still likely: the highest one to be passed ("over 9.5"
 * says more than "over 7.5"), or the lowest one to hold when we expect fewer than the
 * competition usually gives.
 */
function likelyLine(market: PoissonMarketProbs | undefined, name: (side: "Over" | "Under", line: number) => string): Estimate[] {
  if (!reliable(market) || isLeagueAverage(market)) return [];
  const under = known(market.leagueBaseline) && market.expectedTotal < market.leagueBaseline;
  const lines = Object.entries(market.total ?? {})
    .map(([key, over]) => ({ line: Number(key.replace("o", "").replace("_", ".")), pct: under ? 100 - Number(over) : Number(over) }))
    .filter((l) => Number.isFinite(l.line) && l.pct >= LIKELY)
    .sort((a, b) => (under ? a.line - b.line : b.line - a.line));
  return lines.length ? [{ label: name(under ? "Under" : "Over", lines[0].line), pct: Math.round(lines[0].pct) }] : [];
}

/** How the goals usually fall for one team: only what stands out from an ordinary season. */
function goalFacts(team: string, s: TeamSeasonStats | undefined, t: TranslateFn) {
  const played = s?.total?.played;
  if (!s || !played) return [];
  const of = countOf(played, "matches", t);
  const fact = (key: string, n: number | undefined, from: number) =>
    known(n) && n / played >= from ? [{ weight: n / played - from, text: t(`insights.${key}`, { team, n, of }) }] : [];
  return [
    ...fact("twoPlus", s.twoPlus, 0.5),
    ...fact("scoredIn", known(s.blanks) ? played - s.blanks : undefined, 0.85),
    ...fact("blanks", s.blanks, 0.35),
    ...fact("cleanSheets", s.cleanSheets, 0.4),
    ...fact("concededIn", known(s.cleanSheets) ? played - s.cleanSheets : undefined, 0.85)
  ];
}

/** One team's average for and against on a market. */
function perMatch(match: PredictionRow, side: Side, market: "corners" | "cards" | "shots", t: TranslateFn, locale: string): string[] {
  const s: (PerMatchStats & { onTarget?: number }) | undefined = match.matchStats?.[side]?.[market];
  if (!s) return [];
  return [
    t(`insights.${market === "shots" && known(s.onTarget) ? "shotsOnTarget" : market}`, {
      team: match.teams[side],
      for: decimal(s.for, locale),
      against: decimal(s.against, locale),
      on: known(s.onTarget) ? decimal(s.onTarget, locale) : ""
    })
  ];
}

/** "We expect about 9.3 corners in this match." */
function expected(market: PoissonMarketProbs | undefined, noun: "corners" | "shots" | "cards", t: TranslateFn, locale: string): string[] {
  if (!reliable(market) || isLeagueAverage(market) || !known(market.expectedTotal)) return [];
  return [t("insights.expected", { amount: t(`insights.amount.${noun}`, { n: decimal(market.expectedTotal, locale) }) })];
}

/**
 * The one thing the other side does best: whichever of its figures stands furthest
 * above what an ordinary team does. Null when nothing does.
 */
function bestOf(match: PredictionRow, side: Side, t: TranslateFn, locale: string): string | null {
  const s = match.matchStats?.[side];
  if (!s) return null;
  const team = match.teams[side];
  const played = s.total?.played;
  const counted = (key: string, n: number | undefined, ordinary: number) =>
    played && known(n) ? [{ lead: n / played - ordinary, text: t(`insights.${key}`, { team, n, of: countOf(played, "matches", t) }) }] : [];
  const ahead = (market: "corners" | "shots") => {
    const m = s[market];
    return m && m.for + m.against > 0 ? [{ lead: m.for / (m.for + m.against) - 0.5, text: perMatch(match, side, market, t, locale)[0] }] : [];
  };
  const [best] = [
    ...counted("scoredIn", played && known(s.blanks) ? played - s.blanks : undefined, 0.75),
    ...counted("twoPlus", s.twoPlus, 0.45),
    ...counted("cleanSheets", s.cleanSheets, 0.28),
    ...ahead("corners"),
    ...ahead("shots")
  ].sort((a, b) => b.lead - a.lead);
  return best && best.lead >= STANDS_OUT ? best.text : null;
}

/** The goal markets of a match, the total first. */
function goalEstimates(match: PredictionRow, t: TranslateFn): Estimate[] {
  return [
    ...leaning(match.probs?.pO25, "Over 2.5", "Under 2.5", (pick) => pickWords(match, t, pick, "Over/Under")),
    ...leaning(match.probs?.pGG, "GG", "NGG", (pick) => pickWords(match, t, pick, "BTTS"))
  ];
}

const cornerEstimates = (match: PredictionRow, t: TranslateFn) =>
  likelyLine(match.probs?.corners, (side, line) => pickWords(match, t, `${side} ${line}`, "Corners"));
const shotEstimates = (match: PredictionRow, t: TranslateFn) =>
  likelyLine(match.probs?.shotsTotal, (side, line) => pickWords(match, t, `Shots ${side} ${line}`, "Shots"));
const cardEstimates = (match: PredictionRow, t: TranslateFn) =>
  likelyLine(match.probs?.cards, (side, line) => pickWords(match, t, `${side} ${line}`, "Cards"));

/**
 * Two short estimates for a card: the goals, then the corners.
 */
export function cardEstimatesFor(match: PredictionRow, t: TranslateFn): Estimate[] {
  const [first, ...rest] = goalEstimates(match, t);
  return [first, ...cornerEstimates(match, t), ...rest].filter(Boolean).slice(0, 2);
}

/**
 * What the numbers say, market by market: our estimate and what the favourite does there,
 * then the other side's best figure. Never the competition's average: it would be the same
 * sentence on every match of the day.
 *
 * Every sentence is a stored figure put into words. A market with nothing to say, or
 * outside the reader's plan (the server leaves its numbers out), is not listed.
 */
export function matchInsights(match: PredictionRow, t: TranslateFn, locale: string): Insight[] {
  const { probs, matchStats: stats, teams } = match;
  const top = favouriteSide(readChances(probs));
  const other: Side = top === "home" ? "away" : "home";
  const best = bestOf(match, other, t, locale);

  const goals = goalFacts(teams[top], stats?.[top], t)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, FACTS_SHOWN)
    .map((f) => f.text);

  const firstHalf = (["scored", "conceded"] as const).flatMap((kind) => {
    const g = stats?.[top]?.firstHalf?.[kind];
    // A handful of goals says nothing about when a team scores.
    return g && g.all >= 8 ? [t(`insights.firstHalf.${kind}`, { team: teams[top], n: g.first, of: countOf(g.all, "goals", t) })] : [];
  });

  const h2h = stats?.h2h;
  const missing = SIDES.flatMap((side) => {
    const m = stats?.missing?.[side];
    if (!m) return [];
    const names = m.names.join(", ");
    return [t(m.n > m.names.length ? "insights.missingMore" : "insights.missing", { team: teams[side], names, n: m.n - m.names.length })];
  });

  const all: Insight[] = [
    { key: "goals", icon: "GOALS", title: t("insights.title.goals"), estimates: goalEstimates(match, t), facts: goals },
    { key: "opponent", icon: "OTHER", title: t("insights.title.opponent", { team: teams[other] }), estimates: [], facts: best ? [best] : [] },
    {
      key: "corners",
      icon: "CORNERS",
      title: t("insights.title.corners"),
      estimates: cornerEstimates(match, t),
      facts: [...expected(probs?.corners, "corners", t, locale), ...perMatch(match, top, "corners", t, locale)]
    },
    {
      key: "firstHalf",
      icon: "GOALS",
      title: t("insights.title.firstHalf"),
      estimates: known(probs?.firstHalf?.pO05)
        ? [{ label: t("insights.firstHalf.goal"), pct: Math.round(probs.firstHalf!.pO05) }]
        : [],
      facts: firstHalf
    },
    {
      key: "shots",
      icon: "SHOTS",
      title: t("insights.title.shots"),
      estimates: shotEstimates(match, t),
      facts: [...expected(probs?.shotsTotal, "shots", t, locale), ...perMatch(match, top, "shots", t, locale)]
    },
    {
      key: "cards",
      icon: "CARDS",
      title: t("insights.title.cards"),
      estimates: cardEstimates(match, t),
      facts: [...expected(probs?.cards, "cards", t, locale), ...perMatch(match, top, "cards", t, locale)]
    },
    {
      key: "h2h",
      icon: "1X2",
      title: t("insights.title.h2h"),
      estimates: [],
      facts: h2h
        ? [
            t("insights.h2h", {
              n: h2h.n,
              home: teams.home,
              away: teams.away,
              homeWins: countOf(h2h.home, "wins", t),
              draws: countOf(h2h.draw, "draws", t),
              awayWins: countOf(h2h.away, "wins", t)
            }),
            t("insights.h2hGoals", { avg: decimal(h2h.goals / h2h.n, locale), both: h2h.bothScored, n: h2h.n })
          ]
        : []
    },
    { key: "missing", icon: "OTHER", title: t("insights.title.missing"), estimates: [], facts: missing }
  ];
  return all.filter((i) => i.estimates.length > 0 || i.facts.length > 0);
}
