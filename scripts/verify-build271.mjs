#!/usr/bin/env node
// Build -271 fixture suite: Côte d'Azur joins the roster as
// a founding market (Jeff's standing add-on-interest rule,
// the Build -268/-270 shape). The build also carries the
// flag-gated refile pass that files stranded unlisted
// records for the new market through the app's own data
// path — the Build -207/-265/-268/-270 shape, narrowed to
// the new market. Pins: the -271 stamp; the market record
// (roster, resolver, canonical names, the Paris money book —
// EUR override, €45 floor, EUR_PLANS); claim intake by
// name, stable id and label; the accented and unaccented
// spellings (Côte d'Azur / Cote d'Azur, Fréjus / Frejus,
// Èze / Eze) resolving uniquely; the pinned bare-"London"
// tie untouched; the refile pass's gating, claim race
// guard, narrowing, filing shape, preamble wiring and
// verify/counts diagnostic; and a live fixture run in which
// a seeded unlisted Cannes record is filed under Côte
// d'Azur by the pass itself, while a seeded record typed
// with a city in no market stays unlisted (never touched).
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

console.log("== stamp -271 ==");
check("BUILD_ID is 2026.12.09-289", buildJs.includes('exports.BUILD_ID = "2026.12.09-289"'));
check("shell stamp is 2026.12.09-289 x5", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.09-289"') && (indexHtml.match(/2026\.12\.09-289/g) || []).length >= 5);
check("app.js stamp is 2026.12.09-289", indexHtml.includes("/app.js?v=2026.12.09-289"));

console.log("== the new market ==");
const { MARKETS, resolveTypedCity, normalizeMarketName, currencyForMarket, planBookFor } = require(path.join(ROOT, "netlify/functions/lib/markets.js"));
const { canonicalMarketName } = require(path.join(ROOT, "netlify/functions/lib/audience-markets.js"));
check("roster is 65 markets (64 when -271 shipped; Myrtle Beach added in Build -282; the five South Africa markets added in Build -318; Honolulu added in Build -345; São Paulo, Bogotá and Gqeberha added in Build -346; Medellín added in Build -376; Jacksonville added in Build -388; Singapore added in Build -400)", MARKETS.length === 77, String(MARKETS.length));
const ca = MARKETS.find((m) => m.id === "cote-dazur");
check("Côte d'Azur market record exists", !!ca && ca.name === "Côte d'Azur" && ca.label === "Côte d'Azur, France" && ca.country === "France");
check("Côte d'Azur city list carries the Riviera metro", !!ca && ["Nice", "Cannes", "Antibes", "Juan-les-Pins", "Menton", "Grasse", "Cagnes-sur-Mer", "Saint-Laurent-du-Var", "Villeneuve-Loubet", "Vallauris", "Le Cannet", "Mandelieu-la-Napoule", "Fréjus", "Frejus", "Saint-Raphaël", "Sainte-Maxime", "Saint-Tropez", "Vence", "Mougins", "Valbonne", "Èze", "Eze", "Beaulieu-sur-Mer", "Villefranche-sur-Mer", "Côte d'Azur", "Cote d'Azur"].every((c) => ca.cities.includes(c)));
check("Côte d'Azur prices from the Paris book (EUR override, €45 floor)", !!ca && ca.currency === "EUR" && ca.currencySymbol === "€" && ca.paidFloor === 45 && currencyForMarket("Côte d'Azur").code === "EUR" && currencyForMarket("Côte d'Azur").paidFloor === 45);
check("Côte d'Azur plans are the EUR_PLANS book, same as Paris", planBookFor(currencyForMarket("Côte d'Azur").code) === planBookFor(currencyForMarket("Paris").code) && planBookFor("EUR")[0].priceMonthly === 179);
check("canonicalMarketName resolves Côte d'Azur and its label form", canonicalMarketName("Côte d'Azur") === "Côte d'Azur" && canonicalMarketName("Côte d'Azur, France") === "Côte d'Azur" && normalizeMarketName("Côte d'Azur, France") === "Côte d'Azur");
check("client fallback market names include Côte d'Azur", appJs.includes('"Paris", "Côte d\'Azur", "Barcelona"'));
const credits = JSON.parse(fs.readFileSync(path.join(ROOT, "public/assets/market-photos/credits.json"), "utf8"));
check("cote-dazur market photo is on disk with a credits entry", fs.existsSync(path.join(ROOT, "public/assets/market-photos/cote-dazur.jpg")) && !!credits["cote-dazur"] && /commons\.wikimedia\.org/.test(credits["cote-dazur"].source || ""));

console.log("== resolver: the new market's own shapes ==");
const r1 = resolveTypedCity("Nice", {});
check("typed Nice files into Côte d'Azur", r1.status === "unique" && r1.market === "Côte d'Azur", JSON.stringify(r1));
const r2 = resolveTypedCity("Côte d'Azur, France", {});
check("typed 'Côte d'Azur, France' resolves unique with the country parsed", r2.status === "unique" && r2.market === "Côte d'Azur" && r2.country === "France", JSON.stringify(r2));
const r3 = resolveTypedCity("Cote d'Azur", {});
check("typed unaccented Cote d'Azur files into Côte d'Azur", r3.status === "unique" && r3.market === "Côte d'Azur", JSON.stringify(r3));
const r4 = resolveTypedCity("Fréjus", {});
check("typed accented Fréjus files into Côte d'Azur", r4.status === "unique" && r4.market === "Côte d'Azur", JSON.stringify(r4));
const r5 = resolveTypedCity("Frejus", {});
check("typed unaccented Frejus files into Côte d'Azur", r5.status === "unique" && r5.market === "Côte d'Azur", JSON.stringify(r5));
const r6 = resolveTypedCity("Èze", {});
check("typed accented Èze files into Côte d'Azur", r6.status === "unique" && r6.market === "Côte d'Azur", JSON.stringify(r6));
const r7 = resolveTypedCity("Eze", {});
check("typed unaccented Eze files into Côte d'Azur", r7.status === "unique" && r7.market === "Côte d'Azur", JSON.stringify(r7));
const r8 = resolveTypedCity("Saint-Tropez", { country: "France" });
check("typed Saint-Tropez + France hint files into Côte d'Azur", r8.status === "unique" && r8.market === "Côte d'Azur", JSON.stringify(r8));
const r9 = resolveTypedCity("Nice", { country: "Japan" });
check("Nice with a contradicting Japan hint is vetoed, not mis-filed", r9.status === "none", JSON.stringify(r9));
const pin = resolveTypedCity("London", {});
check("bare London still ties Columbus/London (pinned)", pin.status === "ambiguous", JSON.stringify(pin));

console.log("== refile pass (the app's own data path) ==");
check("refile pass exists and is flag-gated", routerJs.includes("async function maybeRefileNewMarkets271()") && routerJs.includes('const REFILE271_KEY = "config:refile271";') && routerJs.includes("const claim = await store.get(REFILE271_KEY);") && routerJs.includes("if (claim && claim.done) { refile271Done = true; return; }"));
check("refile pass claims before scanning and cannot race itself", routerJs.includes("let refile271InFlight = false;") && routerJs.includes('await store.set(REFILE271_KEY, { started: true, startedAt: nowIso() });'));
check("refile pass is narrowed to the new market only", routerJs.includes('const REFILE271_MARKETS = ["Côte d\'Azur"];') && routerJs.includes("if (!REFILE271_MARKETS.includes(res.market)) { diag.skippedOtherMarket += 1; continue; }"));
check("refile pass stamps the sweep's filing shape", routerJs.includes('target.marketResolvedFrom = "refile_loader271";') && routerJs.includes('via: "refile_loader271"'));
check("refile pass only touches still-unlisted records", (routerJs.match(/target\.market !== UNLISTED\) continue;/g) || []).length >= 5);
check("refile pass is invoked fire-and-forget in the preamble", routerJs.includes("await maybeRefileNewMarkets271(); } catch (e) { /* refile is best-effort off the request path */ }"));
check("refile diagnostic rides /api/verify/counts", routerJs.includes("refile271 = await store.get(REFILE271_DIAG_KEY)") && routerJs.includes("refile207, refile265, refile268, refile270, refile271, refile282, byPlatform"));
check("refile pass is exported for suites", routerJs.includes("maybeRefileNewMarkets271,"));

