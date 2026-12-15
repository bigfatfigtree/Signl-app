#!/usr/bin/env node
// verify-build396.mjs — Build -396: the Outreach directory in
// Admin > Partner Viewer (Jeff, 2026-12-14). One place listing
// everyone Magpie is reaching out to, grouped by category
// (Partners, Businesses, Music with Labels / Managers inside
// Music), each row with the live page link and its traction.
//
// Proven here:
//   A. Source pins — the stamp, the static registry (201
//      entries: 145 partners, 43 businesses, 13 music, music
//      groups 6 Labels / 7 Managers), the directory merge
//      function, the endpoint field, the LOADER RULE count
//      unchanged (no new store reads), and the client section
//      + toggle function + both render paths.
//   B. Behavioral — against a fixture store seeded with
//      pageview records for one partner slug (caxton, the
//      most opens), one business slug (biz-cafe-babu-...) and
//      one music slug (music-dualtone-...): GET
//      /admin/page-views as admin returns a directory with all
//      201 entries exactly once, the category counts and
//      music group counts, the seeded traction merged onto
//      the right entries, unseeded entries at zero, the
//      seeded partner sorted first in Partners, the tracking
//      field still present, and anonymous reads refused.
// Run: node scripts/verify-build396.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build396-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!396";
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

check("BUILD_ID is 2026.12.15-405", buildJs.includes('exports.BUILD_ID = "2026.12.15-405"'));
check("shell stamp matches, no stale -395 in shell/build",
  indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-405"')
  && (indexHtml.match(/2026\.12\.15-404/g) || []).length >= 5
  && !indexHtml.includes("2026.12.14-395") && !buildJs.includes("2026.12.14-395"));
check("server: static registry + merge function exist",
  routerSrc.includes("const PAGE_DIRECTORY396 = [")
  && routerSrc.includes("function pageDirectory396(summaryPages)")
  && routerSrc.includes('url: "https://magpielocal.com/for/" + e.slug'));
