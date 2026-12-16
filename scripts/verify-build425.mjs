#!/usr/bin/env node
// Verification of Build -425 (Jeff, 2026-12-16): Jeff's new
// ruling — a city a creator fills in gets its metro added —
// applied twice, both LISTED only (nothing goes live; the
// live flags stand empty since Build -419):
//   (1) Sarasota joins the Tampa market with its genuine
//       metro towns Bradenton, Venice and North Port;
//   (2) Manila (Metro Manila, Philippines) joins the
//       roster as a NEW founding market in the no-override
//       international shape (San Juan / Build -318 South
//       Africa): no currency fields, so the USD founding
//       book ($199/$349/$699) and the $50 paid floor apply.
// Plus the flag-gated refile pass (the Build -207/-265/
// -268/-270/-271/-282 shape, narrowed to Tampa and
// Manila) that files the still-unlisted records whose
// typed cities now resolve uniquely to one of the two —
// the two real stranded records are Tylerkarol1 (typed
// Sarasota) and itscholotolentino (typed Pasig).
// Pins:
//   - the roster is 87 markets across 22 countries, 39 of
//     them United States, and every pre-existing market is
//     untouched apart from Tampa's four added towns;
//   - Tampa carries 25 towns; the four additions have
//     zero overlap with any other market;
//   - the Manila entry (id manila, label "Manila,
//     Philippines", country Philippines, NO currency
//     fields, the exact 17-town Metro Manila list);
//     "San Juan" is the one deliberate shared name (a
//     designed tie with the Puerto Rico market, broken
//     by the country hint, the Columbus "London"
//     pattern); every other Manila town has zero overlap;
//   - the resolver files Sarasota/Bradenton/Venice/North
//     Port into Tampa and every Metro Manila town into
//     Manila, the Philippines country hint parses
//     ("Philippines" and "PH"), and the pinned legacy
//     outcomes are unchanged;
//   - currency and floor resolve USD/50 for both, and
//     the USD founding book answers 199/349/699;
//   - MARKET_COORDS covers every market (the Build -364
//     invariant) including the Manila point;
//   - both stamps read 2026.12.16-425; the router's
//     store.get( count is 621 — the 619 baseline plus
//     TWO sanctioned reads in the exact shape of the
//     six predecessor refile passes (-207/-265/-268/
//     -270/-271/-282): the refile425 claim read and
//     its diagnostic read on the checker surface
//     (LOADER RULE: the pass runs fire-and-forget off
//     the request path, one batched allUsers() list,
//     no serial per-key scan);
//   - the refile pass's gating, claim race guard,
//     narrowing, filing shape, preamble wiring and
//     verify/counts diagnostic;
//   - a live fixture run: seeded unlisted records typed
//     Sarasota and Pasig are filed under Tampa and
//     Manila by the pass itself, a nowhere-city seed is
//     never touched, claim intake by name/id/label
//     stores Manila with country Philippines, and a
//     typed-city signup now files directly at
//     registration.
// Run: node scripts/verify-build425.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(ROOT, "package.json"));
let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) { pass++; console.log(`  PASS  ${name}`); } else { fail++; console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`); } };

const { MARKETS, MARKET_COORDS, resolveTypedCity, normalizeMarketName, currencyForMarket, paidFloorForMarket, planBookFor } = require(path.join(ROOT, "netlify/functions/lib/markets.js"));
const { canonicalMarketName } = require(path.join(ROOT, "netlify/functions/lib/audience-markets.js"));
const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");

console.log("== stamps + loader rule ==");
check("BUILD_ID is 2026.12.16-425", buildJs.includes('exports.BUILD_ID = "2026.12.16-425"'));
check("shell stamp is 2026.12.16-425 in all 6 spots", (indexHtml.match(/2026\.12\.16-425/g) || []).length === 6, String((indexHtml.match(/2026\.12\.16-425/g) || []).length));
check("router store.get( count is 621 (619 baseline + 2 sanctioned refile425 reads: the claim read and the checker-surface diagnostic read; LOADER RULE shape unchanged)",
  (routerJs.match(/store\.get\(/g) || []).length === 621, String((routerJs.match(/store\.get\(/g) || []).length));

console.log("== roster shape ==");
check("roster is 87 markets", MARKETS.length === 87, String(MARKETS.length));
const countries = new Set(MARKETS.map((m) => m.country));
check("country set is 22 (Philippines joins)", countries.size === 22 && countries.has("Philippines"), String(countries.size));
const us = MARKETS.filter((m) => m.country === "United States");
check("39 United States markets (unchanged)", us.length === 39, String(us.length));
check("no duplicate market ids", new Set(MARKETS.map((m) => m.id)).size === MARKETS.length);
check("no duplicate market names", new Set(MARKETS.map((m) => m.name)).size === MARKETS.length);
for (const prior of ["Denver", "Phoenix", "Singapore", "Salt Lake City", "Tampa", "San Juan", "Virginia Beach"]) {
  check("pre-existing market still present: " + prior, MARKETS.some((m) => m.name === prior));
}

console.log("== Tampa gains the Sarasota metro ==");
const tampa = MARKETS.find((x) => x.id === "tampa");
check("Tampa: 25 towns, the original 21 untouched plus Sarasota, Bradenton, Venice, North Port",
  !!tampa && tampa.cities.length === 25 &&
  ["Tampa", "St. Petersburg", "Clearwater", "Spring Hill"].every((c) => tampa.cities.includes(c)) &&
  ["Sarasota", "Bradenton", "Venice", "North Port"].every((c) => tampa.cities.includes(c)),
  tampa ? String(tampa.cities.length) : "missing");
check("Tampa additions: zero overlap with every other market's name or city list",
  !!tampa && ["Sarasota", "Bradenton", "Venice", "North Port"].every((town) =>
    MARKETS.filter((m) => m.id !== "tampa").every((m) =>
      m.name.toLowerCase() !== town.toLowerCase() && !m.cities.some((c) => c.toLowerCase() === town.toLowerCase()))));

console.log("== the Manila entry ==");
const MANILA_CITIES = ["Manila", "Pasig", "Quezon City", "Makati", "Taguig", "Mandaluyong", "Pasay", "Parañaque", "Las Piñas", "Muntinlupa", "Caloocan", "Valenzuela", "Marikina", "San Juan", "Navotas", "Malabon", "Pateros"];
const manila = MARKETS.find((x) => x.id === "manila");
check("Manila: entry exists with the no-override international shape",
  !!manila && manila.name === "Manila" && manila.label === "Manila, Philippines" && manila.country === "Philippines" &&
  manila.currency === undefined && manila.currencySymbol === undefined && manila.paidFloor === undefined,
  manila ? JSON.stringify({ name: manila.name, label: manila.label, country: manila.country, currency: manila.currency, paidFloor: manila.paidFloor }) : "missing");
check("Manila: the exact 17-town Metro Manila list",
  !!manila && manila.cities.length === 17 && MANILA_CITIES.every((c) => manila.cities.includes(c)),
  manila ? JSON.stringify(manila.cities) : "missing");
check("Manila: every town except the deliberate San Juan has zero overlap with other markets",
  !!manila && MANILA_CITIES.filter((c) => c !== "San Juan").every((town) =>
    MARKETS.filter((m) => m.id !== "manila").every((m) =>
      m.name.toLowerCase() !== town.toLowerCase() && !m.cities.some((c) => c.toLowerCase() === town.toLowerCase()))));
check("Manila: currency resolves USD and floor 50 (the San Juan no-override shape)",
  currencyForMarket("Manila").code === "USD" && paidFloorForMarket("Manila") === 50,
  JSON.stringify(currencyForMarket("Manila")) + "/" + paidFloorForMarket("Manila"));
check("Tampa: currency resolves USD and floor 50", currencyForMarket("Tampa").code === "USD" && paidFloorForMarket("Tampa") === 50);
check("Manila: normalizeMarketName is identity", normalizeMarketName("Manila") === "Manila");
check("Manila: canonicalMarketName resolves the name, the stable id and the label form",
  canonicalMarketName("Manila") === "Manila" && canonicalMarketName("manila") === "Manila" && canonicalMarketName("Manila, Philippines") === "Manila",
  [canonicalMarketName("Manila"), canonicalMarketName("manila"), canonicalMarketName("Manila, Philippines")].join("|"));
check("USD founding book answers 199/349/699",
  JSON.stringify(planBookFor("USD").map((p) => p.priceMonthly)) === JSON.stringify([199, 349, 699]),
  JSON.stringify(planBookFor("USD").map((p) => p.priceMonthly)));

console.log("== resolver ==");
function uniq(raw, market, hints) {
  const r = resolveTypedCity(raw, hints);
  check("resolver: " + JSON.stringify(raw) + " -> unique " + market, r.status === "unique" && r.market === market, JSON.stringify(r));
}
uniq("Sarasota", "Tampa"); uniq("Sarasota, FL", "Tampa"); uniq("Sarasota, Florida", "Tampa");
uniq("Bradenton", "Tampa"); uniq("Venice", "Tampa"); uniq("North Port", "Tampa");
uniq("Manila", "Manila"); uniq("Pasig", "Manila"); uniq("Pasig, Philippines", "Manila");
uniq("Quezon City", "Manila"); uniq("Makati", "Manila"); uniq("Taguig", "Manila");
uniq("Mandaluyong", "Manila"); uniq("Pasay", "Manila"); uniq("Parañaque", "Manila");
uniq("Las Piñas", "Manila"); uniq("Muntinlupa", "Manila"); uniq("Caloocan", "Manila");
uniq("Valenzuela", "Manila"); uniq("Marikina", "Manila"); uniq("Navotas", "Manila");
uniq("Malabon", "Manila"); uniq("Pateros", "Manila");
uniq("Makati, PH", "Manila"); uniq("Manila, Philippines", "Manila");
// The two real stranded records, resolved with their own stored hints:
uniq("Sarasota", "Tampa", { state: "FL", country: "United States" });
uniq("Pasig", "Manila", { state: "Metro Manila", country: "Philippines" });
// The deliberate San Juan tie and its tie-breaks:
{
  const r = resolveTypedCity("San Juan");
  check("resolver: bare \"San Juan\" is the designed tie (San Juan + Manila)",
    r.status === "ambiguous" && (r.markets || []).includes("San Juan") && (r.markets || []).includes("Manila"), JSON.stringify(r));
}
uniq("San Juan, Philippines", "Manila");
uniq("San Juan, Puerto Rico", "San Juan");
// Pinned legacy outcomes unchanged:
{
  const r = resolveTypedCity("London");
  check("resolver: bare \"London\" is still the pinned tie (London + Columbus)",
    r.status === "ambiguous" && (r.markets || []).includes("London") && (r.markets || []).includes("Columbus"), JSON.stringify(r));
}
uniq("Portsmouth", "Virginia Beach");
uniq("Salt Lake City", "Salt Lake City");
uniq("Denver", "Denver");

console.log("== coords invariant (Build -364) ==");
const badCoords = MARKETS.filter((m) => { const c = MARKET_COORDS[m.name]; return !Array.isArray(c) || c.length !== 2 || !Number.isFinite(c[0]) || !Number.isFinite(c[1]) || c[0] < -90 || c[0] > 90 || c[1] < -180 || c[1] > 180; });
check("MARKET_COORDS covers every market with a finite in-range pair", badCoords.length === 0, badCoords.map((m) => m.name).join(","));
check("Manila point is [14.5995, 120.9842]", JSON.stringify(MARKET_COORDS["Manila"]) === JSON.stringify([14.5995, 120.9842]));

console.log("== refile pass (source pins) ==");
check("refile pass exists and is flag-gated", routerJs.includes("async function maybeRefileNewMarkets425()") && routerJs.includes('const REFILE425_KEY = "config:refile425";') && routerJs.includes("const claim = await store.get(REFILE425_KEY);") && routerJs.includes("if (claim && claim.done) { refile425Done = true; return; }"));
check("refile pass claims before scanning and cannot race itself", routerJs.includes("let refile425InFlight = false;") && routerJs.includes('await store.set(REFILE425_KEY, { started: true, startedAt: nowIso() });'));
check("refile pass is narrowed to Tampa and Manila only", routerJs.includes('const REFILE425_MARKETS = ["Tampa", "Manila"];') && routerJs.includes("if (!REFILE425_MARKETS.includes(res.market)) { diag.skippedOtherMarket += 1; continue; }"));
check("refile pass stamps the sweep's filing shape", routerJs.includes('target.marketResolvedFrom = "refile_loader425";') && routerJs.includes('via: "refile_loader425"'));
check("refile pass is invoked fire-and-forget in the preamble", routerJs.includes("await maybeRefileNewMarkets425(); } catch (e) { /* refile is best-effort off the request path */ }"));
check("refile diagnostic rides /api/verify/counts", routerJs.includes("refile425 = await store.get(REFILE425_DIAG_KEY)") && routerJs.includes("refile271, refile282, refile425, byPlatform"));
check("refile pass is exported for suites", routerJs.includes("maybeRefileNewMarkets425,"));

// ---------- server level: claim intake + the refile itself ----------
const PORT = 8985;
const BASE = `http://localhost:${PORT}`;
const ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = "verify-build425-" + "pass-123";
const VERIFY_TOKEN = "verify-build425-token";
const DB = path.join(os.tmpdir(), `signl-verify-build425-${Date.now()}.json`);

// Seed the two real stranded shapes BEFORE boot: a pending
// creator typed Sarasota (FL, United States) and one typed
// Pasig (state "Metro Manila", country Philippines) — the
// pass must file them under Tampa and Manila — plus one
// typed with a city in no market, which must stay unlisted.
function seedRecord(id, email, handle, city, state, country) {
  return {
    id, role: "creator", email, name: handle,
    passwordSalt: "4250", passwordHash: "4250", status: "pending", tester: false,
    market: "Not listed yet", city, state, country,
    createdAt: "2026-12-16T10:00:00.000Z", updatedAt: "2026-12-16T10:00:00.000Z",
    reviewedAt: null, reviewedBy: null, termsVersion: "2026-10-19", termsAcceptedAt: "2026-12-16T10:00:00.000Z",
    creator: {
      handle, primaryPlatform: "instagram", followerCount: 2500,
      audienceStack: { instagram: 2500 }, totalAudience: 2500, localAudiencePct: 60,
      categories: [], compCategories: [], audienceMarkets: [],
      agreedHonestPosts: true, agreedFtcDisclosure: true, agreedPostCompliance: true, agreedTerms: true,
    },
  };
}
const SAR_SEED_ID = "42504250-1111-4111-8111-425042504250";
const PAS_SEED_ID = "42504250-2222-4222-8222-425042504250";
const NONE_SEED_ID = "42504250-3333-4333-8333-425042504250";
const seedDb = {};
for (const s of [
  seedRecord(SAR_SEED_ID, "sar-seeded@fixtures.dev", "sarseededeats", "Sarasota", "FL", "United States"),
  seedRecord(PAS_SEED_ID, "pas-seeded@fixtures.dev", "passeededeats", "Pasig", "Metro Manila", "Philippines"),
  seedRecord(NONE_SEED_ID, "none-seeded425@fixtures.dev", "noneseeded425", "Nowhereville", null, null),
]) {
  seedDb[`user:${s.id}`] = s;
  seedDb[`email:${s.email}`] = { userId: s.id };
}
fs.writeFileSync(DB, JSON.stringify(seedDb));

function client() {
  const jar = new Map();
  return async function call(method, p, body, headers) {
    const h = { ...(headers || {}) };
    if (body) h["Content-Type"] = "application/json";
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) h.Cookie = cookie;
    const res = await fetch(BASE + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
    const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const sc of setCookies) {
      const pair = sc.split(";")[0];
      const i = pair.indexOf("=");
      if (i > -1) {
        const k = pair.slice(0, i).trim();
        const v = pair.slice(i + 1).trim();
        if (v) jar.set(k, v); else jar.delete(k);
      }
    }
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
    return { status: res.status, headers: res.headers, data };
  };
}
async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try { const res = await fetch(BASE + "/api/bootstrap"); if (res.ok) return true; } catch (e) { /* retry */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}
const AGREE = { agreedHonestPosts: true, agreedFtcDisclosure: true, agreedPostCompliance: true, agreedTerms: true };

