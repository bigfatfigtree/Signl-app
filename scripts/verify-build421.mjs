// Verification of Build -421 (Jeff, 2026-12-16): Salt Lake
// City joins the roster as a LISTED founding market (Jeff
// approved all three consistency fixes as recommended,
// 2026-12-16 00:57 ET; listed only under the triple-ask
// ruling — this is a listing fix, not a launch: the live
// flag lives in router.js store flags, a new market has
// no flag and is not live by default, and the production
// flag set stands empty since Build -419).
// Pins:
//   - the roster is 86 markets across 21 countries, 39 of
//     them United States, and every pre-existing market is
//     untouched;
//   - the Salt Lake City entry carries the standard US
//     shape (id, name, label "Salt Lake City, Utah",
//     country, NO currency/currencySymbol/paidFloor
//     fields) and its genuine metro-area city list (22
//     towns, zero overlap with any other market, checked
//     programmatically at build time);
//   - the typed-city resolver files the anchor and metro
//     towns into Salt Lake City, the UT state hint works,
//     bare "Salt Lake" resolves nowhere (by design, the
//     Honolulu-note exclusion), and Provo/Ogden resolve
//     nowhere (their own metros, not absorbed);
//   - currency and floor resolve USD/50 and the USD
//     founding book answers 199/349/699;
//   - MARKET_STATES carries salt-lake-city: ["UT"];
//   - MARKET_COORDS covers every market (the Build -364
//     invariant), including the Salt Lake City point and
//     the eight Build -418 England points backfilled in
//     this build;
//   - both stamps read 2026.12.16-421 and the router's
//     store.get( count is unchanged at the 619 baseline
//     (LOADER RULE: this build adds no store reads).
// Run: node scripts/verify-build421.mjs
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { MARKETS, MARKET_COORDS, MARKET_STATES, resolveTypedCity, normalizeMarketName, currencyForMarket, paidFloorForMarket, planBookFor } = require("../netlify/functions/lib/markets.js");

let passed = 0, failed = 0;
function check(name, ok, detail) {
  if (ok) { passed++; console.log("  PASS  " + name); }
  else { failed++; console.log("  FAIL  " + name + (detail ? " :: " + detail : "")); }
}

// ---------- roster shape ----------
check("roster is 86 markets", MARKETS.length === 86, String(MARKETS.length));
const countries = new Set(MARKETS.map((m) => m.country));
check("country set is unchanged at 21", countries.size === 21, String(countries.size));
const us = MARKETS.filter((m) => m.country === "United States");
check("39 United States markets", us.length === 39, String(us.length));
check("no duplicate market ids", new Set(MARKETS.map((m) => m.id)).size === MARKETS.length);
check("no duplicate market names", new Set(MARKETS.map((m) => m.name)).size === MARKETS.length);
for (const prior of ["Denver", "Phoenix", "Singapore", "Leeds", "Virginia Beach", "Honolulu"]) {
  check("pre-existing market still present: " + prior, MARKETS.some((m) => m.name === prior));
}

// ---------- the Salt Lake City entry ----------
const slc = MARKETS.find((x) => x.id === "salt-lake-city");
check("Salt Lake City: entry exists with the standard US shape",
  !!slc && slc.name === "Salt Lake City" && slc.label === "Salt Lake City, Utah" && slc.country === "United States" &&
  slc.currency === undefined && slc.currencySymbol === undefined && slc.paidFloor === undefined,
  slc ? JSON.stringify({ name: slc.name, label: slc.label, country: slc.country, currency: slc.currency, paidFloor: slc.paidFloor }) : "missing");
check("Salt Lake City: genuine metro city list (22 towns)",
  !!slc && Array.isArray(slc.cities) && slc.cities.length === 22 && slc.cities.includes("Salt Lake City"),
  slc ? String((slc.cities || []).length) : "missing");
check("Salt Lake City: zero city overlap with every other market",
  !!slc && MARKETS.filter((m) => m.id !== "salt-lake-city").every((m) =>
    !m.cities.some((c) => slc.cities.map((x) => x.toLowerCase()).includes(c.toLowerCase())) &&
    !slc.cities.map((x) => x.toLowerCase()).includes(m.name.toLowerCase())));
check("Salt Lake City: Ogden and Provo are NOT absorbed",
  !!slc && !slc.cities.includes("Ogden") && !slc.cities.includes("Provo"));