const regBlock = routerSrc.slice(routerSrc.indexOf("const PAGE_DIRECTORY396 = ["), routerSrc.indexOf("];", routerSrc.indexOf("const PAGE_DIRECTORY396 = [")));
const countInReg = (s) => (regBlock.match(new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")) || []).length;
check("registry holds 201 entries (145 partners, 43 businesses, 13 music)",
  countInReg('"cat": "partner"') === 145 && countInReg('"cat": "business"') === 43 && countInReg('"cat": "music"') === 13,
  `partner=${countInReg('"cat": "partner"')} business=${countInReg('"cat": "business"')} music=${countInReg('"cat": "music"')}`);
check("registry music groups are 6 Labels and 7 Managers",
  countInReg('"group": "Labels"') === 6 && countInReg('"group": "Managers"') === 7,
  `labels=${countInReg('"group": "Labels"')} managers=${countInReg('"group": "Managers"')}`);
check("server: endpoint carries the directory, pages and tracking untouched beside it",
  routerSrc.includes("directory: pageDirectory396(pages)")
  && routerSrc.includes("const pages = pageViewsSummary319(rows, Date.now());")
  && routerSrc.includes("tracking: await pageTrackingState394()"));
check("LOADER RULE: router store.get( count still 619 (612 through -398 + 1 sanctioned from Build -399: the pageview beacon-rows snapshot point get of PAGE_VIEW_SNAPSHOT_KEY399; a single-record read by primary key, no prefix scan); + 3 sanctioned from Build -404: the Facebook lane's point gets (the sync pass's user-record read and the sync/page routes' fresh user-record re-reads; single-record reads by primary key, no prefix scans)",
  (routerSrc.match(/store\.get\(/g) || []).length === 619, String((routerSrc.match(/store\.get\(/g) || []).length));
check("client: directory section + toggle + zero state exist",
  appSrc.includes("Outreach directory")
  && appSrc.includes("function adminDirectoryHtml396(")
  && appSrc.includes("function adminDirEntry396(")
  && appSrc.includes("function adminDirToggle396(")
  && appSrc.includes("No opens yet")
  && appSrc.includes("Everyone Magpie has built a page for, grouped by who they are"));
check("client: directory renders in BOTH the normal and the no-pages-yet paths",
  (appSrc.match(/adminDirectoryHtml396\(d\)/g) || []).length >= 2,
  String((appSrc.match(/adminDirectoryHtml396\(d\)/g) || []).length));
check("client: music subheads are Labels and Managers",
  appSrc.includes('["Labels", "Managers"]'));
check("client: no em dashes in the -396 directory copy",
  !appSrc.slice(appSrc.indexOf("Build -396: the Outreach directory"), appSrc.indexOf("function pageViewToggle319(")).includes("—"));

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

// Seed pageview records directly in the fixture store, the
// shape the beacon writes (view + session final carrying the
// dwell seconds + engaged events), with a realistic
// residential geo so the -323 automated scrub keeps them.
const GEO = { city: "Norfolk", region: "VA", country: "United States", org: "Comcast Cable" };
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Verify396";
const now = Date.now();
const iso = (msAgo) => new Date(now - msAgo).toISOString();
let seq = 0;
async function seed(slug, at, kind, extra) {
  seq += 1;
  const rec = Object.assign({ slug, at, kind, ua: UA }, extra || {});
  if (kind === "view") rec.geo = GEO;
  await store.set(`pageview:${slug}:${at}:00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`, rec);
}
// caxton (partner): 5 opens, longest dwell 240s, 2 engaged reads, latest open 10 min ago.
const caxLast = iso(10 * 60000);
for (let i = 0; i < 5; i += 1) {
  const at = iso((10 + i * 30) * 60000);
  const sid = `cax396sid${i + 1}`;
  await seed("caxton", at, "view", { sid, referrer: "" });
  if (i === 0) await seed("caxton", iso(9 * 60000), "final", { sid, sec: 240 });
  if (i === 1) await seed("caxton", iso(39 * 60000), "final", { sid, sec: 45 });
}
await seed("caxton", iso(9 * 60000), "engaged", {});
await seed("caxton", iso(39 * 60000), "engaged", {});
// biz-cafe-babu (business): 2 opens, longest dwell 90s, 1 engaged read, latest 2h ago.
const bizLast = iso(120 * 60000);
await seed("biz-cafe-babu-9z6bxn953236", bizLast, "view", { sid: "bab396sid1", referrer: "" });
await seed("biz-cafe-babu-9z6bxn953236", iso(119 * 60000), "final", { sid: "bab396sid1", sec: 90 });
await seed("biz-cafe-babu-9z6bxn953236", iso(180 * 60000), "view", { sid: "bab396sid2", referrer: "" });
await seed("biz-cafe-babu-9z6bxn953236", iso(119 * 60000), "engaged", {});
// music-dualtone (music, Labels): 1 open, dwell 30s, no engaged reads, 3h ago.
const musLast = iso(180 * 60000);
await seed("music-dualtone-lrc17xlysovm", musLast, "view", { sid: "dua396sid1", referrer: "" });
await seed("music-dualtone-lrc17xlysovm", iso(179 * 60000), "final", { sid: "dua396sid1", sec: 30 });

const anon = makeClient();
const anonRes = await anon("GET", "/api/admin/page-views");
check("anonymous page-views read is refused", anonRes.status === 401 || anonRes.status === 403, String(anonRes.status));

const admin = makeClient();
const login = await admin("POST", "/api/auth/login", { email: process.env.ADMIN_EMAIL, password: ADMIN_PW });
check("admin signs in", login.status === 200, String(login.status));
const res = await admin("GET", "/api/admin/page-views");
check("page-views answers 200 with pages, tracking and directory",
  res.status === 200 && Array.isArray(res.data.pages) && !!res.data.tracking && Array.isArray(res.data.directory),
  String(res.status));

const dir = res.data.directory || [];
check("directory categories ride in the fixed order Partners, Businesses, Music",
  dir.length === 3 && dir[0].cat === "partner" && dir[0].label === "Partners"
  && dir[1].cat === "business" && dir[1].label === "Businesses"
  && dir[2].cat === "music" && dir[2].label === "Music",
  dir.map((c) => c.cat).join(","));
check("category page counts are 145 / 43 / 13",
  dir[0].pages === 145 && dir[1].pages === 43 && dir[2].pages === 13,
  dir.map((c) => c.pages).join("/"));
const all = dir.flatMap((c) => c.entries || []);
check("all 201 entries appear exactly once",
  all.length === 201 && new Set(all.map((e) => e.slug)).size === 201, String(all.length));
const music = dir[2].entries || [];
check("music groups are 6 Labels and 7 Managers, and only music entries carry a group",
  music.filter((e) => e.group === "Labels").length === 6
  && music.filter((e) => e.group === "Managers").length === 7
  && all.filter((e) => e.slug.startsWith("music-")).every((e) => e.group === "Labels" || e.group === "Managers")
  && [...dir[0].entries, ...dir[1].entries].every((e) => e.group === null));
check("category open totals merge the seeded opens (5 / 2 / 1)",
  dir[0].opens === 5 && dir[1].opens === 2 && dir[2].opens === 1,
  dir.map((c) => c.opens).join("/"));

const cax = (dir[0].entries || []).find((e) => e.slug === "caxton");
check("caxton carries its seeded traction",
  !!cax && cax.opens === 5 && cax.reads === 2 && cax.longestSec === 240 && cax.lastViewedAt === caxLast
  && cax.url === "https://magpielocal.com/for/caxton" && cax.name === "Caxton",
  JSON.stringify(cax || {}));
const biz = (dir[1].entries || []).find((e) => e.slug === "biz-cafe-babu-9z6bxn953236");
check("Cafe Babu carries its seeded traction",
  !!biz && biz.opens === 2 && biz.reads === 1 && biz.longestSec === 90 && biz.lastViewedAt === bizLast && biz.name === "Cafe Babu",
  JSON.stringify(biz || {}));
const mus = music.find((e) => e.slug === "music-dualtone-lrc17xlysovm");
check("Dualtone carries its seeded traction and its Labels group",
  !!mus && mus.opens === 1 && mus.reads === 0 && mus.longestSec === 30 && mus.lastViewedAt === musLast && mus.group === "Labels",
  JSON.stringify(mus || {}));
const unseeded = (dir[0].entries || []).find((e) => e.slug === "6amcity");
check("an unseeded entry sits at the zero state",
  !!unseeded && unseeded.opens === 0 && unseeded.reads === 0 && unseeded.longestSec === null && unseeded.lastViewedAt === null,
  JSON.stringify(unseeded || {}));
check("the seeded partner sorts first in Partners (most traction first)",
  (dir[0].entries || [])[0] && dir[0].entries[0].slug === "caxton");
const restSorted = (dir[0].entries || []).slice(1);
check("zero-open partners behind it sort by name A to Z",
  restSorted.every((e, i) => i === 0 || restSorted[i - 1].name <= e.name));
check("the seeded business and music entries sort first in their categories too",
  (dir[1].entries || [])[0] && dir[1].entries[0].slug === "biz-cafe-babu-9z6bxn953236"
  && music[0] && music[0].slug === "music-dualtone-lrc17xlysovm");

console.log(`\nverify-build396: ${passed} passed, ${failed} failed`);
if (failed) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
