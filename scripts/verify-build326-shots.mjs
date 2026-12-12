#!/usr/bin/env node
// verify-build326-shots.mjs — Build -326 follow-on: the
// insights screenshot bridge (Jeff, 2026-12-11 22:29 ET).
// Creators are not going to type their own numbers, so the
// creator uploads ONE screenshot of her post's insights; a
// vision read extracts the numbers; they sit PENDING until
// she confirms or corrects them in one step; only then do
// they count, labeled "screenshot" in the same per-metric
// source map and snapshot series the creator and platform
// lanes write. The image itself is the receipt, viewable in
// the admin Campaign Reports room.
//
// Proven here:
//   A. Source pins: the lib lane, both routes, the admin
//      receipt route, the report-page label, the client
//      bridge + admin room wiring.
//   B. Lib units: read-number parsing (grouped, abbreviated,
//      junk), the read outcomes via an injected reader
//      (ok / unreadable / unavailable / not_configured), and
//      applyScreenshotMetrics326's labeling.
//   C. Behavioral (fixture store, Gemini stubbed at the
//      fetch boundary, the established pattern): the known-
//      numbers fixture screenshot (scripts/fixtures/
//      insights-known-326.png: 86,400 / 6,214 / 348 / 512 /
//      903 printed on it) uploads and reads back exactly;
//      BEFORE the confirm the post's numbers do not move and
//      no snapshot lands (the gate); the confirm, with one
//      corrected number and one blanked, lands the numbers
//      with "screenshot" sources and a "screenshot" snapshot;
//      the report page renders them labeled "from Maya's
//      insights screenshot"; a blank fixture reads as
//      unreadable and can never be confirmed; a garbage
//      upload is refused; another creator and a business are
//      refused; with no Gemini key the shot is stored as a
//      receipt with no read and no numbers; the admin cards
//      show the screenshot source + receipt, the admin
//      receipt route serves the exact image bytes to an
//      admin and refuses anonymous reads.
// Run: node scripts/verify-build326-shots.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build326-shots-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!326s";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
process.env.GEMINI_API_KEY = "test-key-shots";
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

const KNOWN = { views: 86400, likes: 6214, comments: 348, shares: 512, saves: 903 };
const knownB64 = fs.readFileSync(path.join(root, "scripts/fixtures/insights-known-326.png")).toString("base64");
const blankB64 = fs.readFileSync(path.join(root, "scripts/fixtures/insights-blank-326.png")).toString("base64");
const knownDataUrl = `data:image/png;base64,${knownB64}`;
const blankDataUrl = `data:image/png;base64,${blankB64}`;

// --- A: source pins -------------------------------------------
console.log("== A: source pins ==");
const routerSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
const libSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/campaign-report.js"), "utf8");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
check("lib: the bridge lane is exported",
  libSrc.includes("async function readInsightsScreenshot326")
  && libSrc.includes("function applyScreenshotMetrics326")
  && libSrc.includes("function parseInsightsImage326")
  && libSrc.includes("function publicShot326"));
check("lib: the read never scrapes a platform and uses the Gemini lane",
  libSrc.includes("generativelanguage.googleapis.com")
  && !/api\.instagram\.com|graph\.facebook\.com|api16-normal|musical\.ly/.test(libSrc));
check("router: upload + confirm routes, creator-gated",
  routerSrc.includes('seg[2] === "insights" && method === "POST"')
  && routerSrc.includes('seg[3] === "confirm"')
  && routerSrc.includes("applyScreenshotMetrics326")
  && routerSrc.includes("postshot:"));
check("router: engagement labels keep the screenshot source (never relabeled creator)",
  routerSrc.includes('stored[k] === "screenshot" ? "screenshot"'));
check("router: admin cards carry latestSource + insightsReceipt; receipt route serves the image",
  routerSrc.includes("insightsReceipt") && routerSrc.includes("latestSource")
  && routerSrc.includes('seg[3] === "screenshot"'));
check("report page: the screenshot source label renders",
  libSrc.includes("insights screenshot") && libSrc.includes('"screenshot"'));