// ---------- server level: claim intake + the refile itself ----------
const PORT = 8976;
const BASE = `http://localhost:${PORT}`;
const ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = "verify-build271-" + "pass-123";
const VERIFY_TOKEN = "verify-build271-token";
const DB = path.join(os.tmpdir(), `signl-verify-build271-${Date.now()}.json`);

// Seed two unlisted shapes BEFORE boot: a pending creator
// typed Cannes (France), which the pass must file under
// Côte d'Azur, and one typed with a city in no market,
// which must stay unlisted (never touched).
function seedRecord(id, email, handle, city, country) {
  return {
    id, role: "creator", email, name: handle,
    passwordSalt: "2710", passwordHash: "2710", status: "pending", tester: false,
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
const CA_SEED_ID = "27102710-1111-4111-8111-271027102710";
const NONE_SEED_ID = "27102710-2222-4222-8222-271027102710";
const seedDb = {};
for (const s of [
  seedRecord(CA_SEED_ID, "ca-seeded@fixtures.dev", "caseededeats", "Cannes", "France"),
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
  check("bootstrap serves 71 markets including Côte d'Azur (70 when -271 shipped; Honolulu added in Build -345; São Paulo, Bogotá and Gqeberha added in Build -346)",
    bootNames.length === 77 && bootNames.includes("Côte d'Azur"), String(bootNames.length));
  const caBoot = bootMarkets.find((m) => m.name === "Côte d'Azur");
  check("bootstrap carries the exact label 'Côte d'Azur, France'", !!caBoot && caBoot.label === "Côte d'Azur, France", JSON.stringify(caBoot));

  const quickClaim = async (email, handle, market) => {
    const c = client();
    const r = await c("POST", "/api/auth/register", { role: "creator", quickClaim: true, followerCount: 1200, localAudiencePct: 45, email, password: "claim-" + "pass-1234", market, handle, ...AGREE });
    return { c, r };
  };
  const expectClaim = (label, res, market, country) => check(label,
    res.r.status === 201 && !!res.r.data.user && res.r.data.user.market === market && res.r.data.user.country === country,
    JSON.stringify(res.r.data.user && [res.r.data.user.market, res.r.data.user.country]));

  expectClaim("claim with market=Côte d'Azur stores Côte d'Azur with country France", await quickClaim("ca-name@fixtures.dev", "canameeats", "Côte d'Azur"), "Côte d'Azur", "France");
  expectClaim("claim with the stable id cote-dazur resolves to Côte d'Azur", await quickClaim("ca-id@fixtures.dev", "caideats", "cote-dazur"), "Côte d'Azur", "France");
  expectClaim("claim with the label form stores the canonical Côte d'Azur", await quickClaim("ca-label@fixtures.dev", "calabeleats", "Côte d'Azur, France"), "Côte d'Azur", "France");

  // The refile pass runs fire-and-forget off the request path;
  // poll the checker surface until its diagnostic lands.
  let vc = null;
  for (let i = 0; i < 24; i++) {
    vc = await client()("GET", "/api/verify/counts", undefined, { "x-signl-verify-token": VERIFY_TOKEN });
    if (vc.data && vc.data.refile271 && vc.data.refile271.filed >= 1) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  check("refile271 diagnostic records the seeded Cannes filing",
    !!vc.data.refile271 && vc.data.refile271.filed >= 1 && (vc.data.refile271.records || []).some((r) => r.userId === CA_SEED_ID && r.market === "Côte d'Azur"),
    JSON.stringify(vc.data.refile271));
  check("refile271 leaves the no-market-city seed unfiled",
    !!vc.data.refile271 && !(vc.data.refile271.records || []).some((r) => r.userId === NONE_SEED_ID),
    JSON.stringify(vc.data.refile271));
  const caRow = (vc.data.markets || []).find((m) => m.name === "Côte d'Azur");
  check("verify/counts carries an official Côte d'Azur row with all 4 pending (3 claims + the filed seed)",
    !!caRow && !caRow.derived && caRow.creatorsPending === 4, JSON.stringify(caRow));

  // Current intake behavior, documented: an unlisted-shaped
  // signup whose typed city is now inside a market files
  // directly at registration (no stranded records anymore).
  const direct = client();
  const directReg = await direct("POST", "/api/auth/register", { role: "creator", quickClaim: true, followerCount: 1500, localAudiencePct: 60, email: "ca-direct@fixtures.dev", password: "claim-" + "pass-1234", market: "Not listed yet", customCity: "Menton", customCountry: "France", handle: "cadirecteats", ...AGREE });
  check("typed-city signup from Menton now files directly into Côte d'Azur at registration",
    directReg.status === 201 && !!directReg.data.user && directReg.data.user.market === "Côte d'Azur",
    JSON.stringify(directReg.data.user && directReg.data.user.market));
} finally {
  server.kill();
  try { fs.unlinkSync(DB); } catch (e) { /* already gone */ }
}

console.log(`\nverify-build271: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
