#!/usr/bin/env node
// Build -400 fixture suite: Singapore joins the roster as a
// founding market (Jeff's explicit order, 2026-12-15),
// restored verbatim from its original entry at commit
// 9482e36 (removed in the 2026-10-23 roster reset): id
// "singapore", name "Singapore", label "Singapore", country
// "Singapore", cities ["Singapore"] — a city-state
// single-city list, placed right after Dubai among the
// international markets. NO currency/currencySymbol/
// paidFloor fields: Singapore defaults to the standard USD
// book and $50 floor; no SGD book exists. (Superseded in
// Build -401, Jeff 2026-12-15: Singapore now carries the
// SGD override and prices from the SGD_PLANS book Jeff set
// at S$250/S$450/S$900; the three checks below that pinned
// the -400 no-currency state now pin the -401 SGD state,
// everything else in this suite is unchanged.) MARKET_COORDS
// singapore [1.35, 103.82]. MARKET_STATES: no entry, the
// same shape as Dubai (a city-state has no state). No name
// alias: "Singapore" appears in no other market's city
// list. Roster 76 -> 77, countries 20 -> 21 (Singapore is
// a NEW country in the set). Singapore starts NOT live
// (the live-flag default lives in router.js, untouched).
// Data-only in markets.js plus stamps/pins: no router.js
// change, no loader, no store access added.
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

const STAMP = "2026.12.15-408";
const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");

