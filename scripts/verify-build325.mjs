#!/usr/bin/env node
// verify-build325.mjs — Build -325 (landed as; analytics built as -324): site traffic and
// conversion tracking. Microsoft Clarity carries heat maps
// (a site tag, activated by a project ID); sources and
// conversions are first-party: the marketing site's beacon
// posts /api/site-visit per page view (visitor cookie id,
// per-visit id, entry referrer, UTM, landing page, page
// path), and conversion events (creator/business x
// started/submitted) are captured in the signup routes and
// joined back to the visit by the visitor cookie. The -323
// automated classifier applies, test traffic is excluded,
// and Admin gains the Site Traffic section.
//
// Proven here:
//   A. Source pins: the endpoints, the capture points, the
//      summary, the admin gate + handler, the client room.
//   B. Behavioral (fixture store, stubbed geo lookup): a
//      UTM/referrer visit lands with its source derived; a
//      second page view extends the same visit's path; an
//      Azure-network visit is stamped automated and a
//      pvtest visit is flagged, and neither counts; the
//      signup-started route records ONE started event per
//      email; a real quick-claim registration records the
//      submitted event joined to the visitor cookie; the
//      site-conversion route validates and records; the
//      admin summary attributes both submissions to the
//      visit's source with the funnel filled in; anonymous
//      reads are refused.
// Run: node scripts/verify-build325.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build325-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!324";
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
const routerSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
check("endpoints: site-visit + site-conversion handlers and routes",
  routerSrc.includes("async function handleSiteVisit324(event)")
  && routerSrc.includes("async function handleSiteConversion324(event)")
  && routerSrc.includes('seg[0] === "site-visit"') && routerSrc.includes('seg[0] === "site-conversion"'));
check("conversion capture: recordSiteConversion324 + the three capture points",
  routerSrc.includes("async function recordSiteConversion324(event, spec)")
  && routerSrc.includes('recordSiteConversion324(event, { flow, stage: "started" })')
  && routerSrc.includes('recordSiteConversion324(event, { flow: role, stage: "submitted", userId: id })')
  && routerSrc.includes('recordSiteConversion324(event, { flow: "business", stage: "submitted" })'));
check("summary + classifier reuse",
  routerSrc.includes("function siteTrafficSummary324(visitRows, convRows, nowMs)")
  && routerSrc.includes("function siteSource324(referrer, utm)")
  && routerSrc.includes("if (pageViewAutomated323(rec)) rec.automated = true"));
check("admin: gate + handler",
  routerSrc.includes('case "site-traffic": return need("stats.view")')
  && routerSrc.includes('seg[1] === "site-traffic"'));
check("client: Site Traffic room wired",
  appJs.includes("loadAdminSiteTraffic324") && appJs.includes('"/admin/site-traffic"')
  && appJs.includes('"Site Traffic": ["stats.view"]'));
check("server: no em dashes in the -324 router section",
  !routerSrc.slice(routerSrc.indexOf("Site traffic + conversion tracking (Build -324)"), routerSrc.indexOf("Founding business applications (site safety net)")).includes("—"));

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
const RES = Object.assign({}, SITE, UA, { "x-nf-client-connection-ip": "5.6.7.8" });
const AZ = Object.assign({}, SITE, UA, { "x-nf-client-connection-ip": "1.2.3.4" });
const VID = "11111111-2222-4333-8444-555555555555";
const SID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const pub = makeClient();

const v1 = await pub("POST", "/api/site-visit", { sid: SID, vid: VID, page: "/creators", referrer: "https://www.instagram.com/", utm: { source: "", medium: "", campaign: "" } }, RES);
check("visit ingest answers 200", v1.status === 200, String(v1.status));
const rec1 = await store.get(`sitevisit:${SID}`);
check("visit stored with source derived from the referrer", !!rec1 && rec1.source === "Instagram", JSON.stringify(rec1 && rec1.source));
check("residential visit carries no automated stamp", !!rec1 && rec1.automated !== true);
const v2 = await pub("POST", "/api/site-visit", { sid: SID, vid: VID, page: "/", referrer: "", utm: {} }, RES);
const rec2 = await store.get(`sitevisit:${SID}`);
check("second page view extends the same visit (path + count)",
  v2.status === 200 && !!rec2 && rec2.pageViews === 2 && Array.isArray(rec2.pages) && rec2.pages.join(",") === "/creators,/",
  JSON.stringify(rec2 && [rec2.pageViews, rec2.pages]));
