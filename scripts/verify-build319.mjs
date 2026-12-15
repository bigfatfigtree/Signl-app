#!/usr/bin/env node
// verify-build319.mjs — Build -319: partner page view tracking
// (Jeff, 2026-12-11). The /for/* partner pages and /watch on
// magpielocal.com fire one first-party beacon per load
// (POST /api/page-view); events persist in the store under
// pageview:{slug}:{iso}:{uuid}; Admin gains a Page Views room
// (GET /admin/page-views, stats.view) with one card per page.
//
// Proven here:
//   A. Source pins — the stamp, the beacon endpoint + CORS +
//      slug validation, the read-time aggregate, the gate case
//      + room flags (server and client), the nav doors, the
//      cards view.
//   B. Behavioral — against a fixture store: beacons land as
//      records with slug/timestamp/referrer/UA; bad slugs are
//      refused and write nothing; OPTIONS answers 204 with
//      CORS; the admin aggregate counts totals, last-7-days,
//      last-viewed and the recent list (capped at 25, newest
//      first) across fresh POSTs and seeded older records;
//      anonymous reads are refused.
// Run: node scripts/verify-build319.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build319-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!319";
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
const permsSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/permissions.js"), "utf8");
const appSrc = fs.readFileSync(path.join(root, "public/app.js"), "utf8");

check("BUILD_ID is 2026.12.11-319", buildJs.includes('exports.BUILD_ID = "2026.12.11-319"'));
check("shell stamp matches, no stale -318 in shell/build",
  indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.11-319"')
  && (indexHtml.match(/2026\.12\.11-319/g) || []).length >= 5
  && !indexHtml.includes("2026.12.11-318") && !buildJs.includes("2026.12.11-318"));
check("server: beacon handler + CORS + slug rule exist",
  routerSrc.includes("async function handlePageView(event)")
  && routerSrc.includes("function pageViewCors(event)")
  && routerSrc.includes("PAGE_VIEW_SLUG"));
check("server: beacon dispatch with OPTIONS",
  routerSrc.includes('seg[0] === "page-view"') && routerSrc.includes('if (method === "POST") return handlePageView(event);'));
check("server: beacon writes a pageview record keyed by slug + time",
  routerSrc.includes("pageview:${slug}:${at}:"));
check("server: read-time aggregate helper exists",
  routerSrc.includes("function pageViewsSummary319(") && routerSrc.includes('store.list("pageview:")'));
check("server: admin endpoint exists",
  routerSrc.includes('seg[1] === "page-views" && seg.length === 2 && method === "GET"'));
check("server: gate case for page-views",
  routerSrc.includes('case "page-views": return need("stats.view")'));
check("server: ROOM_FLAGS carries Partner Viewer (renamed in -324)",
  permsSrc.includes('"Partner Viewer": ["stats.view"]'));
check("client: Partner Viewer view + dispatch + rail + menus (renamed in -324)",
  appSrc.includes("function loadAdminPageViews319(")
  && appSrc.includes('if (tab === "Partner Viewer") loadAdminPageViews319();')
  && appSrc.includes('add("b", "eye", "Partner Viewer"')
  && (appSrc.match(/"Partner Viewer", "Who opened the partner pages"/g) || []).length === 2
  && appSrc.includes('"Partner Viewer": ["stats.view"]'));
check("client: summary card hooks present",
  ["total", "last7d", "pages"].every((k) => appSrc.includes(`data-pv319="${k}"`)));
check("client: no em dashes in the -319 view copy",
  !appSrc.slice(appSrc.indexOf("Build -319: Admin Page Views"), appSrc.indexOf("function renderAdmin() {")).includes("—"));