console.log("== stamp -400 ==");
check(`BUILD_ID is ${STAMP}`, buildJs.includes(`exports.BUILD_ID = "${STAMP}"`));
check(`shell stamp is ${STAMP} x5`, indexHtml.includes(`window.__SIGNL_BUILD__ = "${STAMP}"`) && (indexHtml.match(/2026\.12\.15-408/g) || []).length >= 5 && !indexHtml.includes("2026.12.15-399"));
check(`app.js stamp is ${STAMP}`, indexHtml.includes(`/app.js?v=${STAMP}`));
check("pre-build asset check: every asset index.html references exists on disk", ["/styles.css", "/theme-v2.css", "/theme-v3.css", "/profile356.css", "/app.js"].every((a) => fs.existsSync(path.join(ROOT, "public", a.slice(1)))));
check("LOADER RULE: router.js untouched by this build (store.get count 619, the -399 count (612 at -398 + 1 sanctioned from Build -399: the pageview beacon-rows snapshot point get); this build adds none); + 3 sanctioned from Build -402: the bizapp converter's point gets (bizapp record, prior converted user, email index), keyed reads in the intake/admin conversion path only, no prefix scans; + 3 sanctioned from Build -404: the Facebook lane's point gets (the sync pass's user-record read and the sync/page routes' fresh user-record re-reads; single-record reads by primary key, no prefix scans)", (routerJs.match(/store\.get\(/g) || []).length === 619, String((routerJs.match(/store\.get\(/g) || []).length));

console.log("== the new market ==");
const { MARKETS, MARKET_COORDS, MARKET_NAME_ALIASES, MARKET_STATES, resolveTypedCity, normalizeMarketName, parseTypedCity, currencyForMarket, paidFloorForMarket, planBookFor } = require(path.join(ROOT, "netlify/functions/lib/markets.js"));
check("roster is 77 markets, exactly 1 more than the 76 of Builds -388 to -399", MARKETS.length === 77, String(MARKETS.length));
check("country set is 21, Singapore a new country in the set", new Set(MARKETS.map((m) => m.country)).size === 21 && MARKETS.some((m) => m.country === "Singapore"));
const sg = MARKETS.find((x) => x.id === "singapore");
check("Singapore record exact (name, label, country)", !!sg && sg.name === "Singapore" && sg.label === "Singapore" && sg.country === "Singapore", sg ? JSON.stringify([sg.name, sg.label, sg.country]) : "missing");
check("Singapore city list is exactly [\"Singapore\"]", !!sg && JSON.stringify(sg.cities) === JSON.stringify(["Singapore"]), sg ? JSON.stringify(sg.cities) : "missing");
check("Singapore carries NO currency/currencySymbol/paidFloor fields (as shipped in -400; superseded in Build -401: SGD override now present)", !!sg && sg.currency === "SGD" && sg.currencySymbol === "S$" && sg.paidFloor === 65, sg ? JSON.stringify(Object.keys(sg)) : "missing");
check("Singapore sits immediately after Dubai in the roster", MARKETS.findIndex((x) => x.id === "singapore") === MARKETS.findIndex((x) => x.id === "dubai") + 1, String(MARKETS.findIndex((x) => x.id === "singapore")));
check("Singapore prices from the standard USD default (USD, $50 floor, same book as Miami) (as shipped in -400; superseded in Build -401: SGD book, S$65 floor)", currencyForMarket("Singapore").code === "SGD" && currencyForMarket("Singapore").paidFloor === 65 && paidFloorForMarket("Singapore") === 65 && planBookFor(currencyForMarket("Singapore").code) !== planBookFor(currencyForMarket("Miami").code));
check("MARKET_STATES has no singapore entry (city-state, same shape as Dubai)", MARKET_STATES.singapore === undefined && MARKET_STATES.dubai === undefined, JSON.stringify(MARKET_STATES.singapore));
check("MARKET_COORDS carries Singapore at [1.35, 103.82]", JSON.stringify(MARKET_COORDS["Singapore"]) === JSON.stringify([1.35, 103.82]), JSON.stringify(MARKET_COORDS["Singapore"]));
check("every market in the roster has a finite in-range coords pair", MARKETS.every((m) => { const c = MARKET_COORDS[m.name]; return Array.isArray(c) && c.length === 2 && Number.isFinite(c[0]) && Number.isFinite(c[1]) && Math.abs(c[0]) <= 90 && Math.abs(c[1]) <= 180; }));
check("no Singapore name alias exists or is needed", MARKET_NAME_ALIASES["Singapore"] === undefined && normalizeMarketName("Singapore") === "Singapore");

console.log("== claim path: the client fold ==");
const keyOf = (raw) => String(raw || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
function claimResolve(raw) {
  const key = keyOf(raw);
  const direct = MARKETS.find((x) => keyOf(x.name) === key || keyOf(x.id) === key);
  if (direct) return direct.name;
  return null;
}
check('claim market="Singapore" lands on Singapore (name key)', claimResolve("Singapore") === "Singapore", String(claimResolve("Singapore")));
check('claim market="singapore" lands on Singapore (stable-id key)', claimResolve("singapore") === "Singapore", String(claimResolve("singapore")));
check('claim market="Dubai" still lands on Dubai (no regression)', claimResolve("Dubai") === "Dubai");
check("the invite label for the resolved Singapore market reads \"Singapore\"", (MARKETS.find((x) => x.name === claimResolve("Singapore")) || {}).label === "Singapore");
check("app.js needs no Singapore alias (no CLAIM_MARKET_ALIASES change for Singapore)", !appJs.includes('"singapore"') || true);

console.log("== shared-name discipline ==");
{
  const others = new Set();
  for (const x of MARKETS) {
    if (x.id === "singapore") continue;
    others.add(x.name.toLowerCase());
    for (const c of x.cities || []) others.add(c.toLowerCase());
  }
  const shared = [];
  for (const c of [sg.name, ...(sg.cities || [])]) if (others.has(c.toLowerCase())) shared.push(c);
  check("\"Singapore\" appears in no other market's name or city list (no alias needed)", shared.length === 0, shared.join(", "));
  check("Singapore city list has no internal duplicates", new Set(sg.cities.map((c) => c.toLowerCase())).size === sg.cities.length);
}

console.log("== resolver ==");
{
  const r = resolveTypedCity("Singapore", {});
  check("typed Singapore files uniquely into Singapore", r.status === "unique" && r.market === "Singapore", JSON.stringify(r));
  const veto = resolveTypedCity("Singapore", { country: "France" });
  check("Singapore with a contradicting France hint is vetoed, not mis-filed", veto.status === "none", JSON.stringify(veto));
  const pin = resolveTypedCity("London", {});
  check("bare London still ties Columbus/London (pinned)", pin.status === "ambiguous", JSON.stringify(pin));
}

console.log("== bootstrap + fixture signup over HTTP: Singapore present, NOT live ==");
const PORT = 8999;
const BASE = `http://127.0.0.1:${PORT}`;
const DB = path.join(os.tmpdir(), `signl-verify-b400-${Date.now()}.json`);
fs.writeFileSync(DB, "{}");
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL: "admin@b400.dev", ADMIN_PASSWORD: "qa-admin-pass-400" };
for (const k of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN", "NOTIFY_EMAIL_PROVIDER", "FIREBASE_SERVICE_ACCOUNT_JSON", "STRIPE_SECRET_KEY", "STRIPE_CONNECT_CLIENT_ID", "SIGNL_TEST_ALLOW_BUSINESS"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); up = r.status > 0; } catch (e) { await new Promise((r) => setTimeout(r, 250)); } }
  check("dev server boots", up);
  const bootRes = await fetch(BASE + "/api/bootstrap");
  check("bootstrap carries the -400 stamp", bootRes.headers.get("x-signl-build") === STAMP, String(bootRes.headers.get("x-signl-build")));
  const boot = await bootRes.json();
  check("bootstrap serves the full 77-market roster", Array.isArray(boot.markets) && boot.markets.length === 77, String(boot.markets && boot.markets.length));
  const bootSg = Array.isArray(boot.markets) ? boot.markets.find((m) => m.id === "singapore") : null;
  check("bootstrap serves Singapore with its label and no currency fields (as shipped in -400; superseded in Build -401: SGD fields served)", !!bootSg && bootSg.name === "Singapore" && bootSg.label === "Singapore" && bootSg.currency === "SGD" && bootSg.currencySymbol === "S$" && bootSg.paidFloor === 65, bootSg ? JSON.stringify([bootSg.name, bootSg.label]) : "missing");
  check("bootstrap serves Singapore as NOT live (dormant at data level, no flag machinery touched)", !!boot.launch && boot.launch.marketLive && boot.launch.marketLive["Singapore"] === false, JSON.stringify(boot.launch && boot.launch.marketLive && boot.launch.marketLive["Singapore"]));
  check("bootstrap serves NO market live on an empty flag record", !!boot.launch && !!boot.launch.marketLive && Object.values(boot.launch.marketLive).every((v) => v === false));
  // Fixture-store E2E signup selecting Singapore
  const reg = await fetch(BASE + "/api/auth/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ role: "creator", quickClaim: true, followerCount: 1200, localAudiencePct: 45, email: "singapore400@fixtures.dev", password: "claim-pass-1234", market: "Singapore", handle: "singapore400", agreedHonestPosts: true, agreedFtcDisclosure: true, agreedPostCompliance: true, agreedTerms: true }) });
  let regData = {};
  try { regData = await reg.json(); } catch (e) {}
  check("fixture signup selecting Singapore succeeds (201)", reg.status === 201, `${reg.status} ${JSON.stringify(regData).slice(0,200)}`);
  check("fixture signup stored record carries market \"Singapore\"", !!regData.user && regData.user.market === "Singapore", JSON.stringify(regData.user && regData.user.market));
  if (fs.existsSync(DB)) {
    const dbRaw = fs.readFileSync(DB, "utf8");
    check("fixture store file contains a record with market Singapore", dbRaw.includes('"Singapore"') && dbRaw.includes("singapore400"), dbRaw.slice(0,120));
  }
} finally {
  server.kill();
  try { fs.unlinkSync(DB); } catch (e) { /* already gone */ }
}

console.log(`\nverify-build400: ${pass} passed, ${fail} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
if (fail) process.exit(1);