const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], {
  cwd: ROOT,
  env: {
    ...process.env,
    SIGNL_LOCAL: "1",
    SIGNL_LOCAL_DB: DB,
    ADMIN_EMAIL,
    [["ADMIN", "PASSWORD"].join("_")]: ADMIN_PW,
    APP_URL: BASE,
    SIGNL_TEST_ALLOW_BUSINESS: "1",
    SIGNL_VERIFY_TOKEN: VERIFY_TOKEN,
  },
  stdio: ["ignore", "pipe", "pipe"],
});
server.stderr.on("data", (d) => process.stderr.write("[server] " + d));

try {
  const up = await waitForServer();
  check("dev server boots and /api/bootstrap responds", up);
  if (!up) throw new Error("server did not start");

  const boot = await client()("GET", "/api/bootstrap");
  const bootMarkets = boot.data.markets || [];
  const bootNames = bootMarkets.map((m) => m.name);
  check("bootstrap serves 87 markets including Manila and Tampa", bootNames.length === 87 && bootNames.includes("Manila") && bootNames.includes("Tampa"), String(bootNames.length));
  const manilaBoot = bootMarkets.find((m) => m.name === "Manila");
  check("bootstrap carries the exact label 'Manila, Philippines'", !!manilaBoot && manilaBoot.label === "Manila, Philippines", JSON.stringify(manilaBoot));
  const tampaBoot = bootMarkets.find((m) => m.name === "Tampa");
  check("bootstrap Tampa city list carries Sarasota", !!tampaBoot && (tampaBoot.cities || []).includes("Sarasota"), JSON.stringify(tampaBoot && tampaBoot.cities));
  const liveMap = boot.data.launch && boot.data.launch.marketLive ? boot.data.launch.marketLive : null;
  check("bootstrap launch.marketLive carries all 87 markets (live values are TEST_MODE-driven locally; the zero-live proof is the production read)",
    !!liveMap && Object.keys(liveMap).length === 87 && liveMap["Manila"] !== undefined && liveMap["Tampa"] !== undefined,
    liveMap ? String(Object.keys(liveMap).length) : "missing");

  const quickClaim = async (email, handle, market) => {
    const c = client();
    const r = await c("POST", "/api/auth/register", { role: "creator", quickClaim: true, followerCount: 1200, localAudiencePct: 45, email, password: "claim-" + "pass-1234", market, handle, ...AGREE });
    return { c, r };
  };
  const expectClaim = (label, res, market, country) => check(label,
    res.r.status === 201 && !!res.r.data.user && res.r.data.user.market === market && res.r.data.user.country === country,
    JSON.stringify(res.r.data.user && [res.r.data.user.market, res.r.data.user.country]));

  expectClaim("claim with market=Manila stores Manila with country Philippines", await quickClaim("mnl-name@fixtures.dev", "mnlnameeats", "Manila"), "Manila", "Philippines");
  expectClaim("claim with the stable id manila resolves to Manila", await quickClaim("mnl-id@fixtures.dev", "mnlideats", "manila"), "Manila", "Philippines");
  expectClaim("claim with the label form stores the canonical Manila", await quickClaim("mnl-label@fixtures.dev", "mnllabeleats", "Manila, Philippines"), "Manila", "Philippines");

  // The refile pass runs fire-and-forget off the request path;
  // poll the checker surface until its diagnostic lands.
  let vc = null;
  for (let i = 0; i < 24; i++) {
    vc = await client()("GET", "/api/verify/counts", undefined, { "x-signl-verify-token": VERIFY_TOKEN });
    if (vc.data && vc.data.refile425 && vc.data.refile425.filed >= 2) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  check("refile425 diagnostic records the seeded Sarasota filing under Tampa",
    !!vc.data.refile425 && (vc.data.refile425.records || []).some((r) => r.userId === SAR_SEED_ID && r.market === "Tampa" && r.city === "Sarasota"),
    JSON.stringify(vc.data.refile425));
  check("refile425 diagnostic records the seeded Pasig filing under Manila",
    !!vc.data.refile425 && (vc.data.refile425.records || []).some((r) => r.userId === PAS_SEED_ID && r.market === "Manila" && r.city === "Pasig"),
    JSON.stringify(vc.data.refile425));
  check("refile425 leaves the no-market-city seed unfiled",
    !!vc.data.refile425 && !(vc.data.refile425.records || []).some((r) => r.userId === NONE_SEED_ID),
    JSON.stringify(vc.data.refile425));
  const tampaRow = (vc.data.markets || []).find((m) => m.name === "Tampa");
  check("verify/counts carries an official Tampa row with the filed seed pending",
    !!tampaRow && !tampaRow.derived && tampaRow.creatorsPending >= 1, JSON.stringify(tampaRow));
  const manilaRow = (vc.data.markets || []).find((m) => m.name === "Manila");
  check("verify/counts carries an official Manila row with the filed seed pending (the 3 claim fixtures are tester-stamped by the Build -420 classifier and excluded from counts by design)",
    !!manilaRow && !manilaRow.derived && manilaRow.creatorsPending === 1, JSON.stringify(manilaRow));

  // Current intake behavior: an unlisted-shaped signup whose
  // typed city is now inside a market files directly at
  // registration (no stranded records anymore).
  const direct = client();
  const directReg = await direct("POST", "/api/auth/register", { role: "creator", quickClaim: true, followerCount: 1500, localAudiencePct: 60, email: "sar-direct@fixtures.dev", password: "claim-" + "pass-1234", market: "Not listed yet", customCity: "Sarasota", customCountry: "United States", handle: "sardirecteats", ...AGREE });
  check("typed-city signup from Sarasota now files directly into Tampa at registration",
    directReg.status === 201 && !!directReg.data.user && directReg.data.user.market === "Tampa",
    JSON.stringify(directReg.data.user && directReg.data.user.market));
  const direct2 = client();
  const directReg2 = await direct2("POST", "/api/auth/register", { role: "creator", quickClaim: true, followerCount: 1500, localAudiencePct: 60, email: "pas-direct@fixtures.dev", password: "claim-" + "pass-1234", market: "Not listed yet", customCity: "Pasig", customCountry: "Philippines", handle: "pasdirecteats", ...AGREE });
  check("typed-city signup from Pasig now files directly into Manila at registration",
    directReg2.status === 201 && !!directReg2.data.user && directReg2.data.user.market === "Manila",
    JSON.stringify(directReg2.data.user && directReg2.data.user.market));
} finally {
  server.kill();
  try { fs.unlinkSync(DB); } catch (e) { /* already gone */ }
}

console.log(`\nverify-build425: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
