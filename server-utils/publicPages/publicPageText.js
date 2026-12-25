/** Every word on the public pages, per language. No markup and no data access here. */

const TIME = {
  ro: { locale: "ro-RO", timeZone: "Europe/Bucharest" },
  en: { locale: "en-GB", timeZone: "UTC" }
};

function dates(lang) {
  const { locale, timeZone } = TIME[lang];
  const make = (options, zone = timeZone) => {
    const f = new Intl.DateTimeFormat(locale, { timeZone: zone, ...options });
    return (iso) => f.format(new Date(iso));
  };
  const time = { hour: "2-digit", minute: "2-digit" };
  return {
    full: make({ weekday: "long", day: "numeric", month: "long", year: "numeric", ...time }),
    short: make({ day: "numeric", month: "short", ...time }),
    time: make(time),
    day: make({ day: "numeric", month: "long", year: "numeric" }),
    /** For a plain calendar date, which has no time zone to convert. */
    calendar: make({ weekday: "long", day: "numeric", month: "long", year: "numeric" }, "UTC")
  };
}

/** Romanian puts „de” after numbers ending in 00 or 20–99. */
const roCount = (n, one, many) => (n === 1 ? `un ${one}` : `${n} ${n % 100 === 0 || n % 100 > 19 ? "de " : ""}${many}`);
const enCount = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const ro = {
  lang: "ro",
  ogLocale: "ro_RO",
  date: dates("ro"),
  decimal: ",",
  nav: { days: "Meciurile zilei", record: "Rezultate", privacy: "Confidențialitate", footer: "Subsol", other: "English" },
  age: "Probabilitățile sunt estimări, nu garanții. Pariurile pot crea dependență: joacă responsabil și nu miza bani pe care nu îți permiți să-i pierzi.",
  draw: "Egal",
  confirmed: "confirmat",
  notConfirmed: "neconfirmat",
  barHint: "Bara arată șansele, în %: gazde, egal, oaspeți.",
  match: {
    titleBefore: (pair, day) => `${pair}: probabilități 1X2, ${day}`,
    titleAfter: (pair, score) => `${pair} ${score}: ce am estimat și cum a ieșit`,
    description: (league, day, m, p) => `${league}, ${day}. Estimarea noastră: ${m.home} ${p.home}%, egal ${p.draw}%, ${m.away} ${p.away}%.`,
    upcoming: (when) => `${when}, ora României`,
    started: (when) => `A început ${when}. Scorul final apare aici după ce îl confirmăm.`,
    final: (when) => `Final. S-a jucat ${when}.`,
    headingBefore: "Cine câștigă?",
    headingAfter: "Ce am estimat înainte de meci",
    result: "Rezultat",
    us: "Noi",
    market: "Piața",
    keyUs: "estimarea noastră",
    keyMarket: "piața, din cote",
    noMarket: "Pentru acest meci nu avem cote complete, deci nu putem compara cu piața.",
    close: "Suntem aproape de piață: diferența e sub 3 puncte la fiecare rezultat.",
    widest: (team, points, more) =>
      `Cea mai mare diferență: dăm ${team ? `victoriei echipei ${team}` : "egalului"} ${roCount(points, "punct", "puncte")} ${more ? "mai mult" : "mai puțin"} decât piața.`,
    saved: (when, hasMarket) =>
      `Estimare salvată ${when}, înainte de start.${hasMarket ? " Procentele pieței sunt calculate din cotele de atunci, fără marja caselor." : ""}`,
    outcome: "Cum a ieșit",
    afterNinety: "Meciul s-a decis după cele 90 de minute, așa că nu notăm estimarea 1X2.",
    favourite: (team, pct) => `Cel mai probabil rezultat pentru noi era ${team ? `victoria echipei ${team}` : "egalul"}, cu ${pct}%.`,
    happened: "S-a confirmat.",
    didNot: "Nu s-a confirmat.",
    pick: ["Pickul recomandat a fost", "la cota"],
    outcomes: { win: "Câștigat", loss: "Pierdut", push: "Miză returnată", half_win: "Câștigat pe jumătate", half_loss: "Pierdut pe jumătate" },
    allPicks: "Vezi toate pickurile, câștigate și pierdute",
    cta: ["Pickul recomandat", "Îl vezi în cont, cu prețul minim la care merită. După meci îl publicăm aici, oricum ar ieși.", "Vezi pickul în cont"],
    form: "Ultimele 5 meciuri dinainte",
    formLetters: { W: ["V", "victorie"], D: ["E", "egal"], L: ["Î", "înfrângere"] },
    formKey: "V victorie, E egal, Î înfrângere. Cel mai recent e ultimul."
  },
  pick: {
    over: "peste", under: "sub", goals: "goluri", firstHalf: ", prima repriză",
    family: { Corners: "cornere", Shots: "șuturi", "Shots on Target": "șuturi pe poartă", Cards: "cartonașe" },
    plain: {
      1: "victorie gazde", X: "egal", 2: "victorie oaspeți",
      "1X": "gazdele nu pierd (1X)", X2: "oaspeții nu pierd (X2)", 12: "fără egal (12)",
      GG: "ambele echipe marchează", NGG: "cel puțin o echipă nu marchează"
    }
  },
  league: {
    title: (name) => `${name}: probabilități și rezultate`,
    description: (name) => `Probabilitățile 1X2 pentru meciurile din ${name}, comparate cu piața, și cum au ieșit estimările noastre de până acum.`,
    intro: "Ce șanse dăm fiecărei echipe, comparat cu piața. După meci rămâne aici și ce am greșit.",
    upcoming: "Meciurile următoare",
    none: (days) => `Nu avem încă estimări pentru următoarele ${roCount(days, "zi", "zile")}. Apar aici de obicei în ziua meciului sau cu o zi înainte.`,
    results: "Rezultate recente",
    legend: "„Confirmat” înseamnă că s-a întâmplat rezultatul 1X2 căruia îi dădeam cea mai mare șansă.",
    record: "Pickurile noastre recomandate aici",
    settled: "Pickuri încheiate",
    won: "Câștigate",
    needed: "Necesar la cotele jucate",
    roi: "Randament la miză egală",
    window: (days) => `Ultimele ${roCount(days, "zi", "zile")}.`,
    margin: (n) => ` Marja de eroare a randamentului este ±${n} puncte: la un număr mic de pickuri, cifra poate fi noroc sau ghinion.`,
    gap: (from, to) => ` Fără predicții salvate între ${from} și ${to}.`
  },
  day: {
    title: (day) => `Meciuri ${day}: probabilități 1X2`,
    heading: (day) => `Meciuri, ${day}`,
    description: (day, n) => `${roCount(n, "meci", "meciuri")} pe ${day}: șansele pe care le dăm fiecărei echipe, comparate cu piața.`,
    intro: "Toate orele sunt ora României.",
    none: "Nu avem estimări publicate pentru această zi. Apar de obicei în ziua meciului sau cu o zi înainte.",
    previous: "Ziua anterioară",
    next: "Ziua următoare"
  },
  image: {
    before: "Ce șanse dăm fiecărei echipe",
    after: "Ce estimam înainte de meci",
    brand: ["Șansele pe care le dăm fiecărei echipe,", "comparate cu piața. Și ce am greșit."]
  },
  notFound: ["Pagina nu există", "Nu avem o estimare publicată la această adresă."],
  unavailable: ["Revenim imediat", "Pagina nu poate fi încărcată acum. Încearcă din nou peste câteva minute."]
};

