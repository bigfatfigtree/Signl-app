#!/usr/bin/env node
// Build -268 fixture suite: Budapest, Seoul and Tokyo join
// the roster as founding markets in one deploy (Jeff's
// new-city rule). Budapest was ordered 2026-12-04 after the
// first Budapest creator (ginatravellina) had been sitting
// under "Not listed yet" since her 2026-12-02 claim; Seoul
// and Tokyo were added the same night after the send wave's
// claim-link preflight failed on both cities identically
// (no market label, facts picker "Not listed yet" — the
// failure first recorded 2026-11-22, when the site's Seoul
// and Tokyo founding pages shipped without app markets
// behind them). The build also carries the flag-gated refile
// pass that files stranded unlisted records for the three
// new markets through the app's own data path — the Build
// -207/-265 shape, narrowed to the new markets.
// Pins: the -268 stamp; the three market records (roster,
// resolver, canonical names, default money book); claim
// intake by name, stable id and label for all three; the
// pinned bare-"London" tie untouched; the refile pass's
// gating, claim race guard, narrowing, filing shape,
// preamble wiring and verify/counts diagnostic; and a live
// fixture run in which a seeded unlisted Budapest record
// (the ginatravellina shape) is filed under Budapest by the
// pass itself.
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

console.log("== stamp -268 ==");
check("BUILD_ID is 2026.12.09-289", buildJs.includes('exports.BUILD_ID = "2026.12.09-289"'));
check("shell stamp is 2026.12.09-289 x5", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.09-289"') && (indexHtml.match(/2026\.12\.09-289/g) || []).length >= 5);
check("app.js stamp is 2026.12.09-289", indexHtml.includes("/app.js?v=2026.12.09-289"));

console.log("== the three new markets ==");
const { MARKETS, resolveTypedCity, normalizeMarketName, currencyForMarket } = require(path.join(ROOT, "netlify/functions/lib/markets.js"));
const { canonicalMarketName } = require(path.join(ROOT, "netlify/functions/lib/audience-markets.js"));
check("roster is 65 markets (61 when -268 shipped; Edmonton and Winnipeg added in Build -270; Côte d'Azur added in Build -271; Myrtle Beach added in Build -282; the five South Africa markets added in Build -318; Honolulu added in Build -345; São Paulo, Bogotá and Gqeberha added in Build -346; Medellín added in Build -376; Jacksonville added in Build -388; Singapore added in Build -400)", MARKETS.length === 77, String(MARKETS.length));
const bp = MARKETS.find((m) => m.id === "budapest");
check("Budapest market record exists", !!bp && bp.name === "Budapest" && bp.label === "Budapest, Hungary" && bp.country === "Hungary");
check("Budapest city list carries the metro", !!bp && ["Budapest", "Budaörs", "Budakeszi", "Szentendre", "Dunakeszi", "Érd", "Erd", "Gödöllő", "Vác"].every((c) => bp.cities.includes(c)));
const se = MARKETS.find((m) => m.id === "seoul");
check("Seoul market record exists", !!se && se.name === "Seoul" && se.label === "Seoul, South Korea" && se.country === "South Korea");
check("Seoul city list carries the capital area", !!se && ["Seoul", "Incheon", "Suwon", "Seongnam", "Goyang", "Yongin", "Bucheon"].every((c) => se.cities.includes(c)));
check("Seoul city list deliberately omits Gwangju (shared name, other metro)", !!se && !se.cities.includes("Gwangju"));
const tk = MARKETS.find((m) => m.id === "tokyo");
check("Tokyo market record exists", !!tk && tk.name === "Tokyo" && tk.label === "Tokyo, Japan" && tk.country === "Japan");
check("Tokyo city list carries the commuter belt", !!tk && ["Tokyo", "Yokohama", "Kawasaki", "Chiba", "Saitama", "Sagamihara", "Funabashi"].every((c) => tk.cities.includes(c)));
check("all three price from the default book (no currency override yet)", [bp, se, tk].every((m) => !!m && !m.currency) && currencyForMarket("Budapest").code === "USD" && currencyForMarket("Seoul").code === "USD" && currencyForMarket("Tokyo").code === "USD");
for (const m of [bp, se, tk]) {
  check(`canonicalMarketName resolves ${m.name} and its label form`, canonicalMarketName(m.name) === m.name && canonicalMarketName(m.label) === m.name && normalizeMarketName(m.label) === m.name);
}
check("client fallback market names include all three", appJs.includes('"Lisbon", "Budapest", "Seoul", "Tokyo", "Sydney"'));
const credits = JSON.parse(fs.readFileSync(path.join(ROOT, "public/assets/market-photos/credits.json"), "utf8"));
for (const id of ["budapest", "seoul", "tokyo"]) {
  check(`${id} market photo is on disk with a credits entry`, fs.existsSync(path.join(ROOT, `public/assets/market-photos/${id}.jpg`)) && !!credits[id] && /commons\.wikimedia\.org/.test(credits[id].source || ""));
}

console.log("== resolver: the new markets' own shapes ==");
const b1 = resolveTypedCity("Budapest", { country: "Hungary" });
check("typed Budapest + Hungary country resolves unique (ginatravellina record shape)", b1.status === "unique" && b1.market === "Budapest", JSON.stringify(b1));
const b2 = resolveTypedCity("Budapest, Hungary", {});
check("typed 'Budapest, Hungary' resolves unique with the country parsed", b2.status === "unique" && b2.market === "Budapest" && b2.country === "Hungary", JSON.stringify(b2));
const b3 = resolveTypedCity("Szentendre", { country: "Hungary" });
check("typed Szentendre files into Budapest", b3.status === "unique" && b3.market === "Budapest", JSON.stringify(b3));
const b4 = resolveTypedCity("Erd", {});
check("typed unaccented Erd files into Budapest", b4.status === "unique" && b4.market === "Budapest", JSON.stringify(b4));
const s1 = resolveTypedCity("Seoul, South Korea", {});
check("typed 'Seoul, South Korea' resolves unique with the country parsed", s1.status === "unique" && s1.market === "Seoul" && s1.country === "South Korea", JSON.stringify(s1));
const s2 = resolveTypedCity("서울", {});
check("typed 서울 resolves unique to Seoul", s2.status === "unique" && s2.market === "Seoul", JSON.stringify(s2));
const s3 = resolveTypedCity("Incheon", {});
check("typed Incheon files into Seoul", s3.status === "unique" && s3.market === "Seoul", JSON.stringify(s3));
const s4 = resolveTypedCity("Gwangju", {});
check("bare Gwangju resolves nowhere (never mis-filed into Seoul)", s4.status === "none", JSON.stringify(s4));
const t1 = resolveTypedCity("Tokyo, Japan", {});
check("typed 'Tokyo, Japan' resolves unique with the country parsed", t1.status === "unique" && t1.market === "Tokyo" && t1.country === "Japan", JSON.stringify(t1));
const t2 = resolveTypedCity("東京", {});
check("typed 東京 resolves unique to Tokyo", t2.status === "unique" && t2.market === "Tokyo", JSON.stringify(t2));
const t3 = resolveTypedCity("Yokohama", {});
check("typed Yokohama files into Tokyo", t3.status === "unique" && t3.market === "Tokyo", JSON.stringify(t3));
const v1 = resolveTypedCity("Tokyo", { country: "United States" });
check("Tokyo with a contradicting USA hint is vetoed, not mis-filed", v1.status === "none", JSON.stringify(v1));
const v2 = resolveTypedCity("Seoul", { country: "Japan" });
check("Seoul with a contradicting Japan hint is vetoed, not mis-filed", v2.status === "none", JSON.stringify(v2));
const pin = resolveTypedCity("London", {});
check("bare London still ties Columbus/London (pinned)", pin.status === "ambiguous", JSON.stringify(pin));

console.log("== refile pass (the app's own data path) ==");
check("refile pass exists and is flag-gated", routerJs.includes("async function maybeRefileNewMarkets268()") && routerJs.includes('const REFILE268_KEY = "config:refile268";') && routerJs.includes("const claim = await store.get(REFILE268_KEY);") && routerJs.includes("if (claim && claim.done) { refile268Done = true; return; }"));
check("refile pass claims before scanning and cannot race itself", routerJs.includes("let refile268InFlight = false;") && routerJs.includes('await store.set(REFILE268_KEY, { started: true, startedAt: nowIso() });'));
check("refile pass is narrowed to the three new markets only", routerJs.includes('const REFILE268_MARKETS = ["Budapest", "Seoul", "Tokyo"];') && routerJs.includes("if (!REFILE268_MARKETS.includes(res.market)) { diag.skippedOtherMarket += 1; continue; }"));
check("refile pass stamps the sweep's filing shape", routerJs.includes('target.marketResolvedFrom = "refile_loader268";') && routerJs.includes('via: "refile_loader268"'));
check("refile pass only touches still-unlisted records", (routerJs.match(/target\.market !== UNLISTED\) continue;/g) || []).length >= 3);
check("refile pass is invoked fire-and-forget in the preamble", routerJs.includes("await maybeRefileNewMarkets268(); } catch (e) { /* refile is best-effort off the request path */ }"));
check("refile diagnostic rides /api/verify/counts", routerJs.includes("refile268 = await store.get(REFILE268_DIAG_KEY)") && routerJs.includes("refile207, refile265, refile268, refile270, refile271, refile282, byPlatform"));
check("refile pass is exported for suites", routerJs.includes("maybeRefileNewMarkets268,"));

