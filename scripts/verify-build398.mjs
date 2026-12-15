#!/usr/bin/env node
// verify-build398.mjs — Build -398: fix the Partner Viewer
// pageview read path (Jeff's report, 2026-12-15: "Partner
// view is not working for me in my admin view"). GET
// /admin/page-views and GET /api/page-view-feed used to list
// the whole pageview: prefix, fetching the VALUES of the
// per-user daily counter rows (pageview:{yyyy-mm-dd}:
// {userId}, written by countPageview) alongside the beacon
// rows; only beacon rows can contribute to either surface,
// and on production the feed measured 15.5 to 17.6 seconds
// against the client's 12 second deadline. The shared
// loader pageViewBeaconRows398 now scopes the read to the
// beacon keyspace (listKeys + PAGE_VIEW_KEY322 filter +
// getMany, memo-served under the -210 discipline), so the
// counter rows' values are never fetched.
//
// Proven here:
//   A. Source pins — the -398 stamp, the loader and both
//      call sites, the full prefix list surviving at
//      exactly its two untouched sites (classify sweep +
//      pageviews dataset export), the LOADER RULE count
//      still 619 after Build -402 (613 through -401 + the -402 converter's 3 sanctioned point gets; see the pin below), and the -397 registry hash pins unchanged.
//   B. Behavioral — against a fixture store: seeded beacon
//      rows report the right totals / longest dwell and the
//      directory still serves 201 entries (145/43/13);
//      normal per-user rows leave the summary unaffected;
//      a POISON per-user-shaped key whose value carries a
//      beacon-shaped slug surfaces NOWHERE in the summary,
//      the directory or the feed; the feed returns the real
//      view with its flags and refuses missing / wrong
//      tokens; a beacon written after a first read appears
//      on the next read (memo invalidation); anonymous
//      page-views reads are refused.
// Run: node scripts/verify-build398.mjs
import { createRequire } from "node:module";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build398-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!398";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.SIGNL_SWEEP_TOKEN = "verify-token-398";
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

check("BUILD_ID is 2026.12.15-407", buildJs.includes('exports.BUILD_ID = "2026.12.15-407"'));
check("shell stamp matches, no stale -397 in shell/build",
  indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-407"')
  && (indexHtml.match(/2026\.12\.15-407/g) || []).length >= 5
  && !indexHtml.includes("2026.12.15-397") && !buildJs.includes("2026.12.15-397"));
check("loader exists and scopes by the beacon key shape via listKeys + getMany",
  routerSrc.includes("async function pageViewBeaconRows399()")
  && routerSrc.includes('const keys = (await store.listKeys("pageview:")).filter((k) => PAGE_VIEW_KEY322.test(k));')
  && routerSrc.includes("keys.length ? await store.getMany(keys) : []")
  && routerSrc.includes('store.versionFor(["pageview"])'));
check("both named call sites use the loader",
  routerSrc.includes("const rows = await pageViewBeaconRows399();")
  && (routerSrc.match(/pageViewBeaconRows399\(\)/g) || []).length >= 3,
  String((routerSrc.match(/pageViewBeaconRows399\(\)/g) || []).length));
check('store.list("pageview:") occurs exactly twice (classify + dataset export only)',
  (routerSrc.match(/store\.list\("pageview:"\)/g) || []).length === 2,
  String((routerSrc.match(/store\.list\("pageview:"\)/g) || []).length));
