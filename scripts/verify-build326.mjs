#!/usr/bin/env node
// verify-build326.mjs — Build -326: Magpie Campaign Report.
// The closed-loop post tracking Jeff ordered in-house after
// passing on the SocialPruf vendor pitch (2026-12-11): the
// creator's post link is already captured against the booking;
// this build adds (1) a shareable live report page per post
// (/report/<token>, no login, noindex), (2) a public-metrics
// pull lane on the daily metrics clock (YouTube Data API
// statistics where a legitimate route exists; honest
// not_public answers for Instagram/Facebook/TikTok, whose
// per-post counts are not public without a connected
// account), applied through the -226 labeling law so pulled
// numbers carry the "platform" source and creator numbers
// keep the "creator" source, and (3) Admin Campaign Reports
// cards plus the share block in the business's post report.
//
// Proven here:
//   A. Source pins: the lib, the routes, the token minting on
//      both post-creation paths, the netlify rewrite, the
//      admin gate + handler, the client room, the share block.
//   B. Lib units: YouTube id parsing, platform detection,
//      the ROI cost basis for comp and paid bookings.
//   C. Behavioral (fixture store, stubbed YouTube API): a
//      creator pastes a YouTube link on a redeemed booking
//      and the post is born carrying a report token + index;
//      the creator reports numbers and the public page
//      renders them labeled "reported by"; the daily sync
//      (sweep token) pulls the stubbed YouTube statistics,
//      flips the pulled metrics to "platform", leaves the
//      creator-only shares number labeled "creator", marks
//      the TikTok post not_public without touching its
//      numbers, and backfills a token for the legacy
//      Instagram post; the public page re-renders with the
//      pulled numbers and the $1.74 per-1,000-views ROI;
//      a bad token gets the branded 404; the admin cards
//      endpoint serves the post with its report path and
//      refuses anonymous reads.
// Run: node scripts/verify-build326.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build326-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!326";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
process.env.YOUTUBE_API_KEY = "test-key-326";
process.env.SIGNL_SWEEP_TOKEN = "sweep-326";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const cr = require("../netlify/functions/lib/campaign-report.js");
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
const libSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/campaign-report.js"), "utf8");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const toml = fs.readFileSync(path.join(root, "netlify.toml"), "utf8");
const permsSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/permissions.js"), "utf8");
check("lib: provider + sync + page builder exported",
  libSrc.includes("async function fetchPublicPostMetrics326")
  && libSrc.includes("async function runPublicPostSync326")
  && libSrc.includes("function campaignReportHtml326")
  && libSrc.includes("applyPulledMetrics"));
check("lib: honesty statuses present (not_public / not_configured), no scraping endpoints",
  libSrc.includes('"not_public"') && libSrc.includes('"not_configured"')
  && !/api\.instagram\.com|graph\.facebook\.com|api16-normal|musical\.ly/.test(libSrc));
check("router: report page route + not-found discipline",
  routerSrc.includes('seg[0] === "reportpage"')
  && routerSrc.includes("campaignReportNotFoundHtml326")
  && routerSrc.includes('"X-Robots-Tag": "noindex, nofollow"'));
check("router: token minted on BOTH post-creation paths (+ admin mint)",
  (routerSrc.match(/ensurePostReportToken326\((post|p), store\)/g) || []).length >= 3,
  String((routerSrc.match(/ensurePostReportToken326\((post|p), store\)/g) || []).length));
check("router: sync endpoint runs the public lane; admin gate + handler",
  routerSrc.includes("runPublicPostSync326")
  && routerSrc.includes('case "campaign-reports": return need("stats.view")')
  && routerSrc.includes('seg[1] === "campaign-reports"'));
check("router: business results payload carries reportPath AND reportToken",
  routerSrc.includes("reportPath: post.reportToken ? `/report/${post.reportToken}` : null")
  && routerSrc.includes("reportToken: post.reportToken || null"));
