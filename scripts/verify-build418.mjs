// Verification of Build -418 (Jeff, 2026-12-15): eight England
// founding markets join the roster (Leeds, Liverpool, Bristol,
// Sheffield, Newcastle, Brighton, Nottingham, Oxford), each with
// the identical GBP override as London and Manchester, each
// starting NOT live (the live flag lives in router.js store
// flags; a new market has no flag and is not live by default).
// Pins:
//   - the roster is 85 markets across 21 countries, 13 of them
//     United Kingdom, and every pre-existing market is untouched;
//   - each new entry carries the exact -259 UK shape (id, name,
//     label "<City>, United Kingdom", country, GBP, £, floor 40)
//     and a genuine metro-area city list;
//   - the typed-city resolver files the new anchors and metro
//     towns into the new markets, the designed cross-country
//     namesake ties (Liverpool/Sydney, Brighton/Denver+Melbourne,
//     Oxford/Christchurch, Doncaster/Melbourne, Chester/Richmond+
//     Philadelphia, Birkenhead+Clevedon/Auckland, Woodstock/
//     Atlanta) break on the country hint, and the pinned legacy
//     outcomes (bare London tie, Belfast UK/NZ, Birmingham,
//     Kennington stays London's) hold unchanged;
//   - currency and floor resolve GBP/40 for every new market and
//     the GBP founding book answers for them;
//   - the Partner Viewer directory carries the five England music
//     pages unblocked by these markets (Big Scary Monsters, DHP
//     Family, Futuresound Group, Mr Bongo, Tru Thoughts) exactly
//     once each, music count 23, directory total 236, and the
//     client renders the Promoters group alongside Labels and
//     Managers.
// Run: node scripts/verify-build418.mjs
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { MARKETS, resolveTypedCity, normalizeMarketName, currencyForMarket, paidFloorForMarket, planBookFor } = require("../netlify/functions/lib/markets.js");

let passed = 0, failed = 0;
function check(name, ok, detail) {
  if (ok) { passed++; console.log("  PASS  " + name); }
  else { failed++; console.log("  FAIL  " + name + (detail ? " :: " + detail : "")); }
}

const NEW = [
  ["leeds", "Leeds", 20], ["liverpool", "Liverpool", 16], ["bristol", "Bristol", 18],
  ["sheffield", "Sheffield", 17], ["newcastle", "Newcastle", 19], ["brighton", "Brighton", 18],
  ["nottingham", "Nottingham", 19], ["oxford", "Oxford", 17],
];

// ---------- roster shape ----------
check("roster is 85 markets", MARKETS.length === 85, String(MARKETS.length));
const countries = new Set(MARKETS.map((m) => m.country));
check("country set is unchanged at 21", countries.size === 21, String(countries.size));
const uk = MARKETS.filter((m) => m.country === "United Kingdom");
check("13 United Kingdom markets", uk.length === 13, uk.map((m) => m.name).join(","));
check("no duplicate market ids", new Set(MARKETS.map((m) => m.id)).size === MARKETS.length);
check("no duplicate market names", new Set(MARKETS.map((m) => m.name)).size === MARKETS.length);
// Build -491: "Birmingham" was renamed "West Midlands" (the
// market id "birmingham-uk" is unchanged); the presence pin
// follows the rename, the way verify-markets pins did in -490.
for (const prior of ["London", "Manchester", "Edinburgh", "Belfast", "West Midlands", "Singapore", "Virginia Beach"]) {
  check("pre-existing market still present: " + prior, MARKETS.some((m) => m.name === prior));
}
for (const [id, name, cityCount] of NEW) {
  const m = MARKETS.find((x) => x.id === id);
  check(name + ": entry exists with the -259 UK shape",
    !!m && m.name === name && m.label === name + ", United Kingdom" && m.country === "United Kingdom" &&
    m.currency === "GBP" && m.currencySymbol === "£" && m.paidFloor === 40,
    m ? JSON.stringify({ name: m.name, label: m.label, country: m.country, currency: m.currency, paidFloor: m.paidFloor }) : "missing");
  check(name + ": genuine metro city list (" + cityCount + " towns)", !!m && Array.isArray(m.cities) && m.cities.length === cityCount && m.cities.includes(name),
    m ? String((m.cities || []).length) : "missing");
  check(name + ": currency resolves GBP and floor 40",
    currencyForMarket(name).code === "GBP" && paidFloorForMarket(name) === 40,
    JSON.stringify(currencyForMarket(name)) + "/" + paidFloorForMarket(name));
  check(name + ": normalizeMarketName is identity", normalizeMarketName(name) === name);
}
check("GBP founding book answers (planBookFor)", !!planBookFor("GBP"));

