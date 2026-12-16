#!/usr/bin/env node
// Verification of Build -430 (Jeff, 2026-12-16): the
// correction of Build -425. Jeff's ruling: Sarasota is
// its OWN metro (the Sarasota-Bradenton MSA), separate
// from Tampa Bay — he never ordered it folded into
// Tampa. Build -430:
//   (1) restores Tampa's city list to its exact pre--425
//       21 towns (Sarasota, Bradenton, Venice and North
//       Port removed);
//   (2) stands Sarasota up as its own founding market
//       (LISTED only, nothing goes live; the live flags
//       stand empty since Build -419) in the standard US
//       shape: no currency fields, so the USD founding
//       book ($199/$349/$699) and the $50 paid floor
//       apply. Manila (Build -425) is untouched.
//   (3) adds the flag-gated refile430 pass (the -425
//       shape, narrowed to the one corrected market):
//       it scans records whose market is "Tampa" OR the
//       unlisted sentinel and files ONLY those whose
//       typed city resolves UNIQUELY to "Sarasota" —
//       the record stranded by the -425 fold is
//       Tylerkarol1, typed Sarasota, filed under Tampa
//       by refile_loader425, who belongs to Sarasota.
//       The diagnostic records each filing's from-market.
// Pins:
//   - the roster is 88 markets across 22 countries, 40
//     of them United States;
//   - Tampa's cities deep-equal the pre--425 21, in
//     order, and none of the four -425 towns remain;
//   - the Sarasota entry (id sarasota, label "Sarasota,
//     Florida", country United States, NO currency
//     fields, the exact 16-town list in order) sits
//     immediately after Tampa; every Sarasota town
//     except the deliberate "Englewood" has zero overlap
//     with any other market, and "Englewood" appears
//     only in Denver and Sarasota (bare = designed tie,
//     FL hint -> Sarasota, CO hint -> Denver);
//   - the resolver files every Sarasota town uniquely
//     into Sarasota, Tampa's towns still file into
//     Tampa, Pasig still files into Manila, and the
//     pinned legacy outcomes are unchanged;
//   - currency and floor resolve USD/50 for Sarasota,
//     and the USD founding book answers 199/349/699;
//   - MARKET_COORDS covers every market (the Build -364
//     invariant) including the Sarasota point;
//   - both stamps read 2026.12.16-430; the router's
//     store.get( count is 625 — the 623 baseline plus
//     TWO sanctioned reads in the exact shape of the
//     predecessor refile passes: the refile430 claim
//     read and its diagnostic read on the checker
//     surface (LOADER RULE: the pass runs fire-and-
//     forget off the request path, one batched
//     allUsers() list, no serial per-key scan);
//   - the refile pass's gating, claim race guard,
//     Tampa-or-unlisted scan scope, Sarasota-only
//     narrowing, filing shape, from-market diagnostic,
//     preamble wiring and verify/counts diagnostic;
//   - a live fixture run: a seeded Tampa record typed
//     Sarasota stamped by refile_loader425 (the exact
//     Tylerkarol1 shape) MOVES to Sarasota, a seeded
//     unlisted record typed Bradenton files to
//     Sarasota, a genuine Tampa record, a Manila record
//     typed Pasig and a nowhere-city record are never
//     touched, and a typed-city signup now files
//     directly into Sarasota at registration.
// Run: node scripts/verify-build430.mjs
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

const { MARKETS, MARKET_COORDS, MARKET_STATES, resolveTypedCity, normalizeMarketName, currencyForMarket, paidFloorForMarket, planBookFor } = require(path.join(ROOT, "netlify/functions/lib/markets.js"));
const { canonicalMarketName } = require(path.join(ROOT, "netlify/functions/lib/audience-markets.js"));
const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");

