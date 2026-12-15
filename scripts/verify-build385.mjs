#!/usr/bin/env node
// verify-build385.mjs — Build -385 "Health fixes" (Jeff's fix
// order, 2026-12-14, on the morning platform health check).
// Two defects, both on screens Jeff looks at:
//
//   (1) ADMIN STATS OVERVIEW disagreed with CAMPAIGN REPORTS.
//       The Overview's post numbers (Activity "Posts
//       delivered" + the Engagement band) came from
//       refreshAdminStatsSummary244's own pass, which since
//       Build -368 fenced out every sample-flagged or
//       tester-authored post; Campaign Reports lists every
//       tracked post with its numbers. On the live store
//       (whose tracked posts are the seeded demo/pilot posts)
//       the Overview therefore read "No post reports yet" and
//       carried no real Posts delivered value while Campaign
//       Reports showed 36 posts with values — the health
//       failure. Fix: ONE shared post series. The totals now
//       come from campaignReport326.postTotals385, which sums
//       the same top-level metric fields reportModel326 reads
//       over the same post records, so the two surfaces agree
//       by construction. The PEOPLE counts keep their -368
//       real-people fences (untouched here). A metric no
//       tracked post carries sums to 0 — the honest state of
//       the source data (live Saves today), never hidden.
//
//   (2) BUSINESS WALLET > BOOKINGS TAB rendered no real
//       content on a real business account. The loader
//       (loadBizWalletBookings125) guarded only
//       isFoundingBusiness; a business born ACTIVE at sign-up
//       in an unlaunched market (the Build -283 shape) slipped
//       past, fired GET /bookings into the server's launch
//       gate, and the tab showed nothing real under the
//       banner. Visits and Messages got the businessPreLaunch
//       guard in -283; this loader never did. Fix: the guard
//       is now isFoundingBusiness || businessPreLaunch (the
//       explained pre-launch empty state, same as the sibling
//       tabs), and the error path renders a plain-words card
//       with a Retry instead of a bare error box — the tab can
//       never sit silent-blank again.
//
// Run: node scripts/verify-build385.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DB_PATH = path.join(os.tmpdir(), `signl-verify-build385-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!385";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
for (const k of ["SIG_AI_API_KEY", "SIG_AI_BASE_URL", "OPENAI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY"]) delete process.env[k];
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const { runAdminStatsSummary244 } = require("../netlify/functions/lib/router.js");
const campaignReport326 = require("../netlify/functions/lib/campaign-report.js");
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
const crSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/campaign-report.js"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const buildSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const STAMP = "2026.12.15-401";
check(`stamp ${STAMP} (lib + shell)`, buildSrc.includes(`exports.BUILD_ID = "${STAMP}"`) && indexHtml.includes(`window.__SIGNL_BUILD__ = "${STAMP}"`));
check("(1) campaign-report exports the shared post totals helper", typeof campaignReport326.postTotals385 === "function" && crSrc.includes("function postTotals385(posts)"));
check("(1) the stats compute reads the shared helper over the same posts list",
  routerSrc.includes("const postTotals = campaignReport326.postTotals385(posts);")
  && routerSrc.includes("activity.postsDelivered = postTotals.postsDelivered;"));
check("(1) the -368 fenced pass is gone from the stats compute (no second series)",
  !routerSrc.includes("realPosts368") && !routerSrc.includes("userById368"));
check("(1) LOADER RULE: the shared pass adds no store reads (pure over the loaded list)",
  !crSrc.slice(crSrc.indexOf("function postTotals385"), crSrc.indexOf("function reportModel326")).includes("store."));
const walletStart = appJs.indexOf("async function loadBizWalletBookings125()");
const walletSlice = walletStart >= 0 ? appJs.slice(walletStart, appJs.indexOf("\n}\n", walletStart)) : "";
check("(2) wallet bookings loader extracts cleanly", walletSlice.length > 500);
check("(2) the pre-launch guard covers born-active businesses (businessPreLaunch), like Visits/Messages",
  walletSlice.includes("isFoundingBusiness(state.user) || businessPreLaunch(state.user)"));
