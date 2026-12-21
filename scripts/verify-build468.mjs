#!/usr/bin/env node
// Build -468 fixture suite: the Christmas-map listing build
// (Jeff, 2026-12-21). 26 markets join the roster (Bangkok,
// Kuala Lumpur, Jakarta, Bali, Ho Chi Minh City, Hanoi,
// Phnom Penh, Yangon, Vientiane, Bandar Seri Begawan,
// Tel Aviv, Cairo, Istanbul, Doha, Riyadh, Jeddah, Amman,
// Kuwait City, Beirut, Muscat, Manama, Karachi, Lahore,
// Dhaka, Colombo, Kathmandu) so the Dec 24/25 send map has
// real markets in the countries it names. LISTED only —
// nothing goes live. 21 new currency books, each a crew
// conversion of the USD canon (Build -118 way); Kuwait
// City rides the USD book because Stripe restricts KWD
// presentment to UAE-based accounts.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(ROOT, "package.json"));
let pass = 0, fail = 0;
const failures = [];
const check = (name, ok, extra = "") => { if (ok) { pass++; console.log(`  PASS  ${name}`); } else { fail++; failures.push(name); console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`); } };

const STAMP = "2026.12.21-468";
const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");

console.log("== stamp -468 ==");
check(`BUILD_ID is ${STAMP}`, buildJs.includes(`exports.BUILD_ID = "${STAMP}"`));
check("shell stamp in lockstep (build + every asset ?v=)", indexHtml.includes(`window.__SIGNL_BUILD__ = "${STAMP}"`) && (indexHtml.match(/2026\.12\.21-468/g) || []).length >= 6 && !indexHtml.includes("2026.12.20-467"));

console.log("== roster ==");
const M = require(path.join(ROOT, "netlify/functions/lib/markets.js"));
check("roster has exactly 136 markets", M.MARKETS.length === 136, String(M.MARKETS.length));
check("no sparse holes in MARKETS", M.MARKETS.every((x) => x && x.id));
check("every market carries coords", M.MARKETS.every((x) => Array.isArray(M.MARKET_COORDS[x.name])), M.MARKETS.filter((x) => !M.MARKET_COORDS[x.name]).map((x) => x.name).join(","));

const NEW = {
  "bangkok": ["Thailand", "THB", 1550], "kuala-lumpur": ["Malaysia", "MYR", 200],
  "jakarta": ["Indonesia", "IDR", 800000], "bali": ["Indonesia", "IDR", 800000],
  "ho-chi-minh-city": ["Vietnam", "VND", 1250000], "hanoi": ["Vietnam", "VND", 1250000],
  "phnom-penh": ["Cambodia", "KHR", 200000], "yangon": ["Myanmar", "MMK", 100000],
  "vientiane": ["Laos", "LAK", 1000000], "bandar-seri-begawan": ["Brunei", "BND", 65],
  "tel-aviv": ["Israel", "ILS", 150], "cairo": ["Egypt", "EGP", 2400],
  "istanbul": ["Turkey", "TRY", 2100], "doha": ["Qatar", "QAR", 180],
  "riyadh": ["Saudi Arabia", "SAR", 190], "jeddah": ["Saudi Arabia", "SAR", 190],
  "amman": ["Jordan", "JOD", 35], "beirut": ["Lebanon", "LBP", 4500000],
  "muscat": ["Oman", "OMR", 20], "manama": ["Bahrain", "BHD", 20],
  "karachi": ["Pakistan", "PKR", 14000], "lahore": ["Pakistan", "PKR", 14000],
  "dhaka": ["Bangladesh", "BDT", 6000], "colombo": ["Sri Lanka", "LKR", 15000],
  "kathmandu": ["Nepal", "NPR", 6500],
};
for (const [id, [country, cur, floor]] of Object.entries(NEW)) {
  const mk = M.MARKETS.find((x) => x.id === id);
  check(`${id}: listed, ${country} / ${cur} / floor ${floor}, metro list >= 15`,
    !!mk && mk.country === country && mk.currency === cur && mk.paidFloor === floor && mk.cities.length >= 15 && mk.cities[0] === mk.name,
    mk ? `${mk.country}/${mk.currency}/${mk.paidFloor}/${mk.cities.length}` : "missing");
}
const kw = M.MARKETS.find((x) => x.id === "kuwait-city");
check("kuwait-city: NO currency override (USD book, $50 floor — KWD restricted to UAE accounts)",
  !!kw && kw.currency === undefined && kw.currencySymbol === undefined && kw.paidFloor === undefined && M.currencyForMarket(kw).code === "USD" && M.paidFloorForMarket(kw) === 50,
  kw ? `${kw.currency}/${M.paidFloorForMarket(kw)}` : "missing");

console.log("== books ==");
const codes = Object.keys(M.PLAN_BOOK);
check("38 currency books registered", codes.length === 38, codes.join(","));
const NEWBOOKS = { THB: [6219, 10919, 18749], MYR: [809, 1429, 2449], IDR: [3299000, 5799000, 9999000], VND: [4950000, 8690000, 14900000], ILS: [619, 1079, 1849], EGP: [9449, 16549, 28449], TRY: [8449, 14799, 25449], QAR: [719, 1269, 2179], SAR: [739, 1299, 2239], JOD: [139, 239, 419], OMR: [79, 139, 229], BHD: [79, 129, 229], LBP: [17500000, 31000000, 53500000], PKR: [54999, 96999, 166499], BDT: [23999, 42499, 72999], LKR: [59900, 104900, 179900], NPR: [26499, 46499, 79499], KHR: [795000, 1395000, 2395000], MMK: [415000, 730000, 1250000], LAK: [4250000, 7490000, 12850000], BND: [250, 450, 900] };
for (const [code, tiers] of Object.entries(NEWBOOKS)) {
  const b = M.PLAN_BOOK[code];
  check(`${code}: book shape + tiers ${tiers.join("/")}, first month = price - credit, minMonths 0, Scale top`,
    Array.isArray(b) && b.length === 3
    && JSON.stringify(b.map((p) => p.priceMonthly)) === JSON.stringify(tiers)
    && b.every((p) => p.firstMonthPriceMonthly === p.priceMonthly - p.foundingCredit)
    && b.every((p) => p.minMonths === 0)
    && b[2].name === "Scale" && b[2].id === "managed"
    && JSON.stringify(b.map((p) => p.visitsPerMonth)) === JSON.stringify([5, 10, 20]),
    b ? JSON.stringify(b.map((p) => p.priceMonthly)) : "missing");
}

console.log("== resolver ==");
const R = (s) => M.resolveTypedCity(s);
check("Nonthaburi -> Bangkok (unique)", R("Nonthaburi").status === "unique" && R("Nonthaburi").market === "Bangkok");
check("Denpasar -> Bali (unique)", R("Denpasar").status === "unique" && R("Denpasar").market === "Bali");
check("Saigon -> Ho Chi Minh City (unique)", R("Saigon").status === "unique" && R("Saigon").market === "Ho Chi Minh City");
check("Bangkok, Thailand -> Bangkok (country hint parses)", R("Bangkok, Thailand").market === "Bangkok" && R("Bangkok, Thailand").country === "Thailand");
check("Clifton, Pakistan -> Karachi / Clifton, United Kingdom -> Nottingham (designed tie, country hint breaks it)",
  R("Clifton, Pakistan").market === "Karachi" && R("Clifton, United Kingdom").market === "Nottingham");
check("Bangkok, Vietnam -> none (contradicting country vetoes)", R("Bangkok, Vietnam").status === "none");
check("Karachi, PK -> Karachi (ISO alias)", R("Karachi, PK").market === "Karachi");

console.log(`\nBuild -468 verify: ${pass} passed, ${fail} failed`);
if (failures.length) { console.log("Failures:", failures.join(" | ")); process.exit(1); }