// ---------- resolver: new markets file correctly ----------
function uniq(raw, market) {
  const r = resolveTypedCity(raw);
  check("resolver: " + JSON.stringify(raw) + " -> unique " + market, r.status === "unique" && r.market === market, JSON.stringify(r));
}
uniq("Leeds", "Leeds"); uniq("Bradford", "Leeds"); uniq("Harrogate", "Leeds");
uniq("Liverpool, United Kingdom", "Liverpool"); uniq("Birkenhead, United Kingdom", "Liverpool");
uniq("Chester, United Kingdom", "Liverpool"); uniq("Southport", "Liverpool");
uniq("Bath", "Bristol"); uniq("Bristol", "Bristol"); uniq("Clevedon, United Kingdom", "Bristol");
uniq("Sheffield", "Sheffield"); uniq("Doncaster, United Kingdom", "Sheffield"); uniq("Rotherham", "Sheffield");
uniq("Newcastle", "Newcastle"); uniq("Newcastle upon Tyne", "Newcastle"); uniq("Gateshead", "Newcastle");
uniq("Brighton, United Kingdom", "Brighton"); uniq("Hove", "Brighton"); uniq("Worthing", "Brighton");
uniq("Nottingham", "Nottingham"); uniq("Beeston", "Nottingham"); uniq("Ilkeston", "Nottingham");
uniq("Oxford, United Kingdom", "Oxford"); uniq("Woodstock, United Kingdom", "Oxford"); uniq("Abingdon", "Oxford");

// ---------- resolver: designed namesake ties break on the country hint ----------
function amb(raw, includes) {
  const r = resolveTypedCity(raw);
  check("resolver: bare " + JSON.stringify(raw) + " is a designed tie incl. " + includes.join("+"),
    r.status === "ambiguous" && includes.every((n) => (r.markets || []).includes(n)), JSON.stringify(r));
}
amb("Liverpool", ["Liverpool", "Sydney"]);
amb("Brighton", ["Brighton", "Denver", "Melbourne"]);
amb("Oxford", ["Oxford", "Christchurch"]);
uniq("Liverpool, Australia", "Sydney");
uniq("Liverpool, AU", "Sydney");
uniq("Brighton, Australia", "Melbourne");
uniq("Oxford, New Zealand", "Christchurch");
uniq("Doncaster, Australia", "Melbourne");

// ---------- resolver: pinned legacy outcomes unchanged ----------
amb("London", ["London", "Columbus"]);
uniq("Belfast, United Kingdom", "Belfast");
uniq("Belfast, New Zealand", "Christchurch");
// Build -491: same market (id birmingham-uk), renamed — a typed
// "Birmingham, United Kingdom" now files under "West Midlands".
uniq("Birmingham, United Kingdom", "West Midlands");
uniq("Kennington", "London");
uniq("Portsmouth", "Virginia Beach");

// ---------- Partner Viewer directory: the five unblocked music pages ----------
const routerSrc = fs.readFileSync(new URL("../netlify/functions/lib/router.js", import.meta.url), "utf8");
const dirBlock = routerSrc.slice(routerSrc.indexOf("const PAGE_DIRECTORY396 = ["));
const dirText = dirBlock.slice(0, dirBlock.indexOf("];"));
const entries = [...dirText.matchAll(/\{"slug": "([^"]+)", "name": "([^"]+)", "cat": "([^"]+)"(?:, "group": "([^"]+)")?\}/g)]
  .map((mm) => ({ slug: mm[1], name: mm[2], cat: mm[3], group: mm[4] || null }));
check("directory total is 236 entries", entries.length === 236, String(entries.length));
check("directory slugs are unique", new Set(entries.map((e) => e.slug)).size === entries.length);
check("music category is 23 pages", entries.filter((e) => e.cat === "music").length === 23,
  String(entries.filter((e) => e.cat === "music").length));
const FIVE = [
  ["music-bsm-myec1e9f831s", "Big Scary Monsters", "Labels"],
  ["music-dhp-ujhjf2ecd766", "DHP Family", "Promoters"],
  ["music-futuresound-dxs2j5csfana", "Futuresound Group", "Promoters"],
  ["music-mr-bongo-p7r9sh9ft83i", "Mr Bongo", "Labels"],
  ["music-tru-thoughts-mszocwz7t3xx", "Tru Thoughts", "Labels"],
];
for (const [slug, name, group] of FIVE) {
  const hits = entries.filter((e) => e.slug === slug);
  check("directory: " + name + " registered once under Music/" + group,
    hits.length === 1 && hits[0].name === name && hits[0].cat === "music" && hits[0].group === group,
    JSON.stringify(hits));
}
const appSrc = fs.readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
check("client renders the Promoters group in the Music category",
  appSrc.includes('["Labels", "Managers", "Promoters"]'));

console.log(`verify-build418: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