check("netlify: /report/* rewrite lands before the SPA fallback",
  toml.includes('from = "/report/*"') && toml.indexOf('from = "/report/*"') < toml.indexOf('from = "/*"'));
check("client: Campaign Reports room wired (rail, perms, dispatch, loader)",
  appJs.includes("loadAdminCampaignReports326") && appJs.includes('"/admin/campaign-reports"')
  && appJs.includes('"Campaign Reports": ["stats.view"]')
  && permsSrc.includes('"Campaign Reports": ["stats.view"]'));
check("client: business post report gains the share block (reportPath first, token fallback)",
  appJs.includes("Open the live report") && appJs.includes("p.reportPath ||") && appJs.includes("rp326.reportPath"));
check("no em dashes in the -326 lib or its router section",
  !libSrc.includes("—")
  && !routerSrc.slice(routerSrc.indexOf("Campaign report pages (Build -326)"), routerSrc.indexOf("Book-me page: GET /api/c/<handle>")).includes("—"));

// --- B: lib units ----------------------------------------------
console.log("== B: lib units ==");
check("youtube id: watch / shorts / youtu.be",
  cr.youtubeVideoId326("https://www.youtube.com/watch?v=dQw4w9WgXcQ") === "dQw4w9WgXcQ"
  && cr.youtubeVideoId326("https://www.youtube.com/shorts/abc123XYZ_0") === "abc123XYZ_0"
  && cr.youtubeVideoId326("https://youtu.be/dQw4w9WgXcQ?t=4") === "dQw4w9WgXcQ"
  && cr.youtubeVideoId326("https://www.instagram.com/reel/xyz/") === null);
check("platform detection from hosts",
  cr.detectPlatform326("https://www.tiktok.com/@a/video/1") === "tiktok"
  && cr.detectPlatform326("https://www.instagram.com/p/abc/") === "instagram"
  && cr.detectPlatform326("https://example.com/x") === null);
check("cost basis: comp entry wins; paid lane reads businessTotal",
  cr.reportCostBasis326({ compCostEntry: { amount: 150 } }).dollars === 150
  && cr.reportCostBasis326({ kind: "paid", paidLane: { businessTotal: 412 } }).dollars === 412
  && cr.reportCostBasis326({ dollarCap: 200 }).dollars === 200
  && cr.reportCostBasis326({}) === null);

// --- C: behavioral ----------------------------------------------
console.log("== C: behavioral (fixture store) ==");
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
    return { status: res.statusCode, data, headers: res.headers || {}, raw: res.body };
  };
}
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.includes("googleapis.com/youtube/v3/videos")) {
    return {
      ok: true, status: 200,
      json: async () => ({ items: [{ statistics: { viewCount: "86400", likeCount: "6214", commentCount: "348" } }] }),
    };
  }
  if (u.includes("ip-api.com")) {
    return { ok: true, status: 200, json: async () => ({ status: "success", city: "Virginia Beach", region: "VA", country: "United States", org: "Verizon Business", isp: "Verizon Business" }) };
  }
  return realFetch(url, init);
};

const now = Date.now();
const iso = (ms) => new Date(ms).toISOString();
await store.set("config:markets", { flags: { "Virginia Beach": true } });
const creatorId = "creator-326";
const businessId = "business-326";
const bookingId = "booking-326";
await store.set(`user:${creatorId}`, {
  id: creatorId, role: "creator", name: "Maya Reyes", email: "maya@example.test", status: "approved",
  handle: "mayabites757", localAudiencePct: 78, market: "Virginia Beach",
  creator: { handle: "mayabites757" },
});
await store.set(`user:${businessId}`, {
  id: businessId, role: "business", name: "Bella Notte", email: "owner@example.test", status: "approved",
  business: { businessName: "Bella Notte" },
});
await store.set(`booking:${bookingId}`, {
  id: bookingId, creatorId, businessId, businessName: "Bella Notte", creatorName: "Maya Reyes",
  market: "Virginia Beach", title: "Dinner visit", status: "redeemed",
  redeemedAt: iso(now - 2 * 86400000), postDeadline: iso(now + 86400000),
  platformRequired: "youtube", compCostEntry: { amount: 150 },
});
const creatorToken = await auth.createSession(creatorId);
const creatorClient = makeClient();
const CRE = { Cookie: `signl_session=${creatorToken}` };

