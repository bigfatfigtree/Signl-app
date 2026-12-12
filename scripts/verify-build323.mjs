#!/usr/bin/env node
// verify-build323.mjs — Build -323: automated traffic
// classification for partner page views. Email-security
// detonation sandboxes (found live 2026-12-11: Microsoft Azure
// Cloud fetches on henneo, biobio and rbs seconds after the
// sends) execute JS and fire the engaged beacon, so behavior
// cannot separate them from readers; the network can. A view
// whose org is a cloud or email-security provider, or whose
// geo is a data-center-only town, is classified automated:
// stamped at ingest, excluded from the admin summary and the
// ping feed at read time, and stamped onto stored records by
// the sweep-token-gated POST /api/page-view-classify scrub.
//
// Proven here:
//   A. Source pins: the -323 stamp, the data-driven provider
//      and data-center lists, the classifier, the scrubber in
//      both read surfaces, the ingest stamp, the classify
//      route.
//   B. Behavioral (fixture store): a stored UNSTAMPED Azure
//      view + its engaged pair are invisible to the feed and
//      the summary and consume no flags, so the first human
//      view of the same page still flags firstEver; a
//      data-center-geo view with no org is excluded too; a
//      Google Fiber view (the allowlist exception) still
//      counts; the classify route refuses without the token
//      and with it stamps exactly the automated records
//      (idempotently); a live ingest through a stubbed geo
//      lookup stamps an Azure view at the door and leaves a
//      Verizon view unstamped, and the feed then shows only
//      the human one as the page's first view.
// Run: node scripts/verify-build323.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build323-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!323";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.SIGNL_SWEEP_TOKEN = "verify-token-323";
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

check("BUILD_ID is 2026.12.11-323", buildJs.includes('exports.BUILD_ID = "2026.12.11-323"'));
check("shell stamp matches, no stale -322 in shell/build",
  indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.11-323"')
  && (indexHtml.match(/2026\.12\.11-323/g) || []).length >= 5
  && !indexHtml.includes("2026.12.11-322") && !buildJs.includes("2026.12.11-322"));
check("classifier: data-driven org + DC geo lists exist",
  routerSrc.includes("const PAGE_VIEW_AUTO_ORGS323 = [")
  && routerSrc.includes('"microsoft azure"') && routerSrc.includes('"proofpoint"')
  && routerSrc.includes('"mimecast"') && routerSrc.includes('"cloudflare"')
  && routerSrc.includes("const PAGE_VIEW_DC_GEO323 = [") && routerSrc.includes('["quincy", "wa"]')
  && routerSrc.includes('const PAGE_VIEW_AUTO_ALLOW323 = ["google fiber"]'));
check("classifier + scrubber functions exist",
  routerSrc.includes("function pageViewAutomated323(v)")
  && routerSrc.includes("function pageViewScrubbedRows323(rows)"));
check("both read surfaces run on scrubbed rows",
  (routerSrc.match(/pageViewScrubbedRows323\(rows\)/g) || []).length >= 2);
check("ingest stamps automated at the door",
  routerSrc.includes("if (pageViewAutomated323(rec)) rec.automated = true"));
check("classify route: handler + sweep gate + dispatch",
  routerSrc.includes("async function handlePageViewClassify(event)")
  && routerSrc.includes('seg[0] === "page-view-classify"'));
check("server: no em dashes in the -323 router copy",
  !routerSrc.slice(routerSrc.indexOf("Automated traffic classification (Build -323)"), routerSrc.indexOf("Founding business applications (site safety net)")).includes("—"));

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
const TOK = { "x-signl-sweep-token": "verify-token-323" };
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

