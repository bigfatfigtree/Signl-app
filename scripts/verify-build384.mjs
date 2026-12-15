#!/usr/bin/env node
// Build -384 fixture suite: the Dallas-Fort Worth claim-link
// fold fix (Jeff, via the Signup Dip audit, 2026-12-13).
// The Dallas market's canonical name becomes its full metro
// name, "Dallas-Fort Worth" (label "Dallas-Fort Worth,
// Texas"); the short string "Dallas" folds INTO it in
// MARKET_NAME_ALIASES, the Hampton Roads pattern, so a claim
// link carrying "Dallas-Fort Worth" renders the market's full
// label on the invite screen and pre-picks the picker to it,
// instead of silently folding to "Dallas". The audit behind
// this build covered EVERY market string in the roster: all
// 75 canonical names, every label, every server alias and
// every client claim alias, simulated through both resolvers.
// Five client-only shorthands gained server parity aliases
// (DFW, Fort Worth, NYC, New York, Triangle). The intentional
// Hampton Roads -> Virginia Beach fold is pinned intact.
//
// Pins: the -384 stamp; the Dallas roster entry exact; the
// alias map exact; normalizeMarketName for every alias, every
// canonical name (identity) and every label; the client claim
// fold simulated from the shipped app.js for every alias
// string and every canonical name; MARKET_COORDS and currency
// resolution under the new name; the recruiter owner list and
// the client fallback names carrying the new name.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(ROOT, "package.json"));
let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) { pass++; console.log(`  PASS  ${name}`); } else { fail++; console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`); } };

const STAMP = "2026.12.15-400";
const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const recruitersJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/recruiters.js"), "utf8");

console.log("== stamp -384 ==");
check(`BUILD_ID is ${STAMP}`, buildJs.includes(`exports.BUILD_ID = "${STAMP}"`));
check(`shell stamp is ${STAMP} x5`, indexHtml.includes(`window.__SIGNL_BUILD__ = "${STAMP}"`) && (indexHtml.match(/2026\.12\.15-400/g) || []).length >= 5);
check(`app.js stamp is ${STAMP}`, indexHtml.includes(`/app.js?v=${STAMP}`));

const { MARKETS, MARKET_COORDS, MARKET_NAME_ALIASES, normalizeMarketName, currencyForMarket } = require(path.join(ROOT, "netlify/functions/lib/markets.js"));

console.log("== the renamed market ==");
const dal = MARKETS.find((m) => m.id === "dallas");
check("roster still holds exactly 77 markets (75 when -384 shipped; Jacksonville added in Build -388; Singapore added in Build -400)", MARKETS.length === 77, String(MARKETS.length));
check("Dallas market: id dallas, name Dallas-Fort Worth, label Dallas-Fort Worth, Texas",
  !!dal && dal.name === "Dallas-Fort Worth" && dal.label === "Dallas-Fort Worth, Texas" && dal.country === "United States",
  JSON.stringify(dal && { name: dal.name, label: dal.label }));
check("Dallas-Fort Worth city list still leads with Dallas and Fort Worth",
  !!dal && dal.cities[0] === "Dallas" && dal.cities[1] === "Fort Worth" && dal.cities.length === 25,
  dal ? String(dal.cities.length) : "missing");
check("no market is named just Dallas anymore", !MARKETS.some((m) => m.name === "Dallas"));
check("MARKET_COORDS carries Dallas-Fort Worth and not Dallas",
  Array.isArray(MARKET_COORDS["Dallas-Fort Worth"]) && !("Dallas" in MARKET_COORDS));
check("currencyForMarket resolves under the new name and the legacy string",
  currencyForMarket("Dallas-Fort Worth").code === "USD" && currencyForMarket("Dallas").code === "USD");

console.log("== the alias map ==");
const EXPECTED_ALIASES = {
  "Hampton Roads": "Virginia Beach",
  "Dallas": "Dallas-Fort Worth",
  "Raleigh/The Triangle": "Raleigh",
  "The Triangle": "Raleigh",
  "Sao Paulo": "São Paulo",
  "Bogota": "Bogotá",
  "Port Elizabeth": "Gqeberha",
  "Medellin": "Medellín",
  "DFW": "Dallas-Fort Worth",
  "Fort Worth": "Dallas-Fort Worth",
  "NYC": "New York City",
  "New York": "New York City",
  "Triangle": "Raleigh",
  // Build -388: Jacksonville's local nickname joins the map.
  "Jax": "Jacksonville",
};
check("MARKET_NAME_ALIASES is exactly the -384 map",
  JSON.stringify(Object.keys(MARKET_NAME_ALIASES).sort()) === JSON.stringify(Object.keys(EXPECTED_ALIASES).sort()) &&
  Object.entries(EXPECTED_ALIASES).every(([k, v]) => MARKET_NAME_ALIASES[k] === v),
  JSON.stringify(MARKET_NAME_ALIASES));
check("the old Dallas-Fort Worth -> Dallas fold is gone", MARKET_NAME_ALIASES["Dallas-Fort Worth"] === undefined);

console.log("== normalize: every string lands where it should ==");
for (const [raw, want] of Object.entries(EXPECTED_ALIASES)) {
  check(`normalizeMarketName folds "${raw}" -> "${want}"`, normalizeMarketName(raw) === want, String(normalizeMarketName(raw)));
}
for (const m of MARKETS) {
  check(`normalizeMarketName keeps canonical "${m.name}"`, normalizeMarketName(m.name) === m.name, String(normalizeMarketName(m.name)));
  check(`normalizeMarketName folds label "${m.label}" -> "${m.name}"`, normalizeMarketName(m.label) === m.name, String(normalizeMarketName(m.label)));
}
check("the intentional Hampton Roads fold still lands on Virginia Beach",
  normalizeMarketName("Hampton Roads") === "Virginia Beach" && normalizeMarketName("Virginia Beach (Hampton Roads)") === "Virginia Beach");

console.log("== claim path: the client fold, simulated from shipped app.js ==");
const keyOf = (raw) => String(raw || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
const aliasSrc = appJs.slice(appJs.indexOf("const CLAIM_MARKET_ALIASES_173 = {"), appJs.indexOf("};", appJs.indexOf("const CLAIM_MARKET_ALIASES_173 = {")));
const clientAliases = {};
for (const mm of aliasSrc.matchAll(/(\w+):\s*"([^"]+)"/g)) clientAliases[mm[1]] = mm[2];
function claimResolve(raw) {
  const key = keyOf(raw);
  const direct = MARKETS.find((x) => keyOf(x.name) === key || keyOf(x.id) === key);
  if (direct) return direct.name;
  const aliasId = clientAliases[key];
  if (aliasId) { const m = MARKETS.find((x) => x.id === aliasId); if (m) return m.name; }
  return null;
}
const CLAIM_CASES = {
  "Dallas-Fort Worth": "Dallas-Fort Worth", "Dallas–Fort Worth": "Dallas-Fort Worth",
  "Dallas": "Dallas-Fort Worth", "DFW": "Dallas-Fort Worth", "Fort Worth": "Dallas-Fort Worth",
  "Hampton Roads": "Virginia Beach",
  "Raleigh/The Triangle": "Raleigh", "The Triangle": "Raleigh", "Triangle": "Raleigh",
  "Sao Paulo": "São Paulo", "São Paulo": "São Paulo", "Bogota": "Bogotá", "Bogotá": "Bogotá",
  "Port Elizabeth": "Gqeberha", "Medellin": "Medellín", "Medellín": "Medellín",
  "NYC": "New York City", "New York": "New York City",
};
for (const [raw, want] of Object.entries(CLAIM_CASES)) {
  check(`claim market="${raw}" lands on ${want}`, claimResolve(raw) === want, String(claimResolve(raw)));
}
for (const m of MARKETS) {
  check(`claim market="${m.name}" lands on itself`, claimResolve(m.name) === m.name, String(claimResolve(m.name)));
}
check("client and server agree on every alias string",
  Object.keys(EXPECTED_ALIASES).every((s) => claimResolve(s) === normalizeMarketName(s)));

console.log("== the name where else it is written ==");
check("recruiters OWNER_MARKETS carries Dallas-Fort Worth",
  recruitersJs.includes('"Denver", "Dallas-Fort Worth", "Chicago"'));
check("recruiters Dallas seed files under the full name",
  recruitersJs.includes('["recruiter-seed-dallas.json", "Dallas-Fort Worth"]'));
check("client fallback market names carry Dallas-Fort Worth and no bare Dallas entry",
  appJs.includes('"Austin", "Dallas-Fort Worth", "Chicago"') && !appJs.includes('"Austin", "Dallas", "Chicago"'));

console.log("== the invite photo follows the name ==");
// claimPhotoFor slugifies the market name and serves
// /assets/claim/city-<slug>.jpg when the slug is listed. The
// rename moves the Dallas photo with it (the New York City
// precedent in Build -183), so a Dallas-Fort Worth invite
// keeps its city photo instead of falling back to welcome.jpg.
check("city-dallas-fort-worth.jpg exists and the old city-dallas.jpg is gone",
  fs.existsSync(path.join(ROOT, "public", "assets", "claim", "city-dallas-fort-worth.jpg")) &&
  !fs.existsSync(path.join(ROOT, "public", "assets", "claim", "city-dallas.jpg")));
const photoFnStart = appJs.indexOf("const CLAIM_CITY_PHOTOS");
const photoFnEnd = appJs.indexOf("\n}", appJs.indexOf("function claimPhotoFor"));
const claimPhotoFor = new Function(`${appJs.slice(photoFnStart, photoFnEnd + 2)}; return claimPhotoFor;`)();
check("claimPhotoFor serves the Dallas-Fort Worth photo",
  claimPhotoFor("Dallas-Fort Worth") === "/assets/claim/city-dallas-fort-worth.jpg", claimPhotoFor("Dallas-Fort Worth"));
check("claimPhotoFor still serves Virginia Beach and falls back cleanly",
  claimPhotoFor("Virginia Beach") === "/assets/claim/city-virginia-beach.jpg" && claimPhotoFor("Boston") === "/assets/claim/welcome.jpg");

console.log(`\nverify-build384: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