check("(2) the explained pre-launch empty state is the one rendered for both shapes",
  walletSlice.includes("Bookings open when ${esc(foundingBizPlace(state.user))} opens"));
check("(2) the error path is a plain-words card with a Retry, never a bare error box",
  walletSlice.includes("Your bookings could not load just now") && walletSlice.includes('onclick="loadBizWalletBookings125()"') && !walletSlice.includes('class=\\"error-box\\"'));

// --- B: the shared helper, unit level --------------------------
console.log("== B: postTotals385 unit checks ==");
{
  const t = campaignReport326.postTotals385([
    { views: 100, likes: 10, comments: 1, shares: 2, saves: 3 },
    { views: 5 },
    {},
    null,
    { likes: 0 },
  ]);
  check("unit: postsDelivered counts every tracked post (nulls skipped)", t.postsDelivered === 4, JSON.stringify(t));
  check("unit: reportedPosts counts posts with any recorded metric (a recorded 0 counts)", t.reportedPosts === 3, JSON.stringify(t));
  check("unit: totals sum the same fields reportModel326 reads", t.views === 105 && t.likes === 10 && t.comments === 1 && t.shares === 2 && t.saves === 3 && t.total === 121, JSON.stringify(t));
  const t2 = campaignReport326.postTotals385([{ views: 7, likes: 1 }]);
  check("unit: a metric no post carries (saves) sums to an honest 0", t2.saves === 0 && t2.reportedPosts === 1 && t2.postsDelivered === 1, JSON.stringify(t2));
}

