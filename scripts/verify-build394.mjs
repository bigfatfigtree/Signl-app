#!/usr/bin/env node
// verify-build394.mjs — Build -394: personalized page tracking
// (Jeff, 2026-12-14). Personalized business and music pages ride
// the partner page-view machinery (same beacon, same pageview:
// records, same Partner Viewer), with an Admin toggle per side
// (config:pageTracking, default ON). Category rides in the slug:
// biz-<name>-<token> = business, music-<name>-<token> = music;
// every other slug is a partner page and is never gated.
//
// Proven here:
//   A. Source pins — the stamp, the category helper + toggle
//      state reader + beacon gate, the admin read/write
//      endpoints, the client toggle panel + handler + friendly
//      card names.
//   B. Behavioral — against a fixture store: biz/music beacons
//      land while on; with the business toggle off a biz beacon
//      answers 200 tracked:false and writes NOTHING (view and
//      session events alike) while music and partner beacons
//      still land; toggling back on resumes recording; a bad
//      category is refused; anonymous toggle writes are refused;
//      GET /admin/page-views carries the tracking state and the
//      personalized pages in the same aggregate as partners.
// Run: node scripts/verify-build394.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build394-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!394";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const { handler } = require("../netlify/functions/api.js");
const root = process.cwd();

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

// --- A: source pins -------------------------------------------
console.log("== A: source pins ==");
const buildJs = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const routerSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
const appSrc = fs.readFileSync(path.join(root, "public/app.js"), "utf8");

check("BUILD_ID is 2026.12.15-409", buildJs.includes('exports.BUILD_ID = "2026.12.15-409"'));
check("shell stamp matches, no stale -393 in shell/build",
  indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-409"')
  && (indexHtml.match(/2026\.12\.15-409/g) || []).length >= 5
  && !indexHtml.includes("2026.12.14-393") && !buildJs.includes("2026.12.14-393"));
check("server: toggle key + category helper + state reader exist",
  routerSrc.includes('const PAGE_TRACKING_KEY394 = "config:pageTracking"')
  && routerSrc.includes("function pageViewCategory394(")
  && routerSrc.includes("async function pageTrackingState394()")
  && routerSrc.includes('slug.startsWith("biz-")')
  && routerSrc.includes('slug.startsWith("music-")'));
check("server: defaults are ON (missing record or key means on)",
  routerSrc.includes("business: cfg.business !== false, music: cfg.music !== false"));
check("server: beacon gate answers 200 tracked:false and writes nothing",
  routerSrc.includes("const cat394 = pageViewCategory394(slug);")
  && routerSrc.includes('if (!t394[cat394]) return json(200, { ok: true, tracked: false }, cors);'));
check("server: gate sits before the record write",
  routerSrc.indexOf("const cat394 = pageViewCategory394(slug);") > routerSrc.indexOf("async function handlePageView(event)")
  && routerSrc.indexOf("const cat394 = pageViewCategory394(slug);") < routerSrc.indexOf("await store.set(`pageview:${slug}:${at}:"));
check("server: admin read carries the tracking state",
  routerSrc.includes("tracking: await pageTrackingState394()"));
check("server: admin toggle write endpoint exists",
  routerSrc.includes('seg[1] === "page-views" && seg[2] === "tracking" && seg.length === 3 && method === "POST"')
  && routerSrc.includes("await store.set(PAGE_TRACKING_KEY394, cur);"));
check("client: toggle panel + handler + category helper exist",
  appSrc.includes("Page open tracking")
  && appSrc.includes("async function adminPvTrackToggle394(")
  && appSrc.includes('api("POST", "/admin/page-views/tracking"')
  && appSrc.includes("function pageViewCat394(")
  && appSrc.includes("adminPvTrackToggle394('business', this.checked, this)")
  && appSrc.includes("adminPvTrackToggle394('music', this.checked, this)"));
check("client: personalized card names hide the token",
  appSrc.includes("if (parts.length > 1) parts.pop();"));
check("client: no em dashes in the -394 view copy",
  !appSrc.slice(appSrc.indexOf("Build -394: the personalized-page tracking toggles"), appSrc.indexOf("function pageViewToggle319(")).includes("—"));
check("server: no em dashes in the -394 router copy",
  !routerSrc.slice(routerSrc.indexOf("Personalized page tracking toggles (Build -394)"), routerSrc.indexOf("async function handlePageView(event)")).includes("—"));

// --- B: behavioral --------------------------------------------
console.log("== B: behavioral (fixture store) ==");
function makeClient() {
  const jar = new Map();
  return async function api(method, p, body, extraHeaders) {
    const headers = Object.assign({ "Content-Type": "application/json" }, extraHeaders || {});
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const url = new URL(p, "http://localhost");
    const res = await handler({
      httpMethod: method, path: url.pathname, headers,
      queryStringParameters: Object.fromEntries(url.searchParams.entries()),
      body: body === undefined ? null : (typeof body === "string" ? body : JSON.stringify(body)), isBase64Encoded: false,
    });
    const sc = res.headers && (res.headers["Set-Cookie"] || res.headers["set-cookie"]);
    if (sc) for (const piece of String(sc).split(/,(?=[^;]+=)/)) { const m = piece.trim().match(/^([^=]+)=([^;]*)/); if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); } }
    let data = null;
    try { data = JSON.parse(res.body); } catch (e) { data = res.body; }
    return { status: res.statusCode, data, headers: res.headers || {} };
  };
}

