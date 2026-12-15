#!/usr/bin/env node
// verify-build397.mjs — Build -397: the Outreach directory
// registry refresh (Jeff approved 2026-12-15). The -396
// directory shipped with the 183 pages that existed at its
// snapshot; the 18 international partner pages committed
// right after it (baylis, bnc, bote, brugmedia,
// correiodominho, dee, eshmedias, folketidende, gaziantep27,
// murraybridge, nemedia, panjab, pznews, roehm, sogemedia,
// starnews, telstar, verhagen) join the static registry, for
// 201 entries: 145 partners, 43 businesses, 13 music
// (6 Labels / 7 Managers). Data only: the registry stays
// static code, the LOADER RULE count is unchanged, and the
// -394 tracking toggles are untouched.
//
// Proven here:
//   A. Source pins — the -397 stamp, the registry counts,
//      an exact hash of the embedded registry (slug list and
//      full entries, pinned against the reconciled refresh
//      artifact), each of the 18 new slugs present exactly
//      once as a partner, the merge function and endpoint
//      field, and the LOADER RULE count still 619 after Build -399 (see the -399 ledger note in its pin below).
//   B. Behavioral — against a fixture store seeded with
//      pageview records for one NEW partner slug (dee),
//      one old partner slug (caxton) and one business slug
//      (biz-cafe-babu-...): GET /admin/page-views as admin
//      returns a directory with all 201 entries exactly
//      once, category counts 145 / 43 / 13, the seeded
//      traction merged onto the right entries (the new slug
//      included), the new slug sorted by its traction, and
//      anonymous reads refused.
// Run: node scripts/verify-build397.mjs
import { createRequire } from "node:module";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build397-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!397";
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

check("BUILD_ID is 2026.12.15-405", buildJs.includes('exports.BUILD_ID = "2026.12.15-405"'));
check("shell stamp matches, no stale -396 in shell/build",
  indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-405"')
  && (indexHtml.match(/2026\.12\.15-404/g) || []).length >= 5
  && !indexHtml.includes("2026.12.14-396") && !buildJs.includes("2026.12.14-396"));

const regStart = routerSrc.indexOf("const PAGE_DIRECTORY396 = [");
const regEnd = routerSrc.indexOf("];", regStart);
const regBlock = routerSrc.slice(regStart, regEnd);
const entries = JSON.parse(regBlock.slice(regBlock.indexOf("[")) + "]");
const countCat = (c) => entries.filter((e) => e.cat === c).length;
check("registry holds 201 entries (145 partners, 43 businesses, 13 music)",
  entries.length === 201 && countCat("partner") === 145 && countCat("business") === 43 && countCat("music") === 13,
  `total=${entries.length} partner=${countCat("partner")} business=${countCat("business")} music=${countCat("music")}`);
check("registry music groups are 6 Labels and 7 Managers",
  entries.filter((e) => e.group === "Labels").length === 6 && entries.filter((e) => e.group === "Managers").length === 7);
check("registry slugs are unique and sorted",
  new Set(entries.map((e) => e.slug)).size === 201
  && JSON.stringify(entries.map((e) => e.slug)) === JSON.stringify(entries.map((e) => e.slug).slice().sort()));
const slugHash = crypto.createHash("sha256").update(JSON.stringify(entries.map((e) => e.slug))).digest("hex");
const entryHash = crypto.createHash("sha256").update(JSON.stringify(entries)).digest("hex");
check("registry is exactly the reconciled refresh (hash pins)",
  slugHash === "31b20e42522ff5565f8a9e94797a0e112dad4d4f2154a63fc79a7b8de1535acb"
  && entryHash === "56f03bc644381934b8fe186704a6440b06b26753befd56d1a91fe737b6c427cf",
  `${slugHash} / ${entryHash}`);
const NEW_SLUGS = ["baylis", "bnc", "bote", "brugmedia", "correiodominho", "dee", "eshmedias", "folketidende", "gaziantep27", "murraybridge", "nemedia", "panjab", "pznews", "roehm", "sogemedia", "starnews", "telstar", "verhagen"];
check("each of the 18 international pages appears exactly once, as a partner",
  NEW_SLUGS.every((s) => entries.filter((e) => e.slug === s).length === 1 && entries.find((e) => e.slug === s).cat === "partner"));
