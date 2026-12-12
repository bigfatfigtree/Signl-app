#!/usr/bin/env node
// Build -335: License Clearinghouse completion.
//
// The -326 campaign report gains the License this post action
// (fee shown at the creator's listed licensing fee, standard
// terms in plain words, granted state shown back on the
// report), a creator with NO listed fee receives an on-request
// ask that routes without a price (never an invented fee) and
// grants only when the creator names a fee and the business
// accepts it, and the granted license record carries the -335
// shape { licenseId, bookingId, postRef, creatorId, businessId,
// fee, termsDays: 90, scope, grantedAt, status }. Payment rides
// the existing paid lane: held at request, released at grant,
// recorded in test mode with no live charge.
//
// Run: node scripts/verify-build335.mjs

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const PORT = 8996;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_EMAIL = "admin@signl.test";
const ADMIN_PASSWORD = "<MASKED_SECRET_001>";

let passed = 0;
let failed = 0;
let currentPart = "boot";
function part(name) { currentPart = name; }
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`  ok [${currentPart}] ${name}`); }
  else { failed++; console.error(`FAIL [${currentPart}] ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "signl-build335-"));
const dbFile = path.join(tmp, "db.json");
let server = null;

function startServer() {
  server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], {
    cwd: root,
    env: { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: dbFile, SIGNL_TEST_ALLOW_BUSINESS: "1", APP_URL: BASE, ADMIN_EMAIL, ADMIN_PASSWORD },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stderr.on("data", (d) => process.stderr.write("[server] " + d));
}
async function stopServer() {
  if (!server) return;
  server.kill("SIGTERM");
  await new Promise((r) => setTimeout(r, 400));
  server = null;
}
async function waitUp() {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`${BASE}/api/bootstrap`); if (r.ok) return; } catch (e) { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("server did not come up");
}

function makeClient() {
  const jar = new Map();
  return async function api(method, p, body) {
    const headers = { "Content-Type": "application/json" };
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(BASE + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) for (const part of setCookie.split(/,(?=[^;]+=)/)) {
      const m = part.trim().match(/^([^=]+)=([^;]*)/);
      if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); }
    }
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch (e) { /* html error page */ }
    return { status: res.status, data, text };
  };
}

const uniq = () => Math.random().toString(36).slice(2, 9);
let n = 0;
function creatorPayload(overrides = {}) {
  n += 1;
  return {
    role: "creator",
    name: `License Creator ${n}`,
    email: `lic${n}-${uniq()}@fixtures.dev`,
    password: "<redacted>",
    market: "Hampton Roads",
    city: "Norfolk",
    handle: `lic${n}${uniq()}`,
    categories: ["Food & Drink"],
    compCategories: ["Restaurant meals"],
    tierBand: "Locals",
    followerCount: 3000,
    avgViews: 900,
    localAudiencePct: 62,
    bio: "",
    agreedHonestPosts: true,
    agreedFtcDisclosure: true,
    agreedPostCompliance: true,
    agreedTerms: true, agreedPostCompliance: true,
    ...overrides,
  };
}
async function registerCreator(overrides = {}) {
  const c = makeClient();
  const payload = creatorPayload(overrides);
  const r = await c("POST", "/api/auth/register", payload);
  return { client: c, payload, res: r, user: r.data && r.data.user };
}
async function registerBusiness(admin, planId, businessName) {
  const c = makeClient();
  const r = await c("POST", "/api/auth/register", {
    role: "business",
    name: "Biz Owner",
    email: `biz-${uniq()}@fixtures.dev`,
    password: "<redacted>",
    market: "Hampton Roads",
    city: "Norfolk",
    businessName,
    category: "Restaurant",
    planId,
    agreedTerms: true, agreedPostCompliance: true,
  });
  if (r.status === 201) {
    await admin("POST", "/api/admin/review", { userId: r.data.user.id, decision: "approve" });
    await admin("POST", "/api/admin/businesses/activate", { userId: r.data.user.id });
  }
  return { client: c, res: r, user: r.data && r.data.user };
}
async function adminClient() {
  const c = makeClient();
  const r = await c("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  if (r.status !== 200) throw new Error("admin login failed: " + r.status);
  return c;
}
async function countEvents(admin, type) {
  const r = await admin("GET", `/api/admin/events?type=${encodeURIComponent(type)}&limit=2000`);
  return (r.data.events || []).length;
}
async function momentumOf(client) {
  const me = await client("GET", "/api/auth/me");
  return me.data.user.momentum;
}
function editDb(fn) {
  const db = JSON.parse(fs.readFileSync(dbFile, "utf8"));
  fn(db);
  fs.writeFileSync(dbFile, JSON.stringify(db, null, 1));
}

const DAY = 24 * 3600 * 1000;
let postN = 0;
async function deliveredPost(admin, bizC, creatorReg, offerBody) {
  await admin("POST", "/api/admin/review", { userId: creatorReg.user.id, decision: "approve" });
  const off = await bizC("POST", "/api/offers", { spots: 1, creatorId: creatorReg.user.id, ...offerBody });
  if (off.status !== 201) throw new Error("offer failed: " + JSON.stringify(off.data));
  const acc = await creatorReg.client("POST", `/api/offers/${off.data.offer.id}/accept`, { visitDate: "2026-10-21" });
  if (acc.status !== 201) throw new Error("accept failed: " + JSON.stringify(acc.data));
  const conf = await bizC("POST", `/api/bookings/${acc.data.booking.id}/confirm`, {});
  if (conf.status !== 200) throw new Error("confirm failed: " + JSON.stringify(conf.data));
  postN += 1;
  const post = await creatorReg.client("POST", "/api/posts", { bookingId: acc.data.booking.id, url: `https://www.instagram.com/p/license${postN}/`, disclosedComp: true });
  if (post.status !== 201) throw new Error("post failed: " + JSON.stringify(post.data));
  return { offer: off.data.offer, booking: acc.data.booking, post: post.data.post };
}


function readDb() { return JSON.parse(fs.readFileSync(dbFile, "utf8")); }
async function reportHtml(postId) {
  const db = readDb();
  const post = db[`post:${postId}`];
  if (!post || !post.reportToken) return { status: 0, html: "" };
  const res = await fetch(`${BASE}/api/reportpage/${post.reportToken}`);
  return { status: res.status, html: await res.text() };
}

try {
  startServer();
  await waitUp();
  const admin = await adminClient();
  const bizReg = await registerBusiness(admin, "self-service", "Clearinghouse Kitchen");
  const bizC = bizReg.client;
  check("business registered + activated", bizReg.res.status === 201, JSON.stringify(bizReg.res.data).slice(0, 200));

  part("priced loop: report action -> request -> approve -> grant on report");
  const feeC = await registerCreator({});
  await admin("POST", "/api/admin/review", { userId: feeC.user.id, decision: "approve" });
  const setFee = await feeC.client("PATCH", "/api/me/profile", { licensingFee: 80 });
  check("creator lists an $80 licensing fee", setFee.status === 200 && setFee.data.user.creator.licensingFee === 80, JSON.stringify(setFee.data).slice(0, 200));
  const v1 = await deliveredPost(admin, bizC, feeC, { title: "Comp dinner 335", whatComped: "Meal for two, on us", dollarCap: 100 });

  const rep1 = await reportHtml(v1.post.id);
  check("campaign report renders (200)", rep1.status === 200, `${rep1.status}`);
  check("report shows the License this post action at the listed fee", rep1.html.includes("License this post") && rep1.html.includes("$80") && rep1.html.includes(`?licensePost=${v1.post.id}`), rep1.html.slice(rep1.html.indexOf("LICENSE"), rep1.html.indexOf("LICENSE") + 400));
  check("report states the standard terms in plain words (90 days, repost + ad, never longer, creator owns it)", rep1.html.includes("90 days") && rep1.html.includes("run it as an ad") && rep1.html.includes("never longer") && rep1.html.includes("owns this content, always"), "");

  const home1 = await bizC("GET", "/api/me/business-home");
  const lib1 = ((home1.data && home1.data.home && home1.data.home.contentLibrary) || []);
  const libRow1 = lib1.find((r) => r.postId === v1.post.id);
  check("content library row carries the post id and the native license fee for the action", !!libRow1 && !!libRow1.license && libRow1.license.type === "native" && libRow1.license.fee === 80, JSON.stringify(libRow1 && libRow1.license));

  const req1 = await bizC("POST", `/api/posts/${v1.post.id}/license-request`, {});
  const rec1 = req1.data && req1.data.licenseRequest;
  check("request created: pending, held, paid-lane math (80 -> 82.40 / 77.60)", req1.status === 201 && rec1.status === "pending" && rec1.escrowState === "held" && rec1.businessTotal === 82.4 && rec1.creatorNet === 77.6, `${req1.status} ${JSON.stringify(req1.data).slice(0, 250)}`);
  check("request record carries the -335 shape from birth", !!rec1 && rec1.licenseId === rec1.id && rec1.postRef === v1.post.url && rec1.bookingId === v1.booking.id && rec1.creatorId === feeC.user.id && rec1.businessId === bizReg.user.id && rec1.termsDays === 90 && rec1.scope === "repost + paid ad use" && rec1.grantedAt === null, JSON.stringify(rec1).slice(0, 300));

  const creatorList1 = await feeC.client("GET", "/api/license-requests");
  check("creator is notified: the pending request is in their license list", creatorList1.status === 200 && (creatorList1.data.licenseRequests || []).some((l) => l.id === rec1.id && l.status === "pending"), JSON.stringify(creatorList1.data).slice(0, 200));

  const approve1 = await feeC.client("POST", `/api/license-requests/${rec1.id}/respond`, { decision: "approve" });
  const granted1 = approve1.data && approve1.data.licenseRequest;
  check("one-tap approve grants: status granted, escrow released, payment recorded through the paid lane", approve1.status === 200 && granted1.status === "granted" && granted1.escrowState === "released" && granted1.fee === 80 && granted1.creatorNet === 77.6, JSON.stringify(approve1.data).slice(0, 250));
  check("granted record is complete: grantedAt stamped, 90-day window, termsDays 90, scope named", !!granted1 && !!granted1.grantedAt && granted1.termsDays === 90 && granted1.scope === "repost + paid ad use" && Date.parse(granted1.windowEndsAt) > Date.now() + 89 * DAY && Date.parse(granted1.windowEndsAt) < Date.now() + 91 * DAY, JSON.stringify(granted1).slice(0, 300));

  const rep2 = await reportHtml(v1.post.id);
  check("granted license shows on the campaign report: Licensed, 90 days, $80", rep2.html.includes("Licensed · 90 days · $80") && rep2.html.includes("run it as an ad"), rep2.html.slice(rep2.html.indexOf("LICENSE"), rep2.html.indexOf("LICENSE") + 400));
  const home2 = await bizC("GET", "/api/me/business-home");
  const lib2 = ((home2.data && home2.data.home && home2.data.home.contentLibrary) || []);
  const libRow2 = lib2.find((r) => r.postId === v1.post.id);
  check("business library now reads the post as licensed at the fee", !!libRow2 && libRow2.license.type === "licensed" && libRow2.license.fee === 80, JSON.stringify(libRow2 && libRow2.license));
  const creatorList2 = await feeC.client("GET", "/api/license-requests");
  check("creator side shows the granted license too", (creatorList2.data.licenseRequests || []).some((l) => l.id === rec1.id && l.status === "granted"), "");

  part("decline path");
  const v2 = await deliveredPost(admin, bizC, feeC, { title: "Comp lunch 335", whatComped: "Meal for one, on us", dollarCap: 50 });
  const req2 = await bizC("POST", `/api/posts/${v2.post.id}/license-request`, {});
  const decline2 = await feeC.client("POST", `/api/license-requests/${req2.data.licenseRequest.id}/respond`, { decision: "decline" });
  check("decline ends it cleanly: declined, held money refunded, no grant fields stamped", decline2.status === 200 && decline2.data.licenseRequest.status === "declined" && decline2.data.licenseRequest.escrowState === "refunded" && decline2.data.licenseRequest.grantedAt === null, JSON.stringify(decline2.data).slice(0, 200));
  const repD = await reportHtml(v2.post.id);
  check("after a decline the report offers the action again (no license shown)", repD.html.includes("License this post") && !repD.html.includes("Licensed · 90 days"), "");

  part("no-fee-listed path: on request, no invented price");
  const noFeeC = await registerCreator({});
  const v3 = await deliveredPost(admin, bizC, noFeeC, { title: "Comp brunch 335", whatComped: "Brunch for two, on us", dollarCap: 60 });
  const rep3 = await reportHtml(v3.post.id);
  check("report shows licensing available on request, with no price invented", rep3.html.includes("Available on request") && rep3.html.includes("has not listed a fee") && rep3.html.includes("License this post"), rep3.html.slice(rep3.html.indexOf("LICENSE"), rep3.html.indexOf("LICENSE") + 400));
  const req3 = await bizC("POST", `/api/posts/${v3.post.id}/license-request`, {});
  const rec3 = req3.data && req3.data.licenseRequest;
  check("on-request ask created with fee null and nothing held", req3.status === 201 && rec3.fee === null && rec3.businessTotal === null && rec3.creatorNet === null && rec3.priceState === "on_request" && rec3.escrowState === "none" && rec3.status === "pending", `${req3.status} ${JSON.stringify(req3.data).slice(0, 250)}`);
  const approve3 = await noFeeC.client("POST", `/api/license-requests/${rec3.id}/respond`, { decision: "approve" });
  check("a bare approve on a priceless ask is refused: the creator must name a fee (no free license invented)", approve3.status === 400 && /name the fee/i.test(JSON.stringify(approve3.data)), `${approve3.status} ${JSON.stringify(approve3.data).slice(0, 200)}`);
  const counter3 = await noFeeC.client("POST", `/api/license-requests/${rec3.id}/respond`, { decision: "counter", fee: 120 });
  check("creator names their fee: request countered at 120 (pay 123.60, creator keeps 116.40)", counter3.status === 200 && counter3.data.licenseRequest.status === "countered" && counter3.data.licenseRequest.counterFee === 120 && counter3.data.licenseRequest.counterBusinessTotal === 123.6 && counter3.data.licenseRequest.counterCreatorNet === 116.4, JSON.stringify(counter3.data).slice(0, 250));
  const accept3 = await bizC("POST", `/api/license-requests/${rec3.id}/counter-decision`, { decision: "accept" });
  const granted3 = accept3.data && accept3.data.licenseRequest;
  check("business accepts: granted at the named fee, escrow released, grantedAt stamped", accept3.status === 200 && granted3.status === "granted" && granted3.fee === 120 && granted3.creatorNet === 116.4 && granted3.escrowState === "released" && !!granted3.grantedAt && granted3.priceState === "agreed", JSON.stringify(accept3.data).slice(0, 250));
  const rep4 = await reportHtml(v3.post.id);
  check("the named-fee grant shows on the report: Licensed, 90 days, $120", rep4.html.includes("Licensed · 90 days · $120"), rep4.html.slice(rep4.html.indexOf("LICENSE"), rep4.html.indexOf("LICENSE") + 300));

  part("client wiring");
  const appJs = fs.readFileSync(path.join(root, "public", "app.js"), "utf8");
  check("library wires the License this post action, priced and on-request", appJs.includes("License this post") && appJs.includes("requestLicenseNoFee335(") && appJs.includes("data-lic-post"));
  check("report deep link lands a business on the post (licensePost param handled)", appJs.includes("licensePost") && appJs.includes("licenseFocus335"));
  check("creator visit card handles the priceless ask (name my fee, no bare approve)", appJs.includes("Name my fee") && appJs.includes("carries no price"));
  const reportJs = fs.readFileSync(path.join(root, "netlify", "functions", "lib", "campaign-report.js"), "utf8");
  check("report page carries the license card states", reportJs.includes("Licensed · 90 days") && reportJs.includes("Available on request") && reportJs.includes("Standard license included"));
  check("no em dashes in the new report or router license copy", !/—/.test(reportJs.slice(reportJs.indexOf("Build -335"))) && !appJs.includes("requestLicenseNoFee335 —"));
} catch (err) {
  failed++;
  console.error("SUITE ERROR:", err && err.stack || err);
} finally {
  await stopServer();
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(`\nBuild -335 verification: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