const SITE = { Origin: "https://magpielocal.com", "User-Agent": "VerifyBrowser/1.0 (build394)" };
const BIZ = "biz-cafe-babu-verify394";
const MUS = "music-black-river-verify394";
const pub = makeClient();
const beacon = (slug, extra) => pub("POST", "/api/page-view", Object.assign({ slug, referrer: "" }, extra || {}), SITE);
const keysFor = async (slug) => (await store.listKeys("pageview:")).filter((k) => k.startsWith(`pageview:${slug}:`));

const b1 = await beacon(BIZ);
check("biz beacon answers 200 while on", b1.status === 200 && b1.data && b1.data.ok === true, String(b1.status));
check("biz record landed", (await keysFor(BIZ)).length === 1);
const m1 = await beacon(MUS);
check("music beacon lands while on", m1.status === 200 && (await keysFor(MUS)).length === 1);
const p1 = await beacon("gannett");
check("partner beacon lands", p1.status === 200 && (await keysFor("gannett")).length === 1);

const anon = makeClient();
const anonToggle = await anon("POST", "/api/admin/page-views/tracking", { category: "business", enabled: false });
check("anonymous toggle write is refused", anonToggle.status === 401 || anonToggle.status === 403, String(anonToggle.status));
check("refused write changed nothing", (await store.get("config:pageTracking")) === null || (await store.get("config:pageTracking")) === undefined);

const admin = makeClient();
const login = await admin("POST", "/api/auth/login", { email: process.env.ADMIN_EMAIL, password: ADMIN_PW });
check("admin signs in", login.status === 200, String(login.status));
const res1 = await admin("GET", "/api/admin/page-views");
check("page-views answers 200 with tracking defaults ON",
  res1.status === 200 && !!res1.data.tracking && res1.data.tracking.business === true && res1.data.tracking.music === true,
  JSON.stringify(res1.data && res1.data.tracking));
const slugs1 = ((res1.data && res1.data.pages) || []).map((p) => p.slug);
check("personalized pages ride the same aggregate as partners",
  slugs1.includes(BIZ) && slugs1.includes(MUS) && slugs1.includes("gannett"), slugs1.join(","));

const badCat = await admin("POST", "/api/admin/page-views/tracking", { category: "partner", enabled: false });
check("bad category refused", badCat.status === 400, String(badCat.status));

const off = await admin("POST", "/api/admin/page-views/tracking", { category: "business", enabled: false });
check("business toggle off answers the new state",
  off.status === 200 && off.data.tracking.business === false && off.data.tracking.music === true, JSON.stringify(off.data));
const cfgRec = await store.get("config:pageTracking");
check("toggle persisted to config:pageTracking", !!cfgRec && cfgRec.business === false && cfgRec.music !== false, JSON.stringify(cfgRec));

const b2 = await beacon(BIZ);
check("biz beacon while off answers 200 tracked:false",
  b2.status === 200 && b2.data && b2.data.ok === true && b2.data.tracked === false, JSON.stringify(b2.data));
check("biz beacon while off wrote nothing", (await keysFor(BIZ)).length === 1);
const b3 = await beacon(BIZ, { kind: "engaged", sid: "verify394sid", sec: 6 });
check("biz engaged event while off also writes nothing",
  b3.status === 200 && b3.data.tracked === false && (await keysFor(BIZ)).length === 1, JSON.stringify(b3.data));
const m2 = await beacon(MUS);
check("music still records while business is off", m2.status === 200 && (await keysFor(MUS)).length === 2);
const p2 = await beacon("gannett");
check("partner still records while business is off", p2.status === 200 && (await keysFor("gannett")).length === 2);

const res2 = await admin("GET", "/api/admin/page-views");
const bizPage = ((res2.data && res2.data.pages) || []).find((p) => p.slug === BIZ);
check("summary counts only the recorded biz view",
  !!bizPage && bizPage.total === 1 && res2.data.tracking.business === false, JSON.stringify(bizPage || {}));

const on = await admin("POST", "/api/admin/page-views/tracking", { category: "business", enabled: true });
check("business toggle back on", on.status === 200 && on.data.tracking.business === true, JSON.stringify(on.data));
const b4 = await beacon(BIZ);
check("biz records again once back on", b4.status === 200 && b4.data.tracked !== false && (await keysFor(BIZ)).length === 2);

const offM = await admin("POST", "/api/admin/page-views/tracking", { category: "music", enabled: false });
const m3 = await beacon(MUS);
check("music off stops music only", offM.status === 200 && m3.data.tracked === false && (await keysFor(MUS)).length === 2);
const b5 = await beacon(BIZ);
check("business still records while music is off", b5.status === 200 && (await keysFor(BIZ)).length === 3);
await admin("POST", "/api/admin/page-views/tracking", { category: "music", enabled: true });

console.log(`\nverify-build394: ${passed} passed, ${failed} failed`);
if (failed) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