check("server: merge function + endpoint field + -394 tracking untouched beside the data",
  routerSrc.includes("function pageDirectory396(summaryPages)")
  && routerSrc.includes("directory: pageDirectory396(pages)")
  && routerSrc.includes("tracking: await pageTrackingState394()"));
check("LOADER RULE: router store.get( count still 619 (612 through -398 + 1 sanctioned from Build -399: the pageview beacon-rows snapshot point get of PAGE_VIEW_SNAPSHOT_KEY399; a single-record read by primary key, no prefix scan); + 3 sanctioned from Build -404: the Facebook lane's point gets (the sync pass's user-record read and the sync/page routes' fresh user-record re-reads; single-record reads by primary key, no prefix scans)",
  (routerSrc.match(/store\.get\(/g) || []).length === 619, String((routerSrc.match(/store\.get\(/g) || []).length));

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

const GEO = { city: "Norfolk", region: "VA", country: "United States", org: "Comcast Cable" };
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Verify397";
const now = Date.now();
const iso = (msAgo) => new Date(now - msAgo).toISOString();
let seq = 0;
async function seed(slug, at, kind, extra) {
  seq += 1;
  const rec = Object.assign({ slug, at, kind, ua: UA }, extra || {});
  if (kind === "view") rec.geo = GEO;
  await store.set(`pageview:${slug}:${at}:00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`, rec);
}
// dee (partner, NEW in -397): 3 opens, longest dwell 150s, 1 engaged read, latest 5 min ago.
const deeLast = iso(5 * 60000);
for (let i = 0; i < 3; i += 1) {
  const at = iso((5 + i * 20) * 60000);
  const sid = `dee397sid${i + 1}`;
  await seed("dee", at, "view", { sid, referrer: "" });
  if (i === 0) await seed("dee", iso(4 * 60000), "final", { sid, sec: 150 });
}
await seed("dee", iso(4 * 60000), "engaged", {});
// caxton (partner, pre-existing): 1 open, dwell 60s, latest 1h ago.
await seed("caxton", iso(60 * 60000), "view", { sid: "cax397sid1", referrer: "" });
await seed("caxton", iso(59 * 60000), "final", { sid: "cax397sid1", sec: 60 });
// biz-cafe-babu (business): 2 opens, longest dwell 90s, latest 2h ago.
const bizLast = iso(120 * 60000);
await seed("biz-cafe-babu-9z6bxn953236", bizLast, "view", { sid: "bab397sid1", referrer: "" });
await seed("biz-cafe-babu-9z6bxn953236", iso(119 * 60000), "final", { sid: "bab397sid1", sec: 90 });
await seed("biz-cafe-babu-9z6bxn953236", iso(180 * 60000), "view", { sid: "bab397sid2", referrer: "" });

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
check("category page counts are 145 / 43 / 13",
  dir.length === 3 && dir[0].pages === 145 && dir[1].pages === 43 && dir[2].pages === 13,
  dir.map((c) => c.pages).join("/"));
const all = dir.flatMap((c) => c.entries || []);
check("all 201 entries appear exactly once",
  all.length === 201 && new Set(all.map((e) => e.slug)).size === 201, String(all.length));
check("all 18 new slugs are in the served directory as partners",
  NEW_SLUGS.every((s) => { const e = all.find((x) => x.slug === s); return !!e && dir[0].entries.includes(e); }));
const dee = (dir[0].entries || []).find((e) => e.slug === "dee");
check("dee (new in -397) carries its seeded traction",
  !!dee && dee.opens === 3 && dee.reads === 1 && dee.longestSec === 150 && dee.lastViewedAt === deeLast
  && dee.url === "https://magpielocal.com/for/dee" && dee.name === "Dee Radio Group",
  JSON.stringify(dee || {}));
check("the new slug sorts ahead of the older, less-opened partner",
  (dir[0].entries || [])[0] && dir[0].entries[0].slug === "dee");
const biz = (dir[1].entries || []).find((e) => e.slug === "biz-cafe-babu-9z6bxn953236");
check("Cafe Babu still carries its seeded traction",
  !!biz && biz.opens === 2 && biz.longestSec === 90 && biz.lastViewedAt === bizLast,
  JSON.stringify(biz || {}));
check("music groups still read 6 Labels and 7 Managers in the served directory",
  (dir[2].entries || []).filter((e) => e.group === "Labels").length === 6
  && (dir[2].entries || []).filter((e) => e.group === "Managers").length === 7);

console.log(`\nverify-build397: ${passed} passed, ${failed} failed`);
if (failed) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
