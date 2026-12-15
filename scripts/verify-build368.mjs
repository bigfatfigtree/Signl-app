#!/usr/bin/env node
// verify-build368.mjs — Build -368 "Real Numbers" (Jeff's
// ruling, 2026-12-13: "I only want to see real people always.
// I don't care about test and deletions."). Two counting fixes;
// every number Jeff sees counts real people / real activity
// only — test, demo, sample, rejected and deleted records
// never count. Counting/display definitions only: no record
// is edited or deleted, no list changes what it renders.
//
//   (a) REVIEW QUEUE HEADLINE = HOME NUMBER. The -289-era
//       diagnostic (memory 2026-12-09) proved the gap: GET
//       /admin/applications' pending + decided lists count
//       every non-admin record in scope (decided = any status
//       != pending, no tester filter), so the queue's implied
//       total always read higher than Home, the difference
//       being rejected applications and tester-flagged
//       demo/sample records in the decided pile. Home counts
//       real creators only (platformTotals126: creator,
//       approved or pending, tester records excluded — the
//       same population as the public totals endpoint). The
//       payload now carries summary.realCreators (that exact
//       platformTotals126 call over the same scoped list) and
//       summary.realBusinesses (reviewCounts288's
//       businessesSignedUp), and the client section head prints
//       that number as its headline via adminQueueRealCount368.
//       The pending/decided LISTS are byte-for-byte the same
//       construction as before: rejected and tester rows still
//       render; only the headline count's definition changed.
//   (b) ADMIN STATS OVERVIEW: STOP COUNTING DEMO POSTS. The
//       2026-12-13 breakdown proved the Overview's engagement
//       totals (708,386 views) were 100% seeded demo data: 35
//       posts from the Build -291 demo-scenario seeder + the
//       Build -285 Sample Cafe post, every one sample:true on
//       tester-flagged @sample.signl.demo accounts; real
//       creator posts = 0. Cause: refreshAdminStatsSummary244's
//       engagement pass summed engagementFor226 over every post
//       from allPosts() with NO sample/tester exclusion, while
//       the same function's creator counts exclude testers.
//       The pass now skips a post when post.sample === true or
//       when its creator is a tester user (isTester — the
//       function's own creator-count predicate), resolving the
//       creator through an in-memory map over the user list
//       the function already loaded (zero new store reads, no
//       per-post store.get — LOADER RULE). reportedPosts counts
//       only included posts. Demo data is NOT deleted or
//       modified; Campaign Reports is untouched.
//       FIX PASS (independent review of the -367 draft,
//       §5(i), blocking; this build renumbered to -368
//       because Two-Way Reviews holds -367): the Activity
//       panel's postsDelivered was a raw posts.length in
//       the same function — it counted the same 35 demo
//       posts and rendered one panel above the corrected
//       Engagement band. It now carries the same fence's
//       count (every included post, metrics or not),
//       assigned from this pass. The rest of the Activity
//       band (the shared booking aggregate) is untouched,
//       per the reviewer's scoping ruling.
//       [Build -385 amendment, 2026-12-14: the part (b) fence
//       was reversed for the post numbers only — see section
//       C's amendment note. Part (a) and the people counts
//       stand exactly as built here.]
// Run: node scripts/verify-build368.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DB_PATH = path.join(os.tmpdir(), `signl-verify-build368-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!368";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
for (const k of ["SIG_AI_API_KEY", "SIG_AI_BASE_URL", "OPENAI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY"]) delete process.env[k];
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const { runAdminStatsSummary244, runAdminHomeRefresh212 } = require("../netlify/functions/lib/router.js");
const { handler: apiHandler } = require("../netlify/functions/api.js");

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

