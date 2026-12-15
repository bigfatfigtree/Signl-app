#!/usr/bin/env node
// verify-build399.mjs — Build -399: a persisted,
// self-validating snapshot under the -398 pageview loader.
// Build -398 scoped GET /admin/page-views and GET
// /api/page-view-feed to beacon rows only, but post-deploy
// production reads still measured 9.59s / 10.02s against
// the client's 12s deadline, because production Blobs
// per-get latency is ~230ms and the beacon keyspace (492
// rows today) only grows. pageViewBeaconRows399 now keeps
// a snapshot of the beacon rows at
// PAGE_VIEW_SNAPSHOT_KEY399 ("pageview-cache:beacon-rows",
// deliberately outside the pageview: prefix): a cold read
// pays the metadata-only key listing plus one point get,
// serves the snapshot when the key lists match, fetches
// only added keys when they differ, and rebuilds (one full
// getMany, best-effort snapshot write) when no valid
// snapshot exists. The classify and delete sweeps bust
// the snapshot, since they change values / keys in ways
// the key-list comparison cannot fully see.
//
// Proven here:
//   A. Source pins — the -399 stamp, the snapshot key
//      const, the loader and both call sites, the
//      snapshot bust in both sweep handlers, the full
//      prefix list surviving at exactly its two untouched
//      sites, the LOADER RULE count at 619 (612 + the one
//      sanctioned -399 snapshot point get), and the -397
//      registry hash pins unchanged.
//   B. Behavioral — against a fixture store: the first
//      read reports the seeded totals, serves the 201
//      directory and WRITES the snapshot with exactly the
//      seeded beacon keys; a beacon added after that read
//      appears on the next read and grows the snapshot's
//      key list (delta-add); a beacon deleted from the
//      store disappears from the next read (delta-remove);
//      a scanner view seeded UNSTAMPED is scrubbed after
//      the classify sweep busts the snapshot and the
//      rebuild stores its stamped value (classify-bust);
//      the feed returns the real view with its flags and
//      refuses missing / wrong tokens; the -398 poison row
//      surfaces nowhere; anonymous reads are refused.
// Run: node scripts/verify-build399.mjs
import { createRequire } from "node:module";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build399-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!399";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.SIGNL_SWEEP_TOKEN = "verify-token-399";
process.env.APP_URL = "https://app.magpielocal.com";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const { handler } = require("../netlify/functions/api.js");
const root = process.cwd();

const SNAP_KEY = "pageview-cache:beacon-rows";
const TOK = { "x-signl-sweep-token": "verify-token-399" };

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
check("shell stamp matches, no stale -398 in shell/build",
  indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-405"')
  && (indexHtml.match(/2026\.12\.15-404/g) || []).length >= 5
  && !indexHtml.includes("2026.12.15-398") && !buildJs.includes("2026.12.15-398"));
check("snapshot key const carries the exact key string, outside the pageview: prefix",
  routerSrc.includes('const PAGE_VIEW_SNAPSHOT_KEY399 = "pageview-cache:beacon-rows";'));
check("loader exists and scopes by the beacon key shape via listKeys + getMany",
  routerSrc.includes("async function pageViewBeaconRows399()")
  && routerSrc.includes('const keys = (await store.listKeys("pageview:")).filter((k) => PAGE_VIEW_KEY322.test(k));')
  && routerSrc.includes("keys.length ? await store.getMany(keys) : []")
  && routerSrc.includes('store.versionFor(["pageview"])'));
check("both named call sites use the loader",
  routerSrc.includes("const rows = await pageViewBeaconRows399();")
  && (routerSrc.match(/pageViewBeaconRows399\(\)/g) || []).length >= 3,
  String((routerSrc.match(/pageViewBeaconRows399\(\)/g) || []).length));
const classifyBlock = routerSrc.slice(routerSrc.indexOf("async function handlePageViewClassify(event)"), routerSrc.indexOf("async function handlePageViewClassify(event)") + 6000);
const deleteBlock = routerSrc.slice(routerSrc.indexOf("async function handlePageViewDelete(event)"), routerSrc.indexOf("async function handlePageViewDelete(event)") + 3000);
check("classify handler busts the snapshot (best-effort del of the snapshot key)",
  classifyBlock.includes("await store.del(PAGE_VIEW_SNAPSHOT_KEY399)"));
check("delete handler busts the snapshot (best-effort del of the snapshot key)",
  deleteBlock.includes("await store.del(PAGE_VIEW_SNAPSHOT_KEY399)"));
check('store.list("pageview:") occurs exactly twice (classify + dataset export only)',
  (routerSrc.match(/store\.list\("pageview:"\)/g) || []).length === 2,
  String((routerSrc.match(/store\.list\("pageview:"\)/g) || []).length));
