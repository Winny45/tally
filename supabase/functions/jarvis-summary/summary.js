// Generated from src/lib/summary.ts by `npm run build:summary`. Do not edit.
// src/lib/util.ts
var pad = (n) => String(n).padStart(2, "0");
var iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
var parseISO = (s) => {
	const [y, m, d] = s.split("-").map(Number);
	return new Date(y, m - 1, d);
};
/** Unset in the app, where "today" is the device's own date. The edge function sets it, as servers run in UTC. */
var timeZone = null;
var setTimeZone = (tz) => {
	timeZone = tz;
};
var today = () => timeZone ? new Intl.DateTimeFormat("sv-SE", {
	timeZone,
	year: "numeric",
	month: "2-digit",
	day: "2-digit"
}).format(/* @__PURE__ */ new Date()) : iso(/* @__PURE__ */ new Date());
var addDays = (s, n) => {
	const d = parseISO(s);
	d.setDate(d.getDate() + n);
	return iso(d);
};
var addMonths = (s, n) => {
	const d = parseISO(s);
	const day = d.getDate();
	d.setDate(1);
	d.setMonth(d.getMonth() + n);
	d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
	return iso(d);
};
var monthStart = (s) => s.slice(0, 8) + "01";
var daysBetween = (a, b) => Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / 864e5);
new Intl.NumberFormat("en-GB", {
	style: "currency",
	currency: "GBP"
});
new Intl.NumberFormat("en-GB", {
	style: "currency",
	currency: "GBP",
	maximumFractionDigits: 0
});
var round2 = (n) => Math.round(n * 100) / 100 + 0;
var sum = (ns) => ns.reduce((a, b) => a + b, 0);
// src/lib/categories.ts
/** Household costs people split: money coming in under these is someone paying their share, so it lowers the cost instead of being income. */
var SHARED = /* @__PURE__ */ new Set(["Housing", "Bills & utilities"]);
/** Money moved between your own accounts: not spending, not income. */
var NON_SPEND = /* @__PURE__ */ new Set(["Transfers", "Savings & investments"]);
var B = (re, name, category) => ({
	re,
	name,
	category
});
var BRANDS = [
	B(/NWESTPLAT|^ ?ACC-/, "Credit card payment", "Transfers"),
	B(/PAYMENT RECEIVED - THANK YOU|MANUALLY APPLIED PMT/, "Card repayment received", "Transfers"),
	B(/TESCO MOBILE/, "Tesco Mobile", "Bills & utilities"),
	B(/PRIME VIDEO|AMAZON PRIME|AMZNPRIME/, "Amazon Prime", "Subscriptions"),
	B(/TESCO/, "Tesco", "Groceries"),
	B(/SAINSBURY/, "Sainsbury's", "Groceries"),
	B(/\bASDA\b/, "Asda", "Groceries"),
	B(/\bALDI\b/, "Aldi", "Groceries"),
	B(/\bLIDL\b/, "Lidl", "Groceries"),
	B(/MORRISONS/, "Morrisons", "Groceries"),
	B(/WAITROSE/, "Waitrose", "Groceries"),
	B(/CO-?OP\b|COOPERATIVE/, "Co-op", "Groceries"),
	B(/ICELAND/, "Iceland", "Groceries"),
	B(/M&S|MARKS ?& ?SPENCER|MARKS AND SPENCER/, "M&S", "Groceries"),
	B(/OCADO/, "Ocado", "Groceries"),
	B(/\bSPAR\b/, "Spar", "Groceries"),
	B(/\b7-?ELEVEN|^-ELEVEN/, "7-Eleven", "Groceries"),
	B(/HEMKOP|\bICA\b|\bWILLYS\b|SUPERMERCADO|SUPERMARKET|CARREFOUR|MERCADONA/, "", "Groceries"),
	B(/EROSKI|\bSUPER [A-Z]+|NISA|LONDIS|COSTCUTTER|PREMIER STORES|NEWSAGENT|OFF LICEN[CS]E|BUDGENS|FARMFOODS|HEYBURG/, "", "Groceries"),
	B(/PRET A MANGER|\bPRET\b/, "Pret", "Eating out"),
	B(/GREGGS/, "Greggs", "Eating out"),
	B(/MCDONALD/, "McDonald's", "Eating out"),
	B(/\bKFC\b/, "KFC", "Eating out"),
	B(/NANDO/, "Nando's", "Eating out"),
	B(/DELIVEROO/, "Deliveroo", "Eating out"),
	B(/UBER ?\*? ?EATS/, "Uber Eats", "Eating out"),
	B(/JUST ?EAT/, "Just Eat", "Eating out"),
	B(/COSTA/, "Costa", "Eating out"),
	B(/STARBUCKS/, "Starbucks", "Eating out"),
	B(/CAFFE NERO|\bNERO\b/, "Caffè Nero", "Eating out"),
	B(/WAGAMAMA/, "Wagamama", "Eating out"),
	B(/BURGER KING/, "Burger King", "Eating out"),
	B(/FIVE GUYS/, "Five Guys", "Eating out"),
	B(/SUBWAY/, "Subway", "Eating out"),
	B(/DOMINO/, "Domino's", "Eating out"),
	B(/PIZZA ?HUT/, "Pizza Hut", "Eating out"),
	B(/PIZZA ?EXPRESS/, "PizzaExpress", "Eating out"),
	B(/\bLEON\b/, "Leon", "Eating out"),
	B(/\bITSU\b/, "Itsu", "Eating out"),
	B(/WASABI/, "Wasabi", "Eating out"),
	B(/TORTILLA/, "Tortilla", "Eating out"),
	B(/TABLE TABLE|TOBY CARVERY|HARVESTER|BEEFEATER|FRANKIE ?& ?BENNY|ZIZZI|\bASK ITALIAN|BELLA ITALIA|YO! ?SUSHI|DISHOOM|HONEST BURGER|GOURMET BURGER|TACO BELL|POPEYES|CLUCKD|PEPES|HMSHOST|TASTEBUDS|TERRAZA|RESTAURANTE|CERVECERIA|BODEGA|TAVERNA|TRATTORIA|OSTERIA|GERMAN DONER|WINGSTOP|KRISPY KREME|DUNKIN/, "", "Eating out"),
	B(/WETHERSPOON/, "Wetherspoons", "Nights out"),
	B(/GREENE KING|SLUG ?& ?LETTUCE|ALL BAR ONE|REVOLUTION BAR|BREWDOG|O'?NEILL'?S|WALKABOUT|POPWORLD|PRYZM|NIGHTCLUB/, "", "Nights out"),
	B(/TFL|TRANSPORT FOR LONDON|OYSTER/, "TfL", "Transport"),
	B(/TRAINLINE/, "Trainline", "Transport"),
	B(/TRAINPAL/, "TrainPal", "Transport"),
	B(/RAILCARD/, "Railcard", "Transport"),
	B(/NATIONAL EXPRESS/, "National Express", "Transport"),
	B(/MEGABUS/, "Megabus", "Transport"),
	B(/\bUBER\b/, "Uber", "Transport"),
	B(/\bBOLT\b/, "Bolt", "Transport"),
	B(/FREE ?NOW|ADDISON LEE/, "", "Transport"),
	B(/GREATER ANGLIA|\bLNER\b|\bGWR\b|AVANTI|SOUTHEASTERN|SOUTHERN RAIL|THAMESLINK|NORTHERN RAIL|SCOTRAIL|CROSSCOUNTRY|C2C|CHILTERN|EMR\b|RAILWAY|NATIONAL RAIL/, "", "Transport"),
	B(/FIRST BUS|STAGECOACH|ARRIVA|GO-?AHEAD|KONECTBUS|\bBUS\b|VASTTRAFIK|FLYGBUSS|\bSL\b AB|RYDE |\bLIME\b|\bVOI\b|TIER MOBILITY|SANTANDER CYCLES/, "", "Transport"),
	B(/\bSHELL\b|\bBP\b|\bESSO\b|TEXACO|\bJET\b|S\/STN|SERVICE STATION|PETROL|FUEL|RINGGO|PAYBYPHONE|JUSTPARK|\bNCP\b|PARKING|\bDVLA\b|\bMOT\b|HALFORDS|KWIK FIT/, "", "Transport"),
	B(/AMAZON|AMZN/, "Amazon", "Shopping"),
	B(/\bEBAY\b/, "eBay", "Shopping"),
	B(/ARGOS/, "Argos", "Shopping"),
	B(/\bIKEA\b/, "IKEA", "Shopping"),
	B(/CURRYS/, "Currys", "Shopping"),
	B(/JOHN LEWIS/, "John Lewis", "Shopping"),
	B(/\bASOS\b/, "ASOS", "Shopping"),
	B(/\bZARA\b/, "Zara", "Shopping"),
	B(/\bH ?& ?M\b/, "H&M", "Shopping"),
	B(/UNIQLO/, "Uniqlo", "Shopping"),
	B(/PRIMARK/, "Primark", "Shopping"),
	B(/TK ?MAXX/, "TK Maxx", "Shopping"),
	B(/HOME BARGAINS/, "Home Bargains", "Shopping"),
	B(/B ?& ?M\b|POUNDLAND|WILKO|THE RANGE|DUNELM|B ?& ?Q\b|SCREWFIX|WICKES|HOMEBASE/, "", "Shopping"),
	B(/\bNEXT\b|RIVER ISLAND|NEW LOOK|JD SPORTS|SPORTS ?DIRECT|DECATHLON|FOOT ?LOCKER|\bNIKE\b|ADIDAS|SHEIN|TEMU|ALIEXPRESS|ETSY|VINTED|DEPOP|WHSMITH|WATERSTONES|\bSMYTHS|APPLE STORE|SAMSUNG|\bLOCKER\b/, "", "Shopping"),
	B(/\bH3G\b/, "Three", "Bills & utilities"),
	B(/OCTOPUS ENERGY/, "Octopus Energy", "Bills & utilities"),
	B(/BRITISH GAS/, "British Gas", "Bills & utilities"),
	B(/\bEDF\b|E\.?ON\b|\bOVO\b|SCOTTISH ?POWER|\bSSE\b|SHELL ENERGY|BULB|UTILITA|WATER\b|ANGLIAN|SEVERN TRENT|THAMES WATER/, "", "Bills & utilities"),
	B(/\bH3G\b|\bBT\b|VIRGIN MEDIA|\bSKY\b|TALKTALK|VODAFONE|\bEE\b|\bO2\b|THREE\b|GIFFGAFF|VOXI|\bID MOBILE|LEBARA|SMARTY|HYPEROPTIC|COMMUNITY FIBRE|WIFI|BROADBAND|TV LICEN/, "", "Bills & utilities"),
	B(/INSURANCE|AVIVA|ADMIRAL|DIRECT LINE|\bAXA\b|\bLV=|HASTINGS DIRECT|STUDENT LOAN|\bSLC\b|HMRC/, "", "Bills & utilities"),
	B(/\bRIBBON\b/, "Ribbon", "Housing"),
	B(/COUNCIL|GOODLORD|OPENRENT|LETTING|LANDLORD|\bRENT\b|MORTGAGE|GROUND RENT|ESTATE AGENT/, "", "Housing"),
	B(/NETFLIX/, "Netflix", "Subscriptions"),
	B(/SPOTIFY/, "Spotify", "Subscriptions"),
	B(/DISNEY ?\+|DISNEY PLUS/, "Disney+", "Subscriptions"),
	B(/APPLE\.COM|ITUNES|ICLOUD/, "Apple", "Subscriptions"),
	B(/YOUTUBE/, "YouTube", "Subscriptions"),
	B(/GOOGLE (ONE|STORAGE)/, "Google One", "Subscriptions"),
	B(/OPENAI|CHATGPT/, "ChatGPT", "Subscriptions"),
	B(/ANTHROPIC|CLAUDE\.AI/, "Claude", "Subscriptions"),
	B(/AUDIBLE|NOW ?TV|PARAMOUNT|CRUNCHYROLL|GITHUB|ADOBE|MICROSOFT|\bMSFT\b|DROPBOX|NOTION|PATREON|DUOLINGO|LINKEDIN|TWITCH|DISCORD|NORDVPN|EXPRESSVPN|1PASSWORD|\bOOC AI\b|CURSOR/, "", "Subscriptions"),
	B(/GOOGLE ?PLAY|GOOGLE \*|GOOGLE G /, "Google Play", "Entertainment"),
	B(/STEAM|PLAYSTATION|XBOX|NINTENDO|EPIC GAMES|RIOT ?GAMES|BLIZZARD|ENEBA|\bCDKEYS|\bG2A\b|HUMBLE ?BUNDLE/, "", "Entertainment"),
	B(/CINEMA|ODEON|\bVUE\b|CINEWORLD|PICTUREHOUSE|EVERYMAN|TICKETMASTER|TICKET|EVENTBRITE|\bDICE\b|SKIDDLE|FATSOMA|THEATRE|MUSEUM|MUSEO|PALACIO|CATEDRAL|BOWLING|ARCADE|ESCAPE ROOM|\bZOO\b/, "", "Entertainment"),
	B(/PURE ?GYM/, "PureGym", "Health & fitness"),
	B(/THE GYM (LT|GROUP)/, "The Gym Group", "Health & fitness"),
	B(/THE GYM|GYM\b|FITNESS|SPORTS CENTRE|LEISURE|TENNIS|PADEL|\bGOLF\b|KORFBALL|FOOTBALL|FOOTY|CLIMBING|URBAN JUNGLE|PLAYTOMIC|SWIM|YOGA|MYPROTEIN|BULK POWDERS|HOLLAND ?& ?BARRETT/, "", "Health & fitness"),
	B(/BOOTS\b|SUPERDRUG|PHARMACY|CHEMIST|DENTAL|DENTIST|OPTICIAN|SPECSAVERS|VISION EXPRESS|\bNHS\b|BARBER|HAIR|SALON/, "", "Health & fitness"),
	B(/AIRBNB/, "Airbnb", "Travel"),
	B(/BOOKING\.COM/, "Booking.com", "Travel"),
	B(/RYANAIR/, "Ryanair", "Travel"),
	B(/EASYJET/, "easyJet", "Travel"),
	B(/BRITISH AIRWAYS|\bBA\.COM|JET2|WIZZ|\bKLM\b|LUFTHANSA|NORWEGIAN AIR|\bSAS\b|EUROSTAR|EXPEDIA|SKYSCANNER|HOSTEL|HOTEL|TRAVELODGE|PREMIER INN|\bIBIS\b|HILTON|MARRIOTT|AIRPORT|STANSTED|GATWICK|HEATHROW|\bTIB\b|DUTY FREE/, "", "Travel"),
	B(/VANGUARD/, "Vanguard", "Savings & investments"),
	B(/TRADING ?212|FREETRADE|HARGREAVES|AJ BELL|MONEYBOX|NUTMEG|\bISA\b|PLUM\b|CHIP\b|COINBASE|BINANCE|KRAKEN/, "", "Savings & investments"),
	B(/\bATM\b|CASH WITHDRAWAL|CASHPOINT|CASH MACHINE|LINK ATM|NOTEMACHINE|CARDTRONICS/, "Cash withdrawal", "Cash")
];
var HINTS = [
	[/\b(ARMS|INN|TAVERN|PUB|ALEHOUSE|TAPHOUSE|TAP ROOM|BREWERY|BREWHOUSE|BRYGGHUS|WERDSHUS|\bBAR\b|COCKTAIL|\bCLUB\b|LOUNGE|KING'?S HEAD|QUEEN'?S HEAD|(BLACK|WHITE|RED|GOLDEN) (HORSE|LION|HART|SWAN|BULL)|CROWN|ANCHOR|PLOUGH|FLINTKNAPPERS|MERCHANTS HOUS|\w+ HEAD$|WOOLPACK|GARDEN HOUSE|GLASS HOUSE|ANGLER|WINDMILL|REPUBLIK|BONGO)\b/, "Nights out"],
	[/\b(RESTAURANT|KITCHEN|CAFE|CAFFE|COFFEE|BAKERY|BISTRO|DINER|GRILL|PIZZA|PIZZERIA|BURGER|CHICKEN|KEBAB|SUSHI|RAMEN|NOODLE|CURRY|TANDOORI|CHIPS|FISH BAR|TAKEAWAY|PANCAKE|WAFFLE|DELI|SANDWICH|BAGEL|STREET FOOD|FOOD|EATERY|BBQ|THAI|WOK|TAPAS|BRUNCH|LUNCH|DINNER|PEPES)\b/, "Eating out"],
	[/\b(TAXI|CABS?|TRAIN|RAIL|TRAM|METRO|FERRY|COACH|TOLL)\b/, "Transport"],
	[/\b(FLIGHT|HOLIDAY|TRIP|BNB)\b/, "Travel"],
	[/\b(BILLS?|ELECTRIC|ENERGY|\bGAS\b)\b/, "Bills & utilities"],
	[/\b(DEPOSIT|TENANCY)\b/, "Housing"],
	[/\b(GIG|CONCERT|FESTIVAL|TICKETS?|BOOKINGS)\b/, "Entertainment"],
	[/\b(SHOP|STORE|KIOSK|MARKET|BARGAINS|OUTLET|BOUTIQUE)\b/, "Shopping"]
];
var TRANSFER = /PAYMENT RECEIVED - THANK YOU|^ACC-|NWESTPLAT|CREDIT CARD|CARD PAYMENT - THANK|MANUALLY APPLIED PMT|\bPOT\b|ROUND ?UP|INTERNAL TRANSFER|OWN ACCOUNT|TO SAVINGS|FROM SAVINGS|\bSAVER\b|MONZO-/;
var PERSON_PAYMENT = /VIA (MOBILE|ONLINE)|\bFP\b|FASTER PAYMENT|\bSTO\b|STANDING ORDER|\bBGC\b|BANK GIRO|\bTFR\b|REPAYMENT/;
var PAY = /SALARY|PAYROLL|WAGES|\bPAYE\b|PENSION|DIVIDEND|INTEREST|UNIVERSAL CREDIT|\bDWP\b|TAX REFUND|STUDENT FINANCE|\bSFE\b|BURSARY|STIPEND/;
var BANKS = [
	"MONZO",
	"CHASE",
	"NATWEST",
	"STARLING",
	"REVOLUT",
	"BARCLAYS",
	"HSBC",
	"LLOYDS",
	"SANTANDER",
	"NATIONWIDE",
	"HALIFAX",
	"FIRST DIRECT",
	"WISE"
];
var CITIES = "LONDON|NORWICH|MANCHESTER|BIRMINGHAM|SHEFFIELD|LEEDS|LIVERPOOL|BRISTOL|CAMBRIDGE|OXFORD|NOTTINGHAM|LEICESTER|NEWCASTLE|GLASGOW|EDINBURGH|CARDIFF|BRIGHTON|WATFORD|MILTON KEYNES|READING|COVENTRY|YORK|BATH|IPSWICH|PETERBOROUGH|SOUTHAMPTON|PORTSMOUTH|BELFAST|DUBLIN|STANSTED|BECKENHAM|BRANDON";
var COUNTRY = "(?:GBR|GB|ENG|USA|US|USD|EUR|SEK|SWE|SE|ESP|ES|IRL|IE|LTU|LT|SG|SGP|NLD|NL|DEU|DE|FRA|FR|ITA|IT|BGR|BG|LUX|NA|LND)";
var titleCase = (s) => s.toLowerCase().replace(/(^|[\s\-/(&])([a-z])/g, (_m, a, b) => a + b.toUpperCase()).replace(/'S\b/g, "'s");
var cleaned = /* @__PURE__ */ new Map();
/** Turns a raw bank descriptor ("1126 11NOV26 TFL OYSTER AUTO TOPUP 0343 222 1234 GB") into a readable name ("TfL"). */
function merchantName(raw) {
	const hit = cleaned.get(raw);
	if (hit) return hit;
	let s = ` ${raw.toUpperCase()} `;
	const brand = BRANDS.find((b) => b.name && b.re.test(s));
	if (brand) {
		cleaned.set(raw, brand.name);
		return brand.name;
	}
	s = s.replace(/^\s*\d{4}\s+\d{2}[A-Z]{3}\d{2}\s+/, " ").replace(/\sTPP\b.*$/, " ").replace(/\sVIA (MOBILE|ONLINE)\b.*$/, " ").replace(/\sFP \d\d\/\d\d\/\d\d.*$/, " ").replace(/\s(FP|BGC|STO|TFR|DD)\s*[/ ].*$/, " ").replace(/\b(PAYPAL|SQ|SUMUP|ZETTLE|IZ|GOOGLE PAY|APPLE PAY)\s?\*\s?/g, " ").replace(/\*\s?[A-Z0-9]{5,}/g, " ").replace(/\b0\d{3}\s?\d{3}\s?\d{4}\b/g, " ").replace(/\s\d{4}\s*$/, " ");
	for (let i = 0; i < 4; i++) s = s.replace(new RegExp(`\\s(${COUNTRY}|${CITIES})\\s*$`), " ").replace(/\s[\d.]+\s*$/, " ");
	s = s.replace(/\b\d{3,}\b/g, " ").replace(/[*#]+/g, " ").replace(/\s+/g, " ").trim();
	const out = s.length >= 2 ? titleCase(s) : titleCase(raw.trim()) || "Unknown";
	cleaned.set(raw, out);
	return out;
}
var merchantKey = (raw) => merchantName(raw).toUpperCase();
/** Works out a category from the description alone. `institution` is the bank the transaction came from. */
function categorise(description, amount, institution = "") {
	const s = ` ${description.toUpperCase()} `;
	if (PAY.test(s) && amount > 0) return "Income";
	if (TRANSFER.test(s)) return "Transfers";
	const person = PERSON_PAYMENT.test(s);
	const own = institution.toUpperCase();
	if (BANKS.some((b) => s.trim() === b && !own.includes(b))) return "Transfers";
	if (person && BANKS.some((b) => s.includes(b) && !own.includes(b))) return "Transfers";
	const brand = BRANDS.find((b) => b.re.test(s));
	if (brand) return brand.category;
	const hint = HINTS.find(([re]) => re.test(s));
	if (hint) return hint[1];
	if (person) return "People";
	if (/PAYPAL/.test(s)) return "Shopping";
	return amount > 0 ? "Income" : "Other";
}
var WEAK = /* @__PURE__ */ new Set([
	"",
	"Other",
	"Income",
	"People"
]);
/** Categories that teach nothing about a merchant. Income does: it is how an employer paid like a person stays marked as pay. */
var UNTAUGHT = /* @__PURE__ */ new Set([
	"",
	"Other",
	"People"
]);
/**
* Sorts transactions that need it and returns the ones that changed.
* - New (blank) transactions follow what you chose before for the same merchant, then the rules.
* - With `resortAll` (run once when the rules improve), everything is re-examined; a settled category is
*   only replaced when the new rules recognise the merchant.
* - A payment out of one account matched by the same amount into another within 3 days is a transfer.
*/
function smartSort(db, resortAll) {
	const bank = new Map(db.accounts.map((a) => [a.id, a.institution]));
	const votes = /* @__PURE__ */ new Map();
	for (const t of db.transactions) {
		if (UNTAUGHT.has(t.category) || t.amount > 0 && SHARED.has(t.category)) continue;
		const k = merchantKey(t.description);
		const m = votes.get(k) ?? /* @__PURE__ */ new Map();
		m.set(t.category, (m.get(t.category) ?? 0) + 1);
		votes.set(k, m);
	}
	const learned = (t) => {
		const m = votes.get(merchantKey(t.description));
		return m ? [...m].filter(([c]) => c !== "Income" || t.amount > 0).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null : null;
	};
	const next = /* @__PURE__ */ new Map();
	for (const t of db.transactions) {
		if (t.source === "mirror" || t.source === "adjustment" || t.source === "tfl") continue;
		const rule = categorise(t.description, t.amount, bank.get(t.account_id));
		if (t.category === "") next.set(t.id, rule === "Transfers" ? rule : learned(t) ?? rule);
		else if (t.category === "Income" && rule === "People") continue;
		else if (resortAll && (WEAK.has(t.category) || t.category === "Transfers" || !WEAK.has(rule))) next.set(t.id, rule);
	}
	const cat = (t) => next.get(t.id) ?? t.category;
	const bills = db.transactions.filter((t) => t.amount < 0 && SHARED.has(cat(t)));
	for (const t of db.transactions) {
		if (t.amount < 5 || !WEAK.has(cat(t))) continue;
		const bill = bills.find((b) => (t.category === "" || b.category === "") && Math.abs(-b.amount / 2 - t.amount) < .011 && Math.abs(daysBetween(b.date, t.date)) <= 10);
		if (bill) next.set(t.id, cat(bill));
	}
	const ins = /* @__PURE__ */ new Map();
	for (const t of db.transactions) if (t.amount > 0 && WEAK.has(cat(t))) ins.set(t.amount.toFixed(2), [...ins.get(t.amount.toFixed(2)) ?? [], t]);
	const used = /* @__PURE__ */ new Set();
	for (const t of db.transactions) {
		if (t.amount > -1 || !WEAK.has(cat(t))) continue;
		const match = (ins.get((-t.amount).toFixed(2)) ?? []).find((u) => !used.has(u.id) && u.account_id !== t.account_id && Math.abs(daysBetween(t.date, u.date)) <= 3 && (resortAll || next.has(t.id) || next.has(u.id)));
		if (!match) continue;
		used.add(match.id);
		next.set(t.id, "Transfers");
		next.set(match.id, "Transfers");
	}
	return db.transactions.filter((t) => next.has(t.id) && next.get(t.id) !== t.category).map((t) => ({
		...t,
		category: next.get(t.id)
	}));
}
// src/lib/estimated.ts
/**
* An "estimated" account is one no bank feed can reach (Chase UK). Its history is pieced together from
* what the linked accounts show: every payment to or from it there is mirrored here, TfL top-ups can be
* imported, and "Set actual balance" adds a correction so the running total matches the bank's own app.
* Its balance is always the sum of its transactions, so every device works it out the same way.
*/
var isEstimated = (a) => a?.source === "estimated";
/** Transactions that never came from a bank feed and keep the description they were given. */
var OWN_SOURCES = /* @__PURE__ */ new Set([
	"mirror",
	"adjustment",
	"tfl"
]);
var CHASE = /\bCHASE\b/i;
var prettyBank = (s) => /natwest/i.test(s) ? "NatWest" : s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : "another account";
/** A stable id derived from a key, so two devices creating the same mirror produce the same row. */
async function stableId(key) {
	const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)))].slice(0, 16);
	h[6] = h[6] & 15 | 80;
	h[8] = h[8] & 63 | 128;
	const x = h.map((b) => b.toString(16).padStart(2, "0")).join("");
	return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}
