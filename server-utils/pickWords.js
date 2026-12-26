/**
 * What a pick is called, in both languages: the one place, for the app, the public
 * pages and the alert email. "DC 12 · FT" is how we store it, never how we say it.
 *
 * Presentation only. Ranking uses classifyMarketFamily() (value/valueMarkets.js) and
 * grading uses resolveRecommendedValidation() (cardMarketSettlement.js): keep them apart.
 */

/** Also the app's `recommendation.*` texts. `{line}` and `{team}` are filled in. */
export const PICK_WORDS = {
  ro: {
    teamWin: "Câștigă {team}", homeWin: "Câștigă gazdele", awayWin: "Câștigă oaspeții", draw: "Egal",
    teamNoLoss: "{team} nu pierde", homeNoLoss: "Gazdele nu pierd", awayNoLoss: "Oaspeții nu pierd", noDraw: "Nu se termină egal",
    bttsYes: "Ambele echipe marchează", bttsNo: "Cel puțin o echipă nu marchează",
    over: "Peste {line} {market}", under: "Sub {line} {market}",
    goals: "goluri", corners: "cornere", cards: "cartonașe", shots: "șuturi în total", shotsOnTarget: "șuturi pe poartă",
    ofTeam: "{team}: {pick}", home: "Gazde", away: "Oaspeți",
    firstHalf: "{pick} în prima repriză", secondHalf: "{pick} în repriza a doua", extraTime: "{pick} în prelungiri",
    correctScore: "Scor exact {score}"
  },
  en: {
    teamWin: "{team} to win", homeWin: "Home team to win", awayWin: "Away team to win", draw: "Draw",
    teamNoLoss: "{team} win or draw", homeNoLoss: "Home win or draw", awayNoLoss: "Away win or draw", noDraw: "No draw",
    bttsYes: "Both teams score", bttsNo: "At least one team does not score",
    over: "Over {line} {market}", under: "Under {line} {market}",
    goals: "goals", corners: "corners", cards: "cards", shots: "total shots", shotsOnTarget: "shots on target",
    ofTeam: "{team}: {pick}", home: "Home", away: "Away",
    firstHalf: "{pick} in the first half", secondHalf: "{pick} in the second half", extraTime: "{pick} in extra time",
    correctScore: "Exact score {score}"
  }
};

/** Goals lines the model ever recommends at; mirrors GOALS_OU_LINES in cardMarketSettlement.js. */
const GOALS_LINES = new Set([1.5, 2.5, 3.5]);

/** Persisted family strings, case and separators ignored ("Over-Under", "over under"). */
const FAMILY = {
  "1x2": "1X2", "double chance": "DOUBLE_CHANCE", dc: "DOUBLE_CHANCE", btts: "BTTS", "over under": "GOALS",
  corners: "CORNERS", corner: "CORNERS", cards: "CARDS", card: "CARDS",
  shots: "SHOTS", shot: "SHOTS", "shots on target": "SHOTS", "correct score": "CORRECT_SCORE"
};
const plainFamily = (family) => String(family || "").trim().toLowerCase().replace(/[/_-]+/g, " ").replace(/\s+/g, " ");

/** Side and line of "Peste 2.5", "Over 10.5", "Cards Under 3.5"; null for anything else. */
function overUnder(pick) {
  const m = pick.match(/(peste|over|sub|under)\s*(\d+(?:[.,]\d+)?)/i);
  return m && { side: /^(peste|over)$/i.test(m[1]) ? "over" : "under", line: Number(m[2].replace(",", ".")) };
}

/** A market named in the pick itself beats an ambiguous family ("Over 10.5 Corners" saved as "Over/Under"). */
function familyFromTokens(pick) {
  if (/\bcorners?\b|cornere/i.test(pick)) return "CORNERS";
  if (/\bcards?\b|cartona|booking/i.test(pick)) return "CARDS";
  if (/\bshots?\b|\bsot\b|suturi|șuturi/i.test(pick)) return "SHOTS";
  return null;
}

/** For rows saved before `recommended.family` existed. */
function familyFromShape(pick) {
  const p = pick.trim().toLowerCase();
  if (["1", "x", "2"].includes(p)) return "1X2";
  if (["1x", "12", "x2"].includes(p)) return "DOUBLE_CHANCE";
  if (["gg", "ngg"].includes(p)) return "BTTS";
  if (/^\d+-\d+$/.test(p)) return "CORRECT_SCORE";
  const ou = overUnder(p);
  if (ou) return GOALS_LINES.has(ou.line) ? "GOALS" : "CORNERS";
  return "OTHER";
}

