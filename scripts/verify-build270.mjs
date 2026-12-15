#!/usr/bin/env node
// Build -270 fixture suite: Edmonton and Winnipeg join the
// roster as founding markets in one deploy (Jeff's new-city
// rule, the Build -268 shape). The build also carries the
// flag-gated refile pass that files stranded unlisted records
// for the two new markets through the app's own data path —
// the Build -207/-265/-268 shape, narrowed to the new markets.
// Pins: the -270 stamp; the two market records (roster,
// resolver, canonical names, money book — USD default at
// -270, moved to the CAD book in Build -286 per Jeff's
// 2026-12-08 row-102 fix); claim intake by name, stable id and label for both;
// the designed shared-name outcomes (bare "Edmonton" ties the
// London district of the same name; bare "Springfield" ties
// Washington DC and Nashville; the Canada hint resolves both
// uniquely); the pinned bare-"London" tie untouched; the
// refile pass's gating, claim race guard, narrowing, filing
// shape, preamble wiring and verify/counts diagnostic; and a
// live fixture run in which seeded unlisted Sherwood Park and
// Stonewall records are filed under Edmonton and Winnipeg by
// the pass itself, while a seeded bare-"Edmonton" record with
// no country hint stays unlisted (ambiguous, never touched).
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

console.log("== stamp -270 ==");
check("BUILD_ID is 2026.12.09-289", buildJs.includes('exports.BUILD_ID = "2026.12.09-289"'));
check("shell stamp is 2026.12.09-289 x5", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.09-289"') && (indexHtml.match(/2026\.12\.09-289/g) || []).length >= 5);
check("app.js stamp is 2026.12.09-289", indexHtml.includes("/app.js?v=2026.12.09-289"));

console.log("== the two new markets ==");
const { MARKETS, resolveTypedCity, normalizeMarketName, currencyForMarket } = require(path.join(ROOT, "netlify/functions/lib/markets.js"));
const { canonicalMarketName } = require(path.join(ROOT, "netlify/functions/lib/audience-markets.js"));
check("roster is 65 markets (63 when -270 shipped; Côte d'Azur added in Build -271; Myrtle Beach added in Build -282; the five South Africa markets added in Build -318; Honolulu added in Build -345; São Paulo, Bogotá and Gqeberha added in Build -346; Medellín added in Build -376; Jacksonville added in Build -388; Singapore added in Build -400)", MARKETS.length === 77, String(MARKETS.length));
const ed = MARKETS.find((m) => m.id === "edmonton");
check("Edmonton market record exists", !!ed && ed.name === "Edmonton" && ed.label === "Edmonton, Canada" && ed.country === "Canada");
check("Edmonton city list carries the capital region", !!ed && ["Edmonton", "St. Albert", "Sherwood Park", "Spruce Grove", "Stony Plain", "Leduc", "Beaumont", "Fort Saskatchewan", "Devon", "Morinville", "Strathcona County", "Parkland County", "Leduc County"].every((c) => ed.cities.includes(c)));
const wp = MARKETS.find((m) => m.id === "winnipeg");
check("Winnipeg market record exists", !!wp && wp.name === "Winnipeg" && wp.label === "Winnipeg, Canada" && wp.country === "Canada");
check("Winnipeg city list carries the metro", !!wp && ["Winnipeg", "Headingley", "East St. Paul", "West St. Paul", "Oakbank", "Stonewall", "Niverville", "St. Andrews", "Springfield", "Macdonald", "Taché", "Tache", "Ritchot", "Île-des-Chênes", "Ile-des-Chenes"].every((c) => wp.cities.includes(c)));
check("both price from the CAD book since Build -286 (CAD override, CA$70 floor; was USD default at -270, superseded by Jeff's 2026-12-08 row-102 fix)", [ed, wp].every((m) => !!m && m.currency === "CAD" && m.paidFloor === 70) && currencyForMarket("Edmonton").code === "CAD" && currencyForMarket("Winnipeg").code === "CAD");
for (const m of [ed, wp]) {
  check(`canonicalMarketName resolves ${m.name} and its label form`, canonicalMarketName(m.name) === m.name && canonicalMarketName(m.label) === m.name && normalizeMarketName(m.label) === m.name);
}
check("client fallback market names include both", appJs.includes('"Calgary", "Edmonton", "Winnipeg", "Toronto"'));
const credits = JSON.parse(fs.readFileSync(path.join(ROOT, "public/assets/market-photos/credits.json"), "utf8"));
for (const id of ["edmonton", "winnipeg"]) {
  check(`${id} market photo is on disk with a credits entry`, fs.existsSync(path.join(ROOT, `public/assets/market-photos/${id}.jpg`)) && !!credits[id] && /commons\.wikimedia\.org/.test(credits[id].source || ""));
}

console.log("== resolver: the new markets' own shapes ==");
const e1 = resolveTypedCity("Edmonton", { country: "Canada" });
check("typed Edmonton + Canada country resolves unique", e1.status === "unique" && e1.market === "Edmonton", JSON.stringify(e1));
const e2 = resolveTypedCity("Edmonton, Canada", {});
check("typed 'Edmonton, Canada' resolves unique with the country parsed", e2.status === "unique" && e2.market === "Edmonton" && e2.country === "Canada", JSON.stringify(e2));
const e3 = resolveTypedCity("Edmonton", {});
check("bare Edmonton ties London/Edmonton (designed; never auto-filed)", e3.status === "ambiguous" && e3.markets.includes("London") && e3.markets.includes("Edmonton"), JSON.stringify(e3));
const e4 = resolveTypedCity("Sherwood Park", { country: "Canada" });
check("typed Sherwood Park files into Edmonton", e4.status === "unique" && e4.market === "Edmonton", JSON.stringify(e4));
const e5 = resolveTypedCity("St. Albert", {});
check("typed St. Albert files into Edmonton", e5.status === "unique" && e5.market === "Edmonton", JSON.stringify(e5));
const e6 = resolveTypedCity("Edmonton", { country: "United States" });
check("Edmonton with a contradicting USA hint is not mis-filed into Edmonton", !(e6.status === "unique" && e6.market === "Edmonton"), JSON.stringify(e6));
const w1 = resolveTypedCity("Winnipeg, Canada", {});
check("typed 'Winnipeg, Canada' resolves unique with the country parsed", w1.status === "unique" && w1.market === "Winnipeg" && w1.country === "Canada", JSON.stringify(w1));
const w2 = resolveTypedCity("Stonewall", { country: "Canada" });
check("typed Stonewall files into Winnipeg", w2.status === "unique" && w2.market === "Winnipeg", JSON.stringify(w2));
const w3 = resolveTypedCity("Taché", {});
check("typed accented Taché files into Winnipeg", w3.status === "unique" && w3.market === "Winnipeg", JSON.stringify(w3));
const w4 = resolveTypedCity("Ile-des-Chenes", {});
check("typed unaccented Ile-des-Chenes files into Winnipeg", w4.status === "unique" && w4.market === "Winnipeg", JSON.stringify(w4));
const w5 = resolveTypedCity("Springfield", { country: "Canada" });
check("typed Springfield + Canada hint files into Winnipeg", w5.status === "unique" && w5.market === "Winnipeg", JSON.stringify(w5));
const w6 = resolveTypedCity("Springfield", {});
check("bare Springfield stays ambiguous (Washington DC / Nashville / Winnipeg)", w6.status === "ambiguous", JSON.stringify(w6));
const v1 = resolveTypedCity("Winnipeg", { country: "Japan" });
check("Winnipeg with a contradicting Japan hint is vetoed, not mis-filed", v1.status === "none", JSON.stringify(v1));
const pin = resolveTypedCity("London", {});
check("bare London still ties Columbus/London (pinned)", pin.status === "ambiguous", JSON.stringify(pin));

console.log("== refile pass (the app's own data path) ==");
check("refile pass exists and is flag-gated", routerJs.includes("async function maybeRefileNewMarkets270()") && routerJs.includes('const REFILE270_KEY = "config:refile270";') && routerJs.includes("const claim = await store.get(REFILE270_KEY);") && routerJs.includes("if (claim && claim.done) { refile270Done = true; return; }"));
check("refile pass claims before scanning and cannot race itself", routerJs.includes("let refile270InFlight = false;") && routerJs.includes('await store.set(REFILE270_KEY, { started: true, startedAt: nowIso() });'));
check("refile pass is narrowed to the two new markets only", routerJs.includes('const REFILE270_MARKETS = ["Edmonton", "Winnipeg"];') && routerJs.includes("if (!REFILE270_MARKETS.includes(res.market)) { diag.skippedOtherMarket += 1; continue; }"));
check("refile pass stamps the sweep's filing shape", routerJs.includes('target.marketResolvedFrom = "refile_loader270";') && routerJs.includes('via: "refile_loader270"'));
check("refile pass only touches still-unlisted records", (routerJs.match(/target\.market !== UNLISTED\) continue;/g) || []).length >= 4);
check("refile pass is invoked fire-and-forget in the preamble", routerJs.includes("await maybeRefileNewMarkets270(); } catch (e) { /* refile is best-effort off the request path */ }"));
check("refile diagnostic rides /api/verify/counts", routerJs.includes("refile270 = await store.get(REFILE270_DIAG_KEY)") && routerJs.includes("refile207, refile265, refile268, refile270, refile271, refile282, byPlatform"));
check("refile pass is exported for suites", routerJs.includes("maybeRefileNewMarkets270,"));

