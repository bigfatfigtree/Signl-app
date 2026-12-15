#!/usr/bin/env node
// Build -416 verification: the posting clock is PER-BOOKING
// (Jeff, 2026-12-15 16:14 ET: "The clock should be custom to what
// the business bought. And it should always be tracked based on
// that.").
//
//   - No universal deadline: postWindowHours returns the booking's
//     own deliverables window or null; COMPLIANCE.onTimeHours is
//     gone from every code path.
//   - The deliverables window is optional: the composer defaults
//     to "No deadline"; a booking with no window has no clock (no
//     reminders, pause, ban, silent strike, or timeliness score).
//   - Deadline-bearing bookings keep the old ladder geometry,
//     re-anchored: deadline -> stage 1; +3d stage 2; +4d stage 3;
//     +5d hard-stop pause; +28d after the deadline the ban.
//   - Proof on a no-deadline booking: delivered, onTime null, no
//     Momentum timeliness adjustment, late streak untouched.
//   - One-time flag-guarded migration (clock_rewire_416) clears
//     the old universal 48/missing window, keeps explicit windows.
//
// Fixtures drive the real routes + sweep against a throwaway
// local DB, with time travel by editing the JSON DB while the
// server is down (the verify-compliance pattern).
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const PORT = 8977;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_EMAIL = "admin@signl.test";
const ADMIN_PASSWORD = "AdminPass!416x";
const PW = "FixturePass!416";
const DAY = 24 * 3600 * 1000;
const HOUR = 3600 * 1000;

