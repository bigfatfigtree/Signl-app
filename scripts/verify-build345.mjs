#!/usr/bin/env node
// Build -345 fixture suite: Honolulu joins the roster as
// the 71st founding market (Jeff's explicit order,
// 2026-12-12), in the Build -282/-318 shape: a genuine
// Oahu-only metro-area city list, no currency fields (the
// USD default book: $199/$349/$699 plans, $50 paid floor),
// NOT live (the live-flag default lives in router.js,
// untouched here). This build is data-only in markets.js
// plus the version stamps: no router.js loader, no refile
// pass, no request-path code, no store access.
//
// Pins: the -345 stamp; the roster growing by exactly 1
// (70 -> 71); the Honolulu record (exact name, id, label,
// country "United States", full city list, no currency
// fields, USD default book with the $50 floor and the
// 199/349/699 plan book); normalizeMarketName passing
// "Honolulu" through unchanged and folding "Honolulu,
// Hawaii"; canonical intake by name, stable id and label;
// resolveTypedCity resolving Honolulu — bare, with a
// United States hint, typed with ", Hawaii" (state HI
// parsed), with ", US" and with ", USA" — uniquely to
// Honolulu; three metro towns (Kailua, Kapolei, Kaneohe)
// filing uniquely into Honolulu; the deliberate exclusions
// (Sunset Beach and Salt Lake NOT in Honolulu's list);
// zero overlap of Honolulu's name and cities with every
// other market's name or city list; a contradicting
// country hint vetoing a filing rather than mis-filing
// it; and the pinned bare-"London" tie untouched.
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