// Stored history, as the live store looked on 2026-12-11
// before the fix: an UNSTAMPED Azure detonation (view + the
// engaged event it fired 90 seconds later), then a human.
const T1 = "2026-12-12T00:35:30.037Z";
const T1E = "2026-12-12T00:36:31.592Z";
const T2 = "2026-12-12T01:05:00.000Z";
const T2E = "2026-12-12T01:05:30.000Z";
const kScanView = `pageview:zscanpage:${T1}:${uuid(1)}`;
const kScanEng = `pageview:zscanpage:${T1E}:${uuid(2)}`;
const kHumanView = `pageview:zscanpage:${T2}:${uuid(3)}`;
const kHumanEng = `pageview:zscanpage:${T2E}:${uuid(4)}`;
const kDcView = `pageview:zdcpage:2026-12-12T00:42:05.027Z:${uuid(5)}`;
const kFiberView = `pageview:zrespage:2026-12-12T00:50:00.000Z:${uuid(6)}`;
await store.set(kScanView, { slug: "zscanpage", at: T1, kind: "view", ua: "scan-ua", referrer: "", geo: { city: "Quincy", region: "WA", country: "United States", org: "Microsoft Azure Cloud (westus2)" } });
await store.set(kScanEng, { slug: "zscanpage", at: T1E, kind: "engaged", ua: "scan-ua" });
await store.set(kHumanView, { slug: "zscanpage", at: T2, kind: "view", ua: "human-ua", referrer: "", geo: { city: "Charlotte", region: "NC", country: "United States", org: "Comcast Cable Communications" } });
await store.set(kHumanEng, { slug: "zscanpage", at: T2E, kind: "engaged", ua: "human-ua" });
await store.set(kDcView, { slug: "zdcpage", at: "2026-12-12T00:42:05.027Z", kind: "view", ua: "dc-ua", referrer: "", geo: { city: "Quincy", region: "WA", country: "United States", org: "" } });
await store.set(kFiberView, { slug: "zrespage", at: "2026-12-12T00:50:00.000Z", kind: "view", ua: "fiber-ua", referrer: "", geo: { city: "Austin", region: "TX", country: "United States", org: "Google Fiber" } });

// Feed: the scanner is invisible and consumes no flags.
const feed = await makeClient()("GET", "/api/page-view-feed", undefined, TOK);
check("feed answers with the token", feed.status === 200 && Array.isArray(feed.data.events), String(feed.status));
const scanEvs = (feed.data.events || []).filter((e) => e.slug === "zscanpage");
check("feed shows only the human view + its engaged event",
  scanEvs.length === 2 && scanEvs[0].kind === "view" && scanEvs[1].kind === "engaged",
  JSON.stringify(scanEvs.map((e) => [e.kind, e.at])));
check("the human view flags firstEver + firstCity, viewNumber 1",
  scanEvs.length === 2 && scanEvs[0].flags.firstEver === true && scanEvs[0].flags.firstCity === true && scanEvs[0].flags.viewNumber === 1,
  JSON.stringify(scanEvs[0] && scanEvs[0].flags));
check("data-center-geo page is invisible to the feed",
  !(feed.data.events || []).some((e) => e.slug === "zdcpage"));
const fiberEvs = (feed.data.events || []).filter((e) => e.slug === "zrespage");
check("Google Fiber view still counts (allowlist exception)",
  fiberEvs.length === 1 && fiberEvs[0].flags.firstEver === true, JSON.stringify(fiberEvs.map((e) => e.flags)));

// Admin summary: same truth.
const admin = makeClient();
check("admin signs in", (await admin("POST", "/api/auth/login", { email: process.env.ADMIN_EMAIL, password: ADMIN_PW })).status === 200);
const res = await admin("GET", "/api/admin/page-views");
const bySlug = Object.fromEntries(((res.data && res.data.pages) || []).map((p) => [p.slug, p]));
const zp = bySlug.zscanpage;
check("summary counts only the human view", !!zp && zp.total === 1, JSON.stringify(zp || {}));
check("summary counts only the human engaged read", !!zp && zp.engaged === 1, JSON.stringify(zp && zp.engaged));
check("summary locations show only the human city",
  !!zp && zp.locations.length === 1 && zp.locations[0].label === "Charlotte, NC",
  JSON.stringify(zp && zp.locations));
check("summary recent marks the human view read, scanner absent",
  !!zp && zp.recent.length === 1 && zp.recent[0].read === true, JSON.stringify(zp && zp.recent));
check("data-center page absent from the summary", !bySlug.zdcpage, JSON.stringify(Object.keys(bySlug)));
check("Google Fiber page counts in the summary", !!bySlug.zrespage && bySlug.zrespage.total === 1);

