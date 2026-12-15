#!/usr/bin/env node
// Build -346 fixture suite: São Paulo (Brazil), Bogotá
// (Colombia) and Gqeberha (South Africa) join the roster as
// founding markets (Jeff's explicit order for São Paulo and
// Bogotá, 2026-12-12; Gqeberha under Jeff's standing
// new-city rule — a verified creator was waiting on a market
// string that resolved to nothing). Roster 71 -> 74,
// countries 18 -> 20. All three start NOT live (the
// live-flag default lives in router.js, untouched here).
// São Paulo prices from the new BRL book (stated fixed rate
// 1 USD = 5.75 BRL) and Bogotá from the new COP book
// (1 USD = 3,488 COP), both in the Build -338 Canada
// pattern, app-side recorded prices only; Gqeberha prices
// from the EXISTING ZAR book. This build also fixes the
// split-string aliases at the root (Build -346 Work Item
// 3): MARKET_NAME_ALIASES gains "Dallas-Fort Worth",
// "Raleigh/The Triangle", "The Triangle", "Sao Paulo",
// "Bogota" and "Port Elizabeth", and the client claim
// resolver's alias map gains the matching claim keys, so a
// claim link carrying any of those strings lands on the
// canonical market instead of being dropped.
//
// Pins: the -346 stamp; the roster at exactly 75 (74 when
// -346 shipped; Medellín added in Build -376; Jacksonville added in Build -388; Singapore added in Build -400); the three
// new records exact (ids, names, labels, countries, full
// city lists); the BRL/COP books exact (prices, credit,
// first months, floors, planBookFor / currencyForMarket
// resolution); Gqeberha on the ZAR book; normalizeMarketName
// for every alias; the claim-resolution fold for every
// alias string (server canonicalMarketName + the client
// claim-key fold simulated against the shipped alias map);
// resolveTypedCity for bare and unaccented São Paulo /
// Bogotá / Gqeberha / Port Elizabeth and metro cities
// (Guarulhos, Mogi das Cruzes, Chía, Soacha); country-hint
// behavior (Brazil / Brasil / Colombia hints, a France veto);
// the deliberate New Brighton exclusion from Gqeberha; and
// zero overlap of each new market's name + cities with
// every other market's name + city list.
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
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");