const vBot = await pub("POST", "/api/site-visit", { sid: "botbot00-1111-4222-8333-444444444444", vid: "botvid00-1111-4222-8333-444444444444", page: "/", referrer: "", utm: {} }, AZ);
const recBot = await store.get("sitevisit:botbot00-1111-4222-8333-444444444444");
check("Azure-network visit is stamped automated at ingest", vBot.status === 200 && !!recBot && recBot.automated === true, JSON.stringify(recBot && recBot.geo));
const vTest = await pub("POST", "/api/site-visit", { sid: "testtest-1111-4222-8333-444444444444", vid: VID, page: "/", referrer: "", utm: {}, t: 1 }, RES);
const recTest = await store.get("sitevisit:testtest-1111-4222-8333-444444444444");
check("pvtest visit is stored flagged as test", vTest.status === 200 && !!recTest && recTest.test === true);
const vBad = await pub("POST", "/api/site-visit", { sid: "x", page: "/" }, RES);
check("a malformed visit is refused and writes nothing", vBad.status === 400 && (await store.get("sitevisit:x")) == null, String(vBad.status));

// Conversions joined by the visitor cookie.
const CK = { Cookie: `mp_vid=${VID}` };
const s1 = await pub("POST", "/api/signup-started", { email: "funnel@fixtures.dev", flow: "creator_signup", lastStep: "claim_facts" }, Object.assign({}, CK, UA));
const s2 = await pub("POST", "/api/signup-started", { email: "funnel@fixtures.dev", flow: "creator_signup", lastStep: "claim_facts" }, Object.assign({}, CK, UA));
let convRows = (await store.list("siteconv:")).map((r) => r.value).filter(Boolean);
const started = convRows.filter((c) => c.flow === "creator" && c.stage === "started" && c.vid === VID);
check("signup-started records exactly one started event per email",
  s1.status === 200 && s2.status === 200 && started.length === 1, JSON.stringify(convRows.map((c) => [c.flow, c.stage])));

const AGREE = { agreedHonestPosts: true, agreedFtcDisclosure: true, agreedPostCompliance: true, agreedTerms: true };
const reg = await pub("POST", "/api/auth/register", {
  role: "creator", quickClaim: true, followerCount: 1200, localAudiencePct: 45,
  email: "funnel@fixtures.dev", password: "<MASKED_SECRET_002>",
  market: "Nashville", handle: "funnelfixture", ...AGREE,
}, Object.assign({}, CK, UA));
check("quick-claim registration succeeds", reg.status === 201, JSON.stringify(reg.data).slice(0, 200));
convRows = (await store.list("siteconv:")).map((r) => r.value).filter(Boolean);
const submitted = convRows.filter((c) => c.flow === "creator" && c.stage === "submitted" && c.vid === VID);
check("registration records the submitted event joined to the visitor cookie",
  submitted.length === 1 && !!submitted[0].userId, JSON.stringify(convRows.map((c) => [c.flow, c.stage, c.vid === VID])));

const bc = await pub("POST", "/api/site-conversion", { flow: "business", stage: "submitted", vid: VID, sid: SID }, RES);
const bcBad = await pub("POST", "/api/site-conversion", { flow: "partner", stage: "submitted", vid: VID }, RES);
convRows = (await store.list("siteconv:")).map((r) => r.value).filter(Boolean);
check("site-conversion records a business submission and refuses a bad flow",
  bc.status === 200 && bcBad.status === 400
  && convRows.filter((c) => c.flow === "business" && c.stage === "submitted" && c.vid === VID).length === 1,
  `${bc.status}/${bcBad.status}`);
globalThis.fetch = realFetch;

// Admin summary: the money view.
const anon = await makeClient()("GET", "/api/admin/site-traffic");
check("anonymous site-traffic read is refused", anon.status === 401 || anon.status === 403, String(anon.status));
const admin = makeClient();
check("admin signs in", (await admin("POST", "/api/auth/login", { email: process.env.ADMIN_EMAIL, password: ADMIN_PW })).status === 200);
const res = await admin("GET", "/api/admin/site-traffic");
check("summary answers 200", res.status === 200, String(res.status));
const d = res.data || {};
check("totals count only the human visit (bot and test excluded)",
  d.totals && d.totals.visitsToday === 1 && d.totals.visits7d === 1 && d.totals.signups30d === 2,
  JSON.stringify(d.totals));
const ig = (d.sources || []).find((s) => s.source === "Instagram");
check("the source row carries visits, both submissions and the rate",
  !!ig && ig.visits === 1 && ig.creatorSubmitted === 1 && ig.businessSubmitted === 1 && ig.signups === 2 && ig.rate === 200,
  JSON.stringify(ig));
check("no source row exists for the automated or test traffic",
  !(d.sources || []).some((s) => s.visits > 0 && s.source !== "Instagram"), JSON.stringify(d.sources));
check("landing pages lead with the entry page",
  Array.isArray(d.landingPages) && d.landingPages.length === 1 && d.landingPages[0].page === "/creators" && d.landingPages[0].pageViews === 2,
  JSON.stringify(d.landingPages));
check("funnels are filled per flow",
  !!d.funnel && d.funnel.visits === 1
  && d.funnel.creator.started === 1 && d.funnel.creator.submitted === 1
  && d.funnel.business.started === 0 && d.funnel.business.submitted === 1,
  JSON.stringify(d.funnel));

console.log(`\nverify-build325: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
