// Ireland One Market verification (Jeff, 2026-12-19): Ireland —
// the whole island, Republic + Northern Ireland — is ONE market
// operated under the Dublin name. Unit-level only (no server):
// exercises netlify/functions/lib/markets.js directly.
// Run: node scripts/verify-ireland-market.mjs
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const M = require("../netlify/functions/lib/markets.js");

let pass = 0, fail = 0;
function check(label, cond, detail) {
  if (cond) { pass++; console.log("  PASS  " + label); }
  else { fail++; console.log("  FAIL  " + label + (detail ? " :: " + detail : "")); }
}
const names = M.MARKETS.map((m) => m.name);

// --- the roster ---
check("no Belfast market on the roster", !names.includes("Belfast") && !M.MARKETS.some((m) => m.id === "belfast"));
check("Dublin is the only market with country Ireland", M.MARKETS.filter((m) => m.country === "Ireland").map((m) => m.name).join() === "Dublin");
check("roster is 87 markets (88 before, minus Belfast)", M.MARKETS.length === 87, String(M.MARKETS.length));
const dub = M.MARKETS.find((m) => m.id === "dublin");
check("Dublin declares alsoCountries [United Kingdom]", Array.isArray(dub.alsoCountries) && dub.alsoCountries.includes("United Kingdom"));
for (const c of ["Belfast", "Cork", "Galway", "Limerick", "Waterford", "Kilkenny", "Derry", "Londonderry", "Newry", "Lisburn", "Drogheda", "Dundalk", "Athlone", "Sligo", "Ennis", "Tralee", "Wexford"]) {
  check(`Dublin city list carries ${c}`, dub.cities.includes(c));
}
check("no duplicate cities inside the Dublin list", new Set(dub.cities.map((c) => c.toLowerCase())).size === dub.cities.length);

// --- the fold for existing records ---
check('normalizeMarketName("Belfast") === "Dublin"', M.normalizeMarketName("Belfast") === "Dublin");
check('normalizeMarketName("Hampton Roads") still Virginia Beach', M.normalizeMarketName("Hampton Roads") === "Virginia Beach");
check('currencyForMarket("Belfast") is the Dublin EUR book', JSON.stringify(M.currencyForMarket("Belfast")) === JSON.stringify({ code: "EUR", symbol: "€", paidFloor: 45 }));

// --- signup resolution ---
const R = (raw, hints) => M.resolveTypedCity(raw, hints || {});
for (const raw of ["Cork", "Cork, Ireland", "Galway", "Limerick, Ireland", "Waterford", "Kilkenny", "Derry", "Newry, United Kingdom", "Londonderry, United Kingdom", "Belfast, United Kingdom", "Belfast, Ireland", "Belfast, Northern Ireland", "Lisburn", "Bangor, United Kingdom", "Athlone, Ireland", "Wexford, Ireland", "Sligo, Ireland", "Ennis", "Tralee", "Drogheda, Ireland"]) {
  const r = R(raw);
  check(`${raw} -> unique Dublin`, r.status === "unique" && r.market === "Dublin", JSON.stringify(r));
}
check("bare Belfast is a Dublin/Christchurch candidate tie (no Columbus noise)", (() => { const r = R("Belfast"); return r.status === "ambiguous" && JSON.stringify(r.markets) === JSON.stringify(["Dublin", "Christchurch"]); })(), JSON.stringify(R("Belfast")));
check("bare Athlone is a Dublin/Cape Town tie", (() => { const r = R("Athlone"); return r.status === "ambiguous" && r.markets.includes("Dublin") && r.markets.includes("Cape Town"); })());
check("Athlone, South Africa -> Cape Town", (() => { const r = R("Athlone, South Africa"); return r.status === "unique" && r.market === "Cape Town"; })());
check("Wexford, United States -> Pittsburgh", (() => { const r = R("Wexford, United States"); return r.status === "unique" && r.market === "Pittsburgh"; })());
check("Dundalk, United States -> Baltimore", (() => { const r = R("Dundalk, United States"); return r.status === "unique" && r.market === "Baltimore"; })());

// --- regression pins (unchanged outcomes) ---
check("Dublin, Ohio -> Columbus", (() => { const r = R("Dublin, Ohio"); return r.status === "unique" && r.market === "Columbus"; })());
check("bare Dublin still Columbus/Dublin ambiguous", (() => { const r = R("Dublin"); return r.status === "ambiguous" && JSON.stringify(r.markets) === JSON.stringify(["Columbus", "Dublin"]); })());
check("Hampton Roads -> Virginia Beach", (() => { const r = R("Hampton Roads"); return r.status === "unique" && r.market === "Virginia Beach"; })());
check("Washington + DC state hint -> Washington DC", (() => { const r = M.resolveTypedCity("Washington", { state: "DC" }); return r.status === "unique" && r.market === "Washington DC"; })());
check("Belfast stays in the Christchurch city list (NZ suburb)", M.MARKETS.find((m) => m.id === "christchurch").cities.includes("Belfast"));

console.log(`verify-ireland-market: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
