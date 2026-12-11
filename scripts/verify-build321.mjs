#!/usr/bin/env node
// verify-build321.mjs — Build -321: visual Page Views cards,
// test-event exclusion, and the ping feed, on top of Builds
// -319/-320 (Jeff, 2026-12-11). Admin cards go properly
// visual (big counts, last opened with location, location
// chips, a timeline). Verification loads carry t:1 and never
// count anywhere. A sweep-token feed (GET /api/page-view-
// feed) computes the significance flags the VM ping watch
// reports: first-ever view, first view from a new city, and
// a page's third view.
//
// Proven here:
//   A. Source pins — the stamp, the test flag on ingest, the
//      summary's test skip + locations + lastGeo, the feed
//      handler + token gate + dispatch, the visual card hooks.
//   B. Behavioral — a test view is stored flagged and is
//      invisible to the summary and the feed and consumes no
//      first-ever flag; the feed refuses without the token
//      and with a wrong one; over a seeded history the flags
//      land exactly on view 1 (first ever + first city),
//      view 3 from a new city (third + first city), and the
//      since filter keeps full-history flags; locations and
//      lastGeo aggregate right; the -319/-320 core holds.
// Run: node scripts/verify-build321.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build321-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!321";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.SIGNL_SWEEP_TOKEN = "verify-token-321";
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

check("BUILD_ID is 2026.12.11-321", buildJs.includes('exports.BUILD_ID = "2026.12.11-321"'));
check("shell stamp matches, no stale -320 in shell/build",
  indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.11-321"')
  && (indexHtml.match(/2026\.12\.11-321/g) || []).length >= 5
  && !indexHtml.includes("2026.12.11-320") && !buildJs.includes("2026.12.11-320"));
check("server: ingest stamps the test flag",
  routerSrc.includes('if (b.t === 1 || b.t === "1" || b.test === true) rec.test = true;'));
check("server: summary skips test events and builds locations",
  routerSrc.includes("if (v.test === true) continue;") && routerSrc.includes("g.locations = [...g.locMap.entries()]")
  && routerSrc.includes("function pageViewLocLabel321("));
check("server: feed handler, flags and token gate exist",
  routerSrc.includes("function pageViewFeed321(") && routerSrc.includes("async function handlePageViewFeed(event)")
  && routerSrc.includes('seg[0] === "page-view-feed"'));
check("client: visual card hooks (big number, locations, timeline)",
  appSrc.includes('data-pv321="big"') && appSrc.includes('data-pv321="locations"') && appSrc.includes('data-pv321="timeline"'));
check("client: no em dashes in the page-views view copy",
  !appSrc.slice(appSrc.indexOf("Build -319: Admin Page Views"), appSrc.indexOf("function renderAdmin() {")).includes("—"));
check("server: no em dashes in the tracking router copy",
  !routerSrc.slice(routerSrc.indexOf("Partner page view tracking (Build -319)"), routerSrc.indexOf("Founding business applications (site safety net)")).includes("—"));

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

const SITE = { Origin: "https://magpielocal.com" };
const PRIV = { "x-nf-client-connection-ip": "10.0.0.5" };
const UA = { "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15" };
const geoHdr = (city, st) => ({ "x-nf-geo": JSON.stringify({ city, subdivision: { code: st }, country: { name: "United States" } }) });
const pub = makeClient();
const post = (body, extra) => pub("POST", "/api/page-view", body, Object.assign({}, SITE, PRIV, UA, extra || {}));

// Test event first: stored flagged, invisible everywhere.
await post({ slug: "feedpage", referrer: "", t: 1 }, geoHdr("Nowhere", "ZZ"));
const testKeys = await store.listKeys("pageview:feedpage:");
const testRec = testKeys.length ? await store.get(testKeys[0]) : null;
check("test view stored with the flag", !!testRec && testRec.test === true, JSON.stringify(testRec || {}));

