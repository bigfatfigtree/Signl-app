#!/usr/bin/env node
// verify-build324.mjs — Build -324: dwell time for partner
// page views, plus the Partner Viewer rename. Beacon v4
// gives every view a session: a session id generated at
// load and the visitor's accumulated VISIBLE seconds on
// each event (engaged at ~5s, a heartbeat every 15s while
// the tab is visible, a final event on hide/close). The
// server stores the new kinds, computes dwell per view in
// both read surfaces (the largest visible-seconds figure
// the session reported, capped at 30 minutes), and the
// admin timeline says it in plain words. The section is
// renamed Partner Viewer (nav, menus, heading, room flags)
// because Page Views read as site traffic; the route stays
// /admin/page-views.
//
// Proven here:
//   A. Source pins: the -324 stamp, the session id rule and
//      the 30-minute cap, the dwell helpers, the new kinds
//      at ingest, the scrubber's session-id pairing, the
//      feed's kind passthrough and dwell, the Partner
//      Viewer labels, the admin dwell wording.
//   B. Behavioral (fixture store + live ingest): a full
//      session (view + engaged + 2 heartbeats + final)
//      computes dwell 187 in the summary and the feed; a
//      view with no session events is a quick look (dwell
//      0, not read); a legacy no-session view keeps the
//      engaged pairing (dwell null, read); a 2-hour session
//      caps at 1800; a test session is invisible in both
//      surfaces; an automated (Azure) session, heartbeats
//      and all, is invisible and the first human view of
//      the page still flags firstEver with its own dwell;
//      session events without a well-formed session id are
//      refused at ingest and write nothing.
// Run: node scripts/verify-build324.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build324-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!324";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.SIGNL_SWEEP_TOKEN = "verify-token-324";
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
const permsSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/permissions.js"), "utf8");

check("BUILD_ID is 2026.12.11-324", buildJs.includes('exports.BUILD_ID = "2026.12.11-324"'));
check("shell stamp matches, no stale -323 in shell/build",
  indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.11-324"')
  && (indexHtml.match(/2026\.12\.11-324/g) || []).length >= 5
  && !indexHtml.includes("2026.12.11-323") && !buildJs.includes("2026.12.11-323"));
check("dwell: session id rule + 30 minute cap constants",
  routerSrc.includes("const PAGE_VIEW_SID324 = /^[A-Za-z0-9-]{8,80}$/")
  && routerSrc.includes("const PAGE_VIEW_DWELL_CAP_SEC324 = 1800"));
check("dwell: session collector + dwell computation exist",
  routerSrc.includes("function pageViewSessionEvents324(rows)")
  && routerSrc.includes("function pageViewDwellSec324(view, sessionEvents)")
  && routerSrc.includes("function pageViewKind324(v)"));
check("ingest: heartbeat + final kinds accepted, session id required for them",
  routerSrc.includes('kind !== "heartbeat" && kind !== "final"')
  && routerSrc.includes('return json(400, { error: "A valid session id is required." }, cors)'));
check("scrubber: session events pair to automated views by session id",
  routerSrc.includes("const autoSids = new Set(autoViews.map((av) => av.sid).filter(Boolean))")
  && routerSrc.includes("if (v.sid && autoSids.has(v.sid)) return false"));
check("feed: real kind passes through, views carry dwell",
  routerSrc.includes('const kind = typeof v.kind === "string" && v.kind ? v.kind : "view"')
  && routerSrc.includes('dwellSec: kind === "view" ? pageViewDwellSec324(v, sessionEvents) : null'));
check("summary: session events never count as views, dwell read rule at 15s",
  routerSrc.includes('if (pageViewKind324(v) !== "view")')
  && routerSrc.includes("view.read = view.dwellSec >= 15"));
check("rename: Partner Viewer in room flags, nav, menus, dispatch, heading",
  permsSrc.includes('"Partner Viewer": ["stats.view"]')
  && !permsSrc.includes('"Page Views": ["stats.view"]')
  && appSrc.includes('if (tab === "Partner Viewer") loadAdminPageViews319();')
  && appSrc.includes('add("b", "eye", "Partner Viewer"')
  && (appSrc.match(/"Partner Viewer", "Who opened the partner pages"/g) || []).length === 2
  && appSrc.includes('<h3 class="ah288-h">Partner Viewer</h3>')
  && !appSrc.includes('"Page Views"'));
check("admin: dwell wording in plain words + longest read on the card",
  appSrc.includes("function pageViewDwellPhrase324(v)")
  && appSrc.includes("read for ${pageViewDwellWords324(v.dwellSec)}")
  && appSrc.includes('"quick look, under 15 sec"')
  && appSrc.includes("Longest read"));
check("server: no em dashes in the -324 router copy",
  !routerSrc.slice(routerSrc.indexOf("Dwell time (Build -324)"), routerSrc.indexOf("async function pageViewGeo320")).includes("—")
  && !routerSrc.slice(routerSrc.indexOf("Build -324: beacon v4 events carry"), routerSrc.indexOf("Verification loads carry")).includes("—"));
