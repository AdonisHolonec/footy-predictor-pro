import type { TranslateFn } from "../i18n/types";
import type { PerMatchStats, PoissonMarketProbs, PredictionRow, TeamSeasonStats } from "../types";
import { formatRecommendedPick, type MarketFamilyKey } from "./formatRecommendation";
import { countOf, decimal } from "./countWords";

/** What we expect on a market, as a chance. */
export type Estimate = { label: string; pct: number };
export type Insight = {
  key: "goals" | "firstHalf" | "corners" | "shots" | "cards" | "h2h" | "missing";
  icon: MarketFamilyKey;
  title: string;
  estimates: Estimate[];
  facts: string[];
};

type Side = "home" | "away";
const SIDES: Side[] = ["home", "away"];
const FACTS_SHOWN = 3;
/** A line is worth naming only from this chance on; below it the match could go either way. */
const LIKELY = 60;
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

/** The market model never expects more than this from one team, so a team at the ceiling is underestimated. */
const TEAM_CEILING = 14;
/** Without the teams' own numbers, or with a team at the ceiling, the estimate says nothing true about this match. */
const reliable = (m: PoissonMarketProbs | undefined): m is PoissonMarketProbs =>
  Boolean(m) && !m!.usedFallback && !(Math.max(m!.lambdaHome, m!.lambdaAway) >= TEAM_CEILING);

/** The estimate is the competition's average, the same for every match in it. */
const isLeagueAverage = (m: PoissonMarketProbs) => known(m.leagueBaseline) && Math.abs(m.expectedTotal - m.leagueBaseline) < 0.05;

/**
 * The most telling line that is still likely: the highest one to be passed ("over 9.5"
 * says more than "over 7.5"), or the lowest one to hold when we expect fewer than the
 * competition usually gives.
 */
function likelyLine(market: PoissonMarketProbs | undefined, name: (side: "Over" | "Under", line: number) => string): Estimate[] {
  if (!reliable(market)) return [];
  const under = known(market.leagueBaseline) && !isLeagueAverage(market) && market.expectedTotal < market.leagueBaseline;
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

function perMatch(match: PredictionRow, market: "corners" | "cards" | "shots", t: TranslateFn, locale: string): string[] {
  return SIDES.flatMap((side) => {
    const s: (PerMatchStats & { onTarget?: number }) | undefined = match.matchStats?.[side]?.[market];
    if (!s) return [];
    const key = market === "shots" && known(s.onTarget) ? "shotsOnTarget" : market;
    return [
      t(`insights.${key}`, {
        team: match.teams[side],
        for: decimal(s.for, locale),
        against: decimal(s.against, locale),
        on: known(s.onTarget) ? decimal(s.onTarget, locale) : ""
      })
    ];
  });
}

/** "We expect about 10.6 corners; the league average is 10.7." */
function expected(market: PoissonMarketProbs | undefined, noun: "corners" | "shots" | "cards", t: TranslateFn, locale: string): string[] {
  if (!reliable(market) || !known(market.expectedTotal)) return [];
  const n = market.expectedTotal;
  if (isLeagueAverage(market)) return [t("insights.leagueOnly", { n: decimal(n, locale) })];
  const amount = t(`insights.amount.${noun}`, { n: decimal(n, locale) });
  const average = market.leagueBaseline;
  return [
    known(average)
      ? t("insights.expectedVsLeague", { amount, average: decimal(average, locale) })
      : t("insights.expected", { amount })
  ];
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
 * Two short estimates for a card: the goals, then the corners. Cards and shots stay in
 * the detail: their estimate is often the competition's, the same on every card.
 */
export function cardEstimatesFor(match: PredictionRow, t: TranslateFn): Estimate[] {
  const [first, ...rest] = goalEstimates(match, t);
  return [first, ...cornerEstimates(match, t), ...rest].filter(Boolean).slice(0, 2);
}

/**
 * What the numbers say, market by market: our estimate and the season facts behind it.
 *
 * Every sentence is a stored figure put into words. A market with nothing to say, or
 * outside the reader's plan (the server leaves its numbers out), is not listed.
 */
export function matchInsights(match: PredictionRow, t: TranslateFn, locale: string): Insight[] {
  const { probs, matchStats: stats, teams } = match;

  const goals = SIDES.flatMap((side) => goalFacts(teams[side], stats?.[side], t))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, FACTS_SHOWN)
    .map((f) => f.text);

  const firstHalf = SIDES.flatMap((side) => {
    const half = stats?.[side]?.firstHalf;
    return (["scored", "conceded"] as const).flatMap((kind) => {
      const g = half?.[kind];
      // A handful of goals says nothing about when a team scores.
      return g && g.all >= 8
        ? [{ weight: Math.abs(g.first / g.all - 0.45), text: t(`insights.firstHalf.${kind}`, { team: teams[side], n: g.first, of: countOf(g.all, "goals", t) }) }]
        : [];
    });
  })
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 2)
    .map((f) => f.text);

  const h2h = stats?.h2h;
  const missing = SIDES.flatMap((side) => {
    const m = stats?.missing?.[side];
    if (!m) return [];
    const names = m.names.join(", ");
    return [t(m.n > m.names.length ? "insights.missingMore" : "insights.missing", { team: teams[side], names, n: m.n - m.names.length })];
  });

  const all: Insight[] = [
    { key: "goals", icon: "GOALS", title: t("insights.title.goals"), estimates: goalEstimates(match, t), facts: goals },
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
      key: "corners",
      icon: "CORNERS",
      title: t("insights.title.corners"),
      estimates: cornerEstimates(match, t),
      facts: [...expected(probs?.corners, "corners", t, locale), ...perMatch(match, "corners", t, locale)]
    },
    {
      key: "shots",
      icon: "SHOTS",
      title: t("insights.title.shots"),
      estimates: shotEstimates(match, t),
      facts: [...expected(probs?.shotsTotal, "shots", t, locale), ...perMatch(match, "shots", t, locale)]
    },
    {
      key: "cards",
      icon: "CARDS",
      title: t("insights.title.cards"),
      estimates: cardEstimates(match, t),
      facts: [...expected(probs?.cards, "cards", t, locale), ...perMatch(match, "cards", t, locale)]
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