const submit = await creatorClient("POST", "/api/posts", {
  bookingId, url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  caption: "The rigatoni worth driving across town for.",
}, CRE);
check("creator pastes the post link: accepted", submit.status === 201 || submit.status === 200, String(submit.status));
const postRows = (await store.list("post:")).map((r) => r.value).filter((p) => p.bookingId === bookingId);
const post = postRows[0];
check("post stored against the booking", !!post);
check("post born with a report token", !!(post && post.reportToken));
const idx = post ? await store.get(`postreport:${post.reportToken}`) : null;
check("report token index written", !!(idx && idx.postId === post.id));
const TOKEN = post.reportToken;

const perf = await creatorClient("POST", `/api/bookings/${bookingId}/performance`, {
  views: 42000, likes: 3100, comments: 150, shares: 400, saves: 620,
}, CRE);
check("creator reports the numbers: accepted", perf.status === 200, String(perf.status));
const afterReport = await store.get(`post:${post.id}`);
check("creator numbers carry the creator source label",
  afterReport.views === 42000 && afterReport.metricSources && afterReport.metricSources.views === "creator");

const pub = makeClient();
const page1 = await pub("GET", `/report/${TOKEN}`);
check("public report page renders with no login", page1.status === 200, String(page1.status));
check("page shows the creator-reported numbers, honestly labeled",
  page1.raw.includes("42,000") && page1.raw.includes("reported by Maya"));
check("page shows the ROI math on creator numbers ($3.57 per 1,000)",
  page1.raw.includes("$3.57") && page1.raw.includes("per 1,000"));
check("page shows the business, the local number, noindex, and the watch link",
  page1.raw.includes("Bella Notte") && page1.raw.includes("78%")
  && page1.raw.includes('content="noindex, nofollow"') && page1.raw.includes("Watch the post")
  && page1.raw.includes("i.ytimg.com/vi/dQw4w9WgXcQ"));
const bad = await pub("GET", "/report/00000000-0000-4000-8000-000000000000");
check("bad token gets the branded 404, no data", bad.status === 404 && bad.raw.includes("not live"), String(bad.status));

// Legacy posts the sync must handle honestly.
await store.set("post:legacy-tt", {
  id: "legacy-tt", bookingId: "booking-tt", creatorId, businessId,
  url: "https://www.tiktok.com/@mayabites757/video/7300000000000000000", platform: "tiktok",
  submittedAt: iso(now - 86400000), views: 12000, likes: 900,
  metricSources: { views: "creator", likes: "creator" },
  snapshots: [{ at: iso(now - 86400000), source: "creator", views: 12000, likes: 900, comments: null, shares: null, saves: null }],
  reportToken: "11111111-2222-4333-8444-555555555555",
});
await store.set("postreport:11111111-2222-4333-8444-555555555555", { postId: "legacy-tt", createdAt: iso(now - 86400000) });
await store.set("post:legacy-ig", {
  id: "legacy-ig", bookingId: "booking-ig", creatorId, businessId,
  url: "https://www.instagram.com/reel/ABC123/", platform: "instagram",
  submittedAt: iso(now - 86400000), views: 8000,
  metricSources: { views: "creator" },
  snapshots: [{ at: iso(now - 86400000), source: "creator", views: 8000, likes: null, comments: null, shares: null, saves: null }],
});

const sweep = makeClient();
const sync = await sweep("POST", "/api/admin/metrics/sync", {}, { "x-signl-sweep-token": "sweep-326" });
check("daily metrics sync answers 200 with the public lane summary",
  sync.status === 200 && !!sync.data.publicPosts, String(sync.status));