let passed = 0, failed = 0, currentPart = "boot";
const failures = [];
function part(name) { currentPart = name; }
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`  ok [${currentPart}] ${name}`); }
  else { failed++; failures.push(`[${currentPart}] ${name}`); console.error(`FAIL [${currentPart}] ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

// ---------- statics ----------
part("statics");
const routerSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
const scoreSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/score.js"), "utf8");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const buildSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
check("stamp is 2026.12.15-416 in build.js + shell", buildSrc.includes('exports.BUILD_ID = "2026.12.15-416"') && indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-416"'));
check("no -415 stamp left", !buildSrc.includes("2026.12.15-415") && !indexHtml.includes("2026.12.15-415"));
check("COMPLIANCE.onTimeHours deleted from every code path", !routerSrc.includes("onTimeHours") && !scoreSrc.includes("onTimeHours"));
check("hardStopDays deleted (geometry is deadline-anchored)", !routerSrc.includes("hardStopDays"));
check("server standards carry windowHours: null", routerSrc.includes("comp: { posts: 1, story: true, windowHours: null }") && routerSrc.includes("coupon: { posts: 1, story: false, windowHours: null }"));
check("client standards mirror windowHours: null", appJs.includes("comp: { posts: 1, story: true, windowHours: null }"));
check("composer offers No deadline as the default selection", appJs.includes('<option value="none" ${cur.windowHours === null ? "selected" : ""}>No deadline</option>'));
check("composer window no longer preselects 48 as Recommended", !appJs.includes('rec("o2-drec-window", cur.windowHours === std.windowHours)'));
check("LOADER RULE: router point-get count still 619", (routerSrc.match(/store\.get\(/g) || []).length === 619, String((routerSrc.match(/store\.get\(/g) || []).length));
check("migration present: flag + event type", routerSrc.includes("config:clockRewire416") && routerSrc.includes('"clock_rewire_416"'));
check("paid deadline derivation untouched (postingDeadlineFor standard = +7d)", routerSrc.includes('if (t.type === "standard") return new Date(Date.parse(booking.redeemedAt) + 7 * DAY_MS).toISOString();'));
check("payment-timing 48h lines kept (not posting copy)", routerSrc.includes("payment lands within 48 hours after you complete the booking"));

// ---------- live fixtures ----------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "signl-build416-"));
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
async function stopServer() { if (!server) return; server.kill("SIGTERM"); await new Promise((r) => setTimeout(r, 400)); server = null; }
async function waitUp() {
  for (let i = 0; i < 60; i++) { try { const r = await fetch(`${BASE}/api/bootstrap`); if (r.ok) return; } catch (e) {} await new Promise((r) => setTimeout(r, 250)); }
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
    if (setCookie) for (const part of setCookie.split(/,(?=[^;]+=)/)) { const m = part.trim().match(/^([^=]+)=([^;]*)/); if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); } }
    const text = await res.text();
    let data = null; try { data = JSON.parse(text); } catch (e) {}
    return { status: res.status, data, text };
  };
}
const uniq = () => Math.random().toString(36).slice(2, 9);
let n = 0;
function creatorPayload(overrides = {}) {
  n += 1;
  return {
    role: "creator", name: `Clock Creator ${n}`, email: `clock${n}-${uniq()}@fixtures.dev`, password: PW,
    market: "Hampton Roads", city: "Norfolk", handle: `clock${n}${uniq()}`,
    categories: ["Food & Drink"], compCategories: ["Restaurant meals"], tierBand: "Locals",
    followerCount: 3000, avgViews: 900, localAudiencePct: 62, bio: "",
    agreedHonestPosts: true, agreedFtcDisclosure: true, agreedPostCompliance: true, agreedTerms: true,
    ...overrides,
  };
}
async function registerCreator(overrides = {}) {
  const c = makeClient();
  const payload = creatorPayload(overrides);
  const r = await c("POST", "/api/auth/register", payload);
  if (r.status !== 201) throw new Error("creator register failed: " + JSON.stringify(r.data));
  return { client: c, payload, user: r.data.user };
}
async function adminClient() {
  const c = makeClient();
  const r = await c("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  if (r.status !== 200) throw new Error("admin login failed: " + r.status);
  return c;
}
async function registerBusiness(admin, name) {
  const c = makeClient();
  const r = await c("POST", "/api/auth/register", {
    role: "business", name: "Biz Owner", email: `biz-${uniq()}@fixtures.dev`, password: PW,
    market: "Hampton Roads", city: "Norfolk", businessName: name, category: "Restaurant", planId: "growth",
    agreedTerms: true, agreedPostCompliance: true,
  });
  if (r.status !== 201) throw new Error("business register failed: " + JSON.stringify(r.data));
  await admin("POST", "/api/admin/review", { userId: r.data.user.id, decision: "approve" });
  await admin("POST", "/api/admin/businesses/activate", { userId: r.data.user.id });
  return { client: c, user: r.data.user };
}
function editDb(fn) {
  const db = JSON.parse(fs.readFileSync(dbFile, "utf8"));
  fn(db);
  fs.writeFileSync(dbFile, JSON.stringify(db, null, 1));
}
function readDb() { return JSON.parse(fs.readFileSync(dbFile, "utf8")); }
async function countEvents(admin, type) {
  const r = await admin("GET", `/api/admin/events?type=${encodeURIComponent(type)}&limit=2000`);
  return (r.data.events || []);
}
async function momentumOf(client) {
  const me = await client("GET", "/api/auth/me");
  return me.data.user.momentum;
}
async function visitFor(admin, bizC, creatorReg, title, deliverables) {
  await admin("POST", "/api/admin/review", { userId: creatorReg.user.id, decision: "approve" });
  const body = { title, whatComped: "Meal for two, on us", dollarCap: 100, spots: 1, creatorId: creatorReg.user.id };
  if (deliverables) body.deliverables = deliverables;
  const off = await bizC("POST", "/api/offers", body);
  if (off.status !== 201) throw new Error("offer failed: " + JSON.stringify(off.data));
  const acc = await creatorReg.client("POST", `/api/offers/${off.data.offer.id}/accept`, { visitDate: "2026-12-20" });
  if (acc.status !== 201) throw new Error("accept failed: " + JSON.stringify(acc.data));
  const conf = await bizC("POST", `/api/bookings/${acc.data.booking.id}/confirm`, {});
  if (conf.status !== 200) throw new Error("confirm failed: " + JSON.stringify(conf.data));
  return { offerId: off.data.offer.id, bookingId: acc.data.booking.id, booking: conf.data.booking };
}
function shiftBooking(bookingId, redeemedMs, postDeadlineMs) {
  editDb((db) => {
    const b = db[`booking:${bookingId}`];
    if (!b) throw new Error("booking not in db: " + bookingId);
    b.redeemedAt = new Date(redeemedMs).toISOString();
    b.postDeadline = postDeadlineMs === null ? null : new Date(postDeadlineMs).toISOString();
    b.compliance = {};
  });
}

try {
  startServer();
  await waitUp();
  const admin = await adminClient();
  const biz = await registerBusiness(admin, "Clock Test Kitchen");
  const bizC = biz.client;

  // ---------- E: migration (runs on the first sweep) ----------
  part("E: migration");
  const migCreator = await registerCreator({});
  await admin("POST", "/api/admin/review", { userId: migCreator.user.id, decision: "approve" });
  const now0 = Date.now();
  const iso = (ms) => new Date(ms).toISOString();
  const mkBooking = (id, over) => ({
    id, offerId: null, businessId: biz.user.id, businessName: "Clock Test Kitchen",
    creatorId: migCreator.user.id, creatorName: migCreator.user.name, creatorHandle: "clockmig",
    market: "Hampton Roads", title: `Migration ${id}`, whatComped: "Meal", dollarCap: 50,
    code: "MIG" + id, codeStatus: "burned", status: "redeemed", createdAt: iso(now0 - 2 * DAY),
    redeemedAt: iso(now0 - DAY), redeemMethod: "business_confirm", compliance: {}, ...over,
  });
  const e1 = mkBooking("e1", { deliverables: { posts: 1, story: true, windowHours: 48 }, postDeadline: iso(now0 - DAY + 48 * HOUR), compliance: { banAt: iso(now0 + 27 * DAY) } });
  const e2 = mkBooking("e2", { deliverables: { posts: 1, story: true, windowHours: 72 }, postDeadline: iso(now0 - DAY + 72 * HOUR), compliance: { banAt: iso(now0 + 30 * DAY) } });
  const e3 = mkBooking("e3", { kind: "paid", paidLane: { escrowState: "held", rate: 100 }, deliverables: { posts: 1, story: true, windowHours: 48 }, status: "booked", redeemedAt: null, codeStatus: "issued", postDeadline: null, compliance: {} });
  const e4 = mkBooking("e4", { deliverables: { posts: 1, story: true }, postDeadline: iso(now0 - DAY + 48 * HOUR), compliance: {} });
  const e3Before = JSON.stringify(e3);
  await stopServer();
  editDb((db) => {
    // An opportunistic sweep may already have run (and consumed)
    // the migration on an empty store during registration; clear
    // the flag so this pass runs against the seeded records.
    delete db["config:clockRewire416"];
    for (const b of [e1, e2, e3, e4]) db[`booking:${b.id}`] = b;
    db["offer:e5"] = { id: "e5", businessId: biz.user.id, creatorId: migCreator.user.id, kind: "comp", status: "open", title: "Migration offer 48", deliverables: { posts: 1, story: true, windowHours: 48 }, createdAt: iso(now0 - DAY) };
    db["offer:e6"] = { id: "e6", businessId: biz.user.id, creatorId: migCreator.user.id, kind: "comp", status: "open", title: "Migration offer 72", deliverables: { posts: 1, story: true, windowHours: 72 }, createdAt: iso(now0 - DAY) };
  });
  startServer();
  await waitUp();
  const adminE = await adminClient();
  const sweepE = await adminE("POST", "/api/admin/compliance/sweep", {});
  check("sweep ran", sweepE.status === 200, JSON.stringify(sweepE.data).slice(0, 200));
  const dbE = readDb();
  check("48-window in-flight booking cleared (window null, postDeadline null, banAt null)",
    dbE["booking:e1"].deliverables.windowHours === null && dbE["booking:e1"].postDeadline === null && !dbE["booking:e1"].compliance.banAt,
    JSON.stringify(dbE["booking:e1"]));
  check("missing-window in-flight booking cleared", dbE["booking:e4"].deliverables.windowHours === null && dbE["booking:e4"].postDeadline === null);
  check("explicit 72h booking kept intact (window, deadline, banAt)", dbE["booking:e2"].deliverables.windowHours === 72 && dbE["booking:e2"].postDeadline === e2.postDeadline && dbE["booking:e2"].compliance.banAt === e2.compliance.banAt);
  check("paid booking byte-identical", JSON.stringify(dbE["booking:e3"]) === e3Before);
  check("open offer with 48 normalized to null", dbE["offer:e5"].deliverables.windowHours === null);
  check("open offer with explicit 72 kept", dbE["offer:e6"].deliverables.windowHours === 72);
  const flag = dbE["config:clockRewire416"];
  check("flag stored done with counts", !!flag && flag.done === true && flag.counts.clearedInFlight === 2 && flag.counts.keptOwnWindow === 1 && flag.counts.paidSkipped === 1 && flag.counts.offersNormalized === 1, JSON.stringify(flag));
  const migEvents = await countEvents(adminE, "clock_rewire_416");
  check("clock_rewire_416 summary event logged with the migration counts", migEvents.some((e) => e.data && e.data.clearedInFlight === 2 && e.data.keptOwnWindow === 1 && e.data.paidSkipped === 1 && e.data.offersNormalized === 1), JSON.stringify(migEvents.map((e) => e.data)));

  // ---------- A: comped, window 24h ----------
  part("A: window 24h");
  const cA = await registerCreator({});
  const vA = await visitFor(admin, bizC, cA, "Window 24 visit", { posts: 1, story: true, windowHours: 24 });
  check("postDeadline = redemption + 24h (not 48h)", Math.abs(Date.parse(vA.booking.postDeadline) - Date.parse(vA.booking.redeemedAt) - 24 * HOUR) < 5000, vA.booking.postDeadline);
  await stopServer();
  const redA = Date.now() - 25 * HOUR;
  shiftBooking(vA.bookingId, redA, redA + 24 * HOUR);
  startServer();
  await waitUp();
  const adminA = await adminClient();
  await adminA("POST", "/api/admin/compliance/sweep", {});
  let dbA = readDb();
  check("at +25h: visit_late stamped on the 24h deadline", !!dbA[`booking:${vA.bookingId}`].compliance.visitLateAt, JSON.stringify(dbA[`booking:${vA.bookingId}`].compliance));
  check("at +25h: stage 1 reminder fired", !!dbA[`booking:${vA.bookingId}`].compliance.reminder1At);
  const meA = await cA.client("GET", "/api/auth/me");
  check("at +25h: creator not paused yet", !meA.data.user.standing || meA.data.user.standing.state === "good", JSON.stringify(meA.data.user.standing));
  await stopServer();
  const redA2 = Date.now() - 6 * DAY; // deadline 5d ago; pause = deadline + 5d = now
  shiftBooking(vA.bookingId, redA2, redA2 + 24 * HOUR);
  startServer();
  await waitUp();
  const adminA2 = await adminClient();
  await adminA2("POST", "/api/admin/compliance/sweep", {});
  const meA2 = await cA.client("GET", "/api/auth/me");
  check("pause lands at deadline + 5d", !!meA2.data.user.standing && meA2.data.user.standing.state === "paused", JSON.stringify(meA2.data.user.standing));

  // ---------- B: comped, window 168h ----------
  part("B: window 168h");
  const cB = await registerCreator({});
  const vB = await visitFor(admin, bizC, cB, "Window 168 visit", { posts: 1, story: true, windowHours: 168 });
  await stopServer();
  const redB = Date.now() - 49 * HOUR;
  shiftBooking(vB.bookingId, redB, redB + 168 * HOUR);
  startServer();
  await waitUp();
  const adminB = await adminClient();
  await adminB("POST", "/api/admin/compliance/sweep", {});
  let dbB = readDb();
  check("at +49h on a 168h window: NOTHING fires (no 48h nudge, no late)", !dbB[`booking:${vB.bookingId}`].compliance.visitLateAt && !dbB[`booking:${vB.bookingId}`].compliance.reminder1At, JSON.stringify(dbB[`booking:${vB.bookingId}`].compliance));
  await stopServer();
  const redB2 = Date.now() - 169 * HOUR;
  shiftBooking(vB.bookingId, redB2, redB2 + 168 * HOUR);
  startServer();
  await waitUp();
  const adminB2 = await adminClient();
  await adminB2("POST", "/api/admin/compliance/sweep", {});
  dbB = readDb();
  check("visit_late only after +168h", !!dbB[`booking:${vB.bookingId}`].compliance.visitLateAt);

  // ---------- C: comped, no window ----------
  part("C: no window");
  const cC = await registerCreator({});
  const vC = await visitFor(admin, bizC, cC, "No window visit", null);
  check("no-window booking: postDeadline is null at redemption", vC.booking.postDeadline === null, JSON.stringify(vC.booking.postDeadline));
  await stopServer();
  const redC = Date.now() - 31 * DAY;
  shiftBooking(vC.bookingId, redC, null);
  startServer();
  await waitUp();
  const adminC = await adminClient();
  await adminC("POST", "/api/admin/compliance/sweep", {});
  await adminC("POST", "/api/admin/compliance/sweep", {});
  const dbC = readDb();
  const compC = dbC[`booking:${vC.bookingId}`].compliance || {};
  check("sweeps at +31d: no late, no reminders, no pause/ban stamps, no banAt", !compC.visitLateAt && !compC.reminder1At && !compC.missedDeadlineAt && !compC.bannedAt && !compC.banAt && !compC.silentStrikeAt, JSON.stringify(compC));
  const meC = await cC.client("GET", "/api/auth/me");
  check("creator standing untouched", !meC.data.user.standing || meC.data.user.standing.state === "good", JSON.stringify(meC.data.user.standing));
  check("no silent strikes", !meC.data.user.silentStrikes, String(meC.data.user.silentStrikes));
  const bkC = await bizC("GET", `/api/bookings/${vC.bookingId}`);
  check("complianceStatusFor stays post_due with null pauseAt/banAt", !!bkC.data.booking && !!bkC.data.booking.compliance && bkC.data.booking.compliance.status === "post_due" && bkC.data.booking.compliance.pauseAt === null && bkC.data.booking.compliance.banAt === null, JSON.stringify(bkC.data.booking && bkC.data.booking.compliance));
  const mC0 = await momentumOf(cC.client);
  const postC = await cC.client("POST", "/api/posts", { bookingId: vC.bookingId, url: "https://www.instagram.com/p/clockc1/", disclosedComp: true });
  check("proof at +31d accepted", postC.status === 201, JSON.stringify(postC.data).slice(0, 200));
  check("post.onTime is null with the noDeadline marker", !!postC.data.post && postC.data.post.onTime === null && postC.data.post.noDeadline === true, JSON.stringify(postC.data.post));
  const mC1 = await momentumOf(cC.client);
  const timelinessKinds = (m) => (m.ledger || []).filter((e) => ["post_on_time", "post_late", "post_late_penalty", "post_late_fuse", "streak_bonus"].includes(e.kind)).length;
  check("no Momentum timeliness adjustment for the no-deadline post", timelinessKinds(mC1) === timelinessKinds(mC0), JSON.stringify(mC1.ledger));
  const dbC2 = readDb();
  const userC = Object.values(dbC2).find((v) => v && v.id === cC.user.id);
  check("late streak untouched by the no-deadline post", !userC.lateStreakCount && !userC.lateStreakPauseUntil, JSON.stringify({ c: userC.lateStreakCount, p: userC.lateStreakPauseUntil }));
  const bkC2 = dbC2[`booking:${vC.bookingId}`];
  check("no late bookkeeping on the booking (no lateDeliveredAt / extremelyLateAt)", !(bkC2.compliance && (bkC2.compliance.lateDeliveredAt || bkC2.compliance.extremelyLateAt)), JSON.stringify(bkC2.compliance));

  // ---------- D: Momentum + streak ----------
  part("D: momentum + streak");
  async function postFor(creatorReg, title, deliverables, shiftDaysAgo, urlSlug) {
    const v = await visitFor(admin, bizC, creatorReg, title, deliverables);
    if (shiftDaysAgo) {
      await stopServer();
      const red = Date.now() - shiftDaysAgo * DAY;
      const win = deliverables ? deliverables.windowHours : null;
      shiftBooking(v.bookingId, red, win ? red + win * HOUR : null);
      startServer();
      await waitUp();
    }
    const r = await creatorReg.client("POST", "/api/posts", { bookingId: v.bookingId, url: `https://www.instagram.com/p/${urlSlug}/`, disclosedComp: true });
    if (r.status !== 201) throw new Error("post failed: " + JSON.stringify(r.data));
    return r.data.post;
  }
  // on-time deadline post takes the +20 path
  const cD1 = await registerCreator({});
  const pOn = await postFor(cD1, "D on-time", { posts: 1, story: true, windowHours: 48 }, 0, "clockd-on");
  check("on-time deadline post: onTime true", pOn.onTime === true, JSON.stringify(pOn.onTime));
  const mD1 = await momentumOf(cD1.client);
  check("on-time deadline post earns post_on_time +20", (mD1.ledger || []).some((e) => e.kind === "post_on_time" && e.points === 20), JSON.stringify(mD1.ledger));
  // L, L, ND, L pauses (ND skipped)
  const cD2 = await registerCreator({});
  await cD2.client("PATCH", "/api/me/profile", { maxVisitsPerWeek: 7 });
  await postFor(cD2, "D L1", { posts: 1, story: true, windowHours: 24 }, 2, "clockd-l1");
  await postFor(cD2, "D L2", { posts: 1, story: true, windowHours: 24 }, 2, "clockd-l2");
  const pNd = await postFor(cD2, "D ND", null, 2, "clockd-nd");
  check("interleaved no-deadline post: onTime null", pNd.onTime === null);
  let dbD = readDb();
  let userD2 = Object.values(dbD).find((v) => v && v.id === cD2.user.id);
  check("after L,L,ND: no streak pause yet", !userD2.lateStreakPauseUntil, String(userD2.lateStreakPauseUntil));
  await postFor(cD2, "D L3", { posts: 1, story: true, windowHours: 24 }, 2, "clockd-l3");
  dbD = readDb();
  userD2 = Object.values(dbD).find((v) => v && v.id === cD2.user.id);
  check("L,L,ND,L pauses (ND skipped in the run)", !!userD2.lateStreakPauseUntil && userD2.lateStreakCount === 3, JSON.stringify({ until: userD2.lateStreakPauseUntil, count: userD2.lateStreakCount }));
  // L, L, on-time, L does not pause
  const cD3 = await registerCreator({});
  await cD3.client("PATCH", "/api/me/profile", { maxVisitsPerWeek: 7 });
  await postFor(cD3, "D3 L1", { posts: 1, story: true, windowHours: 24 }, 2, "clockd3-l1");
  await postFor(cD3, "D3 L2", { posts: 1, story: true, windowHours: 24 }, 2, "clockd3-l2");
  await postFor(cD3, "D3 on-time", { posts: 1, story: true, windowHours: 48 }, 0, "clockd3-on");
  await postFor(cD3, "D3 L3", { posts: 1, story: true, windowHours: 24 }, 2, "clockd3-l3");
  const dbD3 = readDb();
  const userD3 = Object.values(dbD3).find((v) => v && v.id === cD3.user.id);
  check("L,L,on-time,L does not pause (on-time resets)", !userD3.lateStreakPauseUntil && userD3.lateStreakCount === 1, JSON.stringify({ until: userD3.lateStreakPauseUntil, count: userD3.lateStreakCount }));

  await stopServer();
} catch (e) {
  failed++;
  failures.push("harness: " + e.message);
  console.error("HARNESS ERROR", e);
  try { await stopServer(); } catch (e2) {}
}
console.log(`\nverify-build416: ${passed} passed, ${failed} failed`);
if (failures.length) console.log("failures:", failures.join(" | "));
process.exit(failed ? 1 : 0);