console.log("== stamps + loader rule ==");
check("BUILD_ID is 2026.12.16-430", buildJs.includes('exports.BUILD_ID = "2026.12.16-430"'));
check("shell stamp is 2026.12.16-430 in all 6 spots", (indexHtml.match(/2026\.12\.16-430/g) || []).length === 6, String((indexHtml.match(/2026\.12\.16-430/g) || []).length));
check("router store.get( count is 625 (623 baseline + 2 sanctioned refile430 reads: the claim read and the checker-surface diagnostic read; LOADER RULE shape unchanged)",
  (routerJs.match(/store\.get\(/g) || []).length === 625, String((routerJs.match(/store\.get\(/g) || []).length));

console.log("== roster shape ==");
check("roster is 88 markets", MARKETS.length === 88, String(MARKETS.length));
const countries = new Set(MARKETS.map((m) => m.country));
check("country set is 22 (unchanged)", countries.size === 22 && countries.has("Philippines"), String(countries.size));
const us = MARKETS.filter((m) => m.country === "United States");
check("40 United States markets (Sarasota joins)", us.length === 40, String(us.length));
check("no duplicate market ids", new Set(MARKETS.map((m) => m.id)).size === MARKETS.length);
check("no duplicate market names", new Set(MARKETS.map((m) => m.name)).size === MARKETS.length);
for (const prior of ["Denver", "Phoenix", "Singapore", "Salt Lake City", "Tampa", "Manila", "San Juan", "Virginia Beach"]) {
  check("pre-existing market still present: " + prior, MARKETS.some((m) => m.name === prior));
}

console.log("== Tampa restored to its pre--425 form ==");
const TAMPA_21 = ["Tampa", "St. Petersburg", "Clearwater", "Brandon", "Largo", "Lakeland", "Palm Harbor", "Pinellas Park", "Plant City", "Dunedin", "Safety Harbor", "Seminole", "Tarpon Springs", "Wesley Chapel", "Riverview", "Valrico", "Temple Terrace", "Oldsmar", "New Port Richey", "Zephyrhills", "Spring Hill"];
const tampa = MARKETS.find((x) => x.id === "tampa");
check("Tampa: cities deep-equal the pre--425 21, in order",
  !!tampa && JSON.stringify(tampa.cities) === JSON.stringify(TAMPA_21),
  tampa ? JSON.stringify(tampa.cities) : "missing");
check("Tampa: none of the four -425 towns remain",
  !!tampa && ["Sarasota", "Bradenton", "Venice", "North Port"].every((c) => !tampa.cities.includes(c)));

console.log("== the Sarasota entry ==");
const SARASOTA_16 = ["Sarasota", "Bradenton", "Venice", "North Port", "Lakewood Ranch", "Siesta Key", "Longboat Key", "Palmetto", "Englewood", "Osprey", "Nokomis", "Ellenton", "Parrish", "Anna Maria", "Holmes Beach", "Bradenton Beach"];
const sarasota = MARKETS.find((x) => x.id === "sarasota");
check("Sarasota: entry exists with the standard US shape (no currency fields)",
  !!sarasota && sarasota.name === "Sarasota" && sarasota.label === "Sarasota, Florida" && sarasota.country === "United States" &&
  sarasota.currency === undefined && sarasota.currencySymbol === undefined && sarasota.paidFloor === undefined,
  sarasota ? JSON.stringify({ name: sarasota.name, label: sarasota.label, country: sarasota.country, currency: sarasota.currency, paidFloor: sarasota.paidFloor }) : "missing");
check("Sarasota: the exact 16-town list, in order",
  !!sarasota && JSON.stringify(sarasota.cities) === JSON.stringify(SARASOTA_16),
  sarasota ? JSON.stringify(sarasota.cities) : "missing");
check("Sarasota: sits immediately after Tampa in the roster",
  MARKETS.findIndex((m) => m.id === "sarasota") === MARKETS.findIndex((m) => m.id === "tampa") + 1,
  "tampa@" + MARKETS.findIndex((m) => m.id === "tampa") + " sarasota@" + MARKETS.findIndex((m) => m.id === "sarasota"));
check("Sarasota: every town except the deliberate Englewood has zero overlap with other markets",
  !!sarasota && SARASOTA_16.filter((c) => c !== "Englewood").every((town) =>
    MARKETS.filter((m) => m.id !== "sarasota").every((m) =>
      m.name.toLowerCase() !== town.toLowerCase() && !m.cities.some((c) => c.toLowerCase() === town.toLowerCase()))));
check("Englewood: appears only in Denver and Sarasota",
  MARKETS.filter((m) => m.cities.some((c) => c.toLowerCase() === "englewood")).map((m) => m.id).sort().join(",") === "denver,sarasota",
  MARKETS.filter((m) => m.cities.some((c) => c.toLowerCase() === "englewood")).map((m) => m.id).join(","));
check("Sarasota: MARKET_STATES carries [\"FL\"]", JSON.stringify(MARKET_STATES["sarasota"]) === JSON.stringify(["FL"]), JSON.stringify(MARKET_STATES["sarasota"]));
check("Sarasota: currency resolves USD and floor 50 (the standard US shape)",
  currencyForMarket("Sarasota").code === "USD" && paidFloorForMarket("Sarasota") === 50,
  JSON.stringify(currencyForMarket("Sarasota")) + "/" + paidFloorForMarket("Sarasota"));
check("Sarasota: normalizeMarketName is identity", normalizeMarketName("Sarasota") === "Sarasota");
check("Sarasota: canonicalMarketName resolves the name, the stable id and the label form",
  canonicalMarketName("Sarasota") === "Sarasota" && canonicalMarketName("sarasota") === "Sarasota" && canonicalMarketName("Sarasota, Florida") === "Sarasota",
  [canonicalMarketName("Sarasota"), canonicalMarketName("sarasota"), canonicalMarketName("Sarasota, Florida")].join("|"));
check("USD founding book answers 199/349/699",
  JSON.stringify(planBookFor("USD").map((p) => p.priceMonthly)) === JSON.stringify([199, 349, 699]),
  JSON.stringify(planBookFor("USD").map((p) => p.priceMonthly)));

console.log("== resolver ==");
function uniq(raw, market, hints) {
  const r = resolveTypedCity(raw, hints);
  check("resolver: " + JSON.stringify(raw) + " -> unique " + market, r.status === "unique" && r.market === market, JSON.stringify(r));
}
uniq("Sarasota", "Sarasota"); uniq("Sarasota, FL", "Sarasota"); uniq("Sarasota, Florida", "Sarasota");
uniq("Bradenton", "Sarasota"); uniq("Venice", "Sarasota"); uniq("North Port", "Sarasota");
uniq("Lakewood Ranch", "Sarasota"); uniq("Siesta Key", "Sarasota"); uniq("Longboat Key", "Sarasota");
uniq("Palmetto", "Sarasota"); uniq("Osprey", "Sarasota"); uniq("Nokomis", "Sarasota");
uniq("Ellenton", "Sarasota"); uniq("Parrish", "Sarasota"); uniq("Anna Maria", "Sarasota");
uniq("Holmes Beach", "Sarasota"); uniq("Bradenton Beach", "Sarasota");
// The one real stranded record, resolved with its own stored hints:
uniq("Sarasota", "Sarasota", { state: "FL", country: "United States" });
// The deliberate Englewood tie and its tie-breaks:
{
  const r = resolveTypedCity("Englewood");
  check("resolver: bare \"Englewood\" is the designed tie (Denver + Sarasota)",
    r.status === "ambiguous" && (r.markets || []).includes("Denver") && (r.markets || []).includes("Sarasota"), JSON.stringify(r));
}
uniq("Englewood, FL", "Sarasota");
uniq("Englewood, CO", "Denver");
// Tampa's own towns still file into Tampa; Manila is untouched:
uniq("Tampa", "Tampa"); uniq("St. Petersburg", "Tampa"); uniq("Clearwater", "Tampa");
{
  // "Spring Hill" is a pre-existing designed tie (Spring
  // Hill, TN sits in Nashville's list; Spring Hill, FL in
  // Tampa's) — unchanged by this build; the FL hint files
  // it into Tampa.
  const r = resolveTypedCity("Spring Hill");
  check("resolver: bare \"Spring Hill\" is still the pre-existing tie (Nashville + Tampa)",
    r.status === "ambiguous" && (r.markets || []).includes("Nashville") && (r.markets || []).includes("Tampa"), JSON.stringify(r));
}
uniq("Spring Hill, FL", "Tampa");
uniq("Pasig", "Manila"); uniq("Pasig, Philippines", "Manila"); uniq("Manila", "Manila");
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
check("Sarasota point is [27.3364, -82.5307]", JSON.stringify(MARKET_COORDS["Sarasota"]) === JSON.stringify([27.3364, -82.5307]));

console.log("== refile pass (source pins) ==");
check("refile430 pass exists and is flag-gated", routerJs.includes("async function maybeRefileNewMarkets430()") && routerJs.includes('const REFILE430_KEY = "config:refile430";') && routerJs.includes('const REFILE430_DIAG_KEY = "config:diag430";') && routerJs.includes("const claim = await store.get(REFILE430_KEY);") && routerJs.includes("if (claim && claim.done) { refile430Done = true; return; }"));
check("refile430 pass claims before scanning and cannot race itself", routerJs.includes("let refile430InFlight = false;") && routerJs.includes('await store.set(REFILE430_KEY, { started: true, startedAt: nowIso() });'));
check("refile430 pass scans only Tampa-market and unlisted records", routerJs.includes('if (target.market !== "Tampa" && target.market !== UNLISTED) continue;'));
check("refile430 pass files only unique Sarasota resolutions", routerJs.includes('if (res.market !== "Sarasota") { diag.skippedOtherMarket += 1; continue; }'));
check("refile430 pass stamps the sweep's filing shape", routerJs.includes('target.marketResolvedFrom = "refile_loader430";') && routerJs.includes('via: "refile_loader430"'));
check("refile430 diagnostic records each filing's from-market", routerJs.includes("filedFromTampa") && routerJs.includes("filedFromUnlisted") && routerJs.includes("from: fromMarket"));
check("refile430 pass is invoked fire-and-forget in the preamble", routerJs.includes("await maybeRefileNewMarkets430(); } catch (e) { /* refile is best-effort off the request path */ }"));
check("refile430 diagnostic rides /api/verify/counts", routerJs.includes("refile430 = await store.get(REFILE430_DIAG_KEY)") && routerJs.includes("refile425, refile430, byPlatform"));
check("refile430 pass is exported for suites", routerJs.includes("maybeRefileNewMarkets430,"));

// ---------- server level: the refile itself ----------
const PORT = 8988;
const BASE = `http://localhost:${PORT}`;
const ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = "verify-build430-" + "pass-123";
const VERIFY_TOKEN = "verify-build430-token";
const DB = path.join(os.tmpdir(), `signl-verify-build430-${Date.now()}.json`);

// Seed the five shapes BEFORE boot:
//  (a) the exact Tylerkarol1 shape — market "Tampa" (filed
//      there by refile_loader425), typed "Sarasota", FL;
//  (b) an unlisted record typed "Bradenton";
//  (c) a genuine Tampa record typed "Tampa";
//  (d) a Manila record typed "Pasig";
//  (e) an unlisted record typed with a nowhere city.
function seedRecord(id, email, handle, market, city, state, country, resolvedFrom) {
  const rec = {
    id, role: "creator", email, name: handle,
    passwordSalt: "4300", passwordHash: "4300", status: "pending", tester: false,
    market, city, state, country,
    createdAt: "2026-12-16T10:00:00.000Z", updatedAt: "2026-12-16T10:00:00.000Z",
    reviewedAt: null, reviewedBy: null, termsVersion: "2026-10-19", termsAcceptedAt: "2026-12-16T10:00:00.000Z",
    creator: {
      handle, primaryPlatform: "instagram", followerCount: 2500,
      audienceStack: { instagram: 2500 }, totalAudience: 2500, localAudiencePct: 60,
      categories: [], compCategories: [], audienceMarkets: [],
      agreedHonestPosts: true, agreedFtcDisclosure: true, agreedPostCompliance: true, agreedTerms: true,
    },
  };
  if (resolvedFrom) { rec.marketResolvedFrom = resolvedFrom; rec.marketResolvedCity = city; rec.marketFiledAt = "2026-12-16T10:05:00.000Z"; }
  return rec;
}
const TPA_SEED_ID = "43004300-1111-4111-8111-430043004300";
const UNL_SEED_ID = "43004300-2222-4222-8222-430043004300";
const GEN_SEED_ID = "43004300-3333-4333-8333-430043004300";
const MNL_SEED_ID = "43004300-4444-4444-8444-430043004300";
const NONE_SEED_ID = "43004300-5555-4555-8555-430043004300";
const seedDb = {};
for (const s of [
  seedRecord(TPA_SEED_ID, "tpa-seeded@fixtures.dev", "tpaseeded430", "Tampa", "Sarasota", "FL", "United States", "refile_loader425"),
  seedRecord(UNL_SEED_ID, "unl-seeded@fixtures.dev", "unlseeded430", "Not listed yet", "Bradenton", "FL", "United States"),
  seedRecord(GEN_SEED_ID, "gen-seeded@fixtures.dev", "genseeded430", "Tampa", "Tampa", "FL", "United States"),
  seedRecord(MNL_SEED_ID, "mnl-seeded@fixtures.dev", "mnlseeded430", "Manila", "Pasig", "Metro Manila", "Philippines"),
  seedRecord(NONE_SEED_ID, "none-seeded430@fixtures.dev", "noneseeded430", "Not listed yet", "Nowhereville", null, null),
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
  check("bootstrap serves 88 markets including Sarasota, Tampa and Manila", bootNames.length === 88 && bootNames.includes("Sarasota") && bootNames.includes("Tampa") && bootNames.includes("Manila"), String(bootNames.length));
  const sarBoot = bootMarkets.find((m) => m.name === "Sarasota");
  check("bootstrap carries the exact label 'Sarasota, Florida' and the 16-town list", !!sarBoot && sarBoot.label === "Sarasota, Florida" && (sarBoot.cities || []).length === 16, JSON.stringify(sarBoot));
  const tampaBoot = bootMarkets.find((m) => m.name === "Tampa");
  check("bootstrap Tampa city list is back to 21 towns with no Sarasota", !!tampaBoot && (tampaBoot.cities || []).length === 21 && !(tampaBoot.cities || []).includes("Sarasota"), JSON.stringify(tampaBoot && tampaBoot.cities));
  const liveMap = boot.data.launch && boot.data.launch.marketLive ? boot.data.launch.marketLive : null;
  check("bootstrap launch.marketLive carries all 88 markets (live values are TEST_MODE-driven locally; the zero-live proof is the production read)",
    !!liveMap && Object.keys(liveMap).length === 88 && liveMap["Sarasota"] !== undefined && liveMap["Tampa"] !== undefined && liveMap["Manila"] !== undefined,
    liveMap ? String(Object.keys(liveMap).length) : "missing");

  // The refile pass runs fire-and-forget off the request path;
  // poll the checker surface until its diagnostic lands.
  let vc = null;
  for (let i = 0; i < 24; i++) {
    vc = await client()("GET", "/api/verify/counts", undefined, { "x-signl-verify-token": VERIFY_TOKEN });
    if (vc.data && vc.data.refile430 && vc.data.refile430.filed >= 2) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  const diag430 = vc.data.refile430;
  check("refile430 diagnostic records the Tampa-filed Sarasota seed MOVED to Sarasota (from Tampa)",
    !!diag430 && (diag430.records || []).some((r) => r.userId === TPA_SEED_ID && r.market === "Sarasota" && r.city === "Sarasota" && r.from === "Tampa"),
    JSON.stringify(diag430));
  check("refile430 diagnostic records the unlisted Bradenton seed filed to Sarasota (from Not listed yet)",
    !!diag430 && (diag430.records || []).some((r) => r.userId === UNL_SEED_ID && r.market === "Sarasota" && r.city === "Bradenton" && r.from === "Not listed yet"),
    JSON.stringify(diag430));
  check("refile430 diagnostic splits the filings by from-market (1 from Tampa, 1 from unlisted)",
    !!diag430 && diag430.filed === 2 && diag430.filedFromTampa === 1 && diag430.filedFromUnlisted === 1,
    JSON.stringify(diag430 && { filed: diag430.filed, filedFromTampa: diag430.filedFromTampa, filedFromUnlisted: diag430.filedFromUnlisted }));
  check("refile430 leaves the genuine Tampa seed, the Manila seed and the nowhere-city seed unfiled",
    !!diag430 && !(diag430.records || []).some((r) => [GEN_SEED_ID, MNL_SEED_ID, NONE_SEED_ID].includes(r.userId)),
    JSON.stringify(diag430));
  const sarRow = (vc.data.markets || []).find((m) => m.name === "Sarasota");
  check("verify/counts carries an official Sarasota row with both filed seeds pending",
    !!sarRow && !sarRow.derived && sarRow.creatorsPending === 2, JSON.stringify(sarRow));
  const manilaRow = (vc.data.markets || []).find((m) => m.name === "Manila");
  check("verify/counts Manila row still carries its own pending seed (the Pasig record is untouched)",
    !!manilaRow && !manilaRow.derived && manilaRow.creatorsPending === 1, JSON.stringify(manilaRow));
  const tampaRow = (vc.data.markets || []).find((m) => m.name === "Tampa");
  check("verify/counts Tampa row keeps the genuine Tampa seed pending",
    !!tampaRow && !tampaRow.derived && tampaRow.creatorsPending === 1, JSON.stringify(tampaRow));

  // Current intake behavior: an unlisted-shaped signup whose
  // typed city is Sarasota files directly at registration.
  const direct = client();
  const directReg = await direct("POST", "/api/auth/register", { role: "creator", quickClaim: true, followerCount: 1500, localAudiencePct: 60, email: "sar-direct430@fixtures.dev", password: "claim-" + "pass-1234", market: "Not listed yet", customCity: "Sarasota", customCountry: "United States", handle: "sardirect430", ...AGREE });
  check("typed-city signup from Sarasota now files directly into Sarasota at registration",
    directReg.status === 201 && !!directReg.data.user && directReg.data.user.market === "Sarasota",
    JSON.stringify(directReg.data.user && directReg.data.user.market));
} finally {
  server.kill();
  try { fs.unlinkSync(DB); } catch (e) { /* already gone */ }
}

console.log(`\nverify-build430: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
