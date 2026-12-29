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
  "Stade Brestois 29": plain("#dc1a2c"), Strasbourg: plain("#1c86d1"), Toulouse: plain("#5c3a94"),
  // Eredivisie, Eerste Divisie
  "ADO Den Haag": plain(YELLOW, GREEN), Ajax: [W, "centre", RED, RED], "AZ Alkmaar": plain(RED), Cambuur: plain(YELLOW, BLUE), Excelsior: plain(K, RED),
  Feyenoord: halves(RED, W, K), "Fortuna Sittard": plain(YELLOW, GREEN), "GO Ahead Eagles": plain(RED, YELLOW), Groningen: plain(W, GREEN),
  Heerenveen: stripes(BLUE, W), "NEC Nijmegen": plain("#c8102e", GREEN), "PEC Zwolle": plain("#1c5fb8"), "PSV Eindhoven": stripes(RED, W),
  "Sparta Rotterdam": stripes(RED, W, K), Telstar: plain(W, BLUE), Twente: plain(RED), Utrecht: halves(RED, W, NAVY), "Willem II": stripes(W, RED, NAVY),
  "De Graafschap": [BLUE, "hoops", W, W], "Den Bosch": plain(BLUE), Emmen: plain(RED), "FC Eindhoven": stripes(BLUE, W), MVV: plain(RED),
  Roda: plain(YELLOW, K), Vitesse: stripes(YELLOW, K), "VVV Venlo": plain(YELLOW, K), Waalwijk: plain(YELLOW, BLUE),
  // Jupiler Pro League
  Anderlecht: plain("#4b2a8c"), Antwerp: plain(RED), "Cercle Brugge": plain(GREEN, K), Charleroi: stripes(W, K), "Club Brugge KV": stripes(BLUE, K),
  Genk: plain("#1c50b4"), Gent: plain(BLUE), Kortrijk: plain(RED), "KV Mechelen": stripes(YELLOW, RED), "KVC Westerlo": plain(YELLOW, BLUE),
  "Lommel United": plain(GREEN), "OH Leuven": plain(W, GREEN), "RAAL La Louvière": plain(GREEN), "SK Beveren": plain(YELLOW, BLUE), "St. Truiden": plain(YELLOW, BLUE),
  "Standard Liege": plain(RED), "Union St. Gilloise": plain(YELLOW, BLUE), "Zulte Waregem": plain("#8f1a2b", GREEN),
  // Primeira Liga
  "Academico Viseu": plain(K), Alverca: plain(RED, BLUE), Arouca: plain(YELLOW, BLUE), Benfica: plain("#d3122e"), "Casa Pia": plain(K), Estoril: plain(YELLOW, BLUE),
  Estrela: stripes(GREEN, RED, W), Famalicao: plain(W, BLUE), "FC Porto": stripes(W, "#1b57b5"), "GIL Vicente": plain(RED, BLUE), Maritimo: stripes(GREEN, RED),
  Moreirense: plain(W, GREEN), Nacional: stripes(W, K), "Rio Ave": stripes(GREEN, W), "Santa Clara": plain(RED), "SC Braga": sleeves(RED, W),
  "Sporting CP": [W, "hoops", GREEN, GREEN], Torreense: halves("#7a1f2b", "#17408f"), "Vitória SC": plain(W, K),
  // Scotland
  Aberdeen: plain(RED), Celtic: [W, "hoops", GREEN, GREEN], Dundee: plain(NAVY), "Dundee Utd": plain("#f2781e", K), Falkirk: plain(NAVY), "Heart Of Midlothian": plain(CLARET),
  Hibernian: sleeves(GREEN, W), Kilmarnock: stripes(BLUE, W), Motherwell: band("#f5a81c", CLARET), Rangers: plain("#1b4bb5"), "ST Johnstone": plain("#1c56c0"), "ST Mirren": stripes(W, K),
  // Türkiye
  Alanyaspor: plain("#f47a1c", GREEN), Amed: plain(GREEN, RED), Başakşehir: plain("#f06a1c", NAVY), Beşiktaş: stripes(W, K), "Çorum FK": stripes(RED, K), "Erzurumspor FK": stripes(BLUE, W),
  Eyüpspor: plain("#6b2f91", YELLOW), Fenerbahçe: stripes("#14285c", YELLOW), Galatasaray: halves("#f5a81c", "#a5122f"), "Gaziantep FK": stripes(RED, K), "Gençlerbirliği S.K.": stripes(RED, K),
  Göztepe: stripes(YELLOW, RED), Kasımpaşa: plain(NAVY), Kocaelispor: stripes(GREEN, K), Konyaspor: plain(GREEN), Rizespor: plain(GREEN, BLUE), Samsunspor: plain(RED), Trabzonspor: stripes(CLARET, "#3aa0d8"),
  Antalyaspor: plain(RED), Bandırmaspor: plain(CLARET), "Bodrum FK": plain(GREEN), Boluspor: plain(RED), Bursaspor: plain(GREEN), "Fatih Karagümrük": stripes(RED, K), İstanbulspor: stripes(YELLOW, K),
  Kayserispor: stripes(YELLOW, RED), Keçiörengücü: plain("#6b2f91"), Pendikspor: plain(RED), Sarıyer: plain(NAVY), Sivasspor: plain(RED), Ümraniyespor: plain(RED),
  // Switzerland, Austria
  "BSC Young Boys": plain(YELLOW, K), "FC Basel 1893": halves("#c4122d", "#1b3a8c"), "FC Lugano": plain(K), "FC Luzern": plain("#1c4fae"), "FC Sion": plain(W, RED), "FC ST. Gallen": plain(GREEN),
  "FC Thun": plain(RED), "FC Vaduz": plain(RED), "FC Zurich": plain(W, "#1b4a9c"), Grasshoppers: halves("#1c50b4", W), Lausanne: plain("#1c56c0"), "Servette FC": plain(CLARET),
  "Austria Vienna": plain("#5b2a91"), "Lask Linz": stripes(K, W), "Rapid Vienna": plain(GREEN), "Red Bull Salzburg": plain(W, RED), "SCR Altach": plain(W, K), "Sturm Graz": plain(K), "TSV Hartberg": plain(BLUE),
  // Sweden, Norway, Denmark
  "AIK Stockholm": plain(K, YELLOW), "BK Hacken": stripes(YELLOW, K), "Degerfors IF": plain(RED), Gais: stripes(GREEN, K), Halmstad: plain("#1c56c0"), "Hammarby FF": plain(GREEN),
  Helsingborg: plain(RED, BLUE), "IF Brommapojkarna": stripes(K, RED), "IF Elfsborg": plain(YELLOW, K), "IFK Goteborg": stripes(BLUE, W), "IFK Norrkoping": plain(W, BLUE), "Kalmar FF": plain(RED),
  "Malmo FF": plain("#7cc0ea"), "Mjallby AIF": plain(YELLOW, K), "Orgryte IS": plain("#c4122d", NAVY), Sirius: stripes(BLUE, K),
  "Bodo/Glimt": plain(YELLOW, K), Brann: plain(RED), Bryne: plain(RED), "Ham-Kam": plain(GREEN), Haugesund: plain(W, K), "Kristiansund BK": plain("#1b3f8b"), Lillestrom: plain(YELLOW, K), Molde: plain("#1c56c0"),
  Rosenborg: plain(W, K), "Sarpsborg 08 FF": plain("#1c56c0"), Stabaek: plain("#1b4bb5", K), Start: plain(YELLOW, K), Stromsgodset: plain("#1b3a8c"), Tromso: plain(RED), Viking: plain("#1b3a8c"),
  Aalborg: stripes(RED, W), Aarhus: plain(W, "#1b3a8c"), "AC Horsens": plain(YELLOW, K), Brondby: plain(YELLOW, BLUE), Esbjerg: stripes(BLUE, W), "FC Copenhagen": plain(W, "#1b57b5"),
  "FC Midtjylland": plain(K, RED), "FC Nordsjaelland": plain(RED, YELLOW), Lyngby: plain("#1b4bb5"), Odense: stripes(BLUE, W), "Randers FC": plain("#2f6fc4"), Silkeborg: plain(RED), Sonderjyske: plain("#7cb8e6"), Viborg: plain(GREEN),
  // Israel, Northern Ireland
  "Beitar Jerusalem": plain(YELLOW, K), "Bnei Sakhnin": plain(RED), "Hapoel Beer Sheva": plain(RED), "Hapoel Haifa": plain(RED), "Hapoel Katamon": plain(RED, K), "Hapoel Petah Tikva": plain(BLUE),
  "Hapoel Ramat Gan": plain(RED), "Hapoel Tel Aviv": plain(RED), "Ironi Kiryat Shmona": plain(BLUE), "Ironi Tiberias": plain("#4fa3dc"), "Maccabi Haifa": plain(GREEN), "Maccabi Netanya": plain(YELLOW, K),
  "Maccabi Petah Tikva": plain("#1c56c0"), "Maccabi Tel Aviv": plain(YELLOW, BLUE),
  "Ballymena United": plain("#7cc0ea"), Bangor: plain(YELLOW, BLUE), "Carrick Rangers": plain("#f5a81c", K), "Cliftonville FC": plain(RED), "Coleraine FC": stripes(BLUE, W), "Crusaders FC": stripes(RED, K),
  "Dungannon Swifts": plain("#1c56c0"), Glentoran: plain(GREEN, RED), Larne: plain(RED), Linfield: plain("#1b4bb5"), Portadown: plain(RED),
  // Major League Soccer
  "Atlanta United FC": stripes("#9c1b2f", K), Austin: stripes("#00a040", K), "CF Montreal": stripes("#1b57b5", K), Charlotte: plain("#2a86d1", K), "Chicago Fire": plain("#c4122d"),
  "Colorado Rapids": plain(CLARET, "#7cc0ea"), "Columbus Crew": plain(YELLOW, K), "DC United": plain(K), "FC Cincinnati": plain("#1b3f94", "#f06a1c"), "FC Dallas": plain("#c4122d"), "Houston Dynamo": plain("#f47a1c", K),
  "Inter Miami": plain("#f4b5cd", K), "Los Angeles FC": plain(K, "#c9a227"), "Los Angeles Galaxy": [W, "sash", NAVY, NAVY], "Minnesota United FC": plain("#4b5560", "#8fcbee"), "Nashville SC": plain(YELLOW, NAVY),
  "New England Revolution": plain(NAVY, RED), "New York City FC": plain("#7cb8e6", NAVY), "New York Red Bulls": plain(W, RED), "Orlando City SC": plain("#5b2a91"), "Philadelphia Union": [NAVY, "centre", "#c9a227", "#c9a227"],
  "Portland Timbers": plain("#0f5a32", YELLOW), "Real Salt Lake": plain("#a8122a", BLUE), "San Jose Earthquakes": plain("#1b57b5", K), "Seattle Sounders": plain("#5a9e32", "#1b57a5"),
  "Sporting Kansas City": plain("#8fbfe6", NAVY), "St. Louis City": plain("#d8124f", NAVY), "Toronto FC": plain("#c4122d"), "Vancouver Whitecaps": plain(W, NAVY),
  // League One, League Two, National League
  "AFC Wimbledon": plain(BLUE, YELLOW), Barnsley: plain(RED), Blackpool: plain("#f2691e"), Bradford: stripes(CLARET, "#f5a81c"), Bromley: plain(W, K), "Burton Albion": plain(YELLOW, K), "Cambridge United": plain("#f5a81c", K),
  Doncaster: [RED, "hoops", W, W], Huddersfield: stripes(BLUE, W), Leicester: plain("#1b4bb5"), "Leyton Orient": plain(RED), Luton: plain("#f06a1c", NAVY), "Mansfield Town": plain("#f5a81c", BLUE), "Milton Keynes Dons": plain(W, K),
  "Notts County": stripes(K, W), "Oxford United": plain(YELLOW, NAVY), Peterborough: plain("#1c56c0"), Plymouth: plain("#0f5a3c"), Reading: [BLUE, "hoops", W, W], "Sheffield Wednesday": stripes(BLUE, W), Stevenage: plain(W, RED),
  "Stockport County": plain("#1b57b5"), Wigan: stripes(BLUE, W), Wycombe: halves(NAVY, "#7cc0ea"),
  "Accrington ST": plain(RED), Barnet: stripes("#f5a81c", K), "Bristol Rovers": halves(BLUE, W), Cheltenham: plain(RED), Chesterfield: plain(BLUE), Colchester: stripes(BLUE, W), "Crawley Town": plain(RED), Crewe: plain(RED),
  "Exeter City": stripes(RED, W), "Fleetwood Town": sleeves(RED, W), Gillingham: plain(BLUE), Grimsby: stripes(K, W), "Newport County": plain("#f5a81c", K), Northampton: plain(CLARET), Oldham: plain("#1b57b5"), "Port Vale": plain(W, K),
  Rochdale: plain("#1b57b5", K), Rotherham: sleeves(RED, W), "Salford City": plain(RED), Shrewsbury: plain(BLUE, YELLOW), "Swindon Town": plain(RED), Tranmere: plain(W, BLUE), Walsall: plain(RED), York: plain(RED, NAVY),
  "Aldershot Town": plain(RED, BLUE), Altrincham: stripes(RED, W), Barrow: plain(BLUE), "Boreham Wood": plain(W, K), "Boston United": plain("#f5a81c", K), Carlisle: plain(BLUE), "FC Halifax Town": plain(BLUE), "Forest Green": plain("#7ac943", K),
  "Harrogate Town": plain(YELLOW, K), Hartlepool: stripes(BLUE, W), "Kidderminster Harriers": plain(RED), Scunthorpe: plain(CLARET, "#9cc8ec"), Southend: plain(NAVY), "Sutton Utd": plain("#f5a81c", "#5b2412"), Woking: halves(RED, W), "Yeovil Town": plain(GREEN),
  // 2. Bundesliga, Segunda División, Serie B
  "1. FC Heidenheim": plain("#c4122d", "#1b3a8c"), "1. FC Kaiserslautern": plain(RED), "1. FC Magdeburg": plain("#1b57b5"), "1. FC Nürnberg": plain("#9c1b2f"), "Arminia Bielefeld": plain(BLUE, K), "Dynamo Dresden": plain(YELLOW, K),
  "Eintracht Braunschweig": plain(YELLOW, BLUE), "Energie Cottbus": plain(RED), "FC St. Pauli": plain("#5b3a22"), "Hannover 96": plain("#c4122d", K), "Hertha BSC": stripes(BLUE, W), "Holstein Kiel": plain(BLUE),
  "Karlsruher SC": plain("#1b57b5"), "SpVgg Greuther Fürth": [W, "hoops", GREEN, GREEN], "SV Darmstadt 98": plain(BLUE), "VfL Bochum": plain("#1b4fa0"), "VfL Osnabrück": plain("#5b2a91"), "VfL Wolfsburg": plain("#65b32e"),
  "AD Ceuta FC": plain(W, K), Albacete: plain(W, K), Almeria: stripes(RED, W), Burgos: stripes(W, K), Cadiz: plain(YELLOW, BLUE), Castellón: stripes(K, W), Cordoba: stripes(GREEN, W), Eibar: stripes("#1b3f94", "#a5122f"),
  Eldense: stripes("#1b3f94", "#a5122f"), "FC Andorra": plain("#1b3f94", YELLOW), Girona: stripes(RED, W), "Granada CF": [RED, "hoops", W, W], "Las Palmas": plain(YELLOW, BLUE), Leganes: stripes(W, BLUE), Mallorca: plain(RED, K),
  Mirandes: plain(RED, K), Oviedo: plain("#1b4bb5"), Sabadell: halves("#3f8fd6", W), "Sporting Gijon": stripes(RED, W), Tenerife: plain(W, BLUE), Valladolid: stripes("#5b2a91", W),
  Avellino: plain(GREEN), "Juve Stabia": plain(YELLOW, BLUE),
  // Liga II
  "ASA Targu Mures": plain("#1b57b5", RED), "Bihor Oradea": stripes(RED, BLUE), "Chindia Targoviste": plain(RED, BLUE), "CSA Steaua Bucureşti": plain(RED, BLUE), "CSM Reşiţa": stripes(RED, K),
  "FC Politehnica Timisoara": plain("#5b2a91"), "Gloria Bistriţa": plain("#1b57b5"), "Unirea Slobozia": plain(YELLOW, BLUE),
  // European cups and smaller leagues
  "AEK Athens FC": plain(YELLOW, K), "AEK Larnaca": plain(YELLOW, GREEN), AEL: plain(YELLOW, BLUE), Anorthosis: plain("#1b57b5"), "Apoel Nicosia": plain(YELLOW, BLUE), "Apollon Limassol": plain("#1b57b5"), Aris: plain(GREEN),
  "Omonia Nicosia": plain(GREEN), Pafos: plain("#1b57b5"), "Olympiakos Piraeus": stripes(RED, W), Panathinaikos: plain(GREEN), PAOK: stripes(K, W), OFI: plain(K),
  "Dinamo Zagreb": plain("#1b57b5"), "HNK Hajduk Split": plain(W, BLUE), "HNK Rijeka": plain(W, "#3f8fd6"), "FK Crvena Zvezda": stripes(RED, W), "FK Partizan": stripes(K, W), "OFK Beograd": plain("#3f8fd6"), "Borac Banja Luka": plain(RED, BLUE),
  Celje: plain(YELLOW, BLUE), "Ferencvarosi TC": plain(GREEN), "Debreceni VSC": plain(RED), "Gyori ETO FC": plain(GREEN), "Budapest Honved": plain(RED, K), Ujpest: plain("#5b2a91"),
  "Sparta Praha": plain("#8e1f2f"), "Slavia Praha": halves(RED, W), Plzen: halves("#c4122d", "#1b3f94"), "FK Jablonec": plain(GREEN), "Hradec Králové": plain(K), "Slovan Bratislava": plain("#7cc0ea"), "Dunajska Streda": plain(YELLOW, BLUE), "Spartak Trnava": stripes(RED, K),
  "Shakhtar Donetsk": plain("#f2781e", K), "Dynamo Kyiv": plain(W, "#1b57b5"), "CSKA Sofia": plain(RED), "CSKA 1948": plain(RED), "Levski Sofia": plain("#1b57b5"),
  "Gornik Zabrze": plain(W, BLUE), Jagiellonia: stripes(YELLOW, RED), "Lech Poznan": plain("#1b57b5"), "Raków Częstochowa": plain(RED, BLUE), "GKS Katowice": plain(YELLOW, K),
  "Shamrock Rovers": [GREEN, "hoops", W, W], Bohemians: stripes(RED, K), Shelbourne: plain(RED), "St Patrick's Athl.": plain(RED), "Derry City": stripes(RED, W), "Cork City": plain(GREEN), Dundalk: plain(W, K), "Drogheda United": plain(CLARET, "#7cc0ea"),
  "Galway United": plain(CLARET), "Sligo Rovers": plain(RED), Waterford: plain("#1b57b5"), "The New Saints": plain(GREEN), "Lincoln Red Imps FC": plain(RED, K),
  "HJK Helsinki": stripes(BLUE, W), KuPS: plain(YELLOW, K), "Inter Turku": stripes(BLUE, K), Ilves: plain(YELLOW, GREEN), "Flora Tallinn": plain(GREEN), "FK Zalgiris Vilnius": plain(GREEN), "Kauno Žalgiris": plain(GREEN),
  "KI Klaksvik": plain("#1b57b5"), "Valur Reykjavik": plain(RED), "Vikingur Reykjavik": stripes(RED, K), "Kairat Almaty": plain(YELLOW, K), "Sheriff Tiraspol": plain(YELLOW, K), Shkendija: plain(RED, K), "Vardar Skopje": plain(RED, K),
  "Dinamo Minsk": plain("#1b57b5"), "Dinamo Tirana": plain(BLUE), "AL Masry": plain(GREEN), "Zamalek SC": band(W, RED), "Smouha SC": plain(BLUE),
  // National teams
  Albania: plain(RED, K), Argentina: stripes(W, "#7cc0ea"), Armenia: plain(RED), Austria: plain(RED), Belgium: plain("#c4122d", K), "Bosnia & Herzegovina": plain("#1b3f94", YELLOW), "Bosnia-Herzegovina": plain("#1b3f94", YELLOW),
  Bulgaria: plain(W, GREEN), Croatia: stripes(W, RED), Cyprus: plain(BLUE), Czechia: plain(RED, BLUE), "Czech Republic": plain(RED, BLUE), Denmark: plain(RED), Egypt: plain(RED), England: plain(W, NAVY), Estonia: plain(BLUE, K),
  "Faroe Islands": plain(W, BLUE), Finland: [W, "cross", BLUE, BLUE], France: plain("#1b2f6b"), Georgia: plain(W, RED), Germany: plain(W, K), Gibraltar: plain(RED), Greece: plain(W, BLUE), Hungary: plain(RED, GREEN), Iceland: plain(BLUE, RED),
  Israel: plain("#1b57b5"), Italy: plain("#1b57b5"), Kosovo: plain("#1b3f94", YELLOW), Latvia: plain("#8e1f2f"), Liechtenstein: plain(BLUE, RED), Lithuania: plain(YELLOW, GREEN), Luxembourg: plain(RED), "FYR Macedonia": plain(RED, YELLOW),
  "North Macedonia": plain(RED, YELLOW), Malta: plain(RED), Mexico: plain(GREEN), Moldova: plain(BLUE, YELLOW), Montenegro: plain(RED, "#c9a227"), Netherlands: plain("#f2781e"), "Northern Ireland": plain(GREEN), Norway: plain(RED, NAVY),
  Poland: plain(W, RED), Portugal: plain("#a8122a", GREEN), "Rep. Of Ireland": plain(GREEN), "Republic of Ireland": plain(GREEN), Romania: plain(YELLOW, BLUE), "San Marino": plain("#5aa9e0"), Scotland: plain(NAVY), Serbia: plain("#c4122d"),
  Slovakia: plain(BLUE), Slovenia: plain(W, "#2f8fd0"), Spain: plain("#c4122d", YELLOW), Sweden: plain(YELLOW, BLUE), Switzerland: plain(RED), Türkiye: plain(RED), Turkey: plain(RED), Ukraine: plain(YELLOW, BLUE), USA: plain(W, NAVY), Wales: plain(RED, GREEN)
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

/** "Arsenal U21", "Everton W" and "Real Sociedad II" wear their club's shirt. */
const OTHER_SIDE = / (?:U\d{2}|W|II)$/;

/** A club without an entry gets a neutral shirt, never an invented colour. */
export function kitFor(team) {
  const name = [team, String(team).replace(OTHER_SIDE, "")].find((n) => Object.hasOwn(TEAM_KITS, n));
  const [base, pattern, second, trim] = name ? TEAM_KITS[name] : ["#c9c3d9", "plain", "#8d84a6", "#8d84a6"];
  return { base, pattern, second, trim, known: Boolean(name) };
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