check("Salt Lake City: currency resolves USD and floor 50",
  currencyForMarket("Salt Lake City").code === "USD" && paidFloorForMarket("Salt Lake City") === 50,
  JSON.stringify(currencyForMarket("Salt Lake City")) + "/" + paidFloorForMarket("Salt Lake City"));
check("Salt Lake City: normalizeMarketName is identity", normalizeMarketName("Salt Lake City") === "Salt Lake City");
check("USD founding book answers 199/349/699",
  JSON.stringify(planBookFor("USD").map((p) => p.priceMonthly)) === JSON.stringify([199, 349, 699]),
  JSON.stringify(planBookFor("USD").map((p) => p.priceMonthly)));
check("MARKET_STATES steers UT to Salt Lake City",
  JSON.stringify(MARKET_STATES["salt-lake-city"]) === JSON.stringify(["UT"]),
  JSON.stringify(MARKET_STATES["salt-lake-city"]));

// ---------- resolver: Salt Lake City files correctly ----------
function uniq(raw, market) {
  const r = resolveTypedCity(raw);
  check("resolver: " + JSON.stringify(raw) + " -> unique " + market, r.status === "unique" && r.market === market, JSON.stringify(r));
}
uniq("Salt Lake City", "Salt Lake City");
uniq("Salt Lake City, UT", "Salt Lake City");
uniq("Salt Lake City, Utah", "Salt Lake City");
uniq("Sandy", "Salt Lake City"); uniq("Sandy, UT", "Salt Lake City");
uniq("Draper", "Salt Lake City"); uniq("Bountiful", "Salt Lake City");
uniq("West Valley City", "Salt Lake City"); uniq("Murray", "Salt Lake City");
uniq("Layton", "Salt Lake City"); uniq("Tooele", "Salt Lake City");
function none(raw) {
  const r = resolveTypedCity(raw);
  check("resolver: " + JSON.stringify(raw) + " resolves nowhere (by design)", r.status === "none", JSON.stringify(r));
}
none("Salt Lake"); none("Provo"); none("Ogden");

// ---------- resolver: pinned legacy outcomes unchanged ----------
function amb(raw, includes) {
  const r = resolveTypedCity(raw);
  check("resolver: bare " + JSON.stringify(raw) + " is a designed tie incl. " + includes.join("+"),
    r.status === "ambiguous" && includes.every((n) => (r.markets || []).includes(n)), JSON.stringify(r));
}
amb("London", ["London", "Columbus"]);
uniq("Portsmouth", "Virginia Beach");
uniq("Bath", "Bristol");
uniq("Denver", "Denver");

// ---------- coords invariant (Build -364) ----------
const badCoords = MARKETS.filter((m) => { const c = MARKET_COORDS[m.name]; return !Array.isArray(c) || c.length !== 2 || !Number.isFinite(c[0]) || !Number.isFinite(c[1]) || c[0] < -90 || c[0] > 90 || c[1] < -180 || c[1] > 180; });
check("MARKET_COORDS covers every market with a finite in-range pair", badCoords.length === 0, badCoords.map((m) => m.name).join(","));
check("Salt Lake City point is [40.76, -111.89]", JSON.stringify(MARKET_COORDS["Salt Lake City"]) === JSON.stringify([40.76, -111.89]));
for (const eng of ["Leeds", "Liverpool", "Bristol", "Sheffield", "Newcastle", "Brighton", "Nottingham", "Oxford"]) {
  check("Build -418 coords backfilled: " + eng, Array.isArray(MARKET_COORDS[eng]));
}

// ---------- stamps + loader rule ----------
const buildJs = fs.readFileSync(new URL("../netlify/functions/lib/build.js", import.meta.url), "utf8");
check("build.js stamp is 2026.12.16-421", buildJs.includes('exports.BUILD_ID = "2026.12.16-421"'));
const shell = fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
check("shell stamp is 2026.12.16-421 in all 6 spots", (shell.match(/2026\.12\.16-421/g) || []).length === 6,
  String((shell.match(/2026\.12\.16-421/g) || []).length));
const routerSrc = fs.readFileSync(new URL("../netlify/functions/lib/router.js", import.meta.url), "utf8");
check("router store.get( count unchanged at 619 (LOADER RULE)", (routerSrc.match(/store\.get\(/g) || []).length === 619,
  String((routerSrc.match(/store\.get\(/g) || []).length));

console.log(`verify-build421: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
