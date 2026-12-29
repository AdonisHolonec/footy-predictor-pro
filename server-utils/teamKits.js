/**
 * Home shirts in each club's traditional colours and pattern: no crest, sponsor,
 * maker or season detail (those are licensed). Keyed by the data provider's team
 * name. Presentation only.
 *
 * Entry: [base, pattern, second colour, trim]. Patterns are drawn by TeamShirt.
 */

const W = "#ffffff";
const K = "#1e1a2b";
const RED = "#d3122e";
const BLUE = "#1746b0";
const NAVY = "#14234f";
const SKY = "#6cabdd";
const YELLOW = "#fbd21f";
const CLARET = "#7a1535";
const GREEN = "#0b8a4a";

const plain = (base, trim = W) => [base, "plain", trim, trim];
const stripes = (base, second, trim = second) => [base, "stripes", second, trim];
const sleeves = (base, second, trim = second) => [base, "sleeves", second, trim];
const halves = (base, second, trim = W) => [base, "halves", second, trim];
const band = (base, second, trim = second) => [base, "band", second, trim];

export const TEAM_KITS = {
  // Premier League
  Arsenal: sleeves(RED, W), "Aston Villa": sleeves(CLARET, "#9cc8ec"), Bournemouth: stripes(RED, K), Brentford: stripes(W, RED, K),
  Brighton: stripes(W, BLUE), Chelsea: plain("#1a3fb0"), Coventry: plain("#7cc0ea"), "Crystal Palace": stripes(BLUE, RED, W),
  Everton: plain("#1b4fb5"), Fulham: plain(W, K), "Hull City": stripes("#f5a12d", K), Ipswich: sleeves(BLUE, W), Leeds: plain(W, "#1d428a"),
  Liverpool: plain("#c8102e"), "Manchester City": plain(SKY), "Manchester United": plain("#d81e2c", K), Newcastle: stripes(W, K),
  "Nottingham Forest": plain("#dd1b2a"), Sunderland: stripes(W, "#d8202f", K), Tottenham: plain(W, NAVY),
  // Championship
  Birmingham: plain(BLUE), Blackburn: halves("#1f5fbf", W, "#1f5fbf"), Bolton: plain(W, NAVY), "Bristol City": plain(RED),
  Burnley: sleeves(CLARET, "#9cc8ec"), Cardiff: plain("#1a4fb8"), Charlton: plain(RED), Derby: plain(W, K), Lincoln: stripes(W, RED, K),
  Middlesbrough: band(RED, W), Millwall: plain(NAVY), Norwich: plain(YELLOW, GREEN), Portsmouth: plain("#1c4cc0"), Preston: plain(W, NAVY),
  QPR: [W, "hoops", BLUE, BLUE], "Sheffield Utd": stripes(W, RED, K), Southampton: stripes(W, RED, K), "Stoke City": stripes(W, RED),
  Swansea: plain(W, K), Watford: plain(YELLOW, K), "West Brom": stripes(W, NAVY), "West Ham": sleeves(CLARET, "#9cc8ec"),
  Wolves: plain("#f9a51a", K), Wrexham: plain(RED),
  // Liga I
  "Arges Pitesti": plain("#5b2a86"), "CFR 1907 Cluj": plain("#7a1f2b"), "Corvinul Hunedoara": plain(BLUE), Csikszereda: stripes(RED, K),
  "Dinamo Bucuresti": plain("#d81e2c"), "Farul Constanta": plain("#1f5fbf"), "FC Botosani": plain("#1f4fa8", RED), "FC Voluntari": plain("#6fb4e6"),
  FCSB: plain(RED, "#1b3f8b"), Oţelul: plain(W, RED), "Petrolul Ploiesti": plain(YELLOW, BLUE), Rapid: plain("#7d1128"),
  "Sepsi OSK Sfantu Gheorghe": plain(RED), "Universitatea Cluj": plain(W, K), "Universitatea Craiova": plain("#1f5fc4"), "Uta Arad": plain(RED),
  // La Liga
  Alaves: stripes(W, BLUE), "Athletic Club": stripes(W, RED, K), "Atletico Madrid": stripes(W, RED, "#1b3a8c"), Barcelona: stripes("#1a3f94", "#a5122f", YELLOW),
  "Celta Vigo": plain("#8cc6ec"), "Deportivo La Coruna": stripes(W, "#2a63c9"), Elche: band(W, GREEN), Espanyol: stripes(W, "#1f6fc9"),
  Getafe: plain("#1c4fae"), Levante: stripes("#1b3f8b", "#b3132b", YELLOW), Malaga: stripes(W, "#5aa9e0"), Osasuna: plain("#c4122d", NAVY),
  "Racing Santander": plain(W, GREEN), "Rayo Vallecano": [W, "sash", RED, RED], "Real Betis": stripes(W, GREEN), "Real Madrid": plain(W, "#c9a227"),
  "Real Sociedad": stripes(W, "#1f56b5"), Sevilla: plain(W, RED), Valencia: plain(W, K), Villarreal: plain("#fde100", "#1b4a9c"),
  // Serie A
  "AC Milan": stripes(RED, K), "AS Roma": plain("#8e1f2f", "#f0a21c"), Atalanta: stripes("#1f5fae", K), Bologna: stripes("#1b2f63", "#b3132b", W),
  Cagliari: halves("#a5122f", "#14285c"), Como: plain("#1d56b8"), Fiorentina: plain("#5b2a92"), Frosinone: plain(YELLOW, BLUE),
  Genoa: halves("#a8122a", "#14285c", "#f0c21c"), Inter: stripes("#1553a8", K), Juventus: stripes(W, K), Lazio: plain("#8fcbee"),
  Lecce: stripes("#fbd21f", RED), Monza: plain(RED), Napoli: plain("#1c9ad6"), Parma: [W, "cross", K, K], Sassuolo: stripes(GREEN, K),
  Torino: plain("#7a1a2b"), Udinese: stripes(W, K), Venezia: plain(K, "#f07d1c"),
  // Bundesliga
  "1. FC Köln": plain(W, RED), "1899 Hoffenheim": plain("#1b5fc0"), "Bayer Leverkusen": plain(RED, K), "Bayern München": plain("#d8102e"),
  "Borussia Dortmund": plain("#fde000", K), "Borussia Mönchengladbach": plain(W, GREEN), "Eintracht Frankfurt": plain(K, RED),
  "FC Augsburg": plain(W, RED), "FC Schalke 04": plain("#1748b8"), "FSV Mainz 05": plain("#cf1428"), "Hamburger SV": plain(W, "#1b55a8"),
  "RB Leipzig": plain(W, RED), "SC Freiburg": plain(RED, K), "SC Paderborn 07": plain(K, "#1f66c4"), "SV Elversberg": plain(W, K),
  "Union Berlin": plain("#d4101f"), "VfB Stuttgart": band(W, "#e0182d"), "Werder Bremen": plain("#118a4e"),
  // Ligue 1
  Angers: stripes(W, K), Auxerre: plain(W, "#1f5fbf"), "Estac Troyes": plain("#1c5cb8"), "Le Havre": halves("#7fb8e6", "#16305f"),
  "Le Mans": plain("#c4122d", YELLOW), Lens: stripes("#f6c51e", RED), Lille: plain(RED, NAVY), Lorient: plain("#f47a1c", K),
  Lyon: plain(W, "#1b3a8c"), Marseille: plain(W, "#4fb3e4"), Monaco: [W, "diagonal", RED, RED], Nice: stripes(RED, K),
  "Paris FC": plain("#14306e", "#8fcbee"), "Paris Saint Germain": ["#12284f", "centre", "#d3122e", W], Rennes: plain("#d3122e", K),
  "Stade Brestois 29": plain("#dc1a2c"), Strasbourg: plain("#1c86d1"), Toulouse: plain("#5c3a94")
};