// Classify scrub: token gate, exact stamping, idempotent.
const noTok = await makeClient()("POST", "/api/page-view-classify", {});
check("classify refuses without the token", noTok.status === 403, String(noTok.status));
const badTok = await makeClient()("POST", "/api/page-view-classify", {}, { "x-signl-sweep-token": "wrong" });
check("classify refuses a wrong token", badTok.status === 403, String(badTok.status));
check("nothing stamped after refused calls", (await store.get(kScanView)).automated !== true);
const scrub = await makeClient()("POST", "/api/page-view-classify", {}, TOK);
check("classify answers 200 with the token", scrub.status === 200, String(scrub.status));
check("classify stamps the Azure view, its engaged pair, and the DC view",
  Array.isArray(scrub.data.stamped) && scrub.data.stamped.length === 3
  && scrub.data.stamped.includes(kScanView) && scrub.data.stamped.includes(kScanEng) && scrub.data.stamped.includes(kDcView),
  JSON.stringify(scrub.data));
check("stamped records carry automated:true in the store",
  (await store.get(kScanView)).automated === true && (await store.get(kScanEng)).automated === true && (await store.get(kDcView)).automated === true);
check("human + fiber records untouched by the scrub",
  (await store.get(kHumanView)).automated !== true && (await store.get(kFiberView)).automated !== true);
const scrub2 = await makeClient()("POST", "/api/page-view-classify", {}, TOK);
check("second scrub is idempotent (nothing new stamped, 3 already flagged)",
  scrub2.status === 200 && Array.isArray(scrub2.data.stamped) && scrub2.data.stamped.length === 0 && scrub2.data.alreadyFlagged === 3,
  JSON.stringify(scrub2.data));

// Live ingest: stub the geo lookup so one public IP resolves
// to Azure and another to a residential ISP.
const realFetch = globalThis.fetch;
globalThis.fetch = async (url) => {
  const u = String(url);
  if (u.includes("ip-api.com")) {
    const body = u.includes("1.2.3.4")
      ? { status: "success", city: "Quincy", region: "WA", country: "United States", org: "Microsoft Azure Cloud (westus2)", isp: "Microsoft Corporation" }
      : { status: "success", city: "Virginia Beach", region: "VA", country: "United States", org: "Verizon Business", isp: "Verizon Business" };
    return { json: async () => body };
  }
  return realFetch(url);
};
const SITE = { Origin: "https://magpielocal.com" };
const UA = { "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15" };
const pub = makeClient();
const rAz = await pub("POST", "/api/page-view", { slug: "zingest", referrer: "" },
  Object.assign({}, SITE, UA, { "x-nf-client-connection-ip": "1.2.3.4" }));
const rVz = await pub("POST", "/api/page-view", { slug: "zingest", referrer: "" },
  Object.assign({}, SITE, UA, { "x-nf-client-connection-ip": "5.6.7.8" }));
globalThis.fetch = realFetch;
check("both ingests answer 200", rAz.status === 200 && rVz.status === 200, `${rAz.status}/${rVz.status}`);
const ingKeys = await store.listKeys("pageview:zingest:");
const ingRecs = [];
for (const k of ingKeys) ingRecs.push(await store.get(k));
const azRec = ingRecs.find((r) => r && r.geo && String(r.geo.org || "").includes("Azure"));
const vzRec = ingRecs.find((r) => r && r.geo && String(r.geo.org || "").includes("Verizon"));
check("Azure ingest stored stamped automated:true", !!azRec && azRec.automated === true, JSON.stringify(azRec || {}));
check("Verizon ingest stored with no automated stamp", !!vzRec && vzRec.automated !== true, JSON.stringify(vzRec || {}));
const feed2 = await makeClient()("GET", "/api/page-view-feed", undefined, TOK);
const ingEvs = (feed2.data.events || []).filter((e) => e.slug === "zingest");
check("feed shows only the human ingest as the page's first view",
  ingEvs.length === 1 && ingEvs[0].flags.firstEver === true && ingEvs[0].flags.viewNumber === 1,
  JSON.stringify(ingEvs.map((e) => [e.at, e.flags])));

console.log(`\nverify-build323: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