console.log("== stamp -345 ==");
check("BUILD_ID is 2026.12.12-345", buildJs.includes('exports.BUILD_ID = "2026.12.12-345"'));
check("shell stamp is 2026.12.12-345 x5", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.12-345"') && (indexHtml.match(/2026\.12\.12-345/g) || []).length >= 5 && !indexHtml.includes("2026.12.12-344") && !indexHtml.includes("2026.12.12-343"));
check("app.js stamp is 2026.12.12-345", indexHtml.includes("/app.js?v=2026.12.12-345"));

console.log("== the new market ==");
const { MARKETS, resolveTypedCity, normalizeMarketName, parseTypedCity, currencyForMarket, planBookFor } = require(path.join(ROOT, "netlify/functions/lib/markets.js"));
const { canonicalMarketName } = require(path.join(ROOT, "netlify/functions/lib/audience-markets.js"));
check("roster is 77 markets (71 when -345 shipped; São Paulo, Bogotá and Gqeberha added in Build -346; Medellín added in Build -376; Jacksonville added in Build -388; Singapore added in Build -400)", MARKETS.length === 77, String(MARKETS.length));

const CITIES = ["Honolulu", "Waikiki", "Manoa", "Makiki", "Kalihi", "Kaimuki", "Kahala", "Nuuanu", "Palolo", "Ala Moana", "Moiliili", "McCully", "Aina Haina", "Niu Valley", "Hawaii Kai", "Aiea", "Pearl City", "Waipahu", "Waipio", "Waikele", "Ewa Beach", "Kapolei", "Makakilo", "Mililani", "Mililani Mauka", "Wahiawa", "Whitmore Village", "Schofield Barracks", "Haleiwa", "Waialua", "Mokuleia", "Pupukea", "Kahuku", "Laie", "Hauula", "Punaluu", "Kaaawa", "Kahaluu", "Ahuimanu", "Temple Valley", "Kaneohe", "Kailua", "Waimanalo", "Waianae", "Makaha", "Nanakuli", "Maili"];
const m = MARKETS.find((x) => x.id === "honolulu");
check("Honolulu market record exists with exact name, label and country", !!m && m.name === "Honolulu" && m.label === "Honolulu, Hawaii" && m.country === "United States", m ? JSON.stringify([m.name, m.label, m.country]) : "missing");
check("Honolulu city list is exactly the shipped Oahu metro list", !!m && JSON.stringify(m.cities) === JSON.stringify(CITIES), m ? JSON.stringify(m.cities) : "missing");
check("Honolulu prices from the default book (no currency fields, USD default, $50 floor)", !!m && m.currency === undefined && m.currencySymbol === undefined && m.paidFloor === undefined && currencyForMarket("Honolulu").code === "USD" && currencyForMarket("Honolulu").symbol === "$" && currencyForMarket("Honolulu").paidFloor === 50);
check("Honolulu plan book is the default USD book at 199/349/699", JSON.stringify(planBookFor(currencyForMarket("Honolulu").code).map((p) => p.priceMonthly)) === JSON.stringify([199, 349, 699]), JSON.stringify(planBookFor("USD").map((p) => p.priceMonthly)));
check('normalizeMarketName passes "Honolulu" through unchanged and folds "Honolulu, Hawaii"', normalizeMarketName("Honolulu") === "Honolulu" && normalizeMarketName("Honolulu, Hawaii") === "Honolulu");
check("canonicalMarketName resolves Honolulu, its stable id and its label form", canonicalMarketName("Honolulu") === "Honolulu" && canonicalMarketName("honolulu") === "Honolulu" && canonicalMarketName("Honolulu, Hawaii") === "Honolulu");

console.log("== shared-name discipline ==");
check("Honolulu deliberately excludes Sunset Beach (already in Myrtle Beach's list) and Salt Lake (ambiguous name)", !!m && !m.cities.includes("Sunset Beach") && !m.cities.includes("Salt Lake"));
{
  const others = new Set();
  for (const x of MARKETS) {
    if (x.id === "honolulu") continue;
    others.add(x.name.toLowerCase());
    for (const c of x.cities || []) others.add(c.toLowerCase());
  }
  const shared = [];
  for (const c of [m.name, ...(m.cities || [])]) if (others.has(c.toLowerCase())) shared.push(c);
  check("no Honolulu market name or city is shared with any other market's name or city list", shared.length === 0, shared.join(", "));
}

console.log("== resolver: the new market's own shapes ==");
{
  const bare = resolveTypedCity("Honolulu", {});
  check("typed Honolulu (bare) resolves uniquely to Honolulu", bare.status === "unique" && bare.market === "Honolulu", JSON.stringify(bare));
  const hinted = resolveTypedCity("Honolulu", { country: "United States" });
  check("typed Honolulu with a United States country hint resolves uniquely to Honolulu", hinted.status === "unique" && hinted.market === "Honolulu", JSON.stringify(hinted));
  const typed = resolveTypedCity("Honolulu, Hawaii", {});
  check("typed 'Honolulu, Hawaii' resolves unique with the state parsed as HI", typed.status === "unique" && typed.market === "Honolulu" && typed.state === "HI", JSON.stringify(typed));
  const us = resolveTypedCity("Honolulu, US", {});
  check("typed 'Honolulu, US' resolves unique via the us country alias", us.status === "unique" && us.market === "Honolulu" && us.country === "United States", JSON.stringify(us));
  const usa = resolveTypedCity("Honolulu, USA", {});
  check("typed 'Honolulu, USA' resolves unique via the usa country alias", usa.status === "unique" && usa.market === "Honolulu" && usa.country === "United States", JSON.stringify(usa));
}
for (const town of ["Kailua", "Kapolei", "Kaneohe"]) {
  const r = resolveTypedCity(town, {});
  check(`typed ${town} files uniquely into Honolulu`, r.status === "unique" && r.market === "Honolulu", JSON.stringify(r));
}
check("parseTypedCity reads 'Hawaii' as the HI state hint", parseTypedCity("Honolulu, Hawaii").state === "HI");
const veto = resolveTypedCity("Honolulu", { country: "France" });
check("Honolulu with a contradicting France hint is vetoed, not mis-filed", veto.status === "none", JSON.stringify(veto));
const pin = resolveTypedCity("London", {});
check("bare London still ties Columbus/London (pinned)", pin.status === "ambiguous", JSON.stringify(pin));

console.log(`\nverify-build345: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