check("client: creator bridge (upload, confirm card) + admin receipt wiring",
  appJs.includes("insightsBridgeHtml326") && appJs.includes("uploadInsightsShot326")
  && appJs.includes("confirmInsightsShot326") && appJs.includes("View screenshot")
  && appJs.includes(" · screenshot"));
check("no em dashes in the bridge lib section or the new router section",
  !libSrc.slice(libSrc.indexOf("the insights screenshot bridge")).includes("—")
  && !routerSrc.slice(routerSrc.indexOf("screenshot bridge: the creator uploads"), routerSrc.indexOf('if (seg[0] === "posts" && method === "POST" && seg.length === 1)')).includes("—"));

// --- B: lib units ----------------------------------------------
console.log("== B: lib units ==");
check("read numbers: grouped, abbreviated, plain, junk",
  cr.parseReadNumber326("86,400") === 86400
  && cr.parseReadNumber326("86.4K") === 86400
  && cr.parseReadNumber326("1.2M") === 1200000
  && cr.parseReadNumber326(42) === 42
  && cr.parseReadNumber326("abc") === null
  && cr.parseReadNumber326("") === null
  && cr.parseReadNumber326(null) === null
  && cr.parseReadNumber326("-5") === null);
check("cleanReadMetrics keeps blanks blank",
  (() => { const m = cr.cleanReadMetrics326({ views: "10K", likes: null, comments: "x" }); return m.views === 10000 && m.likes === null && m.comments === null && m.shares === null; })());
const okRead = await cr.readInsightsScreenshot326({ contentType: "image/png", dataBase64: knownB64 }, { readImpl: async () => ({ views: "86.4K", likes: 6214, comments: null, shares: null, saves: null }) });
check("injected read: abbreviated views expand, ok status",
  okRead.status === "ok" && okRead.metrics.views === 86400 && okRead.metrics.likes === 6214);
const unRead = await cr.readInsightsScreenshot326({ contentType: "image/png", dataBase64: blankB64 }, { readImpl: async () => ({ views: null, likes: null, comments: null, shares: null, saves: null }) });
check("injected read: no legible numbers is unreadable, metrics null",
  unRead.status === "unreadable" && unRead.metrics === null);
const failRead = await cr.readInsightsScreenshot326({ contentType: "image/png", dataBase64: knownB64 }, { readImpl: async () => { throw new Error("boom"); } });
check("injected read: a throwing reader is unavailable, metrics null",
  failRead.status === "unavailable" && failRead.metrics === null);
const ncRead = await cr.readInsightsScreenshot326({ contentType: "image/png", dataBase64: knownB64 }, { apiKey: "" });
check("no API key is not_configured, metrics null",
  ncRead.status === "not_configured" && ncRead.metrics === null);
const barePost = { views: 100, metricSources: { views: "creator" }, snapshots: [] };
const replaced = cr.applyScreenshotMetrics326(barePost, { views: 500, likes: 40, comments: null, shares: null, saves: null }, "2026-12-11T12:00:00.000Z");
check("apply: confirmed metrics flip to screenshot, snapshot appended, reportedAt set",
  replaced.join(",") === "views,likes" && barePost.views === 500 && barePost.metricSources.views === "screenshot"
  && barePost.metricSources.likes === "screenshot" && barePost.snapshots.length === 1
  && barePost.snapshots[0].source === "screenshot" && barePost.snapshots[0].views === 500
  && barePost.reportedAt === "2026-12-11T12:00:00.000Z");
check("image parse: a non-image data URL is refused; a png is accepted",
  !!cr.parseInsightsImage326({ dataUrl: "data:text/plain;base64,aGVsbG8=" }).error
  && !cr.parseInsightsImage326({ dataUrl: knownDataUrl }).error);
check("D1 regression: the 2e9 ceiling lives in the read cleaner itself",
  cr.parseReadNumber326(2000000000) === 2000000000
  && cr.parseReadNumber326(2000000001) === null
  && cr.parseReadNumber326(999999999999999) === null
  && cr.parseReadNumber326("999999999999999") === null
  && cr.parseReadNumber326("3B") === null
  && cr.cleanReadMetrics326({ views: 999999999999999, likes: 10 }).views === null
  && cr.cleanReadMetrics326({ views: 999999999999999, likes: 10 }).likes === 10);