/** @returns {"1X2"|"DOUBLE_CHANCE"|"BTTS"|"GOALS"|"CORNERS"|"CARDS"|"SHOTS"|"CORRECT_SCORE"|"OTHER"} */
export function pickFamily(pick, family) {
  const raw = String(pick || "");
  const named = familyFromTokens(raw);
  if (named) return named;
  const saved = FAMILY[plainFamily(family)];
  if (saved === "GOALS") {
    // "Over/Under" at a line goals never use is an old corners pick.
    const ou = overUnder(raw);
    return ou && !GOALS_LINES.has(ou.line) ? "CORNERS" : "GOALS";
  }
  return saved || familyFromShape(raw);
}

/** Total shots and shots on target settle on different statistics: the words must say which. */
const onTarget = (pick, family) => plainFamily(family) === "shots on target" || /\bsot\b|on target|la poart|pe poart/i.test(pick);

const LINE_MARKET = { GOALS: "goals", CORNERS: "corners", CARDS: "cards" };

/**
 * What an over/under pick counts, as the key of its word above; null for a pick on the
 * result itself (who wins, both score, exact score).
 * @returns {"goals"|"corners"|"cards"|"shots"|"shotsOnTarget"|null}
 */
export function pickCounts(pick, family) {
  const raw = String(pick || "");
  if (!overUnder(raw)) return null;
  const market = pickFamily(raw, family);
  return market === "SHOTS" ? (onTarget(raw, family) ? "shotsOnTarget" : "shots") : LINE_MARKET[market] ?? null;
}
const PART = { first_half: "firstHalf", second_half: "secondHalf", extra_time: "extraTime" };
const lowerFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * The pick as someone would say it. A shape we do not know stays as stored, never guessed.
 * A whole match needs no words; an unknown period adds none.
 *
 * @param {{ pick?: string|null, family?: string|null, period?: string|null, scope?: string|null, bookLine?: number|string|null, line?: number|string|null }} pick
 * @param {{ home?: string|null, away?: string|null } | null | undefined} teams without names it says "home" and "away"
 * @param {(key: string, values?: Record<string, string|number>) => string} say
 * @param {(line: number) => string|number} [showLine]
 */
export function pickWords({ pick, family, period, scope, bookLine, line }, teams, say, showLine = String) {
  const raw = String(pick || "").trim();
  if (!raw) return "—";
  const code = raw.toUpperCase();
  const of = (side, named, unnamed) => (teams?.[side] ? say(named, { team: teams[side] }) : say(unnamed));
  const market = pickFamily(raw, family);
  const during = (words) => (PART[period] ? say(PART[period], { pick: words }) : words);

  if (market === "1X2") {
    if (code === "1") return during(of("home", "teamWin", "homeWin"));
    if (code === "2") return during(of("away", "teamWin", "awayWin"));
    return code === "X" ? during(say("draw")) : raw;
  }
  if (market === "DOUBLE_CHANCE") {
    if (code === "1X") return during(of("home", "teamNoLoss", "homeNoLoss"));
    if (code === "X2") return during(of("away", "teamNoLoss", "awayNoLoss"));
    return code === "12" ? during(say("noDraw")) : raw;
  }
  if (market === "BTTS") return during(say(code === "NGG" ? "bttsNo" : "bttsYes"));
  if (market === "CORRECT_SCORE") return during(say("correctScore", { score: raw }));

  const ou = overUnder(raw);
  const noun = pickCounts(raw, family);
  if (!ou || !noun) return raw;
  // The bookmaker's own line wins over the one in the label, which older rows rounded (10.25 as "10.3").
  const saved = bookLine ?? line;
  const exact = saved != null && Number.isFinite(Number(saved)) ? Number(saved) : ou.line;
  const words = say(ou.side, { line: showLine(exact), market: say(noun) });
  const side = scope === "home" || scope === "away" ? scope : null;
  return during(side ? say("ofTeam", { team: teams?.[side] || say(side), pick: lowerFirst(words) }) : words);
}

/** `say` for code that has no translator of its own. */
export const pickSayer = (lang) => (key, values = {}) => PICK_WORDS[lang][key].replace(/\{(\w+)\}/g, (_, name) => String(values[name]));