// --- A: source pins -------------------------------------------
console.log("== A: source pins ==");
const routerSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const buildSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
check("stamp 2026.12.15-407 (lib + shell)", buildSrc.includes('exports.BUILD_ID = "2026.12.15-407"') && indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-407"'));
check("(a) payload carries the Home-definition headline (platformTotals126 over the scoped list)",
  routerSrc.includes("realCreators: platformTotals126(users).creatorsSignedUp"));
check("(a) payload carries the business headline on Home's business definition (reviewCounts288)",
  routerSrc.includes("realBusinesses: reviewCounts288(users).businessesSignedUp"));
check("(a) the queue LISTS are the pre-368 construction, unchanged (pending testers out per -310; decided = every non-pending record)",
  routerSrc.includes('const pending = users.filter((u) => u.status === "pending" && !isTester(u))')
  && routerSrc.includes('const decided = users.filter((u) => u.status !== "pending")'));
check("(a) client headline helper exists and prefers the server's ONE count",
  appJs.includes("function adminQueueRealCount368(data, role)")
  && appJs.includes('typeof s.realCreators === "number"')
  && appJs.includes('typeof s.realBusinesses === "number"'));
check("(a) client fallback recounts with the identical predicate (approved|pending, tester out)",
  appJs.includes('(u.status === "approved" || u.status === "pending") && !u.tester'));
check("(a) section head prints the real-people headline first, list counts after",
  appJs.includes("<strong>${adminQueueRealCount368(data, role)} signed up</strong> &middot; ${d.pend.length} pending &middot; ${d.dec.length} decided"));
// Build -385 amendment: the (b) fence pins below originally
// asserted the sample/tester fence's code shape. -385 removed
// that fence for the post numbers (see section C's note); the
// pins now assert the shared-series shape that replaced it.
check("(b) [as amended by -385] the stats compute reads the shared post series (postTotals385)",
  routerSrc.includes("const postTotals = campaignReport326.postTotals385(posts);"));
check("(b) [as amended by -385] the -368 fenced pass is gone (no second series in the compute)",
  !routerSrc.includes("realPosts368") && !routerSrc.includes("userById368"));
check("(b) [as amended by -385] postsDelivered is assigned from the shared pass",
  routerSrc.includes("activity.postsDelivered = postTotals.postsDelivered;"));
check("(b) LOADER RULE: the stats compute adds no per-post store reads in the post pass",
  !routerSrc.slice(routerSrc.indexOf("const postTotals = campaignReport326.postTotals385(posts);"), routerSrc.indexOf("const engagement = {")).includes("store.get"));
check("(b) creator counts in the same function still use the untouched totals pass",
  routerSrc.includes("const totals = platformTotals126(all);"));

// --- B: behavioral (fixture store, real handler) --------------
console.log("== B: behavioral (fixture store, real handler) ==");
function makeClient() { const jar = new Map(); return async function api(method, p, body, extraHeaders) { const headers = Object.assign({ "Content-Type": "application/json" }, extraHeaders || {}); const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; "); if (cookie) headers.Cookie = cookie; const url = new URL(p, "http://localhost"); const res = await apiHandler({ httpMethod: method, path: url.pathname, headers, queryStringParameters: Object.fromEntries(url.searchParams.entries()), body: body === undefined ? null : JSON.stringify(body), isBase64Encoded: false }); const sc = res.headers && (res.headers["Set-Cookie"] || res.headers["set-cookie"]); if (sc) for (const piece of String(sc).split(/,(?=[^;]+=)/)) { const m = piece.trim().match(/^([^=]+)=([^;]*)/); if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); } } let data = null; try { data = JSON.parse(res.body); } catch (e) { data = res.body; } return { status: res.statusCode, data, raw: res.body }; }; }
const admin = makeClient();
const login = await admin("POST", "/api/auth/login", { email: process.env.ADMIN_EMAIL, password: ADMIN_PW });
check("admin signs in (env admin)", login.status === 200, String(login.status));

const NOW = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const creator = (id, over = {}) => store.set(`user:${id}`, Object.assign({
  id, role: "creator", name: `Creator ${id}`, email: `${id}@example.test`, status: "approved",
  market: "Nashville", city: "Nashville", createdAt: iso(NOW - 86400000), updatedAt: iso(NOW),
  creator: { handle: id, categories: ["Food & Drink"], audienceStack: { instagram: 1500 }, totalAudience: 1500, localAudiencePct: 40, profileComplete: true },
}, over));
const business = (id, over = {}) => store.set(`user:${id}`, Object.assign({
  id, role: "business", name: `Owner ${id}`, email: `${id}@example.test`, status: "approved",
  market: "Nashville", city: "Nashville", createdAt: iso(NOW - 86400000), updatedAt: iso(NOW),
  business: { businessName: `Biz ${id}`, category: "Restaurants", planName: "Growth" },
}, over));

// Client headline helper, extracted and run against real
// payloads (the -340 extraction pattern).
const helperSeg = (() => { const a = appJs.indexOf("function adminQueueRealCount368(data, role)"); const b = appJs.indexOf("\n}\n", a); return a > -1 && b > a ? appJs.slice(a, b + 3) : ""; })();
check("client headline helper extracts cleanly", helperSeg.length > 200);
const headlineOf = new Function(`${helperSeg}\nreturn adminQueueRealCount368;`)();

// The refresh runners carry a 60s in-flight stampede guard
// keyed on a stored stamp (startedAt survives the run), so a
// second forced run inside 60s is skipped as "in-flight" even
// with force. The phases below run seconds apart; clearing
// the fixture store's stamp keys between phases simulates
// the guard window passing (fixture store only — production
// timing is the */5 schedule's business, not this suite's).
async function clearRefreshStamps() {
  await store.del("config:adminHomeSummaryRefresh");
  await store.del("config:adminStatsSummaryRefresh");
}
async function queueAndHome() {
  const apps = await admin("GET", "/api/admin/applications");
  await clearRefreshStamps();
  await runAdminHomeRefresh212({ force: true });
  const home = await admin("GET", "/api/admin/home-summary");
  return { apps: apps.data || {}, home: home.data || {} };
}

// Phase 1: real creators only — headline == Home == 2.
await creator("ra368", { status: "approved" });
await creator("rp368", { status: "pending" });
{
  const { apps, home } = await queueAndHome();
  check("P1: payload headline counts real approved + pending creators only (2)",
    apps.summary && apps.summary.realCreators === 2, JSON.stringify(apps.summary));
  check("P1: Home number is the same definition (totals.creatorsSignedUp == 2)",
    home.totals && home.totals.creatorsSignedUp === 2, JSON.stringify(home.totals));
  check("P1: RENDERED queue headline == Home number (client helper over the live payload)",
    headlineOf(apps, "creator") === home.totals.creatorsSignedUp);
}
// Phase 2: a rejection lands in the decided list; headline unmoved.
await creator("rj368", { status: "rejected", reviewedAt: iso(NOW - 3600000) });
{
  const { apps, home } = await queueAndHome();
  check("P2: headline excludes the rejected creator (still 2, == Home)",
    apps.summary.realCreators === 2 && home.totals.creatorsSignedUp === 2 && headlineOf(apps, "creator") === 2);
  check("P2: LIST UNCHANGED — the rejected row still renders in decided",
    (apps.decided || []).some((u) => u.id === "rj368" && u.status === "rejected"));
}
// Phase 3: a tester-flagged approved creator; headline unmoved, row still renders.
await creator("ta368", { status: "approved", tester: true });
{
  const { apps, home } = await queueAndHome();
  check("P3: headline excludes the tester creator (still 2, == Home)",
    apps.summary.realCreators === 2 && home.totals.creatorsSignedUp === 2 && headlineOf(apps, "creator") === 2);
  check("P3: LIST UNCHANGED — the tester row still renders in decided, flagged as tester",
    (apps.decided || []).some((u) => u.id === "ta368" && u.tester === true), JSON.stringify((apps.decided || []).find((u) => u.id === "ta368")));
}
// Phase 4: a tester-flagged pending creator; headline unmoved.
await creator("tp368", { status: "pending", tester: true });
{
  const { apps } = await queueAndHome();
  check("P4: headline excludes the tester pending creator (still 2)", apps.summary.realCreators === 2 && headlineOf(apps, "creator") === 2);
}
// Phase 5: a demo/sample creator (tester-flagged, @sample.signl.demo); headline unmoved, row renders.
await creator("samp368", { status: "approved", tester: true, email: "samplecafe@sample.signl.demo" });
{
  const { apps } = await queueAndHome();
  check("P5: headline excludes the demo/sample creator (still 2)", apps.summary.realCreators === 2 && headlineOf(apps, "creator") === 2);
  check("P5: LIST UNCHANGED — the sample row still renders in decided",
    (apps.decided || []).some((u) => u.id === "samp368"));
}
// Phase 6: a deleted creator record; headline unmoved, record never reaches the queue.
await creator("del368", { status: "approved", accountDeleted: true });
{
  const { apps, home } = await queueAndHome();
  check("P6: headline excludes the deleted creator (still 2, == Home)",
    apps.summary.realCreators === 2 && home.totals.creatorsSignedUp === 2);
  check("P6: the deleted record is in neither queue list (allUsers fence, as before)",
    ![...(apps.pending || []), ...(apps.decided || [])].some((u) => u.id === "del368"));
}
// Phase 7: one more REAL pending creator moves both numbers together.
await creator("rp368b", { status: "pending" });
{
  const { apps, home } = await queueAndHome();
  check("P7: a real pending creator moves the headline and Home together (3 == 3)",
    apps.summary.realCreators === 3 && home.totals.creatorsSignedUp === 3 && headlineOf(apps, "creator") === 3,
    `apps=${apps.summary && apps.summary.realCreators} home=${home.totals && home.totals.creatorsSignedUp}`);
  check("P7: the rendered headline line reads '<strong>3 signed up</strong>'",
    `<strong>${headlineOf(apps, "creator")} signed up</strong>` === "<strong>3 signed up</strong>");
}
// Businesses: same shape (real approved counts; rejected + tester do not).
await business("rb368", { status: "approved" });
await business("rjbiz368", { status: "rejected", reviewedAt: iso(NOW - 3600000) });
await business("tbiz368", { status: "approved", tester: true });
{
  const { apps } = await queueAndHome();
  check("BIZ: business headline counts real approved + pending businesses only (1)",
    apps.summary.realBusinesses === 1 && headlineOf(apps, "business") === 1, JSON.stringify(apps.summary));
  check("BIZ: LIST UNCHANGED — rejected and tester business rows still render in decided",
    (apps.decided || []).some((u) => u.id === "rjbiz368") && (apps.decided || []).some((u) => u.id === "tbiz368"));
}

// --- C: Part (b) — Stats Overview engagement ------------------
// Build -385 AMENDMENT (2026-12-14): the demo-post fence this
// section originally asserted was REVERSED by Build -385 on
// Jeff's fix order after the 2026-12-14 platform health check:
// the fenced Overview read "No post reports yet" / 0 delivered
// while Campaign Reports listed every tracked post with its
// numbers, and Jeff ordered the disagreement fixed. The
// Overview's post numbers now come from the shared post
// series (campaignReport326.postTotals385 — the same records
// and fields Campaign Reports reads), so the demo posts count
// here exactly as they do there. The PEOPLE counts (queue
// headline above, creator counts below) keep their -368
// real-people fences untouched. Expected values in this
// section are the shared-series sums.
console.log("== C: Stats Overview engagement (shared post series, -385) ==");
// Demo posts in the production pattern (Build -291/-285
// seeders): sample:true, authored by the tester-flagged
// sample creator, placeholder URL, deterministic metrics.
await store.set("post:dpost1", { id: "dpost1", bookingId: "dbk1", creatorId: "samp368", businessId: "tbiz368", url: "https://www.instagram.com/p/sample/", submittedAt: iso(NOW - 8000000), createdAt: iso(NOW - 8000000), views: 31076, likes: 2175, comments: 186, shares: 93, sample: true });
await store.set("post:dpost2", { id: "dpost2", bookingId: "dbk2", creatorId: "samp368", businessId: "tbiz368", url: "https://www.instagram.com/p/sample/", submittedAt: iso(NOW - 8000000), createdAt: iso(NOW - 8000000), views: 12400, likes: 860, comments: 74, shares: 39, sample: true });
// A post with NO sample flag whose creator is a tester: the
// creator fence alone must exclude it.
await store.set("post:dpost3", { id: "dpost3", bookingId: "dbk3", creatorId: "ta368", businessId: "tbiz368", url: "https://www.instagram.com/p/tester/", submittedAt: iso(NOW - 8000000), createdAt: iso(NOW - 8000000), views: 5000, likes: 350, comments: 30, shares: 15 });
// A sample-flagged post naming a REAL creator: the post fence
// alone must exclude it.
await store.set("post:dpost4", { id: "dpost4", bookingId: "dbk4", creatorId: "ra368", businessId: "rb368", url: "https://www.instagram.com/p/sample/", submittedAt: iso(NOW - 8000000), createdAt: iso(NOW - 8000000), views: 7000, likes: 490, comments: 42, shares: 21, sample: true });
await clearRefreshStamps();
await runAdminStatsSummary244({ force: true });
{
  const stats = await admin("GET", "/api/admin/stats-overview");
  const eng = (stats.data && stats.data.engagement) || {};
  check("stats-overview serves a ready payload", stats.status === 200 && stats.data && stats.data.preparing === false, `${stats.status}`);
  check("demo-only store: engagement totals are the shared-series sums (the same numbers Campaign Reports shows)",
    eng.views === 55476 && eng.likes === 3875 && eng.comments === 332 && eng.shares === 168 && eng.saves === 0 && eng.total === 59851, JSON.stringify(eng));
  check("demo-only store: reportedPosts is 4 (every tracked post with metrics)", eng.reportedPosts === 4, JSON.stringify(eng));
  const act0 = (stats.data && stats.data.activity) || {};
  check("demo-only store: activity.postsDelivered is 4 (every tracked post, as Campaign Reports lists)",
    act0.postsDelivered === 4, JSON.stringify(act0));
  const cr = (stats.data && stats.data.creators) || {};
  check("creator counts in the same compute are the real-people counts (signedUp 3, approved 1, pending 2)",
    cr.signedUp === 3 && cr.approved === 1 && cr.pending === 2, JSON.stringify(cr));
}
// One real post from a real creator: totals equal exactly it.
await store.set("post:rpost1", { id: "rpost1", bookingId: "rbk1", creatorId: "ra368", businessId: "rb368", url: "https://www.instagram.com/p/real/", submittedAt: iso(NOW - 7000000), createdAt: iso(NOW - 7000000), views: 1234, likes: 56, comments: 7, shares: 3, saves: 2 });
await clearRefreshStamps();
await runAdminStatsSummary244({ force: true });
{
  const stats = await admin("GET", "/api/admin/stats-overview");
  const eng = (stats.data && stats.data.engagement) || {};
  check("one real post added: totals are the shared-series sums including it",
    eng.views === 56710 && eng.likes === 3931 && eng.comments === 339 && eng.shares === 171 && eng.saves === 2 && eng.total === 61153, JSON.stringify(eng));
  check("one real post added: reportedPosts is 5", eng.reportedPosts === 5, JSON.stringify(eng));
  const act1 = (stats.data && stats.data.activity) || {};
  check("one real post added: activity.postsDelivered is 5",
    act1.postsDelivered === 5, JSON.stringify(act1));
  const cr = (stats.data && stats.data.creators) || {};
  check("creator counts unchanged by the engagement edit (signedUp 3, approved 1, pending 2)",
    cr.signedUp === 3 && cr.approved === 1 && cr.pending === 2, JSON.stringify(cr));
  const d1 = await store.get("post:dpost1");
  check("counting only: the demo post record is untouched in the store (sample flag + metrics intact)",
    !!d1 && d1.sample === true && d1.views === 31076 && d1.likes === 2175);
}

console.log(`\nverify-build368: ${passed} passed, ${failed} failed`);
if (failures.length) console.log("failures:", failures.join(" | "));
process.exit(failed ? 1 : 0);
