#!/usr/bin/env node
// Build -318 fixture suite: five South Africa founding
// markets join the roster (Jeff's explicit order,
// 2026-12-11) — Cape Town, Johannesburg, Durban, Pretoria
// and Stellenbosch, in the Build -268/-282 shape: genuine
// metro-area city lists, no currency override (the
// Barcelona/Lisbon default-book shape), NOT live (the
// live-flag default lives in router.js, untouched here),
// and "South Africa" / "za" added to COUNTRY_ALIASES so
// typed country hints resolve. This build is data-only in
// markets.js plus the version stamps: no router.js loader,
// no refile pass, no request-path code.
//
// Pins: the -318 stamp; the roster growing by exactly 5
// (65 -> 70); the five market records (exact names, ids,
// labels, country "South Africa", full city lists, no
// currency fields, USD default book with the $50 floor);
// normalizeMarketName passing the five names through
// unchanged (and folding their label forms); canonical
// intake by name, stable id and label; resolveTypedCity
// resolving each anchor city — bare, with a South Africa
// hint, typed with ", South Africa" and with ", ZA" —
// uniquely to its own market; one metro town per market
// filing uniquely; the deliberate exclusions (Stellenbosch
// out of Cape Town's list so its own anchor stays unique,
// Phoenix and Sydenham out of Durban, Brooklyn, Lynnwood
// and Arcadia out of Pretoria, Centurion in Pretoria only,
// Wellington out of both Western Cape lists); no South
// Africa city name shared with any other market's name or
// city list; a contradicting country hint vetoing a filing
// rather than mis-filing it; and the pinned bare-"London"
// tie untouched.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(ROOT, "package.json"));
let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) { pass++; console.log(`  PASS  ${name}`); } else { fail++; console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`); } };

const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");

console.log("== stamp -318 ==");
check("BUILD_ID is 2026.12.11-318", buildJs.includes('exports.BUILD_ID = "2026.12.11-318"'));
check("shell stamp is 2026.12.11-318 x5", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.11-318"') && (indexHtml.match(/2026\.12\.11-318/g) || []).length >= 5 && !indexHtml.includes("2026.12.10-317"));
check("app.js stamp is 2026.12.11-318", indexHtml.includes("/app.js?v=2026.12.11-318"));

console.log("== the five new markets ==");
const { MARKETS, resolveTypedCity, normalizeMarketName, parseTypedCity, currencyForMarket } = require(path.join(ROOT, "netlify/functions/lib/markets.js"));
const { canonicalMarketName } = require(path.join(ROOT, "netlify/functions/lib/audience-markets.js"));
check("roster is 71 markets (70 when -318 shipped, exactly 5 more than the 65 of Build -317; Honolulu added in Build -345; São Paulo, Bogotá and Gqeberha added in Build -346; Medellín added in Build -376; Jacksonville added in Build -388; Singapore added in Build -400)", MARKETS.length === 77, String(MARKETS.length));

const EXPECTED = {
  "cape-town": { name: "Cape Town", cities: ["Cape Town", "Bellville", "Parow", "Goodwood", "Milnerton", "Table View", "Blouberg", "Melkbosstrand", "Durbanville", "Brackenfell", "Kuils River", "Mitchells Plain", "Khayelitsha", "Athlone", "Claremont", "Rondebosch", "Constantia", "Wynberg", "Plumstead", "Tokai", "Hout Bay", "Fish Hoek", "Simon's Town", "Muizenberg", "Noordhoek", "Kommetjie", "Sea Point", "Camps Bay", "Somerset West", "Strand", "Gordon's Bay", "Atlantis"] },
  "johannesburg": { name: "Johannesburg", cities: ["Johannesburg", "Sandton", "Randburg", "Roodepoort", "Soweto", "Alexandra", "Rosebank", "Fourways", "Bryanston", "Midrand", "Edenvale", "Kempton Park", "Germiston", "Benoni", "Boksburg", "Springs", "Brakpan", "Alberton", "Krugersdorp", "Randfontein", "Tembisa", "Daveyton", "Katlehong", "Vosloorus"] },
  "durban": { name: "Durban", cities: ["Durban", "Umhlanga", "La Lucia", "Durban North", "Pinetown", "Westville", "Kloof", "Hillcrest", "Gillitts", "Waterfall", "Botha's Hill", "Amanzimtoti", "Ballito", "Salt Rock", "Umdloti", "Tongaat", "Verulam", "KwaMashu", "Umlazi", "Chatsworth", "Queensburgh", "New Germany", "Reservoir Hills", "Glenwood", "Morningside", "Berea", "Musgrave"] },
  "pretoria": { name: "Pretoria", cities: ["Pretoria", "Centurion", "Irene", "Rooihuiskraal", "Wierda Park", "Menlo Park", "Waterkloof", "Hatfield", "Sunnyside", "Faerie Glen", "Garsfontein", "Moreleta Park", "Silver Lakes", "Montana", "Akasia", "Soshanguve", "Mamelodi", "Atteridgeville", "Laudium", "Hammanskraal", "Bronkhorstspruit", "Cullinan", "Rayton", "Erasmuskloof"] },
  "stellenbosch": { name: "Stellenbosch", cities: ["Stellenbosch", "Kayamandi", "Kylemore", "Pniel", "Idas Valley", "Cloetesville", "Jamestown", "Die Boord", "Welgevonden", "Franschhoek", "Klapmuts", "Koelenhof", "Vlottenburg", "Lynedoch", "Raithby", "Technopark"] },
};
const saMarkets = MARKETS.filter((m) => m.country === "South Africa");
check("exactly six markets carry country South Africa (five when -318 shipped; Gqeberha added in Build -346)", saMarkets.length === 6, String(saMarkets.length));
for (const [id, exp] of Object.entries(EXPECTED)) {
  const m = MARKETS.find((x) => x.id === id);
  check(`${exp.name} market record exists with exact name, label and country`, !!m && m.name === exp.name && m.label === `${exp.name}, South Africa` && m.country === "South Africa", m ? JSON.stringify([m.name, m.label, m.country]) : "missing");
  check(`${exp.name} city list is exactly the shipped metro list`, !!m && JSON.stringify(m.cities) === JSON.stringify(exp.cities), m ? JSON.stringify(m.cities) : "missing");
  check(`${exp.name} prices from the default book (no currency fields, USD default, $50 floor)`, !!m && m.currency === undefined && m.paidFloor === undefined && currencyForMarket(exp.name).code === "USD" && currencyForMarket(exp.name).paidFloor === 50);
  check(`normalizeMarketName passes "${exp.name}" through unchanged and folds its label form`, normalizeMarketName(exp.name) === exp.name && normalizeMarketName(`${exp.name}, South Africa`) === exp.name);
  check(`canonicalMarketName resolves ${exp.name}, its stable id and its label form`, canonicalMarketName(exp.name) === exp.name && canonicalMarketName(id) === exp.name && canonicalMarketName(`${exp.name}, South Africa`) === exp.name);
}

console.log("== shared-name discipline ==");
const capeTown = MARKETS.find((m) => m.id === "cape-town");
const joburg = MARKETS.find((m) => m.id === "johannesburg");
const durban = MARKETS.find((m) => m.id === "durban");
const pretoria = MARKETS.find((m) => m.id === "pretoria");
const stellenbosch = MARKETS.find((m) => m.id === "stellenbosch");
check("Stellenbosch is NOT in Cape Town's city list (its own market; the anchor stays unique)", !!capeTown && !capeTown.cities.includes("Stellenbosch"));
check("Wellington is in neither Western Cape list (already Miami/Wellington)", !!capeTown && !!stellenbosch && !capeTown.cities.includes("Wellington") && !stellenbosch.cities.includes("Wellington"));
check("Durban deliberately excludes Phoenix and Sydenham (already other markets' names/cities)", !!durban && !durban.cities.includes("Phoenix") && !durban.cities.includes("Sydenham"));
check("Pretoria deliberately excludes Brooklyn, Lynnwood and Arcadia (already other markets' cities)", !!pretoria && !pretoria.cities.includes("Brooklyn") && !pretoria.cities.includes("Lynnwood") && !pretoria.cities.includes("Arcadia"));
check("Centurion files to Pretoria only, never Johannesburg", !!pretoria && !!joburg && pretoria.cities.includes("Centurion") && !joburg.cities.includes("Centurion"));
{
  const others = new Set();
  for (const m of MARKETS) {
    if (m.country === "South Africa") continue;
    others.add(m.name.toLowerCase());
    for (const c of m.cities || []) others.add(c.toLowerCase());
  }
  const shared = [];
  for (const m of saMarkets) for (const c of [m.name, ...(m.cities || [])]) if (others.has(c.toLowerCase())) shared.push(`${m.name}:${c}`);
  check("no South Africa market name or city is shared with any other market's name or city list", shared.length === 0, shared.join(", "));
  const intra = new Map(); let intraDup = "";
  for (const m of saMarkets) for (const c of m.cities || []) { if (intra.has(c)) intraDup = `${c} in ${intra.get(c)} and ${m.name}`; intra.set(c, m.name); }
  check("no city appears in two South Africa markets' lists", !intraDup, intraDup);
}

console.log("== resolver: the new markets' own shapes ==");
for (const exp of Object.values(EXPECTED)) {
  const bare = resolveTypedCity(exp.name, {});
  check(`typed ${exp.name} (bare) resolves uniquely to ${exp.name}`, bare.status === "unique" && bare.market === exp.name, JSON.stringify(bare));
  const hinted = resolveTypedCity(exp.name, { country: "South Africa" });
  check(`typed ${exp.name} with a South Africa country hint resolves uniquely to ${exp.name}`, hinted.status === "unique" && hinted.market === exp.name, JSON.stringify(hinted));
  const typed = resolveTypedCity(`${exp.name}, South Africa`, {});
  check(`typed '${exp.name}, South Africa' resolves unique with the country parsed`, typed.status === "unique" && typed.market === exp.name && typed.country === "South Africa", JSON.stringify(typed));
  const za = resolveTypedCity(`${exp.name}, ZA`, {});
  check(`typed '${exp.name}, ZA' resolves unique via the za alias`, za.status === "unique" && za.market === exp.name && za.country === "South Africa", JSON.stringify(za));
}
for (const [town, market] of [["Bellville", "Cape Town"], ["Sandton", "Johannesburg"], ["Umhlanga", "Durban"], ["Centurion", "Pretoria"], ["Franschhoek", "Stellenbosch"]]) {
  const r = resolveTypedCity(town, { country: "South Africa" });
  check(`typed ${town} with a South Africa hint files into ${market}`, r.status === "unique" && r.market === market, JSON.stringify(r));
}
check("parseTypedCity reads 'South Africa' and 'ZA' as the South Africa country hint", parseTypedCity("Cape Town, South Africa").country === "South Africa" && parseTypedCity("Durban, ZA").country === "South Africa");
const veto = resolveTypedCity("Cape Town", { country: "France" });
check("Cape Town with a contradicting France hint is vetoed, not mis-filed", veto.status === "none", JSON.stringify(veto));
const pin = resolveTypedCity("London", {});
check("bare London still ties Columbus/London (pinned)", pin.status === "ambiguous", JSON.stringify(pin));

console.log(`\nverify-build318: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