const en = {
  lang: "en",
  ogLocale: "en_GB",
  date: dates("en"),
  decimal: ".",
  nav: { days: "Matches by day", record: "Our results", privacy: "Privacy", footer: "Footer", other: "Română" },
  age: "Probabilities are estimates, not guarantees. Betting can be addictive: play responsibly and never stake money you cannot afford to lose.",
  draw: "Draw",
  confirmed: "right",
  notConfirmed: "wrong",
  barHint: "The bar shows the chances, in %: home, draw, away.",
  match: {
    titleBefore: (pair, day) => `${pair}: 1X2 probabilities, ${day}`,
    titleAfter: (pair, score) => `${pair} ${score}: what we estimated and how it went`,
    description: (league, day, m, p) => `${league}, ${day}. Our estimate: ${m.home} ${p.home}%, draw ${p.draw}%, ${m.away} ${p.away}%.`,
    upcoming: (when) => `${when} UTC`,
    started: (when) => `Started ${when} UTC. The final score appears here once we confirm it.`,
    final: (when) => `Full time. Played ${when} UTC.`,
    headingBefore: "Who wins?",
    headingAfter: "What we estimated before the match",
    result: "Result",
    us: "Us",
    market: "Market",
    keyUs: "our estimate",
    keyMarket: "the market, from the odds",
    noMarket: "We do not have complete odds for this match, so we cannot compare it with the market.",
    close: "We are close to the market: under 3 points apart on every result.",
    widest: (team, points, more) =>
      `Biggest gap: we give ${team ? `a win for ${team}` : "the draw"} ${enCount(points, "point", "points")} ${more ? "more" : "less"} than the market.`,
    saved: (when, hasMarket) =>
      `Estimate saved ${when} UTC, before kickoff.${hasMarket ? " Market percentages come from the odds at that time, without the bookmakers' margin." : ""}`,
    outcome: "How it went",
    afterNinety: "The match was decided after 90 minutes, so we do not grade the 1X2 estimate.",
    favourite: (team, pct) => `Our most likely result was ${team ? `a win for ${team}` : "a draw"}, at ${pct}%.`,
    happened: "It happened.",
    didNot: "It did not happen.",
    pick: ["The recommended pick was", "at odds of"],
    outcomes: { win: "Won", loss: "Lost", push: "Stake returned", half_win: "Half won", half_loss: "Half lost" },
    allPicks: "See every pick, won and lost",
    cta: ["Recommended pick", "It is in your account, with the lowest price worth taking. After the match we publish it here, whatever the result.", "See the pick in your account"],
    form: "Last 5 matches before this one",
    formLetters: { W: ["W", "win"], D: ["D", "draw"], L: ["L", "loss"] },
    formKey: "W win, D draw, L loss. The latest is last."
  },
  pick: {
    over: "over", under: "under", goals: "goals", firstHalf: ", first half",
    family: { Corners: "corners", Shots: "shots", "Shots on Target": "shots on target", Cards: "cards" },
    plain: {
      1: "home win", X: "draw", 2: "away win",
      "1X": "home win or draw (1X)", X2: "away win or draw (X2)", 12: "no draw (12)",
      GG: "both teams to score", NGG: "at least one team not to score"
    }
  },
  league: {
    title: (name) => `${name}: probabilities and results`,
    description: (name) => `1X2 probabilities for ${name} matches beside the market's, and how our estimates have turned out so far.`,
    intro: "The chance we give each team, beside the market's. After the match, what we got wrong stays here too.",
    upcoming: "Upcoming matches",
    none: (days) => `We have no estimates for the next ${enCount(days, "day", "days")} yet. They usually appear on the day of the match or the day before.`,
    results: "Recent results",
    legend: "“Right” means the 1X2 result we gave the highest chance is the one that happened.",
    record: "Our recommended picks here",
    settled: "Settled picks",
    won: "Won",
    needed: "Needed at the odds taken",
    roi: "Return at equal stakes",
    window: (days) => `Last ${enCount(days, "day", "days")}.`,
    margin: (n) => ` The return has a margin of error of ±${n} points: over a small number of picks it can be luck, good or bad.`,
    gap: (from, to) => ` No predictions saved between ${from} and ${to}.`
  },
  day: {
    title: (day) => `Matches on ${day}: 1X2 probabilities`,
    heading: (day) => `Matches, ${day}`,
    description: (day, n) => `${enCount(n, "match", "matches")} on ${day}: the chance we give each team, beside the market's.`,
    intro: "All times are UTC.",
    none: "We have no published estimates for this day. They usually appear on the day of the match or the day before.",
    previous: "Previous day",
    next: "Next day"
  },
  image: {
    before: "The chance we give each team",
    after: "What we estimated before the match",
    brand: ["The chance we give each team,", "beside the market's. And what we got wrong."]
  },
  notFound: ["Page not found", "We have no published estimate at this address."],
  unavailable: ["Back shortly", "This page cannot be loaded right now. Please try again in a few minutes."]
};

export const TEXT = { ro, en };
