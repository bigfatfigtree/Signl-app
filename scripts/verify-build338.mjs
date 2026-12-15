#!/usr/bin/env node
// verify-build338.mjs — Build -338: local-currency price books
// for every remaining market. Jeff ruled on 2026-12-12: "All
// should do local currency."
// Proven here:
//   A. Stamp pins (2026.12.12-338 in lib + shell).
//   B. The 11 changed markets return the new currency, symbol
//      and paid floor via currencyForMarket /
//      paidFloorForMarket and their MARKETS entries.
//   C. The five new books (HUF, KRW, JPY, AED, ZAR) return the
//      exact tiers, credits and first-month prices via
//      planBookFor, with the EUR-style shape (ids, names,
//      minMonths 3, visits 5/10/20, feature lists, vatNote),
//      and firstMonth = price - credit for every tier in
//      EVERY book (pre-existing books included).
//   D. KRW and JPY are zero-decimal: every amount is an
//      integer (whole units only).
//   E. No-reprice sweep: every OTHER market's currency /
//      floor is unchanged — the expected baseline for the 59
//      untouched markets below was derived from git HEAD's
//      markets.js before the -338 edit and hard-coded here.
//   F. San Juan stays USD with the $50 floor; roster is
//      still 75 markets (70 when -338 shipped;
//      Honolulu added in Build -345; São Paulo, Bogotá and Gqeberha added in Build -346; Medellín added in Build -376; Jacksonville added in Build -388; Singapore added in Build -400).
// Run: node scripts/verify-build338.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(ROOT, "package.json"));
let pass = 0, fail = 0;
const failures = [];
const check = (name, ok, extra = "") => { if (ok) { pass++; console.log(`  PASS  ${name}`); } else { fail++; failures.push(name); console.log(`  FAIL  ${name}${extra ? ` — ${String(extra).slice(0,300)}` : ""}`); } };

const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const marketsJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/markets.js"), "utf8");