// --- C: behavioral agreement (fixture store, real handler) ---
console.log("== C: Stats Overview == Campaign Reports (fixture store, real handler) ==");
function makeClient() { const jar = new Map(); return async function api(method, p, body, extraHeaders) { const headers = Object.assign({ "Content-Type": "application/json" }, extraHeaders || {}); const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; "); if (cookie) headers.Cookie = cookie; const url = new URL(p, "http://localhost"); const res = await apiHandler({ httpMethod: method, path: url.pathname, headers, queryStringParameters: Object.fromEntries(url.searchParams.entries()), body: body === undefined ? null : JSON.stringify(body), isBase64Encoded: false }); const sc = res.headers && (res.headers["Set-Cookie"] || res.headers["set-cookie"]); if (sc) for (const piece of String(sc).split(/,(?=[^;]+=)/)) { const m = piece.trim().match(/^([^=]+)=([^;]*)/); if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); } } let data = null; try { data = JSON.parse(res.body); } catch (e) { data = res.body; } return { status: res.statusCode, data, raw: res.body }; }; }
const admin = makeClient();
const login = await admin("POST", "/api/auth/login", { email: process.env.ADMIN_EMAIL, password: ADMIN_PW });
check("admin signs in (env admin)", login.status === 200, String(login.status));

const NOW = Date.now();
const iso = (ms) => new Date(ms).toISOString();
await store.set("user:cr385real", { id: "cr385real", role: "creator", name: "Real Creator", email: "real385@example.test", status: "approved", market: "Nashville", city: "Nashville", createdAt: iso(NOW - 86400000), updatedAt: iso(NOW), creator: { handle: "real385", categories: ["Food & Drink"], audienceStack: { instagram: 1500 }, totalAudience: 1500, localAudiencePct: 40, profileComplete: true } });
await store.set("user:cr385tester", { id: "cr385tester", role: "creator", name: "Sample Creator", email: "sample@sample.signl.demo", status: "approved", tester: true, market: "Nashville", city: "Nashville", createdAt: iso(NOW - 86400000), updatedAt: iso(NOW), creator: { handle: "sample385", categories: ["Food & Drink"], audienceStack: { instagram: 900 }, totalAudience: 900, localAudiencePct: 40, profileComplete: true } });
await store.set("user:biz385", { id: "biz385", role: "business", name: "Owner 385", email: "biz385@example.test", status: "approved", market: "Nashville", city: "Nashville", createdAt: iso(NOW - 86400000), updatedAt: iso(NOW), business: { businessName: "Biz 385", category: "Restaurants", planName: "Growth", accessState: "active" } });
// The live-store pattern: a sample-flagged demo post (tester
// creator), a real post with full metrics incl. saves, a real
// post with NO metrics, and a post whose creator record is
// absent. Campaign Reports lists all four; the Overview must
// total all four.
await store.set("post:p385a", { id: "p385a", bookingId: "bk385a", creatorId: "cr385tester", businessId: "biz385", url: "https://www.instagram.com/p/a/", submittedAt: iso(NOW - 8000000), createdAt: iso(NOW - 8000000), views: 1000, likes: 100, comments: 10, shares: 5, sample: true });
await store.set("post:p385b", { id: "p385b", bookingId: "bk385b", creatorId: "cr385real", businessId: "biz385", url: "https://www.instagram.com/p/b/", submittedAt: iso(NOW - 7000000), createdAt: iso(NOW - 7000000), views: 2000, likes: 200, comments: 20, shares: 8, saves: 50 });
await store.set("post:p385c", { id: "p385c", bookingId: "bk385c", creatorId: "cr385real", businessId: "biz385", url: "https://www.instagram.com/p/c/", submittedAt: iso(NOW - 6000000), createdAt: iso(NOW - 6000000) });
await store.set("post:p385d", { id: "p385d", bookingId: "bk385d", creatorId: "cr385ghost", businessId: "biz385", url: "https://www.instagram.com/p/d/", submittedAt: iso(NOW - 5000000), createdAt: iso(NOW - 5000000), views: 500, likes: 25, comments: 1, shares: 0, saves: 0 });

await store.del("config:adminStatsSummaryRefresh");
await runAdminStatsSummary244({ force: true });
const stats = await admin("GET", "/api/admin/stats-overview");
const reports = await admin("GET", "/api/admin/campaign-reports");
check("stats-overview serves a ready payload", stats.status === 200 && stats.data && stats.data.preparing === false, `${stats.status}`);
check("campaign-reports serves the tracked posts", reports.status === 200 && Array.isArray((reports.data || {}).posts), `${reports.status}`);
{
  const cards = (reports.data && reports.data.posts) || [];
  const sum = { views: 0, likes: 0, comments: 0, shares: 0, saves: 0 };
  let reported = 0;
  for (const c of cards) {
    let any = false;
    for (const k of Object.keys(sum)) { const v = c.metrics && c.metrics[k] ? c.metrics[k].value : null; if (typeof v === "number") { sum[k] += v; any = true; } }
    if (any) reported += 1;
  }
  const eng = (stats.data && stats.data.engagement) || {};
  const act = (stats.data && stats.data.activity) || {};
  check("AGREEMENT: Posts delivered == Campaign Reports card count", act.postsDelivered === cards.length && cards.length === 4, `stats=${act.postsDelivered} cards=${cards.length}`);
  check("AGREEMENT: reportedPosts == cards carrying any number", eng.reportedPosts === reported && reported === 3, `stats=${eng.reportedPosts} cards=${reported}`);
  check("AGREEMENT: every engagement total == the sum over the Campaign Reports cards",
    eng.views === sum.views && eng.likes === sum.likes && eng.comments === sum.comments && eng.shares === sum.shares && eng.saves === sum.saves
    && eng.total === sum.views + sum.likes + sum.comments + sum.shares + sum.saves,
    `stats=${JSON.stringify(eng)} cards=${JSON.stringify(sum)}`);
  check("the numbers are the real seeded values (views 3500, saves 50)",
    eng.views === 3500 && eng.saves === 50 && eng.total === 3919, JSON.stringify(eng));
  const cr = (stats.data && stats.data.creators) || {};
  check("people counts keep the -368 fence (tester creator not counted: signedUp 1)",
    cr.signedUp === 1, JSON.stringify(cr));
}

console.log(`\nverify-build385: ${passed} passed, ${failed} failed`);
if (failures.length) console.log("failures:", failures.join(" | "));
process.exit(failed ? 1 : 0);