console.log("== stamp -346 ==");
check("BUILD_ID is 2026.12.12-346", buildJs.includes('exports.BUILD_ID = "2026.12.12-346"'));
check("shell stamp is 2026.12.12-346 x5", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.12-346"') && (indexHtml.match(/2026\.12\.12-346/g) || []).length >= 5 && !indexHtml.includes("2026.12.12-345"));
check("app.js stamp is 2026.12.12-346", indexHtml.includes("/app.js?v=2026.12.12-346"));

console.log("== the new markets ==");
const { MARKETS, MARKET_NAME_ALIASES, resolveTypedCity, normalizeMarketName, parseTypedCity, currencyForMarket, planBookFor, BRL_PLANS, COP_PLANS } = require(path.join(ROOT, "netlify/functions/lib/markets.js"));
const { canonicalMarketName } = require(path.join(ROOT, "netlify/functions/lib/audience-markets.js"));
check("roster is 77 markets (74 when -346 shipped, exactly 3 more than the 71 of Build -345; Medellín added in Build -376; Jacksonville added in Build -388; Singapore added in Build -400)", MARKETS.length === 77, String(MARKETS.length));
check("country set is 21 (20 when -346 shipped; Singapore joined as a new country in Build -400), with Brazil and Colombia joined", new Set(MARKETS.map((m) => m.country)).size === 21 && MARKETS.some((m) => m.country === "Brazil") && MARKETS.some((m) => m.country === "Colombia"));

const SP_CITIES = ["São Paulo", "Guarulhos", "Osasco", "Santo André", "São Bernardo do Campo", "São Caetano do Sul", "Mauá", "Diadema", "Mogi das Cruzes", "Barueri", "Carapicuíba", "Cotia", "Embu das Artes", "Taboão da Serra", "Itaquaquecetuba", "Suzano", "Poá", "Ferraz de Vasconcelos", "Francisco Morato", "Franco da Rocha", "Caieiras", "Mairiporã", "Arujá", "Santa Isabel", "Itapevi", "Jandira", "Santana de Parnaíba", "Cajamar", "Pirapora do Bom Jesus", "Vargem Grande Paulista", "Ribeirão Pires", "Rio Grande da Serra", "Itapecerica da Serra", "Embu-Guaçu", "Guararema", "Biritiba Mirim", "Salesópolis", "Sao Paulo", "Santo Andre", "Sao Bernardo do Campo", "Sao Caetano do Sul", "Maua", "Carapicuiba", "Taboao da Serra", "Poa", "Mairipora", "Aruja", "Santana de Parnaiba", "Ribeirao Pires", "Embu-Guacu", "Salesopolis"];
const BO_CITIES = ["Bogotá", "Soacha", "Chía", "Cajicá", "Cota", "Funza", "Mosquera", "Madrid", "Facatativá", "Zipaquirá", "Sopó", "La Calera", "Tabio", "Tenjo", "Tocancipá", "Gachancipá", "El Rosal", "Subachoque", "Bojacá", "Cogua", "Nemocón", "Sesquilé", "Guasca", "Guatavita", "Choachí", "Chipaque", "Sibaté", "Bogota", "Chia", "Cajica", "Facatativa", "Zipaquira", "Sopo", "Tocancipa", "Gachancipa", "Bojaca", "Nemocon", "Sesquile", "Choachi", "Sibate"];
const GQ_CITIES = ["Gqeberha", "Port Elizabeth", "Kariega", "Uitenhage", "Despatch", "Motherwell", "KwaZakhele", "Zwide", "Ibhayi", "Bluewater Bay", "Summerstrand", "Walmer", "Lorraine", "Seaview", "Greenbushes", "Cotswold", "Framesby", "Kabega Park", "Rowallan Park", "Kwanobuhle"];

const sp = MARKETS.find((x) => x.id === "sao-paulo");
check("São Paulo record exact (name, label, country, BRL fields)", !!sp && sp.name === "São Paulo" && sp.label === "São Paulo, Brazil" && sp.country === "Brazil" && sp.currency === "BRL" && sp.currencySymbol === "R$" && sp.paidFloor === 290, sp ? JSON.stringify([sp.name, sp.label, sp.country, sp.currency, sp.currencySymbol, sp.paidFloor]) : "missing");
check("São Paulo city list is exactly the shipped metro list (51, accented + unaccented)", !!sp && JSON.stringify(sp.cities) === JSON.stringify(SP_CITIES), sp ? String(sp.cities.length) : "missing");
const bo = MARKETS.find((x) => x.id === "bogota");
check("Bogotá record exact (name, label, country, COP fields)", !!bo && bo.name === "Bogotá" && bo.label === "Bogotá, Colombia" && bo.country === "Colombia" && bo.currency === "COP" && bo.currencySymbol === "$" && bo.paidFloor === 174000, bo ? JSON.stringify([bo.name, bo.label, bo.country, bo.currency, bo.currencySymbol, bo.paidFloor]) : "missing");
check("Bogotá city list is exactly the shipped metro list (40, accented + unaccented)", !!bo && JSON.stringify(bo.cities) === JSON.stringify(BO_CITIES), bo ? String(bo.cities.length) : "missing");
const gq = MARKETS.find((x) => x.id === "gqeberha");
check("Gqeberha record exact (name, label, country, ZAR fields)", !!gq && gq.name === "Gqeberha" && gq.label === "Gqeberha, South Africa" && gq.country === "South Africa" && gq.currency === "ZAR" && gq.currencySymbol === "R" && gq.paidFloor === 850, gq ? JSON.stringify([gq.name, gq.label, gq.country, gq.currency, gq.currencySymbol, gq.paidFloor]) : "missing");
check("Gqeberha city list is exactly the shipped Nelson Mandela Bay list (20)", !!gq && JSON.stringify(gq.cities) === JSON.stringify(GQ_CITIES), gq ? String(gq.cities.length) : "missing");
check("Gqeberha deliberately excludes New Brighton (already in Christchurch's list)", !!gq && !gq.cities.includes("New Brighton"));

console.log("== the books ==");
check("BRL book exact (1149/2009/4019, credit 575, first months 574/1434/3444)", JSON.stringify(BRL_PLANS.map((p) => [p.priceMonthly, p.foundingCredit, p.firstMonthPriceMonthly])) === JSON.stringify([[1149, 575, 574], [2009, 575, 1434], [4019, 575, 3444]]), JSON.stringify(BRL_PLANS.map((p) => p.priceMonthly)));
check("COP book exact (694000/1217000/2438000, credit 348000, first months 346000/869000/2090000)", JSON.stringify(COP_PLANS.map((p) => [p.priceMonthly, p.foundingCredit, p.firstMonthPriceMonthly])) === JSON.stringify([[694000, 348000, 346000], [1217000, 348000, 869000], [2438000, 348000, 2090000]]), JSON.stringify(COP_PLANS.map((p) => p.priceMonthly)));
check("planBookFor resolves BRL and COP; currencyForMarket resolves São Paulo / Bogotá / Gqeberha", planBookFor("BRL") === BRL_PLANS && planBookFor("COP") === COP_PLANS && currencyForMarket("São Paulo").code === "BRL" && currencyForMarket("São Paulo").symbol === "R$" && currencyForMarket("São Paulo").paidFloor === 290 && currencyForMarket("Bogotá").code === "COP" && currencyForMarket("Bogotá").paidFloor === 174000 && currencyForMarket("Gqeberha").code === "ZAR" && currencyForMarket("Gqeberha").paidFloor === 850);
check("Gqeberha prices from the existing ZAR book (3449/6099/12199, credit 1700)", JSON.stringify(planBookFor(currencyForMarket("Gqeberha").code).map((p) => [p.priceMonthly, p.foundingCredit])) === JSON.stringify([[3449, 1700], [6099, 1700], [12199, 1700]]));
check("currencyForMarket folds the unaccented spellings too (Sao Paulo -> BRL, Bogota -> COP, Port Elizabeth -> ZAR)", currencyForMarket("Sao Paulo").code === "BRL" && currencyForMarket("Bogota").code === "COP" && currencyForMarket("Port Elizabeth").code === "ZAR");

console.log("== aliases: the split-string fold at the root ==");
// Build -384 amendment (2026-12-13): the Dallas entry below
// reverses — "Dallas-Fort Worth" became the canonical market
// name in -384, so "Dallas" is the fold now. The -346 folds
// otherwise stand as shipped.
const ALIASES = { "Hampton Roads": "Virginia Beach", "Dallas": "Dallas-Fort Worth", "Raleigh/The Triangle": "Raleigh", "The Triangle": "Raleigh", "Sao Paulo": "São Paulo", "Bogota": "Bogotá", "Port Elizabeth": "Gqeberha" };
check("MARKET_NAME_ALIASES carries every Build -346 fold", Object.entries(ALIASES).every(([k, v]) => MARKET_NAME_ALIASES[k] === v), JSON.stringify(MARKET_NAME_ALIASES));
for (const [raw, want] of Object.entries(ALIASES)) {
  check(`normalizeMarketName folds "${raw}" -> "${want}"`, normalizeMarketName(raw) === want, String(normalizeMarketName(raw)));
  check(`canonicalMarketName (server claim intake) folds "${raw}" -> "${want}"`, canonicalMarketName(raw) === want, String(canonicalMarketName(raw)));
}
check("canonicalMarketName resolves São Paulo / Bogotá / Gqeberha by name, stable id and label",
  canonicalMarketName("São Paulo") === "São Paulo" && canonicalMarketName("sao-paulo") === "São Paulo" && canonicalMarketName("São Paulo, Brazil") === "São Paulo" &&
  canonicalMarketName("Bogotá") === "Bogotá" && canonicalMarketName("bogota") === "Bogotá" && canonicalMarketName("Bogotá, Colombia") === "Bogotá" &&
  canonicalMarketName("Gqeberha") === "Gqeberha" && canonicalMarketName("gqeberha") === "Gqeberha" && canonicalMarketName("Gqeberha, South Africa") === "Gqeberha");

console.log("== claim path: the client fold ==");
// The client resolver (public/app.js resolveClaimMarket173)
// folds a market= string to a punctuation-free lowercase key
// and matches name keys, id keys, then CLAIM_MARKET_ALIASES_173.
// Simulate that exact fold against the shipped markets and
// the alias entries read out of the shipped app.js source.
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
const CLAIM_CASES = { "Hampton Roads": "Virginia Beach", "Dallas-Fort Worth": "Dallas-Fort Worth", "Dallas": "Dallas-Fort Worth", "DFW": "Dallas-Fort Worth", "Fort Worth": "Dallas-Fort Worth", "Raleigh/The Triangle": "Raleigh", "The Triangle": "Raleigh", "Sao Paulo": "São Paulo", "São Paulo": "São Paulo", "Bogota": "Bogotá", "Bogotá": "Bogotá", "Port Elizabeth": "Gqeberha", "Gqeberha": "Gqeberha" };
for (const [raw, want] of Object.entries(CLAIM_CASES)) {
  check(`claim market="${raw}" lands on ${want}`, claimResolve(raw) === want, String(claimResolve(raw)));
}
check("app.js ships the Build -346 claim alias keys", clientAliases.saopaulo === "sao-paulo" && clientAliases.bogota === "bogota" && clientAliases.portelizabeth === "gqeberha", JSON.stringify(clientAliases));

console.log("== shared-name discipline ==");
for (const m of [sp, bo, gq]) {
  const others = new Set();
  for (const x of MARKETS) {
    if (x.id === m.id) continue;
    others.add(x.name.toLowerCase());
    for (const c of x.cities || []) others.add(c.toLowerCase());
  }
  const shared = [];
  for (const c of [m.name, ...(m.cities || [])]) if (others.has(c.toLowerCase())) shared.push(c);
  check(`no ${m.name} market name or city is shared with any other market`, shared.length === 0, shared.join(", "));
  check(`${m.name} city list has no internal duplicates`, new Set(m.cities.map((c) => c.toLowerCase())).size === m.cities.length);
}

console.log("== resolver: the new markets' own shapes ==");
for (const [raw, want] of [["São Paulo", "São Paulo"], ["Sao Paulo", "São Paulo"], ["Bogotá", "Bogotá"], ["Bogota", "Bogotá"], ["Gqeberha", "Gqeberha"], ["Port Elizabeth", "Gqeberha"], ["Guarulhos", "São Paulo"], ["Mogi das Cruzes", "São Paulo"], ["Chía", "Bogotá"], ["Soacha", "Bogotá"], ["Madrid", "Bogotá"], ["Kariega", "Gqeberha"], ["Walmer", "Gqeberha"]]) {
  const r = resolveTypedCity(raw, {});
  check(`typed ${raw} files uniquely into ${want}`, r.status === "unique" && r.market === want, JSON.stringify(r));
}
{
  const br = resolveTypedCity("São Paulo, Brazil", {});
  check("typed 'São Paulo, Brazil' resolves unique with the Brazil country parsed", br.status === "unique" && br.market === "São Paulo" && br.country === "Brazil", JSON.stringify(br));
  const brasil = resolveTypedCity("Guarulhos", { country: "Brasil" });
  check("a 'Brasil' country hint resolves to Brazil and keeps Guarulhos in São Paulo", brasil.status === "unique" && brasil.market === "São Paulo" && brasil.country === "Brazil", JSON.stringify(brasil));
  const co = resolveTypedCity("Bogotá, Colombia", {});
  check("typed 'Bogotá, Colombia' resolves unique with the Colombia country parsed", co.status === "unique" && co.market === "Bogotá" && co.country === "Colombia", JSON.stringify(co));
  const veto = resolveTypedCity("São Paulo", { country: "France" });
  check("São Paulo with a contradicting France hint is vetoed, not mis-filed", veto.status === "none", JSON.stringify(veto));
  const pin = resolveTypedCity("London", {});
  check("bare London still ties Columbus/London (pinned)", pin.status === "ambiguous", JSON.stringify(pin));
}
check("parseTypedCity carries no state for the new markets (country does the work)", parseTypedCity("Bogotá, Colombia").country === "Colombia" && parseTypedCity("São Paulo, Brazil").country === "Brazil");

console.log(`\nverify-build346: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
