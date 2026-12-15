#!/usr/bin/env node
// Build -282 fixture suite: Myrtle Beach joins the roster as
// a founding market (Jeff's standing add-on-interest rule,
// the Build -271 shape). The build also carries the
// flag-gated refile pass that files stranded unlisted
// records for the new market through the app's own data
// path — the Build -207/-265/-268/-270/-271 shape, narrowed
// to the new market. Pins: the -282 stamp; the market record
// (roster, resolver, canonical names, the standard US money
// book — USD default, $50 floor, USD_PLANS, the Fayetteville
// shape with no currency fields); claim intake by name,
// stable id and label; the Grand Strand cities (Pawleys
// Island, Myrtle Beach, Conway, Murrells Inlet) resolving
// uniquely; the deliberate Georgetown exclusion (typed
// Georgetown stays ambiguous between Austin and Toronto,
// never Myrtle Beach); the pinned bare-"London" tie
// untouched; the refile pass's gating, claim race guard,
// narrowing, filing shape, preamble wiring and
// verify/counts diagnostic; and a live fixture run in which
// a seeded unlisted Pawleys Island record is filed under
// Myrtle Beach by the pass itself, while a seeded record
// typed with a city in no market stays unlisted (never
// touched).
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

const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");

console.log("== stamp -282 ==");
check("BUILD_ID is 2026.12.09-289", buildJs.includes('exports.BUILD_ID = "2026.12.09-289"'));
check("shell stamp is 2026.12.09-289 x5", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.09-289"') && (indexHtml.match(/2026\.12\.09-289/g) || []).length >= 5);
check("app.js stamp is 2026.12.09-289", indexHtml.includes("/app.js?v=2026.12.09-289"));

console.log("== the new market ==");
const { MARKETS, resolveTypedCity, normalizeMarketName, currencyForMarket, planBookFor } = require(path.join(ROOT, "netlify/functions/lib/markets.js"));
const { canonicalMarketName } = require(path.join(ROOT, "netlify/functions/lib/audience-markets.js"));
check("roster is 71 markets (65 when -282 shipped; the five South Africa markets added in Build -318; Honolulu added in Build -345; São Paulo, Bogotá and Gqeberha added in Build -346; Medellín added in Build -376; Jacksonville added in Build -388; Singapore added in Build -400)", MARKETS.length === 77, String(MARKETS.length));
const mb = MARKETS.find((m) => m.id === "myrtle-beach");
check("Myrtle Beach market record exists", !!mb && mb.name === "Myrtle Beach" && mb.label === "Myrtle Beach, South Carolina" && mb.country === "United States");
check("Myrtle Beach city list carries the Grand Strand metro", !!mb && ["Myrtle Beach", "North Myrtle Beach", "Pawleys Island", "Murrells Inlet", "Surfside Beach", "Garden City", "Conway", "Litchfield Beach", "Socastee", "Carolina Forest", "Cherry Grove", "Atlantic Beach", "Briarcliffe Acres", "Loris", "Aynor", "Longs", "Calabash", "Sunset Beach", "Ocean Isle Beach"].every((c) => mb.cities.includes(c)));
check("Myrtle Beach deliberately excludes Georgetown and Little River (already other markets' cities)", !!mb && !mb.cities.includes("Georgetown") && !mb.cities.includes("Little River"));
check("Myrtle Beach prices from the standard US book (no currency fields, USD default, $50 floor)", !!mb && mb.currency === undefined && mb.paidFloor === undefined && currencyForMarket("Myrtle Beach").code === "USD" && currencyForMarket("Myrtle Beach").paidFloor === 50);
check("Myrtle Beach plans are the USD_PLANS book, same as Fayetteville", planBookFor(currencyForMarket("Myrtle Beach").code) === planBookFor(currencyForMarket("Fayetteville").code) && planBookFor("USD")[0].priceMonthly === 199);
check("canonicalMarketName resolves Myrtle Beach, its stable id and its label form", canonicalMarketName("Myrtle Beach") === "Myrtle Beach" && canonicalMarketName("myrtle-beach") === "Myrtle Beach" && canonicalMarketName("Myrtle Beach, South Carolina") === "Myrtle Beach" && normalizeMarketName("Myrtle Beach, South Carolina") === "Myrtle Beach");
check("client fallback market names include Myrtle Beach", appJs.includes('"Charlotte", "Myrtle Beach", "Baltimore"'));
const credits = JSON.parse(fs.readFileSync(path.join(ROOT, "public/assets/market-photos/credits.json"), "utf8"));
check("myrtle-beach market photo is on disk with a credits entry", fs.existsSync(path.join(ROOT, "public/assets/market-photos/myrtle-beach.jpg")) && !!credits["myrtle-beach"] && /commons\.wikimedia\.org/.test(credits["myrtle-beach"].source || ""));

console.log("== resolver: the new market's own shapes ==");
const r1 = resolveTypedCity("Pawleys Island", {});
check("typed Pawleys Island files into Myrtle Beach", r1.status === "unique" && r1.market === "Myrtle Beach", JSON.stringify(r1));
const r2 = resolveTypedCity("Myrtle Beach", {});
check("typed Myrtle Beach files into Myrtle Beach", r2.status === "unique" && r2.market === "Myrtle Beach", JSON.stringify(r2));
const r3 = resolveTypedCity("Conway", {});
check("typed Conway files into Myrtle Beach", r3.status === "unique" && r3.market === "Myrtle Beach", JSON.stringify(r3));
const r4 = resolveTypedCity("Myrtle Beach, South Carolina", {});
check("typed 'Myrtle Beach, South Carolina' resolves unique with the state parsed", r4.status === "unique" && r4.market === "Myrtle Beach" && r4.state === "SC", JSON.stringify(r4));
const r5 = resolveTypedCity("Pawleys Island", { country: "France" });
check("Pawleys Island with a contradicting France hint is vetoed, not mis-filed", r5.status === "none", JSON.stringify(r5));
const r6 = resolveTypedCity("Georgetown", {});
check("typed Georgetown does NOT resolve to Myrtle Beach (deliberate exclusion; still Austin/Toronto)", !(r6.status === "unique" && r6.market === "Myrtle Beach") && r6.status === "ambiguous", JSON.stringify(r6));
const pin = resolveTypedCity("London", {});
check("bare London still ties Columbus/London (pinned)", pin.status === "ambiguous", JSON.stringify(pin));

console.log("== refile pass (the app's own data path) ==");
check("refile pass exists and is flag-gated", routerJs.includes("async function maybeRefileNewMarkets282()") && routerJs.includes('const REFILE282_KEY = "config:refile282";') && routerJs.includes("const claim = await store.get(REFILE282_KEY);") && routerJs.includes("if (claim && claim.done) { refile282Done = true; return; }"));
check("refile pass claims before scanning and cannot race itself", routerJs.includes("let refile282InFlight = false;") && routerJs.includes('await store.set(REFILE282_KEY, { started: true, startedAt: nowIso() });'));
check("refile pass is narrowed to the new market only", routerJs.includes('const REFILE282_MARKETS = ["Myrtle Beach"];') && routerJs.includes("if (!REFILE282_MARKETS.includes(res.market)) { diag.skippedOtherMarket += 1; continue; }"));
check("refile pass stamps the sweep's filing shape", routerJs.includes('target.marketResolvedFrom = "refile_loader282";') && routerJs.includes('via: "refile_loader282"'));
check("refile pass only touches still-unlisted records", (routerJs.match(/target\.market !== UNLISTED\) continue;/g) || []).length >= 6);
check("refile pass is invoked fire-and-forget in the preamble", routerJs.includes("await maybeRefileNewMarkets282(); } catch (e) { /* refile is best-effort off the request path */ }"));
check("refile diagnostic rides /api/verify/counts", routerJs.includes("refile282 = await store.get(REFILE282_DIAG_KEY)") && routerJs.includes("refile207, refile265, refile268, refile270, refile271, refile282, byPlatform"));
check("refile pass is exported for suites", routerJs.includes("maybeRefileNewMarkets282,"));

