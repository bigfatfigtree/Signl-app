#!/usr/bin/env node
// Build -376 fixture suite: Medellín (Colombia) joins the
// roster as a founding market (Jeff's explicit order,
// 2026-12-13), in the Build -346 Bogotá shape: placed right
// after Bogotá, the genuine Valle de Aburrá metro city list
// (accented + unaccented spellings, the resolver does not
// fold diacritics), the EXISTING COP book (keyed by
// currency — no new pricing book), the "Medellin" name
// alias, and its map coords. Roster 74 -> 75, countries
// stay 20 (Colombia was already in the set). Medellín
// starts NOT live (the live-flag default lives in
// router.js, untouched here; no MARKET_STATES entry).
// Data-only in markets.js plus the version stamps: no
// router.js change, no loader, no store access — the
// router store.get count is pinned at the -375 count to
// prove it (LOADER RULE).
//
// Pins: the -376 stamp; the roster at exactly 75; the
// Medellín record exact (id, name, label, country, COP
// fields, full city list, position right after Bogotá);
// the COP book exact and resolving for Medellín by name,
// alias and id; MARKET_NAME_ALIASES / normalizeMarketName /
// canonicalMarketName folding "Medellin"; MARKET_COORDS
// for Medellín and for every market; the claim-resolution
// fold for "Medellín" and "Medellin" (server canonical
// intake + the client claim-key fold simulated against the
// shipped app.js resolver shape); resolveTypedCity for
// bare and unaccented Medellín and metro cities (Envigado,
// Itagüí, Itagui, Bello); a contradicting country hint
// vetoing rather than mis-filing; zero overlap of
// Medellín's name + cities with every other market's name
// + city list; and, served over HTTP, bootstrap carrying
// the -376 stamp, serving all 75 markets with Medellín
// present and NOT live (no market live on an empty flag
// record).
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

const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");