check("client: no em dashes in the -319/-324 view copy",
  !appSrc.slice(appSrc.indexOf("Build -319: Admin Page Views"), appSrc.indexOf("function renderAdmin() {")).includes("—"));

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
const TOK = { "x-signl-sweep-token": "verify-token-324" };
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const GEO_HOME = { city: "Charlotte", region: "NC", country: "United States", org: "Comcast Cable Communications" };
const GEO_AZURE = { city: "Quincy", region: "WA", country: "United States", org: "Microsoft Azure Cloud (westus2)" };
let n = 0;
async function put(slug, at, kind, extra) {
  n += 1;
  await store.set(`pageview:${slug}:${at}:${uuid(n)}`, Object.assign({ slug, at, kind, ua: "human-ua", referrer: "" }, extra || {}));
}

// zdwell: a full v4 session, 187 visible seconds.
const T0 = "2026-12-12T02:00:00.000Z";
await put("zdwell", T0, "view", { sid: "sess-dwell-0001", geo: GEO_HOME });
await put("zdwell", "2026-12-12T02:00:05.000Z", "engaged", { sid: "sess-dwell-0001", sec: 5 });
await put("zdwell", "2026-12-12T02:00:15.000Z", "heartbeat", { sid: "sess-dwell-0001", sec: 15 });
await put("zdwell", "2026-12-12T02:00:30.000Z", "heartbeat", { sid: "sess-dwell-0001", sec: 30 });
await put("zdwell", "2026-12-12T02:03:07.000Z", "final", { sid: "sess-dwell-0001", sec: 187 });
// zquick: a view whose session never reports back.
await put("zquick", "2026-12-12T02:10:00.000Z", "view", { sid: "sess-quick-0001", geo: GEO_HOME });
// zlegacy: a pre-v4 view + engaged pair, no session id.
await put("zlegacy", "2026-12-12T02:20:00.000Z", "view", { geo: GEO_HOME });
await put("zlegacy", "2026-12-12T02:20:05.000Z", "engaged", {});
// zkindless: a -319-shape record with no kind field at
// all is a view by definition and must still count.
await store.set(`pageview:zkindless:2026-12-12T02:25:00.000Z:${uuid(90)}`,
  { slug: "zkindless", at: "2026-12-12T02:25:00.000Z", referrer: "", ua: "human-ua", geo: GEO_HOME });
// zcap: a two-hour session caps at 30 minutes.
await put("zcap", "2026-12-12T02:30:00.000Z", "view", { sid: "sess-cap-00001", geo: GEO_HOME });
await put("zcap", "2026-12-12T04:30:00.000Z", "final", { sid: "sess-cap-00001", sec: 7200 });
// ztestpage: a full session, test-tagged.
await put("ztestpage", "2026-12-12T02:40:00.000Z", "view", { sid: "sess-test-00001", geo: GEO_HOME, test: true });
await put("ztestpage", "2026-12-12T02:45:00.000Z", "final", { sid: "sess-test-00001", sec: 300, test: true });
// zautopage: an Azure session (final lands 10 minutes after
// the view, past the old pairing window), then a human.
await put("zautopage", "2026-12-12T02:50:00.000Z", "view", { sid: "sess-auto-00001", ua: "scan-ua", geo: GEO_AZURE });
await put("zautopage", "2026-12-12T02:50:15.000Z", "heartbeat", { sid: "sess-auto-00001", ua: "scan-ua", sec: 15 });
await put("zautopage", "2026-12-12T03:00:00.000Z", "final", { sid: "sess-auto-00001", ua: "scan-ua", sec: 600 });
await put("zautopage", "2026-12-12T03:05:00.000Z", "view", { sid: "sess-human-0001", geo: GEO_HOME });
await put("zautopage", "2026-12-12T03:05:45.000Z", "final", { sid: "sess-human-0001", sec: 45 });

const admin = makeClient();
check("admin signs in", (await admin("POST", "/api/auth/login", { email: process.env.ADMIN_EMAIL, password: ADMIN_PW })).status === 200);
const res = await admin("GET", "/api/admin/page-views");
const bySlug = Object.fromEntries(((res.data && res.data.pages) || []).map((p) => [p.slug, p]));

const zd = bySlug.zdwell;
check("summary: full session counts one view and one engaged read (heartbeats inflate neither)",
  !!zd && zd.total === 1 && zd.engaged === 1, JSON.stringify(zd || {}));
check("summary: full session dwell is 187 and read, longest read 187",
  !!zd && zd.recent.length === 1 && zd.recent[0].dwellSec === 187 && zd.recent[0].read === true && zd.longestSec === 187,
  JSON.stringify(zd && zd.recent));
const zq = bySlug.zquick;
check("summary: silent session is a quick look (dwell 0, not read)",
  !!zq && zq.recent.length === 1 && zq.recent[0].dwellSec === 0 && zq.recent[0].read === false && zq.longestSec === 0,
  JSON.stringify(zq && zq.recent));
const zl = bySlug.zlegacy;
check("summary: legacy view keeps the engaged pairing (dwell null, read, no longest)",
  !!zl && zl.recent.length === 1 && zl.recent[0].dwellSec === null && zl.recent[0].read === true && zl.engaged === 1 && zl.longestSec === null,
  JSON.stringify(zl && zl.recent));