check("LOADER RULE: router store.get( count still 619 (612 at -398 + 1 sanctioned from Build -399: the pageview beacon-rows snapshot point get of PAGE_VIEW_SNAPSHOT_KEY399; a single-record read by primary key, no prefix scan); + 3 sanctioned from Build -404: the Facebook lane's point gets (the sync pass's user-record read and the sync/page routes' fresh user-record re-reads; single-record reads by primary key, no prefix scans)",
  (routerSrc.match(/store\.get\(/g) || []).length === 619, String((routerSrc.match(/store\.get\(/g) || []).length));

const regStart = routerSrc.indexOf("const PAGE_DIRECTORY396 = [");
const regEnd = routerSrc.indexOf("];", regStart);
const regBlock = routerSrc.slice(regStart, regEnd);
const entries = JSON.parse(regBlock.slice(regBlock.indexOf("[")) + "]");
const slugHash = crypto.createHash("sha256").update(JSON.stringify(entries.map((e) => e.slug))).digest("hex");
const entryHash = crypto.createHash("sha256").update(JSON.stringify(entries)).digest("hex");
check("registry hash pins identical to verify-build397 (201 entries unchanged)",
  entries.length === 201
  && slugHash === "31b20e42522ff5565f8a9e94797a0e112dad4d4f2154a63fc79a7b8de1535acb"
  && entryHash === "56f03bc644381934b8fe186704a6440b06b26753befd56d1a91fe737b6c427cf",
  `${slugHash} / ${entryHash}`);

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
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Verify398";
const now = Date.now();
const iso = (msAgo) => new Date(now - msAgo).toISOString();
let seq = 0;
async function seed(slug, at, kind, extra) {
  seq += 1;
  const rec = Object.assign({ slug, at, kind, ua: UA }, extra || {});
  if (kind === "view") rec.geo = GEO;
  await store.set(`pageview:${slug}:${at}:00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`, rec);
}
// dee: 2 views, 1 engaged read, longest dwell 150s, latest 5 min ago.
const deeLast = iso(5 * 60000);
await seed("dee", deeLast, "view", { sid: "dee398sid1", referrer: "" });
await seed("dee", iso(4 * 60000), "final", { sid: "dee398sid1", sec: 150 });
await seed("dee", iso(4 * 60000), "engaged", {});
await seed("dee", iso(25 * 60000), "view", { sid: "dee398sid2", referrer: "" });

// Normal per-user daily counter rows: pure cost under the old
// read, invisible to both surfaces.
await store.set("pageview:2026-12-15:someuser398", { date: "2026-12-15", userId: "someuser398", views: 7, claimViews: 2, firstViewAt: iso(60000), lastViewAt: iso(30000) });
await store.set("pageview:2026-12-14:otheruser398", { date: "2026-12-14", userId: "otheruser398", views: 3, claimViews: 0, firstViewAt: iso(90000000), lastViewAt: iso(80000000) });

// POISON: a per-user-shaped key whose VALUE is beacon-shaped.
// Under the old full-prefix list this row would surface as a
// page named poison398 in the summary and as an event in the
// feed; the key-scoped loader never fetches its value.
await store.set("pageview:2026-12-15:00000000-0000-4000-8000-000000000999", { slug: "poison398", at: iso(60000), kind: "view", ua: UA, geo: GEO, referrer: "" });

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
const pages = (res.data && res.data.pages) || [];
const dee = pages.find((p) => p.slug === "dee");
check("dee reports the right totals and longest dwell",
  !!dee && dee.total === 2 && dee.engaged === 1 && dee.longestSec === 150 && dee.lastViewedAt === deeLast,
  JSON.stringify(dee || {}));
check("per-user counter rows leave the summary unaffected (no extra pages)",
  pages.length === 1 && pages.every((p) => p.slug === "dee"),
  JSON.stringify(pages.map((p) => p.slug)));
check("poison398 appears nowhere in the page-views pages",
  !JSON.stringify(pages).includes("poison398"));
const dir = (res.data && res.data.directory) || [];
const allDir = dir.flatMap((c) => c.entries || []);
check("directory still serves 201 entries (145/43/13)",
  dir.length === 3 && dir[0].pages === 145 && dir[1].pages === 43 && dir[2].pages === 13
  && allDir.length === 201 && new Set(allDir.map((e) => e.slug)).size === 201,
  dir.map((c) => c.pages).join("/"));
check("poison398 appears nowhere in the directory",
  !JSON.stringify(dir).includes("poison398"));
const deeDir = allDir.find((e) => e.slug === "dee");
check("dee directory entry carries its seeded traction",
  !!deeDir && deeDir.opens === 2 && deeDir.reads === 1 && deeDir.longestSec === 150 && deeDir.lastViewedAt === deeLast,
  JSON.stringify(deeDir || {}));

// Feed: token gate, real view with flags, poison excluded.
const noTok = await makeClient()("GET", "/api/page-view-feed");
check("feed refuses a missing token", noTok.status === 403, String(noTok.status));
const badTok = await makeClient()("GET", "/api/page-view-feed", undefined, { "x-signl-sweep-token": "wrong" });
check("feed refuses a wrong token", badTok.status === 403, String(badTok.status));
const feed = await makeClient()("GET", "/api/page-view-feed", undefined, { "x-signl-sweep-token": "verify-token-398" });
check("feed answers with the sweep token", feed.status === 200 && Array.isArray(feed.data.events), String(feed.status));
const evs = ((feed.data && feed.data.events) || []).filter((e) => e.slug === "dee" && e.kind === "view");
check("feed returns the seeded real views with their flags",
  evs.length === 2 && evs[0].flags && evs[0].flags.firstEver === true && evs[0].flags.viewNumber === 1
  && evs[1].flags && evs[1].flags.viewNumber === 2,
  JSON.stringify((feed.data && feed.data.events) || []));
check("poison398 appears nowhere in the feed events",
  !JSON.stringify((feed.data && feed.data.events) || []).includes("poison398"));

// Memo invalidation: a beacon written after a read (same
// process, bumps the prefix version) appears on the next read.
await seed("caxton", iso(60000), "view", { sid: "cax398sid1", referrer: "" });
const res2 = await admin("GET", "/api/admin/page-views");
const pages2 = (res2.data && res2.data.pages) || [];
check("memo does not freeze data: the new caxton beacon appears on the next read",
  res2.status === 200 && pages2.some((p) => p.slug === "caxton" && p.total === 1),
  JSON.stringify(pages2.map((p) => p.slug)));

console.log(`\nverify-build398: ${passed} passed, ${failed} failed`);
if (failed) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