check("server: no em dashes in the -319 router copy",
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

const DAY = 86400000;
const now = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const SITE = { Origin: "https://magpielocal.com", "User-Agent": "VerifyBrowser/1.0 (build319)" };

const pub = makeClient();
const b1 = await pub("POST", "/api/page-view", JSON.stringify({ slug: "gannett", referrer: "https://mail.google.com/" }), Object.assign({ "Content-Type": "text/plain" }, SITE));
check("beacon POST answers 200", b1.status === 200 && b1.data && b1.data.ok === true, String(b1.status));
check("beacon CORS echoes the site origin", b1.headers["Access-Control-Allow-Origin"] === "https://magpielocal.com", JSON.stringify(b1.headers));
let keys = await store.listKeys("pageview:");
check("one pageview record landed", keys.length === 1 && keys[0].startsWith("pageview:gannett:"), keys.join(","));
const rec1 = keys.length ? await store.get(keys[0]) : null;
check("record carries slug, timestamp, referrer, user agent",
  !!rec1 && rec1.slug === "gannett" && typeof rec1.at === "string" && Math.abs(Date.parse(rec1.at) - now) < 120000
  && rec1.referrer === "https://mail.google.com/" && rec1.ua === "VerifyBrowser/1.0 (build319)",
  JSON.stringify(rec1));

await pub("POST", "/api/page-view", { slug: "gannett", referrer: "" }, SITE);
await pub("POST", "/api/page-view", { slug: "watch", referrer: "" }, SITE);
keys = await store.listKeys("pageview:");
check("three records after three beacons", keys.length === 3, String(keys.length));

for (const bad of ["Bad Slug!", "", "../etc", "a".repeat(61), "-leading-dash", "under_score"]) {
  const r = await pub("POST", "/api/page-view", { slug: bad }, SITE);
  check(`bad slug refused (${JSON.stringify(bad).slice(0, 24)})`, r.status === 400, String(r.status));
}
keys = await store.listKeys("pageview:");
check("bad slugs wrote nothing", keys.length === 3, String(keys.length));

const opt = await pub("OPTIONS", "/api/page-view", undefined, SITE);
check("OPTIONS answers 204 with CORS", opt.status === 204 && opt.headers["Access-Control-Allow-Origin"] === "https://magpielocal.com", String(opt.status));

// Seeded history: caxton viewed 10 days ago (x2) and 2 days
// ago (x1); oldpage once 30 days ago; cap 30 fresh views to
// prove the recent list caps at 25.
async function seedView(slug, atMs, i) {
  const at = iso(atMs);
  await store.set(`pageview:${slug}:${at}:00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, { slug, at, referrer: "https://example.com/", ua: "SeedUA" });
}
await seedView("caxton", now - 10 * DAY, 1);
await seedView("caxton", now - 10 * DAY + 60000, 2);
await seedView("caxton", now - 2 * DAY, 3);
await seedView("oldpage", now - 30 * DAY, 1);
for (let i = 0; i < 30; i++) await seedView("cap", now - i * 60000, i);

const anon = makeClient();
const anonRead = await anon("GET", "/api/admin/page-views");
check("anonymous read of page-views is refused", anonRead.status === 401 || anonRead.status === 403, String(anonRead.status));

const admin = makeClient();
const login = await admin("POST", "/api/auth/login", { email: process.env.ADMIN_EMAIL, password: ADMIN_PW });
check("admin signs in", login.status === 200, String(login.status));
const res = await admin("GET", "/api/admin/page-views");
check("page-views answers 200", res.status === 200, String(res.status));
const pages = (res.data && res.data.pages) || [];
const bySlug = Object.fromEntries(pages.map((p) => [p.slug, p]));
check("all five slugs present", ["gannett", "watch", "caxton", "oldpage", "cap"].every((s) => !!bySlug[s]), pages.map((p) => p.slug).join(","));
check("gannett totals: 2 total, 2 in last 7 days",
  !!bySlug.gannett && bySlug.gannett.total === 2 && bySlug.gannett.last7d === 2, JSON.stringify(bySlug.gannett || {}));
check("watch totals: 1 view", !!bySlug.watch && bySlug.watch.total === 1, JSON.stringify(bySlug.watch || {}));
check("caxton totals: 3 total, 1 in last 7 days, last viewed 2 days ago",
  !!bySlug.caxton && bySlug.caxton.total === 3 && bySlug.caxton.last7d === 1
  && Math.abs(Date.parse(bySlug.caxton.lastViewedAt) - (now - 2 * DAY)) < 5000,
  JSON.stringify(bySlug.caxton || {}));
check("caxton recent list is newest first",
  !!bySlug.caxton && bySlug.caxton.recent.length === 3
  && bySlug.caxton.recent[0].at > bySlug.caxton.recent[1].at && bySlug.caxton.recent[1].at > bySlug.caxton.recent[2].at,
  JSON.stringify((bySlug.caxton || {}).recent || []));
check("oldpage: 1 total, 0 in last 7 days",
  !!bySlug.oldpage && bySlug.oldpage.total === 1 && bySlug.oldpage.last7d === 0, JSON.stringify(bySlug.oldpage || {}));
check("cap: recent list capped at 25 of 30",
  !!bySlug.cap && bySlug.cap.total === 30 && bySlug.cap.recent.length === 25, JSON.stringify({ total: (bySlug.cap || {}).total, recent: ((bySlug.cap || {}).recent || []).length }));
check("pages sort most recently viewed first",
  pages.length === 5 && (pages[0].slug === "gannett" || pages[0].slug === "watch" || pages[0].slug === "cap") && pages[pages.length - 1].slug === "oldpage",
  pages.map((p) => p.slug).join(","));

console.log(`\nverify-build319: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
