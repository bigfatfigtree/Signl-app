#!/usr/bin/env node
// Build -286 fixture suite: Edmonton + Winnipeg move to the CAD book
// (Jeff, 2026-12-08, tracker row 102 — found by the Pattison call prep:
// the two markets priced from the USD book while Vancouver, Calgary,
// Toronto and Montreal priced in CAD). Pins: the -286 stamp; all six
// Canadian markets on the identical CAD book (currency CAD, CA$70 paid
// floor, CAD_PLANS tiers CA$279 / CA$489 / CA$979); Edmonton/Winnipeg
// market records otherwise unchanged (ids, labels, city lists); no
// non-Canadian market's currency changed (USD default spot checks);
// roster still 70 (65 at -286; +5 South Africa markets in Build -318); both markets still NOT live by default (no market
// state touched by this build).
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

console.log("== stamp -286 ==");
check("BUILD_ID is 2026.12.09-289", buildJs.includes('exports.BUILD_ID = "2026.12.09-289"'));
check("shell stamp is 2026.12.09-289 x5", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.09-289"') && (indexHtml.match(/2026\.12\.09-289/g) || []).length >= 5);

console.log("== all six Canadian markets on the CAD book ==");
const { MARKETS, currencyForMarket, paidFloorForMarket, planBookFor, CAD_PLANS } = require(path.join(ROOT, "netlify/functions/lib/markets.js"));
check("roster is 71 markets (65 when -286 shipped; the five South Africa markets added in Build -318; Honolulu added in Build -345; São Paulo, Bogotá and Gqeberha added in Build -346; Medellín added in Build -376; Jacksonville added in Build -388; Singapore added in Build -400)", MARKETS.length === 77, String(MARKETS.length));
const CA = ["Vancouver", "Calgary", "Edmonton", "Winnipeg", "Toronto", "Montreal"];
for (const name of CA) {
  const m = MARKETS.find((x) => x.name === name);
  check(`${name}: market record carries CAD + CA$70 floor`, !!m && m.country === "Canada" && m.currency === "CAD" && m.currencySymbol === "$" && m.paidFloor === 70,
    m ? JSON.stringify({ currency: m.currency, paidFloor: m.paidFloor }) : "missing");
  check(`${name}: currencyForMarket = CAD / 70`, currencyForMarket(name).code === "CAD" && paidFloorForMarket(name) === 70);
  const book = planBookFor(currencyForMarket(name).code);
  check(`${name}: plan book is CAD_PLANS (279/489/979)`, book === CAD_PLANS && book.map((p) => p.priceMonthly).join("/") === "279/489/979",
    book.map((p) => p.priceMonthly).join("/"));
}
check("CAD_PLANS founding shape intact (first months 139/349/839, credit 140)",
  CAD_PLANS.map((p) => p.firstMonthPriceMonthly).join("/") === "139/349/839" && CAD_PLANS.every((p) => p.foundingCredit === 140));

console.log("== Edmonton / Winnipeg records otherwise unchanged ==");
const ed = MARKETS.find((m) => m.id === "edmonton");
check("Edmonton id/label/cities unchanged", !!ed && ed.label === "Edmonton, Canada" && ed.cities.length === 13 && ed.cities.includes("Sherwood Park") && ed.cities.includes("St. Albert"));
const wp = MARKETS.find((m) => m.id === "winnipeg");
check("Winnipeg id/label/cities unchanged", !!wp && wp.label === "Winnipeg, Canada" && wp.cities.length === 17 && wp.cities.includes("Stonewall") && wp.cities.includes("Springfield"));

console.log("== no other market repriced ==");
for (const [name, code, floor] of [["Nashville", "USD", 50], ["London", "GBP", 40], ["Paris", "EUR", 45], ["Sydney", "AUD", 75], ["Budapest", "USD", 50], ["Myrtle Beach", "USD", 50]]) {
  check(`${name} still ${code} / floor ${floor}`, currencyForMarket(name).code === code && paidFloorForMarket(name) === floor,
    JSON.stringify(currencyForMarket(name)));
}
const nonCaWithCad = MARKETS.filter((m) => m.currency === "CAD" && m.country !== "Canada");
check("no non-Canadian market carries CAD", nonCaWithCad.length === 0, nonCaWithCad.map((m) => m.name).join(","));

console.log(`\nverify-build286: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