check("D1 regression: applyScreenshotMetrics326 refuses an over-cap value on its own",
  (() => { const p = { metricSources: {}, snapshots: [] }; const r = cr.applyScreenshotMetrics326(p, { views: 999999999999999, likes: 7 }, "2026-12-11T12:00:00.000Z"); return r.join(",") === "likes" && !p.views && p.likes === 7; })());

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
let stubMode = "normal";
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.includes("generativelanguage.googleapis.com")) {
    let sent = "";
    try { sent = JSON.parse(init.body).contents[0].parts[1].inlineData.data; } catch (e) { sent = ""; }
    const payload = stubMode === "overcap"
      ? { views: 999999999999999, likes: 6214, comments: null, shares: null, saves: null }
      : sent === knownB64
        ? { views: 86400, likes: "6,214", comments: 348, shares: 512, saves: 903 }
        : { views: null, likes: null, comments: null, shares: null, saves: null };
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }] }) };
  }
  if (u.includes("ip-api.com")) {
    return { ok: true, status: 200, json: async () => ({ status: "success", city: "Virginia Beach", region: "VA", country: "United States", org: "Verizon Business", isp: "Verizon Business" }) };
  }
  return realFetch(url, init);
};

const now = Date.now();
const iso = (ms) => new Date(ms).toISOString();
await store.set("config:markets", { flags: { "Virginia Beach": true } });
const creatorId = "creator-shots";
const otherCreatorId = "creator-shots-other";
const businessId = "business-shots";
const bookingId = "booking-shots";
const booking2Id = "booking-shots-2";
await store.set(`user:${creatorId}`, {
  id: creatorId, role: "creator", name: "Maya Reyes", email: "maya@example.test", status: "approved",
  handle: "mayabites757", localAudiencePct: 78, market: "Virginia Beach",
  creator: { handle: "mayabites757" },
});
await store.set(`user:${otherCreatorId}`, {
  id: otherCreatorId, role: "creator", name: "Other Creator", email: "other@example.test", status: "approved",
  handle: "othercreator", market: "Virginia Beach", creator: { handle: "othercreator" },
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
await store.set(`booking:${booking2Id}`, {
  id: booking2Id, creatorId, businessId, businessName: "Bella Notte", creatorName: "Maya Reyes",
  market: "Virginia Beach", title: "Brunch visit", status: "redeemed",
  redeemedAt: iso(now - 2 * 86400000), postDeadline: iso(now + 86400000),
  platformRequired: "instagram", compCostEntry: { amount: 150 },
});
const creatorToken = await auth.createSession(creatorId);
const creatorClient = makeClient();
const CRE = { Cookie: `signl_session=${creatorToken}` };

const submit = await creatorClient("POST", "/api/posts", {
  bookingId, url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  caption: "The rigatoni worth driving across town for.",
}, CRE);
check("creator pastes the post link: accepted", submit.status === 201 || submit.status === 200, String(submit.status));
const post = (await store.list("post:")).map((r) => r.value).find((p) => p.bookingId === bookingId);
check("post stored", !!post);
const TOKEN = post.reportToken;

// Upload the known-numbers screenshot.
const up = await creatorClient("POST", `/api/posts/${post.id}/insights`, { dataUrl: knownDataUrl }, CRE);
check("screenshot upload accepted", up.status === 201, String(up.status));
const shot = up.data && up.data.shot;
check("the read came back pending confirmation with the fixture's exact numbers",
  !!shot && shot.status === "pending_confirm"
  && shot.read && shot.read.views === KNOWN.views && shot.read.likes === KNOWN.likes
  && shot.read.comments === KNOWN.comments && shot.read.shares === KNOWN.shares && shot.read.saves === KNOWN.saves,
  JSON.stringify(shot && shot.read));
const gated = await store.get(`post:${post.id}`);
check("THE GATE: before confirm, no number moved, no snapshot, no reportedAt",
  !gated.views && !(gated.snapshots || []).length && !gated.reportedAt,
  JSON.stringify({ views: gated.views, snaps: (gated.snapshots || []).length, reportedAt: gated.reportedAt }));
const receipt = await store.get(`postshot:${post.id}:${shot.id}`);
check("the receipt image is stored byte for byte",
  !!receipt && receipt.dataBase64 === knownB64 && receipt.contentType === "image/png");

// Confirm with one correction (likes 6,214 -> 6,300) and one blank (shares).
const conf = await creatorClient("POST", `/api/posts/${post.id}/insights/confirm`, {
  shotId: shot.id, views: 86400, likes: 6300, comments: 348, shares: null, saves: 903,
}, CRE);
check("confirm accepted", conf.status === 200, String(conf.status));
const landed = await store.get(`post:${post.id}`);
check("confirmed numbers landed with the screenshot source on every counted metric",
  landed.views === 86400 && landed.likes === 6300 && landed.comments === 348 && landed.saves === 903
  && landed.metricSources.views === "screenshot" && landed.metricSources.likes === "screenshot"
  && landed.metricSources.saves === "screenshot");
check("the blanked metric stayed blank and unlabeled",
  (landed.shares === null || landed.shares === undefined) && !(landed.metricSources && landed.metricSources.shares));
check("a screenshot snapshot was appended and reportedAt set",
  (landed.snapshots || []).some((s) => s.source === "screenshot" && s.views === 86400) && !!landed.reportedAt);
const conf2 = await creatorClient("POST", `/api/posts/${post.id}/insights/confirm`, { shotId: shot.id, views: 1 }, CRE);
check("a second confirm of the same shot is refused", conf2.status === 409, String(conf2.status));

const pub = makeClient();
const page = await pub("GET", `/report/${TOKEN}`);
check("report page renders the screenshot numbers with the honest label",
  page.status === 200 && page.raw.includes("86,400") && page.raw.includes("from Maya's insights screenshot"),
  String(page.status));
check("report page footer names the screenshot lane",
  page.raw.includes("Numbers read from Maya's own insights screenshot"));

// Second post: blank screenshot, refusals, and the unconfigured lane.
const submit2 = await creatorClient("POST", "/api/posts", {
  bookingId: booking2Id, url: "https://www.instagram.com/reel/ABC123/",
  caption: "Brunch post.",
}, CRE);
check("second post (Instagram) accepted", submit2.status === 201 || submit2.status === 200, String(submit2.status));
const post2 = (await store.list("post:")).map((r) => r.value).find((p) => p.bookingId === booking2Id);
const upBlank = await creatorClient("POST", `/api/posts/${post2.id}/insights`, { dataUrl: blankDataUrl }, CRE);
check("blank screenshot uploads but reads as unreadable, nothing pending",
  upBlank.status === 201 && upBlank.data.shot.status === "unreadable" && upBlank.data.shot.read === null,
  JSON.stringify(upBlank.data && upBlank.data.shot));
const confBlank = await creatorClient("POST", `/api/posts/${post2.id}/insights/confirm`, { shotId: upBlank.data.shot.id, views: 5 }, CRE);
check("an unreadable shot can never be confirmed into numbers", confBlank.status === 400, String(confBlank.status));
const post2After = await store.get(`post:${post2.id}`);
check("the blank shot left no numbers and no snapshot",
  !post2After.views && !(post2After.snapshots || []).length && !post2After.reportedAt);
const garbage = await creatorClient("POST", `/api/posts/${post2.id}/insights`, { dataUrl: "data:text/plain;base64,aGVsbG8gd29ybGQ=" }, CRE);
check("a non-image upload is refused", garbage.status === 400, String(garbage.status));
const otherToken = await auth.createSession(otherCreatorId);
const otherClient = makeClient();
const foreign = await otherClient("POST", `/api/posts/${post.id}/insights`, { dataUrl: knownDataUrl }, { Cookie: `signl_session=${otherToken}` });
check("another creator cannot upload to Maya's post", foreign.status === 404, String(foreign.status));
const bizToken = await auth.createSession(businessId);
const bizClient = makeClient();
const bizUp = await bizClient("POST", `/api/posts/${post.id}/insights`, { dataUrl: knownDataUrl }, { Cookie: `signl_session=${bizToken}` });
check("a business cannot upload insights screenshots", bizUp.status === 403, String(bizUp.status));

const savedKey = process.env.GEMINI_API_KEY;
delete process.env.GEMINI_API_KEY;
delete process.env.GOOGLE_API_KEY;
const upNc = await creatorClient("POST", `/api/posts/${post2.id}/insights`, { dataUrl: knownDataUrl }, CRE);
check("with no reader configured the shot is stored as a receipt, unread, no pending read",
  upNc.status === 201 && upNc.data.shot.status === "stored_unread" && upNc.data.shot.read === null,
  JSON.stringify(upNc.data && upNc.data.shot));
const post2Nc = await store.get(`post:${post2.id}`);
check("the unconfigured upload still wrote no numbers",
  !post2Nc.views && !(post2Nc.snapshots || []).length);
process.env.GEMINI_API_KEY = savedKey;

// D1 regression, behaviorally: the reader returns an absurd
// views figure (a misread with three extra zeros). The read
// cleaner nulls it at the boundary, and an omitted-field
// confirm (the exact D1 reproduction) lands only the sane
// metric, never the capped one.
stubMode = "overcap";
const upOc = await creatorClient("POST", `/api/posts/${post2.id}/insights`, { dataUrl: knownDataUrl }, CRE);
check("D1: an over-cap read value comes back null, the sane one survives, still pending",
  upOc.status === 201 && upOc.data.shot.status === "pending_confirm"
  && upOc.data.shot.read.views === null && upOc.data.shot.read.likes === 6214,
  JSON.stringify(upOc.data && upOc.data.shot && upOc.data.shot.read));
const confOc = await creatorClient("POST", `/api/posts/${post2.id}/insights/confirm`, { shotId: upOc.data.shot.id }, CRE);
check("D1: the omitted-field confirm is accepted for the sane metric only",
  confOc.status === 200, String(confOc.status));
const post2Oc = await store.get(`post:${post2.id}`);
check("D1: likes landed labeled screenshot; the absurd views never landed anywhere",
  post2Oc.likes === 6214 && post2Oc.metricSources.likes === "screenshot"
  && !post2Oc.views && !(post2Oc.metricSources && post2Oc.metricSources.views)
  && (post2Oc.snapshots || []).every((s) => !s.views),
  JSON.stringify({ views: post2Oc.views, likes: post2Oc.likes }));
stubMode = "normal";

// Admin: cards + the receipt image itself.
const anon = makeClient();
const anonShot = await anon("GET", `/api/admin/campaign-reports/${post.id}/screenshot`);
check("the receipt route refuses anonymous reads", anonShot.status === 401 || anonShot.status === 403, String(anonShot.status));
const admin = makeClient();
const login = await admin("POST", "/api/auth/login", { email: process.env.ADMIN_EMAIL, password: ADMIN_PW });
check("admin signs in", login.status === 200, String(login.status));
const cards = await admin("GET", "/api/admin/campaign-reports");
const card = (cards.data.posts || []).find((p) => p.postId === post.id);
check("admin card: screenshot source at a glance + receipt on file",
  !!card && card.latestSource === "screenshot" && card.metrics.views.source === "screenshot"
  && !!card.insightsReceipt && card.insightsReceipt.status === "confirmed",
  JSON.stringify(card && { latestSource: card.latestSource, receipt: card.insightsReceipt }));
const img = await admin("GET", `/api/admin/campaign-reports/${post.id}/screenshot`);
check("admin receipt route serves the exact uploaded image",
  img.status === 200 && img.raw === knownB64 && String(img.headers["Content-Type"] || img.headers["content-type"] || "").includes("image/png"),
  String(img.status));

console.log(`\nverify-build326-shots: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