// ---------- server level: claim intake + the refile itself ----------
const PORT = 8977;
const BASE = `http://localhost:${PORT}`;
const ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = "verify-build282-" + "pass-123";
const VERIFY_TOKEN = "verify-build282-token";
const DB = path.join(os.tmpdir(), `signl-verify-build282-${Date.now()}.json`);

// Seed two unlisted shapes BEFORE boot: a pending creator
// typed Pawleys Island (United States), which the pass must
// file under Myrtle Beach, and one typed with a city in no
// market, which must stay unlisted (never touched).
function seedRecord(id, email, handle, city, country) {
  return {
    id, role: "creator", email, name: handle,
    passwordSalt: "2820", passwordHash: "2820", status: "pending", tester: false,
    market: "Not listed yet", city, state: null, country,
    createdAt: "2026-12-07T19:19:10.000Z", updatedAt: "2026-12-07T19:19:10.000Z",
    reviewedAt: null, reviewedBy: null, termsVersion: "2026-10-19", termsAcceptedAt: "2026-12-07T19:19:10.000Z",
    creator: {
      handle, primaryPlatform: "instagram", followerCount: 1500,
      audienceStack: { instagram: 1500 }, totalAudience: 1500, localAudiencePct: 60,
      categories: [], compCategories: [], audienceMarkets: [],
      agreedHonestPosts: true, agreedFtcDisclosure: true, agreedPostCompliance: true, agreedTerms: true,
    },
  };
}
const MB_SEED_ID = "28202820-1111-4111-8111-282028202820";
const NONE_SEED_ID = "28202820-2222-4222-8222-282028202820";
const seedDb = {};
for (const s of [
  seedRecord(MB_SEED_ID, "mb-seeded@fixtures.dev", "mbseededeats", "Pawleys Island", "United States"),
  seedRecord(NONE_SEED_ID, "none-seeded@fixtures.dev", "noneseededeats", "Nowhereville", null),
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
  check("bootstrap serves 71 markets including Myrtle Beach (70 when -282 shipped; Honolulu added in Build -345; São Paulo, Bogotá and Gqeberha added in Build -346)",
    bootNames.length === 77 && bootNames.includes("Myrtle Beach"), String(bootNames.length));
  const mbBoot = bootMarkets.find((m) => m.name === "Myrtle Beach");
  check("bootstrap carries the exact label 'Myrtle Beach, South Carolina'", !!mbBoot && mbBoot.label === "Myrtle Beach, South Carolina", JSON.stringify(mbBoot));

  const quickClaim = async (email, handle, market) => {
    const c = client();
    const r = await c("POST", "/api/auth/register", { role: "creator", quickClaim: true, followerCount: 1200, localAudiencePct: 45, email, password: "claim-" + "pass-1234", market, handle, ...AGREE });
    return { c, r };
  };
  const expectClaim = (label, res, market, country) => check(label,
    res.r.status === 201 && !!res.r.data.user && res.r.data.user.market === market && res.r.data.user.country === country,
    JSON.stringify(res.r.data.user && [res.r.data.user.market, res.r.data.user.country]));

  expectClaim("claim with market=Myrtle Beach stores Myrtle Beach with country United States", await quickClaim("mb-name@fixtures.dev", "mbnameeats", "Myrtle Beach"), "Myrtle Beach", "United States");
  expectClaim("claim with the stable id myrtle-beach resolves to Myrtle Beach", await quickClaim("mb-id@fixtures.dev", "mbideats", "myrtle-beach"), "Myrtle Beach", "United States");
  expectClaim("claim with the label form stores the canonical Myrtle Beach", await quickClaim("mb-label@fixtures.dev", "mblabeleats", "Myrtle Beach, South Carolina"), "Myrtle Beach", "United States");

  // The refile pass runs fire-and-forget off the request path;
  // poll the checker surface until its diagnostic lands.
  let vc = null;
  for (let i = 0; i < 24; i++) {
    vc = await client()("GET", "/api/verify/counts", undefined, { "x-signl-verify-token": VERIFY_TOKEN });
    if (vc.data && vc.data.refile282 && vc.data.refile282.filed >= 1) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  check("refile282 diagnostic records the seeded Pawleys Island filing",
    !!vc.data.refile282 && vc.data.refile282.filed >= 1 && (vc.data.refile282.records || []).some((r) => r.userId === MB_SEED_ID && r.market === "Myrtle Beach"),
    JSON.stringify(vc.data.refile282));
  check("refile282 leaves the no-market-city seed unfiled",
    !!vc.data.refile282 && !(vc.data.refile282.records || []).some((r) => r.userId === NONE_SEED_ID),
    JSON.stringify(vc.data.refile282));
  const mbRow = (vc.data.markets || []).find((m) => m.name === "Myrtle Beach");
  check("verify/counts carries an official Myrtle Beach row with all 4 pending (3 claims + the filed seed)",
    !!mbRow && !mbRow.derived && mbRow.creatorsPending === 4, JSON.stringify(mbRow));

  // Current intake behavior, documented: an unlisted-shaped
  // signup whose typed city is now inside a market files
  // directly at registration (no stranded records anymore).
  const direct = client();
  const directReg = await direct("POST", "/api/auth/register", { role: "creator", quickClaim: true, followerCount: 1500, localAudiencePct: 60, email: "mb-direct@fixtures.dev", password: "claim-" + "pass-1234", market: "Not listed yet", customCity: "Murrells Inlet", customCountry: "United States", handle: "mbdirecteats", ...AGREE });
  check("typed-city signup from Murrells Inlet now files directly into Myrtle Beach at registration",
    directReg.status === 201 && !!directReg.data.user && directReg.data.user.market === "Myrtle Beach",
    JSON.stringify(directReg.data.user && directReg.data.user.market));
} finally {
  server.kill();
  try { fs.unlinkSync(DB); } catch (e) { /* already gone */ }
}

console.log(`\nverify-build282: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