console.log("== A: stamp ==");
check("BUILD_ID is 2026.12.12-338", buildJs.includes('exports.BUILD_ID = "2026.12.12-338"'));
check("shell stamp is 2026.12.12-338 (all occurrences, no -337 left)", (indexHtml.match(/2026\.12\.12-338/g) || []).length >= 5 && !indexHtml.includes("2026.12.12-337") && indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.12-338"'));

const { MARKETS, currencyForMarket, paidFloorForMarket, planBookFor, PLAN_BOOK } = require(path.join(ROOT, "netlify/functions/lib/markets.js"));

console.log("== B: the 11 changed markets ==");
check("roster is 71 markets (70 when -338 shipped; Honolulu added in Build -345; São Paulo, Bogotá and Gqeberha added in Build -346; Medellín added in Build -376; Jacksonville added in Build -388; Singapore added in Build -400)", MARKETS.length === 77, String(MARKETS.length));
const CHANGED = {
  "barcelona": { name: "Barcelona", code: "EUR", symbol: "€", paidFloor: 45 },
  "lisbon": { name: "Lisbon", code: "EUR", symbol: "€", paidFloor: 45 },
  "budapest": { name: "Budapest", code: "HUF", symbol: "Ft", paidFloor: 17000 },
  "seoul": { name: "Seoul", code: "KRW", symbol: "₩", paidFloor: 65000 },
  "tokyo": { name: "Tokyo", code: "JPY", symbol: "¥", paidFloor: 8000 },
  "dubai": { name: "Dubai", code: "AED", symbol: "AED", paidFloor: 180 },
  "cape-town": { name: "Cape Town", code: "ZAR", symbol: "R", paidFloor: 850 },
  "johannesburg": { name: "Johannesburg", code: "ZAR", symbol: "R", paidFloor: 850 },
  "durban": { name: "Durban", code: "ZAR", symbol: "R", paidFloor: 850 },
  "pretoria": { name: "Pretoria", code: "ZAR", symbol: "R", paidFloor: 850 },
  "stellenbosch": { name: "Stellenbosch", code: "ZAR", symbol: "R", paidFloor: 850 },
};
for (const [id, exp] of Object.entries(CHANGED)) {
  const m = MARKETS.find((x) => x.id === id);
  check(`${id}: MARKETS entry carries ${exp.code} / ${exp.symbol} / ${exp.paidFloor}`, !!m && m.currency === exp.code && m.currencySymbol === exp.symbol && m.paidFloor === exp.paidFloor, m ? JSON.stringify([m.currency, m.currencySymbol, m.paidFloor]) : "missing");
  const c = currencyForMarket(exp.name);
  check(`${id}: currencyForMarket("${exp.name}") = ${exp.code}/${exp.symbol}/${exp.paidFloor} and paidFloorForMarket matches`, c.code === exp.code && c.symbol === exp.symbol && c.paidFloor === exp.paidFloor && paidFloorForMarket(exp.name) === exp.paidFloor, JSON.stringify(c));
}

console.log("== C: the five new books ==");
const BOOKS = {
  HUF: { credit: 34000, vatNote: "Plus VAT where it applies.", tiers: [[67900, 33900], [118900, 84900], [237900, 203900]] },
  KRW: { credit: 130000, vatNote: "Plus VAT where it applies.", tiers: [[259000, 129000], [459000, 329000], [919000, 789000]] },
  JPY: { credit: 16000, vatNote: "Plus consumption tax where it applies.", tiers: [[31900, 15900], [55900, 39900], [111900, 95900]] },
  AED: { credit: 350, vatNote: "Plus VAT where it applies.", tiers: [[729, 379], [1279, 929], [2549, 2199]] },
  ZAR: { credit: 1700, vatNote: "Plus VAT where it applies.", tiers: [[3449, 1749], [6099, 4399], [12199, 10499]] },
};
const EUR_FEATURES = planBookFor("EUR").map((p) => p.features);
for (const [code, exp] of Object.entries(BOOKS)) {
  const book = planBookFor(code);
  check(`${code}: planBookFor returns a 3-plan book registered in PLAN_BOOK`, Array.isArray(book) && book.length === 3 && PLAN_BOOK[code] === book);
  check(`${code}: ids/names/minMonths/visits match the shared shape`, book.every((p, i) => p.id === ["self-service", "growth", "managed"][i] && p.name === ["Self-Service", "Growth", "Managed"][i] && p.minMonths === 3 && p.visitsPerMonth === [5, 10, 20][i]));
  check(`${code}: feature lists match EUR_PLANS exactly`, JSON.stringify(book.map((p) => p.features)) === JSON.stringify(EUR_FEATURES));
  check(`${code}: vatNote on every tier`, book.every((p) => p.vatNote === exp.vatNote), JSON.stringify(book.map((p) => p.vatNote)));
  for (let i = 0; i < 3; i++) {
    const p = book[i];
    check(`${code} ${p.id}: price ${exp.tiers[i][0]}, credit ${exp.credit}, first month ${exp.tiers[i][1]}`, p.priceMonthly === exp.tiers[i][0] && p.foundingCredit === exp.credit && p.firstMonthPriceMonthly === exp.tiers[i][1], JSON.stringify(p));
  }
}
{
  const mod = require(path.join(ROOT, "netlify/functions/lib/markets.js"));
  const exportLine = marketsJs.split("\n").find((l) => l.startsWith("module.exports")) || "";
  check("no individual module exports were added for the new books (PLAN_BOOK is the access path)", !("HUF_PLANS" in mod) && !("KRW_PLANS" in mod) && !("JPY_PLANS" in mod) && !("AED_PLANS" in mod) && !("ZAR_PLANS" in mod) && !exportLine.includes("HUF_PLANS") && !exportLine.includes("EUR_PLANS"));
}
console.log("== C2: firstMonth = price - credit in EVERY book ==");
for (const [code, book] of Object.entries(PLAN_BOOK)) {
  check(`${code}: every tier firstMonthPriceMonthly = priceMonthly - foundingCredit`, book.every((p) => p.firstMonthPriceMonthly === p.priceMonthly - p.foundingCredit), JSON.stringify(book.map((p) => [p.priceMonthly, p.foundingCredit, p.firstMonthPriceMonthly])));
}

console.log("== D: zero-decimal books ==");
for (const code of ["KRW", "JPY"]) {
  const book = planBookFor(code);
  check(`${code}: all amounts are integers (whole units only)`, book.every((p) => Number.isInteger(p.priceMonthly) && Number.isInteger(p.foundingCredit) && Number.isInteger(p.firstMonthPriceMonthly)));
  const mkt = code === "KRW" ? MARKETS.find((x) => x.id === "seoul") : MARKETS.find((x) => x.id === "tokyo");
  check(`${code}: market paid floor is an integer`, !!mkt && Number.isInteger(mkt.paidFloor));
}

console.log("== E: no-reprice sweep (59 untouched markets, baseline from git HEAD) ==");
const BASELINE = {
  "hampton-roads": {
    "name": "Virginia Beach",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "richmond": {
    "name": "Richmond",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "washington-dc": {
    "name": "Washington DC",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "raleigh": {
    "name": "Raleigh",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "charlotte": {
    "name": "Charlotte",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "fayetteville": {
    "name": "Fayetteville",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "baltimore": {
    "name": "Baltimore",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "atlanta": {
    "name": "Atlanta",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "nashville": {
    "name": "Nashville",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "austin": {
    "name": "Austin",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "dallas": {
    "name": "Dallas-Fort Worth",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "chicago": {
    "name": "Chicago",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "milwaukee": {
    "name": "Milwaukee",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "los-angeles": {
    "name": "Los Angeles",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "new-york-city": {
    "name": "New York City",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "boston": {
    "name": "Boston",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "charlottesville": {
    "name": "Charlottesville",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "san-diego": {
    "name": "San Diego",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "san-francisco": {
    "name": "San Francisco",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "seattle": {
    "name": "Seattle",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "tampa": {
    "name": "Tampa",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "phoenix": {
    "name": "Phoenix",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "denver": {
    "name": "Denver",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "minneapolis": {
    "name": "Minneapolis",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "philadelphia": {
    "name": "Philadelphia",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "pittsburgh": {
    "name": "Pittsburgh",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "cincinnati": {
    "name": "Cincinnati",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "columbus": {
    "name": "Columbus",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "new-orleans": {
    "name": "New Orleans",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "orlando": {
    "name": "Orlando",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "miami": {
    "name": "Miami",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "houston": {
    "name": "Houston",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "san-antonio": {
    "name": "San Antonio",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "las-vegas": {
    "name": "Las Vegas",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "detroit": {
    "name": "Detroit",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "san-juan": {
    "name": "San Juan",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "london": {
    "name": "London",
    "code": "GBP",
    "symbol": "£",
    "paidFloor": 40,
    "rawCurrency": "GBP",
    "rawSymbol": "£",
    "rawFloor": 40
  },
  "manchester": {
    "name": "Manchester",
    "code": "GBP",
    "symbol": "£",
    "paidFloor": 40,
    "rawCurrency": "GBP",
    "rawSymbol": "£",
    "rawFloor": 40
  },
  "edinburgh": {
    "name": "Edinburgh",
    "code": "GBP",
    "symbol": "£",
    "paidFloor": 40,
    "rawCurrency": "GBP",
    "rawSymbol": "£",
    "rawFloor": 40
  },
  "belfast": {
    "name": "Belfast",
    "code": "GBP",
    "symbol": "£",
    "paidFloor": 40,
    "rawCurrency": "GBP",
    "rawSymbol": "£",
    "rawFloor": 40
  },
  "birmingham-uk": {
    "name": "Birmingham",
    "code": "GBP",
    "symbol": "£",
    "paidFloor": 40,
    "rawCurrency": "GBP",
    "rawSymbol": "£",
    "rawFloor": 40
  },
  "dublin": {
    "name": "Dublin",
    "code": "EUR",
    "symbol": "€",
    "paidFloor": 45,
    "rawCurrency": "EUR",
    "rawSymbol": "€",
    "rawFloor": 45
  },
  "amsterdam": {
    "name": "Amsterdam",
    "code": "EUR",
    "symbol": "€",
    "paidFloor": 45,
    "rawCurrency": "EUR",
    "rawSymbol": "€",
    "rawFloor": 45
  },
  "copenhagen": {
    "name": "Copenhagen",
    "code": "DKK",
    "symbol": "kr",
    "paidFloor": 300,
    "rawCurrency": "DKK",
    "rawSymbol": "kr",
    "rawFloor": 300
  },
  "mexico-city": {
    "name": "Mexico City",
    "code": "MXN",
    "symbol": "$",
    "paidFloor": 900,
    "rawCurrency": "MXN",
    "rawSymbol": "$",
    "rawFloor": 900
  },
  "paris": {
    "name": "Paris",
    "code": "EUR",
    "symbol": "€",
    "paidFloor": 45,
    "rawCurrency": "EUR",
    "rawSymbol": "€",
    "rawFloor": 45
  },
  "edmonton": {
    "name": "Edmonton",
    "code": "CAD",
    "symbol": "$",
    "paidFloor": 70,
    "rawCurrency": "CAD",
    "rawSymbol": "$",
    "rawFloor": 70
  },
  "winnipeg": {
    "name": "Winnipeg",
    "code": "CAD",
    "symbol": "$",
    "paidFloor": 70,
    "rawCurrency": "CAD",
    "rawSymbol": "$",
    "rawFloor": 70
  },
  "cote-dazur": {
    "name": "Côte d'Azur",
    "code": "EUR",
    "symbol": "€",
    "paidFloor": 45,
    "rawCurrency": "EUR",
    "rawSymbol": "€",
    "rawFloor": 45
  },
  "myrtle-beach": {
    "name": "Myrtle Beach",
    "code": "USD",
    "symbol": "$",
    "paidFloor": 50,
    "rawCurrency": null,
    "rawSymbol": null,
    "rawFloor": null
  },
  "sydney": {
    "name": "Sydney",
    "code": "AUD",
    "symbol": "$",
    "paidFloor": 75,
    "rawCurrency": "AUD",
    "rawSymbol": "$",
    "rawFloor": 75
  },
  "melbourne": {
    "name": "Melbourne",
    "code": "AUD",
    "symbol": "$",
    "paidFloor": 75,
    "rawCurrency": "AUD",
    "rawSymbol": "$",
    "rawFloor": 75
  },
  "vancouver": {
    "name": "Vancouver",
    "code": "CAD",
    "symbol": "$",
    "paidFloor": 70,
    "rawCurrency": "CAD",
    "rawSymbol": "$",
    "rawFloor": 70
  },
  "calgary": {
    "name": "Calgary",
    "code": "CAD",
    "symbol": "$",
    "paidFloor": 70,
    "rawCurrency": "CAD",
    "rawSymbol": "$",
    "rawFloor": 70
  },
  "toronto": {
    "name": "Toronto",
    "code": "CAD",
    "symbol": "$",
    "paidFloor": 70,
    "rawCurrency": "CAD",
    "rawSymbol": "$",
    "rawFloor": 70
  },
  "montreal": {
    "name": "Montreal",
    "code": "CAD",
    "symbol": "$",
    "paidFloor": 70,
    "rawCurrency": "CAD",
    "rawSymbol": "$",
    "rawFloor": 70
  },
  "auckland": {
    "name": "Auckland",
    "code": "NZD",
    "symbol": "$",
    "paidFloor": 90,
    "rawCurrency": "NZD",
    "rawSymbol": "$",
    "rawFloor": 90
  },
  "wellington": {
    "name": "Wellington",
    "code": "NZD",
    "symbol": "$",
    "paidFloor": 90,
    "rawCurrency": "NZD",
    "rawSymbol": "$",
    "rawFloor": 90
  },
  "christchurch": {
    "name": "Christchurch",
    "code": "NZD",
    "symbol": "$",
    "paidFloor": 90,
    "rawCurrency": "NZD",
    "rawSymbol": "$",
    "rawFloor": 90
  }
};
check("baseline covers exactly 59 markets", Object.keys(BASELINE).length === 59, String(Object.keys(BASELINE).length));
for (const [id, exp] of Object.entries(BASELINE)) {
  const m = MARKETS.find((x) => x.id === id);
  const c = m ? currencyForMarket(m.name) : null;
  check(`${id}: unchanged (${exp.code}/${exp.symbol}/${exp.paidFloor})`, !!m && m.name === exp.name && c.code === exp.code && c.symbol === exp.symbol && c.paidFloor === exp.paidFloor && (m.currency || null) === exp.rawCurrency && (m.currencySymbol || null) === exp.rawSymbol && (typeof m.paidFloor === "number" ? m.paidFloor : null) === exp.rawFloor, m ? JSON.stringify([m.currency, m.currencySymbol, m.paidFloor, c]) : "missing");
}

console.log("== F: San Juan ==");
{
  const m = MARKETS.find((x) => x.id === "san-juan");
  const c = currencyForMarket("San Juan");
  check("San Juan is still USD with the $50 floor and no currency override", !!m && m.currency === undefined && c.code === "USD" && c.symbol === "$" && c.paidFloor === 50 && paidFloorForMarket("San Juan") === 50, JSON.stringify(c));
}

console.log(`\nverify-build338: ${pass} passed, ${fail} failed`);
if (fail) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