const INK = K;
const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (hex, other, share) => {
  const [a, b] = [channels(hex), channels(other)];
  return `#${a.map((v, i) => Math.round(v * (1 - share) + b[i] * share).toString(16).padStart(2, "0")).join("")}`;
};
const luminance = (hex) => {
  const [r, g, b] = channels(hex).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/**
 * Shirts that belong to no club: the picture of a user who is online. Twelve, so a number
 * between 0 and 11 is all that ever has to leave the server about somebody.
 */
export const FAN_KITS = [
  plain("#6d3bf0"), stripes("#ffb020", K), halves("#0fa36b", "#d6ff3f", K), band("#ff5a3c", W),
  sleeves("#1c7ed6", "#ffd43b"), stripes("#e64980", W), [NAVY, "sash", "#ff922b", "#ff922b"], halves("#12b5cb", W, NAVY),
  [W, "cross", "#6d3bf0", "#6d3bf0"], [YELLOW, "hoops", "#c2255c", "#c2255c"], ["#7ac943", "diagonal", "#2b8a3e", W], [K, "centre", "#d6ff3f", "#d6ff3f"]
].map(([base, pattern, second, trim]) => ({ base, pattern, second, trim }));

export const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const distance = (a, b) => Math.hypot(...channels(a).map((v, i) => v - channels(b)[i]));
const inkOn = (field) => (contrast(field, W) >= contrast(field, INK) ? W : INK);

/** A club without an entry gets a neutral shirt, never an invented colour. */
export function kitFor(team) {
  const [base, pattern, second, trim] = TEAM_KITS[team] ?? ["#c9c3d9", "plain", "#8d84a6", "#8d84a6"];
  return { base, pattern, second, trim, known: Object.hasOwn(TEAM_KITS, team) };
}

/** The club colour that carries the ground: the first one that is not near white. */
function clubColour({ base, second, trim }) {
  return [base, second, trim].find((c) => luminance(c) < 0.8) ?? INK;
}

/**
 * Ground colours for the two halves of the pitch. Dark club colours get a deeper
 * ground so the shirt stands out; when both clubs would look alike, the away side
 * moves to a pale tint of its own colour.
 */
export function pitchFields(homeTeam, awayTeam) {
  const deep = (c) => (luminance(c) > 0.35 ? c : mix(c, "#05030c", 0.45));
  const home = clubColour(kitFor(homeTeam));
  const away = clubColour(kitFor(awayTeam));
  const homeField = deep(home);
  let awayField = deep(away);
  if (distance(homeField, awayField) < 90) awayField = mix(away, W, luminance(homeField) > 0.35 ? 0 : 0.62);
  if (distance(homeField, awayField) < 60) awayField = mix(away, "#05030c", 0.6);
  return { home: { field: homeField, ink: inkOn(homeField) }, away: { field: awayField, ink: inkOn(awayField) } };
}