const zk = bySlug.zkindless;
check("summary: a kindless -319-shape record still counts as a view",
  !!zk && zk.total === 1 && zk.recent.length === 1 && zk.recent[0].dwellSec === null,
  JSON.stringify(zk || {}));
const zc = bySlug.zcap;
check("summary: a two-hour session caps at 1800 seconds",
  !!zc && zc.recent.length === 1 && zc.recent[0].dwellSec === 1800, JSON.stringify(zc && zc.recent));
check("summary: test session page is invisible", !bySlug.ztestpage, JSON.stringify(Object.keys(bySlug)));
const za = bySlug.zautopage;
check("summary: automated session invisible, human view counts with dwell 45",
  !!za && za.total === 1 && za.recent.length === 1 && za.recent[0].dwellSec === 45 && za.recent[0].read === true,
  JSON.stringify(za || {}));

const feed = await makeClient()("GET", "/api/page-view-feed", undefined, TOK);
check("feed answers with the token", feed.status === 200 && Array.isArray(feed.data.events), String(feed.status));
const dwellEvs = (feed.data.events || []).filter((e) => e.slug === "zdwell");
const dwellView = dwellEvs.find((e) => e.kind === "view");
check("feed: session events ride as their own kinds and the view carries dwell 187",
  dwellEvs.length === 5 && !!dwellView && dwellView.dwellSec === 187
  && dwellEvs.filter((e) => e.kind === "heartbeat").length === 2 && dwellEvs.some((e) => e.kind === "final"),
  JSON.stringify(dwellEvs.map((e) => [e.kind, e.dwellSec])));
check("feed: session events consume no view flags (the view is still number 1, firstEver)",
  !!dwellView && dwellView.flags.viewNumber === 1 && dwellView.flags.firstEver === true,
  JSON.stringify(dwellView && dwellView.flags));
const autoEvs = (feed.data.events || []).filter((e) => e.slug === "zautopage");
const autoHuman = autoEvs.find((e) => e.kind === "view");
check("feed: automated session invisible, human view flags firstEver with dwell 45",
  autoEvs.length === 2 && !!autoHuman && autoHuman.flags.firstEver === true && autoHuman.flags.viewNumber === 1 && autoHuman.dwellSec === 45,
  JSON.stringify(autoEvs.map((e) => [e.kind, e.dwellSec, e.flags && e.flags.viewNumber])));
check("feed: test session is invisible",
  !(feed.data.events || []).some((e) => e.slug === "ztestpage"));

// Live ingest: session id discipline at the door.
const SITE = { Origin: "https://magpielocal.com" };
const UA = { "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15" };
const pub = makeClient();
const before = (await store.listKeys("pageview:zingest324:")).length;
const rNoSid = await pub("POST", "/api/page-view", { slug: "zingest324", kind: "heartbeat", sec: 15 }, Object.assign({}, SITE, UA));
const rBadSid = await pub("POST", "/api/page-view", { slug: "zingest324", kind: "final", sid: "bad sid!", sec: 30 }, Object.assign({}, SITE, UA));
const rBogus = await pub("POST", "/api/page-view", { slug: "zingest324", kind: "bogus", sid: "sess-ingest-001" }, Object.assign({}, SITE, UA));
check("ingest refuses a heartbeat with no session id, a final with a malformed one, and a bogus kind",
  rNoSid.status === 400 && rBadSid.status === 400 && rBogus.status === 400,
  `${rNoSid.status}/${rBadSid.status}/${rBogus.status}`);
check("refused session events write nothing", (await store.listKeys("pageview:zingest324:")).length === before);
const rView = await pub("POST", "/api/page-view", { slug: "zingest324", kind: "view", sid: "sess-ingest-001", sec: 0, referrer: "" }, Object.assign({}, SITE, UA, { "x-nf-client-connection-ip": "127.0.0.1" }));
const rFin = await pub("POST", "/api/page-view", { slug: "zingest324", kind: "final", sid: "sess-ingest-001", sec: 42 }, Object.assign({}, SITE, UA));
check("ingest accepts a view and a final carrying a session id", rView.status === 200 && rFin.status === 200, `${rView.status}/${rFin.status}`);
const ingKeys = await store.listKeys("pageview:zingest324:");
const ingRecs = [];
for (const k of ingKeys) ingRecs.push(await store.get(k));
const finRec = ingRecs.find((r) => r && r.kind === "final");
check("the stored final carries the session id and elapsed seconds",
  !!finRec && finRec.sid === "sess-ingest-001" && finRec.sec === 42, JSON.stringify(finRec || {}));
const sum2 = await admin("GET", "/api/admin/page-views");
const zi = Object.fromEntries(((sum2.data && sum2.data.pages) || []).map((p) => [p.slug, p])).zingest324;
check("summary computes dwell 42 for the ingested session",
  !!zi && zi.recent.length === 1 && zi.recent[0].dwellSec === 42 && zi.recent[0].read === true,
  JSON.stringify(zi && zi.recent));

console.log(`\nverify-build324: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