console.log("== stamp -376 ==");
check("BUILD_ID is 2026.12.15-402", buildJs.includes('exports.BUILD_ID = "2026.12.15-402"'));
check("shell stamp is 2026.12.15-402 x5", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-402"') && (indexHtml.match(/2026\.12\.15-402/g) || []).length >= 5 && !indexHtml.includes("2026.12.13-375"));
check("app.js stamp is 2026.12.15-402", indexHtml.includes("/app.js?v=2026.12.15-402"));
check("pre-build asset check: every asset index.html references exists on disk", ["/styles.css", "/theme-v2.css", "/theme-v3.css", "/profile356.css", "/app.js"].every((a) => fs.existsSync(path.join(ROOT, "public", a.slice(1)))));
check("LOADER RULE: router.js untouched by this build (store.get count 608 (+ 2 sanctioned from Build -380: the manager-application duplicate guard's email-index get and the admin manager-application review's mgrapply: get, both bounded single-record gets; the -375 count was 602; + 2 from Build -378: the review prompt flow's single-record gets — one booking: get in fireReviewPrompt378 and one user: get per side in sendReviewPromptSide378, at completion/sweep time only, the same bounded pattern the -378 review audited; zero new reads on any public/request path) + 1 sanctioned from the no-self-matching build (2026-12-14): the deal-respond accept path's single bounded point get of the deal's business record for the self-pair check (the apply/accept/feed/board pair checks ride getMany and add no store.get() occurrences) + 1 sanctioned from the local affiliate lane ship (2026-12-14): the affiliate accept route's single bounded get of the offer's business record (tracked link + notification; the self-match addendum's pair check rides that same get and the board filter rides getMany)", (routerJs.match(/store\.get\(/g) || []).length === 608, String((routerJs.match(/store\.get\(/g) || []).length));

console.log("== the new market ==");
const { MARKETS, MARKET_COORDS, MARKET_NAME_ALIASES, MARKET_STATES, resolveTypedCity, normalizeMarketName, parseTypedCity, currencyForMarket, paidFloorForMarket, planBookFor, COP_PLANS } = require(path.join(ROOT, "netlify/functions/lib/markets.js"));
const { canonicalMarketName } = require(path.join(ROOT, "netlify/functions/lib/audience-markets.js"));
check("roster is 77 markets (75 when -376 shipped; Jacksonville added in Build -388; Singapore added in Build -400)", MARKETS.length === 77, String(MARKETS.length));
check("country set is 21 (20 when -376 shipped; Singapore joined as a new country in Build -400), Colombia already counted", new Set(MARKETS.map((m) => m.country)).size === 21 && MARKETS.some((m) => m.country === "Colombia"));

const MED_CITIES = ["Medellín", "Bello", "Envigado", "Itagüí", "Sabaneta", "La Estrella", "Caldas", "Copacabana", "Girardota", "Barbosa", "Medellin", "Itagui"];
const med = MARKETS.find((x) => x.id === "medellin");
check("Medellín record exact (name, label, country, COP fields)", !!med && med.name === "Medellín" && med.label === "Medellín, Colombia" && med.country === "Colombia" && med.currency === "COP" && med.currencySymbol === "$" && med.paidFloor === 174000, med ? JSON.stringify([med.name, med.label, med.country, med.currency, med.currencySymbol, med.paidFloor]) : "missing");
check("Medellín city list is exactly the shipped Valle de Aburrá list (12, accented + unaccented)", !!med && JSON.stringify(med.cities) === JSON.stringify(MED_CITIES), med ? String(med.cities.length) : "missing");
check("Medellín sits immediately after Bogotá in the roster (Build -346 placement pattern)", MARKETS.findIndex((x) => x.id === "medellin") === MARKETS.findIndex((x) => x.id === "bogota") + 1, String(MARKETS.findIndex((x) => x.id === "medellin")));
check("no MARKET_STATES entry for Medellín (international markets carry none)", !("medellin" in MARKET_STATES) && !("Medellín" in MARKET_STATES));
check("MARKET_COORDS carries Medellín at [6.24, -75.58]", JSON.stringify(MARKET_COORDS["Medellín"]) === JSON.stringify([6.24, -75.58]), JSON.stringify(MARKET_COORDS["Medellín"]));
check("every market in the roster has a finite in-range coords pair", MARKETS.every((m) => { const c = MARKET_COORDS[m.name]; return Array.isArray(c) && c.length === 2 && Number.isFinite(c[0]) && Number.isFinite(c[1]) && Math.abs(c[0]) <= 90 && Math.abs(c[1]) <= 180; }));

console.log("== the book (existing COP book, no new book) ==");
check("COP book exact (694000/1217000/2438000, credit 348000, first months 346000/869000/2090000)", JSON.stringify(COP_PLANS.map((p) => [p.priceMonthly, p.foundingCredit, p.firstMonthPriceMonthly])) === JSON.stringify([[694000, 348000, 346000], [1217000, 348000, 869000], [2438000, 348000, 2090000]]), JSON.stringify(COP_PLANS.map((p) => p.priceMonthly)));
check("planBookFor resolves Medellín's currency to the existing COP_PLANS book", planBookFor(currencyForMarket("Medellín").code) === COP_PLANS);
check("currencyForMarket resolves Medellín (COP, $, 174000 floor) by name, unaccented alias and id", currencyForMarket("Medellín").code === "COP" && currencyForMarket("Medellín").symbol === "$" && currencyForMarket("Medellín").paidFloor === 174000 && currencyForMarket("Medellin").code === "COP" && currencyForMarket("medellin").code === "COP" && paidFloorForMarket("Medellín") === 174000);
check("Bogotá is untouched on the same book (COP, 174000)", currencyForMarket("Bogotá").code === "COP" && currencyForMarket("Bogotá").paidFloor === 174000);

console.log("== alias: the unaccented fold ==");
check("MARKET_NAME_ALIASES carries the Build -376 fold", MARKET_NAME_ALIASES["Medellin"] === "Medellín", JSON.stringify(MARKET_NAME_ALIASES["Medellin"]));
check('normalizeMarketName folds "Medellin" -> "Medellín" and passes "Medellín" through', normalizeMarketName("Medellin") === "Medellín" && normalizeMarketName("Medellín") === "Medellín");
check("canonicalMarketName resolves Medellín by name, unaccented spelling, stable id and label", canonicalMarketName("Medellín") === "Medellín" && canonicalMarketName("Medellin") === "Medellín" && canonicalMarketName("medellin") === "Medellín" && canonicalMarketName("Medellín, Colombia") === "Medellín");

console.log("== claim path: the client fold ==");
// The client resolver (public/app.js resolveClaimMarket173)
// folds a market= string with claimMarketKey173 (lowercase,
// non-alphanumerics stripped — diacritics are NOT folded, so
// "Medellín" keys on its name and "Medellin" keys on the
// stable id) and matches name keys, id keys, then
// CLAIM_MARKET_ALIASES_173. Simulate that exact fold against
// the shipped markets and the alias entries read out of the
// shipped app.js source.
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
check('claim market="Medellín" lands on Medellín (name key)', claimResolve("Medellín") === "Medellín", String(claimResolve("Medellín")));
check('claim market="Medellin" lands on Medellín (stable-id key)', claimResolve("Medellin") === "Medellín", String(claimResolve("Medellin")));
check('claim market="Bogotá" still lands on Bogotá (no regression)', claimResolve("Bogotá") === "Bogotá" && claimResolve("Bogota") === "Bogotá");

console.log("== shared-name discipline ==");
{
  const others = new Set();
  for (const x of MARKETS) {
    if (x.id === "medellin") continue;
    others.add(x.name.toLowerCase());
    for (const c of x.cities || []) others.add(c.toLowerCase());
  }
  const shared = [];
  for (const c of [med.name, ...(med.cities || [])]) if (others.has(c.toLowerCase())) shared.push(c);
  check("no Medellín market name or city is shared with any other market", shared.length === 0, shared.join(", "));
  check("Medellín city list has no internal duplicates", new Set(med.cities.map((c) => c.toLowerCase())).size === med.cities.length);
}

console.log("== resolver: the new market's own shapes ==");
for (const [raw, want] of [["Medellín", "Medellín"], ["Medellin", "Medellín"], ["Envigado", "Medellín"], ["Itagüí", "Medellín"], ["Itagui", "Medellín"], ["Bello", "Medellín"], ["Sabaneta", "Medellín"], ["Barbosa", "Medellín"]]) {
  const r = resolveTypedCity(raw, {});
  check(`typed ${raw} files uniquely into ${want}`, r.status === "unique" && r.market === want, JSON.stringify(r));
}
{
  const co = resolveTypedCity("Medellín, Colombia", {});
  check("typed 'Medellín, Colombia' resolves unique with the Colombia country parsed", co.status === "unique" && co.market === "Medellín" && co.country === "Colombia", JSON.stringify(co));
  const veto = resolveTypedCity("Medellín", { country: "France" });
  check("Medellín with a contradicting France hint is vetoed, not mis-filed", veto.status === "none", JSON.stringify(veto));
  const pin = resolveTypedCity("London", {});
  check("bare London still ties Columbus/London (pinned)", pin.status === "ambiguous", JSON.stringify(pin));
}
check("parseTypedCity carries the Colombia country for the claim string", parseTypedCity("Medellín, Colombia").country === "Colombia");

console.log("== bootstrap over HTTP: Medellín present, NOT live ==");
const PORT = 8976;
const BASE = `http://127.0.0.1:${PORT}`;
const DB = path.join(os.tmpdir(), `signl-verify-b376-${Date.now()}.json`);
fs.writeFileSync(DB, "{}");
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL: "admin@b376.dev", ADMIN_PASSWORD: "qa-admin-pass-376" };
for (const k of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN", "NOTIFY_EMAIL_PROVIDER", "FIREBASE_SERVICE_ACCOUNT_JSON", "STRIPE_SECRET_KEY", "STRIPE_CONNECT_CLIENT_ID", "SIGNL_TEST_ALLOW_BUSINESS"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); up = r.status > 0; } catch (e) { await new Promise((r) => setTimeout(r, 250)); } }
  check("dev server boots", up);
  const bootRes = await fetch(BASE + "/api/bootstrap");
  check("bootstrap carries the -376 stamp", bootRes.headers.get("x-signl-build") === "2026.12.15-402", String(bootRes.headers.get("x-signl-build")));
  const boot = await bootRes.json();
  check("bootstrap serves the full 77-market roster", Array.isArray(boot.markets) && boot.markets.length === 77, String(boot.markets && boot.markets.length));
  const bootMed = Array.isArray(boot.markets) ? boot.markets.find((m) => m.id === "medellin") : null;
  check("bootstrap serves Medellín with its label and COP fields", !!bootMed && bootMed.name === "Medellín" && bootMed.label === "Medellín, Colombia" && bootMed.currency === "COP" && bootMed.paidFloor === 174000, bootMed ? JSON.stringify([bootMed.name, bootMed.label]) : "missing");
  check("bootstrap serves Medellín as NOT live", !!boot.launch && boot.launch.marketLive && boot.launch.marketLive["Medellín"] === false, JSON.stringify(boot.launch && boot.launch.marketLive && boot.launch.marketLive["Medellín"]));
  check("bootstrap serves NO market live on an empty flag record (founding-only ship)", !!boot.launch && !!boot.launch.marketLive && Object.values(boot.launch.marketLive).every((v) => v === false), JSON.stringify(boot.launch && boot.launch.marketLive && Object.entries(boot.launch.marketLive).filter(([, v]) => v).map(([k]) => k)));
} finally {
  server.kill();
  try { fs.unlinkSync(DB); } catch (e) { /* already gone */ }
}

console.log(`\nverify-build376: ${pass} passed, ${fail} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
if (fail) process.exit(1);