// Real history for feedpage: Austin, Austin, Denver, Austin.
await post({ slug: "feedpage", referrer: "" }, geoHdr("Austin", "TX"));
await new Promise((r) => setTimeout(r, 5));
await post({ slug: "feedpage", referrer: "" }, geoHdr("Austin", "TX"));
await new Promise((r) => setTimeout(r, 5));
await post({ slug: "feedpage", referrer: "" }, geoHdr("Denver", "CO"));
await new Promise((r) => setTimeout(r, 5));
await post({ slug: "feedpage", referrer: "" }, geoHdr("Austin", "TX"));

// Feed gate.
const noTok = await makeClient()("GET", "/api/page-view-feed");
check("feed refuses without the token", noTok.status === 403, String(noTok.status));
const badTok = await makeClient()("GET", "/api/page-view-feed", undefined, { "x-signl-sweep-token": "wrong" });
check("feed refuses a wrong token", badTok.status === 403, String(badTok.status));
const feed = await makeClient()("GET", "/api/page-view-feed", undefined, { "x-signl-sweep-token": "verify-token-321" });
check("feed answers with the token", feed.status === 200 && Array.isArray(feed.data.events), String(feed.status));
const evs = (feed.data.events || []).filter((e) => e.slug === "feedpage");
check("feed shows the 4 real views, test event invisible", evs.length === 4 && evs.every((e) => e.kind === "view"), JSON.stringify(evs.map((e) => e.at)));
check("view 1 flags: first ever + first city",
  evs.length === 4 && evs[0].flags.firstEver === true && evs[0].flags.firstCity === true && evs[0].flags.third === false,
  JSON.stringify(evs[0] && evs[0].flags));
check("view 2 flags: none",
  evs.length === 4 && evs[1].flags.firstEver === false && evs[1].flags.firstCity === false && evs[1].flags.third === false,
  JSON.stringify(evs[1] && evs[1].flags));
check("view 3 flags: third + first city (Denver)",
  evs.length === 4 && evs[2].flags.third === true && evs[2].flags.firstCity === true && evs[2].flags.viewNumber === 3,
  JSON.stringify(evs[2] && evs[2].flags));
check("view 4 flags: none (Austin already seen)",
  evs.length === 4 && evs[3].flags.firstCity === false && evs[3].flags.third === false,
  JSON.stringify(evs[3] && evs[3].flags));

// Since filter keeps full-history flags.
const since = evs.length === 4 ? evs[1].at : "";
const feed2 = await makeClient()("GET", `/api/page-view-feed?since=${encodeURIComponent(since)}`, undefined, { "x-signl-sweep-token": "verify-token-321" });
const evs2 = (feed2.data.events || []).filter((e) => e.slug === "feedpage");
check("since returns only later events, flags still history-true",
  evs2.length === 2 && evs2[0].flags.third === true && evs2[0].flags.firstCity === true,
  JSON.stringify(evs2.map((e) => e.flags)));

// Admin summary: test invisible, locations + lastGeo right.
const admin = makeClient();
check("admin signs in", (await admin("POST", "/api/auth/login", { email: process.env.ADMIN_EMAIL, password: ADMIN_PW })).status === 200);
const res = await admin("GET", "/api/admin/page-views");
const bySlug = Object.fromEntries(((res.data && res.data.pages) || []).map((p) => [p.slug, p]));
const fp = bySlug.feedpage;
check("summary counts only the 4 real views", !!fp && fp.total === 4, JSON.stringify(fp || {}));
check("locations aggregate: Austin TX 3, Denver CO 1, biggest first",
  !!fp && fp.locations.length === 2 && fp.locations[0].label === "Austin, TX" && fp.locations[0].count === 3
  && fp.locations[1].label === "Denver, CO" && fp.locations[1].count === 1,
  JSON.stringify(fp && fp.locations));
check("lastGeo is the newest view's location (Austin)",
  !!fp && fp.lastGeo && fp.lastGeo.city === "Austin", JSON.stringify(fp && fp.lastGeo));

// Core from -319/-320 still holds.
check("bad slug still refused", (await post({ slug: "Bad Slug!" })).status === 400);
check("OPTIONS still 204", (await pub("OPTIONS", "/api/page-view", undefined, SITE)).status === 204);
const anonRead = await makeClient()("GET", "/api/admin/page-views");
check("anonymous admin read still refused", anonRead.status === 401 || anonRead.status === 403, String(anonRead.status));

console.log(`\nverify-build321: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