// ---------- server level: claim intake + the refile itself ----------
const PORT = 8975;
const BASE = `http://localhost:${PORT}`;
const ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = "verify-build270-" + "pass-123";
const VERIFY_TOKEN = "verify-build270-token";
const DB = path.join(os.tmpdir(), `signl-verify-build270-${Date.now()}.json`);

// Seed three unlisted shapes BEFORE boot: a pending creator
// typed Sherwood Park (Canada) for Edmonton, one typed
// Stonewall (Canada) for Winnipeg, and one typed bare
// "Edmonton" with NO country hint, which must stay unlisted
// because the name ties the London district.
function seedRecord(id, email, handle, city, country) {
  return {
    id, role: "creator", email, name: handle,
    passwordSalt: "2700", passwordHash: "2700", status: "pending", tester: false,
    market: "Not listed yet", city, state: null, country,
    createdAt: "2026-12-02T19:19:10.000Z", updatedAt: "2026-12-02T19:19:10.000Z",
    reviewedAt: null, reviewedBy: null, termsVersion: "2026-10-19", termsAcceptedAt: "2026-12-02T19:19:10.000Z",
    creator: {
      handle, primaryPlatform: "instagram", followerCount: 1500,
      audienceStack: { instagram: 1500 }, totalAudience: 1500, localAudiencePct: 60,
      categories: [], compCategories: [], audienceMarkets: [],
      agreedHonestPosts: true, agreedFtcDisclosure: true, agreedPostCompliance: true, agreedTerms: true,
    },
  };
}
const ED_SEED_ID = "27002700-1111-4111-8111-270027002700";
const WP_SEED_ID = "27002700-2222-4222-8222-270027002700";
const AMB_SEED_ID = "27002700-3333-4333-8333-270027002700";
const seedDb = {};
for (const s of [
  seedRecord(ED_SEED_ID, "ed-seeded@fixtures.dev", "edseededeats", "Sherwood Park", "Canada"),
  seedRecord(WP_SEED_ID, "wp-seeded@fixtures.dev", "wpseededeats", "Stonewall", "Canada"),
  seedRecord(AMB_SEED_ID, "amb-seeded@fixtures.dev", "ambseededeats", "Edmonton", null),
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
  const bootNames = (boot.data.markets || []).map((m) => m.name);
  check("bootstrap serves 71 markets including Edmonton and Winnipeg (70 when -270 shipped; Honolulu added in Build -345; São Paulo, Bogotá and Gqeberha added in Build -346)",
    bootNames.length === 77 && ["Edmonton", "Winnipeg"].every((n) => bootNames.includes(n)), String(bootNames.length));

  const quickClaim = async (email, handle, market) => {
    const c = client();
    const r = await c("POST", "/api/auth/register", { role: "creator", quickClaim: true, followerCount: 1200, localAudiencePct: 45, email, password: "claim-" + "pass-1234", market, handle, ...AGREE });
    return { c, r };
  };
  const expectClaim = (label, res, market, country) => check(label,
    res.r.status === 201 && !!res.r.data.user && res.r.data.user.market === market && res.r.data.user.country === country,
    JSON.stringify(res.r.data.user && [res.r.data.user.market, res.r.data.user.country]));

  expectClaim("claim with market=Edmonton stores Edmonton with country Canada", await quickClaim("ed-name@fixtures.dev", "ednameeats", "Edmonton"), "Edmonton", "Canada");
  expectClaim("claim with the stable id edmonton resolves to Edmonton", await quickClaim("ed-id@fixtures.dev", "edideats", "edmonton"), "Edmonton", "Canada");
  expectClaim("claim with the label form stores the canonical Edmonton", await quickClaim("ed-label@fixtures.dev", "edlabeleats", "Edmonton, Canada"), "Edmonton", "Canada");
  expectClaim("claim with market=Winnipeg stores Winnipeg with country Canada", await quickClaim("wp-name@fixtures.dev", "wpnameeats", "Winnipeg"), "Winnipeg", "Canada");
  expectClaim("claim with the stable id winnipeg resolves to Winnipeg", await quickClaim("wp-id@fixtures.dev", "wpideats", "winnipeg"), "Winnipeg", "Canada");
  expectClaim("claim with the label form stores the canonical Winnipeg", await quickClaim("wp-label@fixtures.dev", "wplabeleats", "Winnipeg, Canada"), "Winnipeg", "Canada");

  // The refile pass runs fire-and-forget off the request path;
  // poll the checker surface until its diagnostic lands.
  let vc = null;
  for (let i = 0; i < 24; i++) {
    vc = await client()("GET", "/api/verify/counts", undefined, { "x-signl-verify-token": VERIFY_TOKEN });
    if (vc.data && vc.data.refile270 && vc.data.refile270.filed >= 2) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  check("refile270 diagnostic records the seeded Edmonton + Winnipeg filings",
    !!vc.data.refile270 && vc.data.refile270.filed >= 2 && (vc.data.refile270.records || []).some((r) => r.userId === ED_SEED_ID && r.market === "Edmonton") && (vc.data.refile270.records || []).some((r) => r.userId === WP_SEED_ID && r.market === "Winnipeg"),
    JSON.stringify(vc.data.refile270));
  check("refile270 leaves the bare-Edmonton (no country hint) seed unfiled and counts it ambiguous",
    !!vc.data.refile270 && !(vc.data.refile270.records || []).some((r) => r.userId === AMB_SEED_ID) && vc.data.refile270.skippedAmbiguous >= 1,
    JSON.stringify(vc.data.refile270));
  const rowFor = (n) => (vc.data.markets || []).find((m) => m.name === n);
  const edRow = rowFor("Edmonton");
  check("verify/counts carries an official Edmonton row with all 4 pending (3 claims + the filed seed)",
    !!edRow && !edRow.derived && edRow.creatorsPending === 4, JSON.stringify(edRow));
  const wpRow = rowFor("Winnipeg");
  check("verify/counts carries an official Winnipeg row with all 4 pending (3 claims + the filed seed)",
    !!wpRow && !wpRow.derived && wpRow.creatorsPending === 4, JSON.stringify(wpRow));

  // Current intake behavior, documented: an unlisted-shaped
  // signup whose typed city is now inside a market files
  // directly at registration (no stranded records anymore).
  const direct = client();
  const directReg = await direct("POST", "/api/auth/register", { role: "creator", quickClaim: true, followerCount: 1500, localAudiencePct: 60, email: "ed-direct@fixtures.dev", password: "claim-" + "pass-1234", market: "Not listed yet", customCity: "Leduc", customCountry: "Canada", handle: "eddirecteats", ...AGREE });
  check("typed-city signup from Leduc now files directly into Edmonton at registration",
    directReg.status === 201 && !!directReg.data.user && directReg.data.user.market === "Edmonton",
    JSON.stringify(directReg.data.user && directReg.data.user.market));
} finally {
  server.kill();
  try { fs.unlinkSync(DB); } catch (e) { /* already gone */ }
}

console.log(`\nverify-build270: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
