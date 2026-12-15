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

check("BUILD_ID is 2026.12.15-407", buildJs.includes('exports.BUILD_ID = "2026.12.15-407"'));
check("shell stamp matches, no stale -395 in shell/build",
  indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-407"')
  && (indexHtml.match(/2026\.12\.15-407/g) || []).length >= 5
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
check("Build -406 server: directory entries carry per-open recent rows, no new store read",
  routerSrc.includes("recent: s ? (s.recent || []) : []"));
check("Build -406 client: per-open detail, toggle, ET time and honesty copy exist",
  appSrc.includes("function adminDirDetail406(")
  && appSrc.includes("function adminDirEntryToggle406(")
  && appSrc.includes("function adminDirOpenRow406(")
  && appSrc.includes("See every open")
  && appSrc.includes("Every time this page was opened")
  && appSrc.includes("Network location (approximate): where their connection appears to be, not necessarily where the person is")
  && appSrc.includes('timeZone: "America/New_York"')
  && appSrc.includes("opened briefly")
  && appSrc.includes("Network: "));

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

// --- C: Build -406 per-open detail (payload + rendered) -------
console.log("== C: Build -406 per-open detail ==");
check("caxton entry carries 5 recent opens, newest first, summary counts unchanged",
  !!cax && Array.isArray(cax.recent) && cax.recent.length === 5 && cax.recent[0].at === caxLast
  && cax.recent.every((v, i) => i === 0 || cax.recent[i - 1].at >= v.at),
  JSON.stringify(cax && cax.recent ? cax.recent.map((v) => v.at) : cax));
check("caxton newest open carries dwell, read flag, geo and org from the summary",
  !!cax && !!cax.recent[0] && cax.recent[0].dwellSec === 240 && cax.recent[0].read === true
  && cax.recent[0].geo && cax.recent[0].geo.city === "Norfolk" && cax.recent[0].geo.region === "VA"
  && cax.recent[0].geo.country === "United States" && cax.recent[0].geo.org === "Comcast Cable",
  JSON.stringify(cax && cax.recent ? cax.recent[0] : null));
check("business and music entries carry their recent opens; unseeded carries an empty list",
  !!biz && Array.isArray(biz.recent) && biz.recent.length === 2
  && !!mus && Array.isArray(mus.recent) && mus.recent.length === 1
  && !!unseeded && Array.isArray(unseeded.recent) && unseeded.recent.length === 0);
// Rendered output: extract the shipped client functions and run
// them on the real payload entry (the -368 extraction pattern).
function extractFn406(src, name) {
  const start = src.indexOf(`function ${name}(`);
  if (start < 0) return "";
  let depth = 0; let end = -1;
  for (let i = src.indexOf("{", start); i < src.length; i += 1) {
    if (src[i] === "{") depth += 1;
    else if (src[i] === "}") { depth -= 1; if (depth === 0) { end = i + 1; break; } }
  }
  return end > start ? src.slice(start, end) : "";
}
const fnNames406 = ["esc", "fmtNum", "pageViewWhen319", "pageViewDwellWords324", "pageViewDevice320", "adminDirWhenET406", "adminDirLoc406", "adminDirDwell406", "adminDirOpenRow406", "adminDirDetail406", "adminDirEntry396"];
const fnSrc406 = fnNames406.map((n) => extractFn406(appSrc, n)).join("\n");
check("render harness extracts every function the directory entry needs", fnSrc406.length > 1500 && fnNames406.every((n) => fnSrc406.includes(`function ${n}(`)), String(fnSrc406.length));
let rendered406 = "";
let renderedZero406 = "";
let renderedNull406 = "";
try {
  const factory = new Function(`${fnSrc406}\nreturn { adminDirEntry396, adminDirDwell406 };`);
  const rendered = factory();
  rendered406 = rendered.adminDirEntry396(cax);
  renderedZero406 = rendered.adminDirEntry396(unseeded);
  renderedNull406 = rendered.adminDirEntry396({ slug: "x", name: "X", url: "https://magpielocal.com/for/x", opens: 1, reads: 1, longestSec: null, lastViewedAt: caxLast, recent: [{ at: caxLast, dwellSec: null, read: true, geo: GEO, ua: UA, referrer: "" }, { at: caxLast, dwellSec: 0, read: false, geo: GEO, ua: UA, referrer: "" }] });
  check("null-dwell open shows its read state with no invented duration, and a 0s open reads opened briefly",
    rendered.adminDirDwell406({ dwellSec: null, read: true }) === "read"
    && rendered.adminDirDwell406({ dwellSec: null, read: false }) === "quick look"
    && rendered.adminDirDwell406({ dwellSec: 0, read: false }) === "opened briefly");
} catch (e) { check("render harness runs", false, String(e && e.message)); }
check("rendered caxton entry shows the detail toggle and the plain heading",
  rendered406.includes("See every open") && rendered406.includes("Every time this page was opened") && rendered406.includes("dir406-detail"));
check("rendered caxton entry shows ET time, duration, read flag, full network location and network org",
  rendered406.includes(" ET") && rendered406.includes("read 4 min") && rendered406.includes("Read")
  && rendered406.includes("Network location (approximate): Norfolk, VA, United States")
  && rendered406.includes("Network: Comcast Cable") && rendered406.includes("iPhone"),
  rendered406.slice(0, 600));
check("rendered detail carries the location and identity honesty lines",
  rendered406.includes("not necessarily where the person is") && rendered406.includes("no name or email is stored"));
check("rendered zero-open entry keeps No opens yet and has no dead detail toggle",
  renderedZero406.includes("No opens yet") && !renderedZero406.includes("See every open"));
check("rendered null-dwell entry invents no duration for that open",
  renderedNull406.includes("<strong>read</strong>") && renderedNull406.includes("opened briefly") && !renderedNull406.includes("read 0 sec"));

console.log(`\nverify-build396: ${passed} passed, ${failed} failed`);
if (failed) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