// ---------- server level: claim intake + the refile itself ----------
const PORT = 8973;
const BASE = `http://localhost:${PORT}`;
const ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = "verify-build268-" + "pass-123";
const VERIFY_TOKEN = "verify-build268-token";
const DB = path.join(os.tmpdir(), `signl-verify-build268-${Date.now()}.json`);

// Seed the ginatravellina shape BEFORE boot: a pending creator
// stored under "Not listed yet" with typed city Budapest and
// country Hungary, exactly as a pre--268 claim landed.
const SEED_ID = "26802680-1111-4111-8111-268026802680";
const seedUser = {
  id: SEED_ID, role: "creator", email: "bp-seeded@fixtures.dev", name: "bpseededeats",
  passwordSalt: "2680", passwordHash: "2680", status: "pending", tester: false,
  market: "Not listed yet", city: "Budapest", state: null, country: "Hungary",
  createdAt: "2026-12-02T19:19:10.000Z", updatedAt: "2026-12-02T19:19:10.000Z",
  reviewedAt: null, reviewedBy: null, termsVersion: "2026-10-19", termsAcceptedAt: "2026-12-02T19:19:10.000Z",
  creator: {
    handle: "bpseededeats", primaryPlatform: "instagram", followerCount: 1500,
    audienceStack: { instagram: 1500 }, totalAudience: 1500, localAudiencePct: 60,
    categories: [], compCategories: [], audienceMarkets: [],
    agreedHonestPosts: true, agreedFtcDisclosure: true, agreedPostCompliance: true, agreedTerms: true,
  },
};
fs.writeFileSync(DB, JSON.stringify({ [`user:${SEED_ID}`]: seedUser, "email:bp-seeded@fixtures.dev": { userId: SEED_ID } }));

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
  check("bootstrap serves 71 markets including Budapest, Seoul and Tokyo (70 when -268 shipped; Honolulu added in Build -345; São Paulo, Bogotá and Gqeberha added in Build -346)",
    bootNames.length === 77 && ["Budapest", "Seoul", "Tokyo"].every((n) => bootNames.includes(n)), String(bootNames.length));

  const quickClaim = async (email, handle, market) => {
    const c = client();
    const r = await c("POST", "/api/auth/register", { role: "creator", quickClaim: true, followerCount: 1200, localAudiencePct: 45, email, password: "claim-" + "pass-1234", market, handle, ...AGREE });
    return { c, r };
  };
  const expectClaim = (label, res, market, country) => check(label,
    res.r.status === 201 && !!res.r.data.user && res.r.data.user.market === market && res.r.data.user.country === country,
    JSON.stringify(res.r.data.user && [res.r.data.user.market, res.r.data.user.country]));

  expectClaim("claim with market=Budapest stores Budapest with country Hungary", await quickClaim("bp-name@fixtures.dev", "bpnameeats", "Budapest"), "Budapest", "Hungary");
  expectClaim("claim with the stable id budapest resolves to Budapest", await quickClaim("bp-id@fixtures.dev", "bpideats", "budapest"), "Budapest", "Hungary");
  expectClaim("claim with the label form stores the canonical Budapest", await quickClaim("bp-label@fixtures.dev", "bplabeleats", "Budapest, Hungary"), "Budapest", "Hungary");
  expectClaim("claim with market=Seoul stores Seoul with country South Korea", await quickClaim("se-name@fixtures.dev", "senameeats", "Seoul"), "Seoul", "South Korea");
  expectClaim("claim with the label form stores the canonical Seoul", await quickClaim("se-label@fixtures.dev", "selabeleats", "Seoul, South Korea"), "Seoul", "South Korea");
  expectClaim("claim with the stable id tokyo resolves to Tokyo with country Japan", await quickClaim("tk-id@fixtures.dev", "tkideats", "tokyo"), "Tokyo", "Japan");

  // The refile pass runs fire-and-forget off the request path;
  // poll the checker surface until its diagnostic lands.
  let vc = null;
  for (let i = 0; i < 24; i++) {
    vc = await client()("GET", "/api/verify/counts", undefined, { "x-signl-verify-token": VERIFY_TOKEN });
    if (vc.data && vc.data.refile268 && vc.data.refile268.filed >= 1) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  check("refile268 diagnostic records the seeded Budapest filing",
    !!vc.data.refile268 && vc.data.refile268.filed >= 1 && (vc.data.refile268.records || []).some((r) => r.userId === SEED_ID && r.market === "Budapest"),
    JSON.stringify(vc.data.refile268));
  const rowFor = (n) => (vc.data.markets || []).find((m) => m.name === n);
  const bpRow = rowFor("Budapest");
  check("verify/counts carries an official Budapest row with all 4 pending (3 claims + the filed seed)",
    !!bpRow && !bpRow.derived && bpRow.creatorsPending === 4, JSON.stringify(bpRow));
  const seRow = rowFor("Seoul");
  check("verify/counts carries an official Seoul row with its 2 pending claims",
    !!seRow && !seRow.derived && seRow.creatorsPending === 2, JSON.stringify(seRow));
  const tkRow = rowFor("Tokyo");
  check("verify/counts carries an official Tokyo row with its 1 pending claim",
    !!tkRow && !tkRow.derived && tkRow.creatorsPending === 1, JSON.stringify(tkRow));

  // Current intake behavior, documented: an unlisted-shaped
  // signup whose typed city is now inside a market files
  // directly at registration (no stranded records anymore).
  const direct = client();
  const directReg = await direct("POST", "/api/auth/register", { role: "creator", quickClaim: true, followerCount: 1500, localAudiencePct: 60, email: "bp-direct@fixtures.dev", password: "claim-" + "pass-1234", market: "Not listed yet", customCity: "Szentendre", customCountry: "Hungary", handle: "bpdirecteats", ...AGREE });
  check("typed-city signup from Szentendre now files directly into Budapest at registration",
    directReg.status === 201 && !!directReg.data.user && directReg.data.user.market === "Budapest",
    JSON.stringify(directReg.data.user && directReg.data.user.market));
} finally {
  server.kill();
  try { fs.unlinkSync(DB); } catch (e) { /* already gone */ }
}

console.log(`\nverify-build268: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
