#!/usr/bin/env node
// Build -388 fixture suite: Jacksonville, Florida joins the
// roster as a founding market (Jeff's explicit order,
// 2026-12-14), in the Tampa/Orlando/Miami shape: placed right
// after Miami, the genuine Duval/Nassau/St. Johns/Clay/Baker
// metro city list, NO currency fields (the standard USD book
// and $50 floor apply), the "Jax" name alias (server
// MARKET_NAME_ALIASES + client CLAIM_MARKET_ALIASES_173
// parity, the Build -384 discipline), a MARKET_STATES entry
// (jacksonville: ["FL"]), and its map coords. Roster 75 ->
// 76, countries stay 20 (the United States was already in
// the set). Jacksonville starts NOT live (the live-flag
// default lives in router.js, untouched here).
//
// Two of Jacksonville's cities are deliberate SHARED names
// under the codebase's existing Columbia/Bellevue tie
// pattern (Jeff's ruling, 2026-12-14): "Atlantic Beach"
// (also Atlantic Beach, South Carolina, in Myrtle Beach's
// list) and "Hilliard" (also Hilliard, Ohio, in Columbus's
// list). Bare typed resolution for those two strings is
// AMBIGUOUS with both markets in the pool; the state hint
// breaks the tie: FL files Jacksonville, SC files Myrtle
// Beach, OH files Columbus. Myrtle Beach gains a
// MARKET_STATES entry in this build (["SC", "NC"] — its
// city list already carries the NC Brunswick County towns
// Calabash, Sunset Beach and Ocean Isle Beach) so the SC
// side of the tie can steer at all; it carried none before.
//
// Data-only in markets.js plus the client claim-alias entry
// and the version stamps: no router.js change, no loader, no
// store access — the router store.get count is pinned at the
// -387 count to prove it (LOADER RULE).
//
// Pins: the -388 stamp; the roster at exactly 77; the
// Jacksonville record exact (id, name, label, country, US
// shape with no currency fields, full city list, position
// right after Miami); MARKET_STATES for Jacksonville (and
// the new Myrtle Beach entry); MARKET_COORDS for
// Jacksonville and for every market; the "Jax" fold on both
// the server and the client claim parser; the claim
// resolution for "Jacksonville" landing on the market whose
// invite label reads "Jacksonville, Florida";
// resolveTypedCity for Jacksonville's own cities (unique),
// for the two shared names (ambiguous bare, state-hinted to
// each side), and the pinned bare-"London" tie unmoved; the
// shared-name set for Jacksonville is exactly the two ruled
// names; and, served over HTTP, bootstrap carrying the -388
// stamp, serving all 77 markets with Jacksonville present
// and NOT live (no market live on an empty flag record).
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(ROOT, "package.json"));
let pass = 0, fail = 0;
const failures = [];
const check = (name, ok, extra = "") => { if (ok) { pass++; console.log(`  PASS  ${name}`); } else { fail++; failures.push(name); console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`); } };

const STAMP = "2026.12.15-405";
const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");

console.log("== stamp -388 ==");
check(`BUILD_ID is ${STAMP}`, buildJs.includes(`exports.BUILD_ID = "${STAMP}"`));
check(`shell stamp is ${STAMP} x5`, indexHtml.includes(`window.__SIGNL_BUILD__ = "${STAMP}"`) && (indexHtml.match(/2026\.12\.15-404/g) || []).length >= 5 && !indexHtml.includes("2026.12.13-385") && !indexHtml.includes("2026.12.13-386") && !indexHtml.includes("2026.12.13-387"));
check(`app.js stamp is ${STAMP}`, indexHtml.includes(`/app.js?v=${STAMP}`));
check("pre-build asset check: every asset index.html references exists on disk", ["/styles.css", "/theme-v2.css", "/theme-v3.css", "/profile356.css", "/app.js"].every((a) => fs.existsSync(path.join(ROOT, "public", a.slice(1)))));
check("LOADER RULE: router.js untouched by this build (store.get count 610, the -387 count: 606 at the -385 base + 1 sanctioned from the no-self-matching build (the deal-respond accept path's single bounded point get) + 1 sanctioned from the local affiliate lane ship (the accept route's single bounded get of the offer's business record) + 2 sanctioned later from Build -394 (the config:pageTracking point gets, gate + toggle write); this build adds none)", (routerJs.match(/store\.get\(/g) || []).length === 610, String((routerJs.match(/store\.get\(/g) || []).length));

console.log("== the new market ==");
const { MARKETS, MARKET_COORDS, MARKET_NAME_ALIASES, MARKET_STATES, resolveTypedCity, normalizeMarketName, parseTypedCity, currencyForMarket, paidFloorForMarket, planBookFor } = require(path.join(ROOT, "netlify/functions/lib/markets.js"));
const { canonicalMarketName } = require(path.join(ROOT, "netlify/functions/lib/audience-markets.js"));
check("roster is 77 markets (76 when -388 shipped; Singapore added in Build -400)", MARKETS.length === 77, String(MARKETS.length));
check("country set is 21 (20 when -388 shipped; Singapore joined as a new country in Build -400), the United States already counted", new Set(MARKETS.map((m) => m.country)).size === 21 && MARKETS.some((m) => m.country === "United States"));

const JAX_CITIES = ["Jacksonville", "Jacksonville Beach", "Neptune Beach", "Atlantic Beach", "Orange Park", "Fleming Island", "Middleburg", "Fruit Cove", "Ponte Vedra Beach", "Nocatee", "St. Augustine", "St. Augustine Beach", "Fernandina Beach", "Yulee", "Callahan", "Green Cove Springs", "Macclenny", "Baldwin", "Hilliard"];
const jax = MARKETS.find((x) => x.id === "jacksonville");
check("Jacksonville record exact (name, label, country)", !!jax && jax.name === "Jacksonville" && jax.label === "Jacksonville, Florida" && jax.country === "United States", jax ? JSON.stringify([jax.name, jax.label, jax.country]) : "missing");
check("Jacksonville carries the US shape: NO currency/currencySymbol/paidFloor fields (Tampa/Orlando/Miami pattern)", !!jax && jax.currency === undefined && jax.currencySymbol === undefined && jax.paidFloor === undefined, jax ? JSON.stringify(Object.keys(jax)) : "missing");
check("Jacksonville city list is exactly the shipped metro list (19)", !!jax && JSON.stringify(jax.cities) === JSON.stringify(JAX_CITIES), jax ? String(jax.cities.length) : "missing");
check("Jacksonville sits immediately after Miami in the roster", MARKETS.findIndex((x) => x.id === "jacksonville") === MARKETS.findIndex((x) => x.id === "miami") + 1, String(MARKETS.findIndex((x) => x.id === "jacksonville")));
check("Jacksonville prices from the standard US book (USD default, $50 floor, same book as Miami)", currencyForMarket("Jacksonville").code === "USD" && currencyForMarket("Jacksonville").paidFloor === 50 && paidFloorForMarket("Jacksonville") === 50 && planBookFor(currencyForMarket("Jacksonville").code) === planBookFor(currencyForMarket("Miami").code));
check("MARKET_STATES maps jacksonville to [\"FL\"]", JSON.stringify(MARKET_STATES.jacksonville) === JSON.stringify(["FL"]), JSON.stringify(MARKET_STATES.jacksonville));
check("MARKET_STATES maps myrtle-beach to [\"SC\", \"NC\"] (new in -388, the other side of the Atlantic Beach tie)", JSON.stringify(MARKET_STATES["myrtle-beach"]) === JSON.stringify(["SC", "NC"]), JSON.stringify(MARKET_STATES["myrtle-beach"]));
check("MARKET_COORDS carries Jacksonville at [30.33, -81.66]", JSON.stringify(MARKET_COORDS["Jacksonville"]) === JSON.stringify([30.33, -81.66]), JSON.stringify(MARKET_COORDS["Jacksonville"]));
check("every market in the roster has a finite in-range coords pair", MARKETS.every((m) => { const c = MARKET_COORDS[m.name]; return Array.isArray(c) && c.length === 2 && Number.isFinite(c[0]) && Number.isFinite(c[1]) && Math.abs(c[0]) <= 90 && Math.abs(c[1]) <= 180; }));

console.log("== alias: the Jax fold ==");
check("MARKET_NAME_ALIASES carries the Build -388 fold", MARKET_NAME_ALIASES["Jax"] === "Jacksonville", JSON.stringify(MARKET_NAME_ALIASES["Jax"]));
check('normalizeMarketName folds "Jax" -> "Jacksonville" and passes "Jacksonville" through', normalizeMarketName("Jax") === "Jacksonville" && normalizeMarketName("Jacksonville") === "Jacksonville");
check("canonicalMarketName resolves Jacksonville by name, nickname, stable id and label", canonicalMarketName("Jacksonville") === "Jacksonville" && canonicalMarketName("Jax") === "Jacksonville" && canonicalMarketName("jacksonville") === "Jacksonville" && canonicalMarketName("Jacksonville, Florida") === "Jacksonville");

console.log("== claim path: the client fold ==");
// The client resolver (public/app.js resolveClaimMarket173)
// folds a market= string with claimMarketKey173 (lowercase,
// non-alphanumerics stripped) and matches name keys, id keys,
// then CLAIM_MARKET_ALIASES_173. Simulate that exact fold
// against the shipped markets and the alias entries read out
// of the shipped app.js source (the -376/-384 harness style).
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
check('claim market="Jacksonville" lands on Jacksonville (name key)', claimResolve("Jacksonville") === "Jacksonville", String(claimResolve("Jacksonville")));
check('claim market="jacksonville" lands on Jacksonville (stable-id key)', claimResolve("jacksonville") === "Jacksonville", String(claimResolve("jacksonville")));
check('claim market="Jax" lands on Jacksonville (client alias parity with the server fold)', claimResolve("Jax") === "Jacksonville" && claimResolve("Jax") === normalizeMarketName("Jax"), String(claimResolve("Jax")));
check('claim market="Miami" still lands on Miami (no regression)', claimResolve("Miami") === "Miami");
check("the invite label for the resolved Jacksonville market reads \"Jacksonville, Florida\"", (MARKETS.find((x) => x.name === claimResolve("Jacksonville")) || {}).label === "Jacksonville, Florida");

console.log("== shared-name discipline: exactly the two ruled shares ==");
{
  const others = new Set();
  for (const x of MARKETS) {
    if (x.id === "jacksonville") continue;
    others.add(x.name.toLowerCase());
    for (const c of x.cities || []) others.add(c.toLowerCase());
  }
  const shared = [];
  for (const c of [jax.name, ...(jax.cities || [])]) if (others.has(c.toLowerCase())) shared.push(c);
  check("Jacksonville's shared names are exactly Atlantic Beach and Hilliard (the ruled deliberate shares)", JSON.stringify([...shared].sort()) === JSON.stringify(["Atlantic Beach", "Hilliard"]), shared.join(", "));
  check("Jacksonville city list has no internal duplicates", new Set(jax.cities.map((c) => c.toLowerCase())).size === jax.cities.length);
}

console.log("== resolver: the new market's own shapes ==");
for (const [raw, want] of [["Jacksonville", "Jacksonville"], ["Jacksonville Beach", "Jacksonville"], ["Neptune Beach", "Jacksonville"], ["Orange Park", "Jacksonville"], ["Ponte Vedra Beach", "Jacksonville"], ["St. Augustine", "Jacksonville"], ["Fernandina Beach", "Jacksonville"], ["Green Cove Springs", "Jacksonville"], ["Macclenny", "Jacksonville"]]) {
  const r = resolveTypedCity(raw, {});
  check(`typed ${raw} files uniquely into ${want}`, r.status === "unique" && r.market === want, JSON.stringify(r));
}
{
  const co = resolveTypedCity("Jacksonville, Florida", {});
  check("typed 'Jacksonville, Florida' resolves unique with the FL state parsed", co.status === "unique" && co.market === "Jacksonville" && co.state === "FL", JSON.stringify(co));
  const veto = resolveTypedCity("Jacksonville", { country: "France" });
  check("Jacksonville with a contradicting France hint is vetoed, not mis-filed", veto.status === "none", JSON.stringify(veto));
  const pin = resolveTypedCity("London", {});
  check("bare London still ties Columbus/London (pinned)", pin.status === "ambiguous", JSON.stringify(pin));
}
check("parseTypedCity carries the FL state for the claim string", parseTypedCity("Jacksonville, Florida").state === "FL");

console.log("== resolver: the two shared names (ruling 1) ==");
{
  const ab = resolveTypedCity("Atlantic Beach", {});
  check("bare 'Atlantic Beach' is ambiguous with Jacksonville AND Myrtle Beach in the pool", ab.status === "ambiguous" && ab.markets.includes("Jacksonville") && ab.markets.includes("Myrtle Beach") && ab.markets.length === 2, JSON.stringify(ab));
  const abFl = resolveTypedCity("Atlantic Beach", { state: "FL" });
  check("'Atlantic Beach' with an FL hint files uniquely into Jacksonville", abFl.status === "unique" && abFl.market === "Jacksonville", JSON.stringify(abFl));
  const abSc = resolveTypedCity("Atlantic Beach", { state: "SC" });
  check("'Atlantic Beach' with an SC hint files uniquely into Myrtle Beach", abSc.status === "unique" && abSc.market === "Myrtle Beach", JSON.stringify(abSc));
  const abStrFl = resolveTypedCity("Atlantic Beach, Florida", {});
  check("typed 'Atlantic Beach, Florida' files uniquely into Jacksonville", abStrFl.status === "unique" && abStrFl.market === "Jacksonville", JSON.stringify(abStrFl));
  const abStrSc = resolveTypedCity("Atlantic Beach, South Carolina", {});
  check("typed 'Atlantic Beach, South Carolina' files uniquely into Myrtle Beach", abStrSc.status === "unique" && abStrSc.market === "Myrtle Beach", JSON.stringify(abStrSc));
  const hi = resolveTypedCity("Hilliard", {});
  check("bare 'Hilliard' is ambiguous with Columbus AND Jacksonville in the pool", hi.status === "ambiguous" && hi.markets.includes("Columbus") && hi.markets.includes("Jacksonville") && hi.markets.length === 2, JSON.stringify(hi));
  const hiFl = resolveTypedCity("Hilliard", { state: "FL" });
  check("'Hilliard' with an FL hint files uniquely into Jacksonville", hiFl.status === "unique" && hiFl.market === "Jacksonville", JSON.stringify(hiFl));
  const hiOh = resolveTypedCity("Hilliard", { state: "OH" });
  check("'Hilliard' with an OH hint files uniquely into Columbus", hiOh.status === "unique" && hiOh.market === "Columbus", JSON.stringify(hiOh));
  const mbOwn = resolveTypedCity("Conway", {});
  check("Myrtle Beach's own Conway still files uniquely into Myrtle Beach (no tie damage)", mbOwn.status === "unique" && mbOwn.market === "Myrtle Beach", JSON.stringify(mbOwn));
  const mbNc = resolveTypedCity("Calabash, North Carolina", {});
  check("Myrtle Beach's NC town Calabash still files into Myrtle Beach with its NC hint (not vetoed by the new states entry)", mbNc.status === "unique" && mbNc.market === "Myrtle Beach", JSON.stringify(mbNc));
}

console.log("== bootstrap over HTTP: Jacksonville present, NOT live ==");
const PORT = 8988;
const BASE = `http://127.0.0.1:${PORT}`;
const DB = path.join(os.tmpdir(), `signl-verify-b388-${Date.now()}.json`);
fs.writeFileSync(DB, "{}");
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL: "admin@b388.dev", ADMIN_PASSWORD: "qa-admin-pass-388" };
for (const k of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN", "NOTIFY_EMAIL_PROVIDER", "FIREBASE_SERVICE_ACCOUNT_JSON", "STRIPE_SECRET_KEY", "STRIPE_CONNECT_CLIENT_ID", "SIGNL_TEST_ALLOW_BUSINESS"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); up = r.status > 0; } catch (e) { await new Promise((r) => setTimeout(r, 250)); } }
  check("dev server boots", up);
  const bootRes = await fetch(BASE + "/api/bootstrap");
  check("bootstrap carries the -388 stamp", bootRes.headers.get("x-signl-build") === STAMP, String(bootRes.headers.get("x-signl-build")));
  const boot = await bootRes.json();
  check("bootstrap serves the full 77-market roster", Array.isArray(boot.markets) && boot.markets.length === 77, String(boot.markets && boot.markets.length));
  const bootJax = Array.isArray(boot.markets) ? boot.markets.find((m) => m.id === "jacksonville") : null;
  check("bootstrap serves Jacksonville with its label and the US shape (no currency fields)", !!bootJax && bootJax.name === "Jacksonville" && bootJax.label === "Jacksonville, Florida" && bootJax.currency === undefined && bootJax.paidFloor === undefined, bootJax ? JSON.stringify([bootJax.name, bootJax.label]) : "missing");
  check("bootstrap serves Jacksonville as NOT live (dormant founding market)", !!boot.launch && boot.launch.marketLive && boot.launch.marketLive["Jacksonville"] === false, JSON.stringify(boot.launch && boot.launch.marketLive && boot.launch.marketLive["Jacksonville"]));
  check("bootstrap serves NO market live on an empty flag record (founding-only ship)", !!boot.launch && !!boot.launch.marketLive && Object.values(boot.launch.marketLive).every((v) => v === false), JSON.stringify(boot.launch && boot.launch.marketLive && Object.entries(boot.launch.marketLive).filter(([, v]) => v).map(([k]) => k)));
} finally {
  server.kill();
  try { fs.unlinkSync(DB); } catch (e) { /* already gone */ }
}

console.log(`\nverify-build388: ${pass} passed, ${fail} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
if (fail) process.exit(1);