check("public lane: the YouTube post synced",
  sync.data.publicPosts.synced >= 1, JSON.stringify(sync.data.publicPosts));
check("public lane: TikTok + Instagram answered not_public",
  sync.data.publicPosts.notPublic >= 2, JSON.stringify(sync.data.publicPosts));
check("public lane: legacy Instagram token backfilled",
  sync.data.publicPosts.tokenBackfilled >= 1, JSON.stringify(sync.data.publicPosts));
const pulled = await store.get(`post:${post.id}`);
check("pulled numbers replaced the reported ones, source flipped to platform",
  pulled.views === 86400 && pulled.likes === 6214 && pulled.comments === 348
  && pulled.metricSources.views === "platform" && pulled.metricSources.likes === "platform");
check("the metric YouTube does not publish kept its creator value + label",
  pulled.shares === 400 && pulled.metricSources.shares === "creator");
check("a platform snapshot was appended to the same time series",
  pulled.snapshots.some((s) => s.source === "platform" && s.views === 86400));
check("post records its pull status", pulled.lastPullStatus === "ok");
const tt = await store.get("post:legacy-tt");
check("TikTok post: not_public, numbers untouched",
  tt.lastPullStatus === "not_public" && tt.views === 12000 && tt.metricSources.views === "creator");
const ig = await store.get("post:legacy-ig");
check("Instagram post: token backfilled, not_public, numbers untouched",
  !!ig.reportToken && ig.lastPullStatus === "not_public" && ig.views === 8000);

const page2 = await pub("GET", `/api/reportpage/${TOKEN}`);
check("report page (function shape) renders the pulled numbers",
  page2.status === 200 && page2.raw.includes("86,400"), String(page2.status));
check("ROI is now $1.74 per 1,000 views on the $150 comp",
  page2.raw.includes("$1.74"));
check("pulled metrics labeled from YouTube; shares still labeled reported by Maya",
  page2.raw.includes("from YouTube") && page2.raw.includes("reported by Maya"));
check("growth + trend render from the snapshot series",
  page2.raw.includes("Still growing") && page2.raw.includes("<svg"));

// --- the business's own post-report payload (review fix: payload and
// client must agree on the share link, behaviorally, not just by pin) ---
const bizSession = await auth.createSession(businessId);
const bizClient = makeClient();
const bizRes = await bizClient("GET", `/api/business/post-report?bookingId=${bookingId}`, undefined, { Cookie: `signl_session=${bizSession}` });
check("business post-report payload answers 200", bizRes.status === 200, String(bizRes.status));
const bizPost = bizRes.data && bizRes.data.report ? bizRes.data.report.post : null;
check("payload post carries BOTH reportPath and reportToken",
  !!bizPost && bizPost.reportPath === `/report/${TOKEN}` && bizPost.reportToken === TOKEN,
  JSON.stringify(bizPost));

const anon = makeClient();
const anonRes = await anon("GET", "/api/admin/campaign-reports");
check("admin campaign reports refuse anonymous reads", anonRes.status === 401 || anonRes.status === 403, String(anonRes.status));
const admin = makeClient();
const login = await admin("POST", "/api/auth/login", { email: process.env.ADMIN_EMAIL, password: ADMIN_PW });
check("admin signs in", login.status === 200, String(login.status));
const cards = await admin("GET", "/api/admin/campaign-reports");
check("admin campaign reports answer 200", cards.status === 200, String(cards.status));
const card = (cards.data.posts || []).find((p) => p.postId === post.id);
check("admin card carries the post, its platform numbers, and the report path",
  !!card && card.metrics.views.value === 86400 && card.metrics.views.source === "platform"
  && card.reportPath === `/report/${TOKEN}` && card.lastPullStatus === "ok",
  JSON.stringify(card && card.metrics && card.metrics.views));

console.log(`\nverify-build326: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