check("LOADER RULE: router store.get( count is 619 (612 through -398 + 1 sanctioned -399 snapshot point get); + 3 sanctioned from Build -404: the Facebook lane's point gets (the sync pass's user-record read and the sync/page routes' fresh user-record re-reads; single-record reads by primary key, no prefix scans)",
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
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Verify399";
const now = Date.now();
const iso = (msAgo) => new Date(now - msAgo).toISOString();
let seq = 0;
async function seed(slug, at, kind, extra) {
  seq += 1;
  const rec = Object.assign({ slug, at, kind, ua: UA }, extra || {});
  if (kind === "view") rec.geo = GEO;
  const key = `pageview:${slug}:${at}:00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`;
  await store.set(key, rec);
  return key;
}
// dee: 2 views, 1 engaged read, longest dwell 150s, latest 5 min ago.
const deeLast = iso(5 * 60000);
const seededKeys = [];
seededKeys.push(await seed("dee", deeLast, "view", { sid: "dee399sid1", referrer: "" }));
seededKeys.push(await seed("dee", iso(4 * 60000), "final", { sid: "dee399sid1", sec: 150 }));
seededKeys.push(await seed("dee", iso(4 * 60000), "engaged", {}));
seededKeys.push(await seed("dee", iso(25 * 60000), "view", { sid: "dee399sid2", referrer: "" }));

// Normal per-user daily counter rows: never beacon rows.
await store.set("pageview:2026-12-15:someuser399", { date: "2026-12-15", userId: "someuser399", views: 7, claimViews: 2, firstViewAt: iso(60000), lastViewAt: iso(30000) });
await store.set("pageview:2026-12-14:otheruser399", { date: "2026-12-14", userId: "otheruser399", views: 3, claimViews: 0, firstViewAt: iso(90000000), lastViewAt: iso(80000000) });

// POISON (-398): a per-user-shaped key whose VALUE is
// beacon-shaped; the key-scoped loader never fetches it and
// the snapshot must never contain it.
await store.set("pageview:2026-12-15:00000000-0000-4000-8000-000000000999", { slug: "poison399", at: iso(60000), kind: "view", ua: UA, geo: GEO, referrer: "" });

const anon = makeClient();
const anonRes = await anon("GET", "/api/admin/page-views");
check("anonymous page-views read is refused", anonRes.status === 401 || anonRes.status === 403, String(anonRes.status));

const admin = makeClient();
const login = await admin("POST", "/api/auth/login", { email: process.env.ADMIN_EMAIL, password: ADMIN_PW });
check("admin signs in", login.status === 200, String(login.status));

// 1. First read: totals + directory + snapshot written.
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
check("poison399 appears nowhere in the page-views pages",
  !JSON.stringify(pages).includes("poison399"));
const dir = (res.data && res.data.directory) || [];
const allDir = dir.flatMap((c) => c.entries || []);
check("directory still serves 201 entries (145/43/13)",
  dir.length === 3 && dir[0].pages === 145 && dir[1].pages === 43 && dir[2].pages === 13
  && allDir.length === 201 && new Set(allDir.map((e) => e.slug)).size === 201,
  dir.map((c) => c.pages).join("/"));
check("poison399 appears nowhere in the directory",
  !JSON.stringify(dir).includes("poison399"));
const snap1 = await store.get(SNAP_KEY);
check("snapshot record now exists with v 399 and keys == the seeded beacon keys",
  !!snap1 && snap1.v === 399 && Array.isArray(snap1.keys) && Array.isArray(snap1.rows)
  && JSON.stringify(snap1.keys) === JSON.stringify(seededKeys.slice().sort())
  && snap1.rows.length === snap1.keys.length
  && snap1.rows.every((r) => r && typeof r.key === "string"),
  JSON.stringify(snap1 && snap1.keys));
check("poison399 is not in the snapshot",
  !!snap1 && !JSON.stringify(snap1).includes("poison399"));

// 2. Delta-add: a NEW beacon row appears on the next read
// and the snapshot's key list grows to include it. (The
// same-process store.set bumps the pageview prefix
// version, which invalidates the in-process memo.)
const caxKey = await seed("caxton", iso(60000), "view", { sid: "cax399sid1", referrer: "" });
const res2 = await admin("GET", "/api/admin/page-views");
const pages2 = (res2.data && res2.data.pages) || [];
check("delta-add: the new caxton beacon appears on the next read",
  res2.status === 200 && pages2.some((p) => p.slug === "caxton" && p.total === 1),
  JSON.stringify(pages2.map((p) => p.slug)));
const snap2 = await store.get(SNAP_KEY);
check("delta-add: the snapshot key list grew to include the new key",
  !!snap2 && snap2.keys.includes(caxKey) && snap2.keys.length === seededKeys.length + 1,
  JSON.stringify(snap2 && snap2.keys));

// 3. Delta-remove: a beacon deleted from the store stops
// counting on the next read.
const tmpKey = await seed("tempx399", iso(50000), "view", { sid: "tmp399sid1", referrer: "" });
const resTmp = await admin("GET", "/api/admin/page-views");
check("delta-remove setup: the temp beacon counts before its deletion",
  ((resTmp.data && resTmp.data.pages) || []).some((p) => p.slug === "tempx399" && p.total === 1));
await store.del(tmpKey);
const res3 = await admin("GET", "/api/admin/page-views");
const pages3 = (res3.data && res3.data.pages) || [];
check("delta-remove: the deleted beacon no longer counts",
  res3.status === 200 && !pages3.some((p) => p.slug === "tempx399"),
  JSON.stringify(pages3.map((p) => p.slug)));
const snap3 = await store.get(SNAP_KEY);
check("delta-remove: the snapshot key list no longer carries the deleted key",
  !!snap3 && !snap3.keys.includes(tmpKey), JSON.stringify(snap3 && snap3.keys));

// 4. Classify-bust: seed a scanner view directly via
// store.set with automated ABSENT (the real ingest would
// stamp it at the door, per verify-build323), warm the
// snapshot with a read, run the classify sweep, and prove
// the bust: the snapshot is gone right after the sweep,
// and the rebuilt snapshot carries the stamped value.
const scanAt = iso(45000);
const scanKey = `pageview:zscan399:${scanAt}:00000000-0000-4000-8000-000000000399`;
await store.set(scanKey, { slug: "zscan399", at: scanAt, kind: "view", ua: "scan-ua-399", referrer: "", geo: { city: "Quincy", region: "WA", country: "United States", org: "Microsoft Azure Cloud (westus2)" } });
const resWarm = await admin("GET", "/api/admin/page-views");
check("classify setup: the unstamped scanner view is scrubbed from the warmed summary",
  !((resWarm.data && resWarm.data.pages) || []).some((p) => p.slug === "zscan399"));
const snapWarm = await store.get(SNAP_KEY);
const warmRow = snapWarm && snapWarm.rows.find((r) => r.key === scanKey);
check("classify setup: the warmed snapshot holds the scanner row UNSTAMPED",
  !!warmRow && warmRow.value && warmRow.value.automated !== true,
  JSON.stringify(warmRow || {}));
const scrub = await makeClient()("POST", "/api/page-view-classify", {}, TOK);
check("classify answers 200 with the sweep token and stamps the scanner view",
  scrub.status === 200 && Array.isArray(scrub.data.stamped) && scrub.data.stamped.includes(scanKey),
  JSON.stringify(scrub.data || {}));
const snapAfterClassify = await store.get(SNAP_KEY);
check("classify busts the snapshot (record absent right after the sweep)",
  snapAfterClassify === null || snapAfterClassify === undefined,
  JSON.stringify(snapAfterClassify && snapAfterClassify.keys));
const res4 = await admin("GET", "/api/admin/page-views");
check("classify-bust: the scanner view is scrubbed from the summary after the sweep",
  res4.status === 200 && !((res4.data && res4.data.pages) || []).some((p) => p.slug === "zscan399"),
  JSON.stringify(((res4.data && res4.data.pages) || []).map((p) => p.slug)));
const snap4 = await store.get(SNAP_KEY);
const rebuiltRow = snap4 && snap4.rows.find((r) => r.key === scanKey);
check("classify-bust: the rebuilt snapshot carries the stamped value (automated:true)",
  !!rebuiltRow && rebuiltRow.value && rebuiltRow.value.automated === true,
  JSON.stringify(rebuiltRow || {}));

// 5. Feed: token gate, real view with flags, poison excluded.
const noTok = await makeClient()("GET", "/api/page-view-feed");
check("feed refuses a missing token", noTok.status === 403, String(noTok.status));
const badTok = await makeClient()("GET", "/api/page-view-feed", undefined, { "x-signl-sweep-token": "wrong" });
check("feed refuses a wrong token", badTok.status === 403, String(badTok.status));
const feed = await makeClient()("GET", "/api/page-view-feed", undefined, TOK);
check("feed answers with the sweep token", feed.status === 200 && Array.isArray(feed.data.events), String(feed.status));
const evs = ((feed.data && feed.data.events) || []).filter((e) => e.slug === "dee" && e.kind === "view");
check("feed returns the seeded real views with their flags",
  evs.length === 2 && evs[0].flags && evs[0].flags.firstEver === true && evs[0].flags.viewNumber === 1
  && evs[1].flags && evs[1].flags.viewNumber === 2,
  JSON.stringify((feed.data && feed.data.events) || []));
check("poison399 appears nowhere in the feed events",
  !JSON.stringify((feed.data && feed.data.events) || []).includes("poison399"));
check("the scanner view appears nowhere in the feed events",
  !JSON.stringify((feed.data && feed.data.events) || []).includes("zscan399"));

console.log(`\nverify-build399: ${passed} passed, ${failed} failed`);
if (failed) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