var estimatedBalance = (db, accountId) => round2(sum(db.transactions.filter((t) => t.account_id === accountId).map((t) => t.amount)));
/** New mirror transactions for payments between linked accounts and the estimated Chase account. */
async function newMirrors(db, chase) {
	const have = new Set(db.transactions.filter((t) => t.account_id === chase.id).map((t) => t.external_id));
	const byId = new Map(db.accounts.map((a) => [a.id, a]));
	const out = [];
	for (const t of db.transactions) {
		const from = byId.get(t.account_id);
		if (!from || isEstimated(from) || OWN_SOURCES.has(t.source) || !CHASE.test(t.description)) continue;
		const external_id = `mirror:${t.id}`;
		if (have.has(external_id)) continue;
		const bank = prettyBank(from.institution || from.name);
		out.push({
			id: await stableId(`${chase.id}:${external_id}`),
			account_id: chase.id,
			date: t.date,
			amount: round2(-t.amount),
			description: t.amount < 0 ? `Transfer from ${bank}` : `Transfer to ${bank}`,
			category: "Transfers",
			notes: "",
			source: "mirror",
			external_id
		});
	}
	return out;
}
/** The linked-bank side of new mirrors, marked as transfers where the bank's wording didn't make that clear, so moving money to Chase never counts as spending. */
function mirroredAsTransfers(db, mirrors) {
	const ids = new Set(mirrors.map((m) => m.external_id?.replace("mirror:", "")));
	return db.transactions.filter((t) => ids.has(t.id) && [
		"",
		"Other",
		"Income",
		"People"
	].includes(t.category)).map((t) => ({
		...t,
		category: "Transfers"
	}));
}
/**
* "Set actual balance" records what the bank's app said that day, so anything learned later about the days
* before it was already part of that figure. This returns the corrections, changed to absorb such late arrivals
* (an old TfL top-up, a slow transfer), so the balance stays where it was matched. Same-day changes still count,
* because there is no telling which side of the match they fell.
*/
function absorb(db, accountId, changes) {
	const fixes = db.transactions.filter((t) => t.account_id === accountId && t.source === "adjustment").sort((a, b) => a.date.localeCompare(b.date));
	const out = /* @__PURE__ */ new Map();
	for (const c of changes) {
		const fix = fixes.find((f) => f.date > c.date);
		if (!fix) continue;
		const cur = out.get(fix.id) ?? fix;
		out.set(fix.id, {
			...cur,
			amount: round2(cur.amount - c.amount)
		});
	}
	return [...out.values()].filter((f) => f.amount !== fixes.find((x) => x.id === f.id).amount);
}
/** `db` with these transactions added, or replaced where the id already exists. */
var withTxns = (db, rows) => ({
	...db,
	transactions: [...new Map([...db.transactions, ...rows].map((t) => [t.id, t])).values()]
});
// src/lib/analytics.ts
var isSpend = (t) => t.amount < 0 && !NON_SPEND.has(t.category);
/** Someone paying you back their part of a household bill. */
var isShare = (t) => t.amount > 0 && SHARED.has(t.category);
/** What counts towards spending: money out, less shares paid back. */
var isCost = (t) => isSpend(t) || isShare(t);
var isIncome = (t) => t.amount > 0 && !NON_SPEND.has(t.category) && !isShare(t);
var inRange = (t, from, to) => t.date >= from && t.date <= to;
function byCategory(txns, from, to) {
	const m = /* @__PURE__ */ new Map();
	for (const t of txns) if (isCost(t) && inRange(t, from, to)) m.set(t.category || "Other", (m.get(t.category || "Other") ?? 0) - t.amount);
	return [...m].map(([category, total]) => ({
		category,
		total: round2(total)
	})).filter((c) => c.total > 0).sort((a, b) => b.total - a.total);
}
var cashAvailable = (accounts) => round2(sum(accounts.filter((a) => a.type === "current" || a.type === "cash").map((a) => a.balance)));
/** The date `n` periods after `date`. Counting from the original date keeps a bill due on the 31st from slipping to the 28th for good. */
function advance(date, f, n = 1) {
	switch (f) {
		case "weekly": return addDays(date, 7 * n);
		case "fortnightly": return addDays(date, 14 * n);
		case "four-weekly": return addDays(date, 28 * n);
		case "monthly": return addMonths(date, n);
		case "quarterly": return addMonths(date, 3 * n);
		case "yearly": return addMonths(date, 12 * n);
	}
}
/** The first `count` dates on or after `from` in a schedule that starts at `start`. */
function dueDates(start, f, from, count) {
	let i = 0;
	while (i < 2e3 && advance(start, f, i) < from) i++;
	return Array.from({ length: count }, (_, k) => advance(start, f, i + k));
}
/** The next `count` dates on or after `from` (and before `until`) that a regular income arrives. Monthly pay due on a weekend comes the Friday before. */
function payDates(r, from, count, until = "9999") {
	const friday = (d) => {
		const day = parseISO(d).getDay();
		return r.frequency !== "monthly" ? d : day === 6 ? addDays(d, -1) : day === 0 ? addDays(d, -2) : d;
	};
	return dueDates(r.next_due, r.frequency, from, count + 1).filter((d) => d < until).map(friday).filter((d) => d >= from).slice(0, count);
}
var sameName = (a, b) => a.name.trim().toLowerCase() === b.name.trim().toLowerCase();
/**
* Every payday to come, soonest first. A change in pay is a second income with the same name and a later first
* date: the old amount applies until then, and the new one from then on.
*/
function paySchedule(recurring, from, count) {
	const pay = recurring.filter((r) => r.active && r.kind === "income");
	return pay.flatMap((r) => {
		const until = pay.filter((o) => sameName(o, r) && o.next_due > r.next_due).map((o) => o.next_due).sort()[0];
		return payDates(r, from, count, until).map((date) => ({
			r,
			date
		}));
	}).sort((a, b) => a.date.localeCompare(b.date)).slice(0, count);
}
// src/lib/tracking.ts
var median = (ns) => [...ns].sort((a, b) => a - b)[Math.floor(ns.length / 2)];
/** Regular pay spotted in the transactions: the biggest income that repeats roughly monthly, four-weekly or weekly. */
function detectPay(db) {
	const since = addDays(today(), -120);
	const groups = /* @__PURE__ */ new Map();
	for (const t of db.transactions) {
		if (!isIncome(t) || t.amount < 100 || t.date < since || t.category === "People") continue;
		const k = merchantKey(t.description);
		groups.set(k, [...groups.get(k) ?? [], t]);
	}
	let best = null;
	for (const list of groups.values()) {
		if (list.length < 2) continue;
		list.sort((a, b) => a.date.localeCompare(b.date));
		const gap = median(list.slice(1).map((t, i) => daysBetween(list[i].date, t.date)));
		const frequency = gap >= 26 && gap <= 35 ? "monthly" : gap >= 6 && gap <= 8 ? "weekly" : gap >= 13 && gap <= 15 ? "fortnightly" : null;
		if (!frequency) continue;
		const last = list[list.length - 1];
		const amount = round2(median(list.map((t) => t.amount)));
		if (!best || amount > best.amount) best = {
			name: merchantName(last.description),
			amount,
			frequency,
			last: last.date
		};
	}
	return best;
}
/** The next date strictly after today that money is expected in. */
function nextPayday(db) {
	const t = today();
	const next = [...new Set(db.recurring.map((r) => r.name.trim().toLowerCase()))].flatMap((n) => paySchedule(db.recurring.filter((r) => r.name.trim().toLowerCase() === n), addDays(t, 1), 1)).sort((a, b) => b.r.amount - a.r.amount)[0];
	const set = next?.r;
	if (set) return {
		date: next.date,
		source: "set",
		name: set.name,
		amount: set.amount,
		frequency: set.frequency,
		recurring: set
	};
	const found = detectPay(db);
	if (found) return {
		date: dueDates(found.last, found.frequency, addDays(t, 1), 1)[0],
		source: "detected",
		name: found.name,
		amount: found.amount,
		frequency: found.frequency
	};
	return {
		date: addMonths(monthStart(t), 1),
		source: "month-end"
	};
}
/** Every bill or subscription payment still to come before `until` (a payment due today that has already gone out is skipped). */
function billsBefore(db, until) {
	const t = today();
	const out = [];
	for (const r of db.recurring) {
		if (!r.active || r.kind === "income") continue;
		const dates = dueDates(r.next_due, r.frequency, t, 60);
		if (dates[0] === t && db.transactions.some((x) => x.date === t && x.amount < 0 && Math.abs(-x.amount - r.amount) <= Math.max(1, r.amount * .05))) dates.shift();
		for (const due of dates) if (due < until) out.push({
			r,
			due
		});
	}
	return out.sort((a, b) => a.due.localeCompare(b.due));
}
/** What is genuinely free to spend before payday: current-account money, minus bills still to come, minus card balances owed. */
function leftToSpend(db) {
	const pay = nextPayday(db);
	const t = today();
	const days = Math.max(1, daysBetween(t, pay.date));
	const cash = cashAvailable(db.accounts);
	const bills = billsBefore(db, pay.date);
	const billsTotal = round2(sum(bills.map((b) => b.r.amount)));
	const cardsOwed = round2(-sum(db.accounts.filter((a) => a.type === "credit" && a.balance < 0).map((a) => a.balance)));
	const left = round2(cash - billsTotal - cardsOwed);
	const billKeys = new Set(db.recurring.filter((r) => r.active && r.kind !== "income").map((r) => merchantKey(r.name)));
	const spentToday = round2(-sum(db.transactions.filter((x) => x.date === t && isSpend(x) && !billKeys.has(merchantKey(x.description))).map((x) => x.amount)));
	return {
		pay,
		days,
		cash,
		bills,
		billsTotal,
		cardsOwed,
		left,
		perDay: round2(left / days),
		spentToday,
		todayAllowance: round2((left + spentToday) / days)
	};
}
function budgetStatuses(db) {
	const t = today(), m0 = monthStart(t);
	const day = daysBetween(m0, t) + 1, inMonth = daysBetween(m0, addMonths(m0, 1));
	const spent = new Map(byCategory(db.transactions, m0, t).map((c) => [c.category, c.total]));
	const rank = {
		over: 0,
		pace: 1,
		ok: 2
	};
	return db.budgets.map((b) => {
		const s = spent.get(b.category) ?? 0;
		const projected = round2(day >= 7 ? s / day * inMonth : s);
		const state = s > b.monthly_limit ? "over" : projected > b.monthly_limit * 1.05 ? "pace" : "ok";
		return {
			budget: b,
			spent: s,
			left: round2(b.monthly_limit - s),
			projected,
			state,
			monthDone: day / inMonth
		};
	}).sort((a, b) => rank[a.state] - rank[b.state] || b.spent / b.budget.monthly_limit - a.spent / a.budget.monthly_limit);
}
// src/lib/summary.ts
var MAX_ROWS = 20;
/** What the app does to freshly loaded data (see `reload` in store.tsx), without saving anything. */
async function settle(raw) {
	let db = withTxns(raw, smartSort(raw, false));
	for (const a of raw.accounts.filter(isEstimated)) {
		const mirrors = await newMirrors(db, a);
		db = withTxns(db, [
			...mirrors,
			...absorb(db, a.id, mirrors),
			...mirroredAsTransfers(db, mirrors)
		]);
		const balance = estimatedBalance(db, a.id);
		db = {
			...db,
			accounts: db.accounts.map((x) => x.id === a.id ? {
				...x,
				balance
			} : x)
		};
	}
	return db;
}
async function jarvisSummary(raw) {
	const db = await settle(raw);
	const lts = leftToSpend(db);
	return {
		v: 1,
		asOf: (/* @__PURE__ */ new Date()).toISOString(),
		currency: "GBP",
		payday: lts.pay.source === "month-end" ? null : lts.pay.date,
		leftToSpend: db.accounts.length ? lts.left : null,
		bills: billsBefore(db, addDays(today(), 32)).slice(0, MAX_ROWS).map(({ r, due }) => ({
			name: r.name,
			amount: round2(r.amount),
			due
		})),
		budgets: budgetStatuses(db).slice(0, MAX_ROWS).map((b) => ({
			name: b.budget.category,
			spent: round2(b.spent),
			limit: round2(b.budget.monthly_limit)
		}))
	};
}
export { jarvisSummary, setTimeZone };
