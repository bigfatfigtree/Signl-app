// SIGNL verify: the Receipt engine (Build -455, Jeff, 2026-12-19).
//
// The promise: a business sees the local number before it books,
// and it gets the receipt after — every completed booking, issued
// by the completion event itself, no manual step. This suite
// proves, end to end against the real API on a throwaway DB:
//
//  1. A booking snapshots the creator's measured local audience
//     in the booking's market at creation (basis at_booking).
//  2. An incomplete booking has NO receipt (payload null, and no
//     receipt: record in the store).
//  3. Completing a comped visit issues the receipt at once, with
//     the exact math: local audience 3,100 (5,000 x 62%), $0 paid,
//     the same reach priced as ads at the $20 benchmark = $62.00,
//     the honesty label verbatim.
//  4. The snapshot holds: the creator's audience changes after
//     the visit and the receipt's numbers do not move.
//  5. Idempotency: repeated reads and repeated completion-side
//     traffic leave exactly ONE receipt record, createdAt stable.
//  6. A paid visit's receipt carries the real money: paid
//     $257.50, creator net $242.50, cost per 1,000 local
//     followers $83.06, per local follower $0.08.
//  7. Roll-ups reconcile EXACTLY: business-home totals and the
//     creator readout totals equal the sums over the individual
//     receipts the same payloads list (sums computed here from
//     the listed receipts, not just from constants).
//  8. The auto-confirm sweep path also issues receipts: a staged
//     legacy record (post in, booking not completed, no receipt)
//     completes through the sweep and its receipt appears.
//  9. The living receipt: the creator's reported post numbers
//     update the SAME receipt (views, source, as-of date, growth
//     from the first count) while the frozen basis, the record
//     count and the event count never move; before any report
//     the delivered layer is honestly empty.
// 11. Phase 2 automatic metrics (Jeff, 2026-12-19): the real
//     metaProvider against a stub Graph server proves the whole
//     edge matrix — synced, unconnected channel, not-own-media,
//     unconnected creator, revoked token (+ manual report after),
//     deleted post freeze (twice), partial metrics, both sides
//     reading the same record — and the frozen basis never moves.
// 10. Add-ons: a granted license lands on the receipt at what
//     the business paid and rolls into the all-in total; a
//     reported boost adds its spend to the all-in total while
//     its paid reach stays OUT of the local audience; a business
//     reshare lands with a date and no reach figure; roll-ups
//     reconcile exactly on the two money identities: all-in
//     paid = visit + license + boost, and saved = the ad value
//     of the creator's reach - (visit + license), the boost
//     excluded from the saved comparison on both sides (Jeff,
//     2026-12-19 11:18: a boost is ad spend, never graded
//     against the ad benchmark).
//
// 12. ROI presentation (Jeff, 2026-12-19 13:06: never show a
//     negative comparison; show return on investment). The
//     receipt's roi block prices DELIVERED local reach (counted
//     post reach x the frozen in-market share) at the business's
//     own ad rate when they gave one, else the $20 benchmark;
//     the multiple exists only at or above the money in; a
//     comped visit shows value only; an uncounted post shows
//     no value at all. The sync also captures reach + profile
//     actions now (proven in section 11's P1), and counted
//     register outcomes land on the receipt from the redevent
//     records. The internal saved-vs-ads figure stays on the
//     record (sections 3/6/10) — it is simply never rendered.
// 13. ROI v2 — the blend (Jeff, 2026-12-19 13:41: "collectively
//     for all"). The combined figure = register revenue (full
//     weight, real dollars) + delivered local reach value +
//     weighted engagement value (saves/shares priced above
//     comments/likes, views lowest, profile actions click-class).
//     Proven: register revenue raises the same visit's combined
//     figure and can carry an under-delivering visit over the
//     line on its own; a saves/shares-heavy visit out-values a
//     views-heavy one on identical reach; the collective totals
//     sum the components separately AND combined; and the
//     under-delivering visit still renders no multiple and no
//     negative, with register revenue absent AND present.
//
// Uses scripts/dev-server.mjs with a throwaway local DB file.
// Production is never touched. Fixture identities use a
// non-test domain on purpose: since Build -420 a fixtures.dev
// signup is born tester-flagged, and tester creators are fenced
// from direct offers — the receipt fixtures must be bookable.
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const PORT = 8945;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_EMAIL = "admin@signl.test";
const ADMIN_PASSWORD = "test-admin-password-123";

let passed = 0;
const failures = [];
function check(label, cond, detail = "") {
  if (cond) { passed++; console.log(`PASS  ${label}`); }
  else { failures.push(label); console.log(`FAIL  ${label} ${detail}`); }
}
const uniq = () => Math.random().toString(36).slice(2, 9);
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
// The two money identities (Jeff, 2026-12-19 11:18 ET). A boost
// IS ad spend, so it never enters the saved comparison:
//   (1) saved === (benchmark value of the creator's organic
//       local reach) - (visit money + any paid license)
//   (2) all-in paid === visit + license + boost (nothing hidden)
// A genuine visit-level negative (creator rate above the
// benchmark value of their own reach, no boost) still stands.
const addonSum = (r, pred) => r2(((r && r.addons) || []).filter((a) => a && pred(a)).reduce((s, a) => s + (Number(a.cost) || 0), 0));
const creatorMoneyOf = (r) => r2((Number(r.amountPaid) || 0) + addonSum(r, (a) => a.type !== "boost"));
const allInOf = (r) => r2((Number(r.amountPaid) || 0) + addonSum(r, () => true));
const savedIdentity = (r) => !!r && !!r.adBenchmark
  && typeof r.adBenchmark.adCostForSameReach === "number" && typeof r.adBenchmark.savedVsAds === "number"
  && Math.abs(r2(r.adBenchmark.adCostForSameReach - creatorMoneyOf(r)) - r.adBenchmark.savedVsAds) <= 0.01;
const allInIdentity = (r) => !!r && Math.abs(r2(r.totalPaid) - allInOf(r)) <= 0.01;
function checkReceiptIdentity(label, receipts) {
  const rows = Array.isArray(receipts) ? receipts : [receipts];
  check(label,
    rows.length > 0 && rows.every((r) => r && savedIdentity(r) && allInIdentity(r)),
    JSON.stringify(rows.map((r) => r && ({ totalPaid: r.totalPaid, creatorMoney: creatorMoneyOf(r), ads: r.adBenchmark && r.adBenchmark.adCostForSameReach, saved: r.adBenchmark && r.adBenchmark.savedVsAds }))));
}
function checkTotalsIdentity(label, t, listed) {
  const rows = Array.isArray(listed) ? listed : [];
  const sumCreator = r2(rows.reduce((s, r) => s + creatorMoneyOf(r), 0));
  check(label, !!t && rows.length > 0
    && Math.abs(r2(t.totalAdCostForSameReach - sumCreator) - t.totalSavedVsAds) <= 0.01
    && Math.abs(r2(t.totalVisitPaid + t.totalAddonsCost) - t.totalPaid) <= 0.01
    && Math.abs(r2(t.totalCreatorPaid) - sumCreator) <= 0.01,
    JSON.stringify({ t, sumCreator }));
}

function makeClient() {
  const jar = new Map();
  const api = async function (method, p, body) {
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
    try { data = JSON.parse(text); } catch { data = { raw: text }; }
    return { status: res.status, data, text };
  };
  return api;
}

async function waitUp() {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`${BASE}/api/bootstrap`); if (r.ok) return; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("server did not come up");
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "signl-receipt-"));
const dbFile = path.join(tmp, "db.json");
let server = null;
function startServer(extraEnv) {
  server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], {
    cwd: root,
    env: { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: dbFile, SIGNL_TEST_ALLOW_BUSINESS: "1", APP_URL: BASE, ADMIN_EMAIL, ADMIN_PASSWORD, ...(extraEnv || {}) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stderr.on("data", (d) => process.stderr.write("[server] " + d));
  return waitUp();
}
async function stopServer() {
  if (!server) return;
  const s = server; server = null;
  s.kill("SIGTERM");
  await new Promise((r) => setTimeout(r, 400));
  try { s.kill("SIGKILL"); } catch { /* already gone */ }
}
const readDb = () => JSON.parse(fs.readFileSync(dbFile, "utf8"));
const receiptKeys = (db, bookingId) => Object.keys(db).filter((k) => k === `receipt:${bookingId}`);

try {
  await startServer();
  const admin = makeClient();
  const loginRes = await admin("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  if (loginRes.status !== 200) throw new Error(`admin login failed: ${loginRes.status}`);

  async function registerCreator(handle) {
    const client = makeClient();
    const r = await client("POST", "/api/auth/register", {
      role: "creator", name: `Receipt Creator ${handle}`, email: `${handle}@receipt-verify.invalid`, password: "password123",
      market: "Hampton Roads", city: "Norfolk", handle,
      categories: ["Food & Drink"], compCategories: ["Restaurant meals"], tierBand: "Locals",
      followerCount: 5000, avgViews: 900, localAudiencePct: 62, bio: "",
      agreedHonestPosts: true, agreedFtcDisclosure: true, agreedPostCompliance: true, agreedTerms: true,
    });
    if (r.status !== 201 || !r.data.user) throw new Error(`creator register failed: ${r.status} ${JSON.stringify(r.data)}`);
    return { client, user: r.data.user };
  }
  async function registerBusiness(planId, businessName) {
    const client = makeClient();
    const r = await client("POST", "/api/auth/register", {
      role: "business", name: "Biz Owner", email: `biz-${uniq()}@receipt-verify.invalid`, password: "password123",
      market: "Hampton Roads", city: "Norfolk", businessName, category: "Restaurant", planId, agreedTerms: true, agreedPostCompliance: true,
    });
    if (r.status !== 201 || !r.data.user) throw new Error(`business register failed: ${r.status} ${JSON.stringify(r.data)}`);
    return { client, user: r.data.user };
  }
  async function approve(userId) {
    const r = await admin("POST", "/api/admin/review", { userId, decision: "approve" });
    if (r.status !== 200) throw new Error(`approve failed: ${r.status} ${JSON.stringify(r.data)}`);
  }
  async function getBooking(client, id) {
    const r = await client("GET", "/api/bookings");
    const b = (r.data.bookings || []).find((x) => x.id === id);
    if (!b) throw new Error(`booking ${id} not visible`);
    return b;
  }
  async function compBooking(business, creator, dollarCap, title) {
    const off = await business.client("POST", "/api/offers", { title, whatComped: "Dinner for two", dollarCap, spots: 1, includesAlcohol: false, creatorId: creator.user.id });
    if (off.status !== 201) throw new Error(`offer failed: ${off.status} ${JSON.stringify(off.data)}`);
    const acc = await creator.client("POST", `/api/offers/${off.data.offer.id}/accept`, {});
    if (acc.status !== 201) throw new Error(`accept failed: ${acc.status} ${JSON.stringify(acc.data)}`);
    return acc.data.booking;
  }
  async function completeVisit(booking, business, creator, url) {
    const conf = await business.client("POST", `/api/bookings/${booking.id}/confirm`, {});
    if (conf.status !== 200) throw new Error(`confirm failed: ${conf.status} ${JSON.stringify(conf.data)}`);
    const post = await creator.client("POST", "/api/posts", { bookingId: booking.id, url, includesDisclosure: true });
    if (post.status !== 201) throw new Error(`post failed: ${post.status} ${JSON.stringify(post.data)}`);
  }

  const u = uniq();
  const biz = await registerBusiness("growth", "Receipt Kitchen");
  const creator = await registerCreator(`receiptcooks${u}`);
  await approve(creator.user.id);
  await creator.client("PATCH", "/api/me/profile", { publicPage: true });
  await approve(biz.user.id);
  await admin("POST", "/api/admin/businesses/activate", { userId: biz.user.id });

  // ---------- 1+2: snapshot at booking; no receipt while incomplete ----------
  const bk1 = await compBooking(biz, creator, 50, "Receipt tasting one");
  check("the booking snapshots the creator's local audience at booking time (5,000 total, 62% in-market, 3,100 local, basis at_booking)",
    bk1.audienceSnapshot && bk1.audienceSnapshot.totalAudience === 5000 && bk1.audienceSnapshot.marketSharePct === 62 && bk1.audienceSnapshot.localAudience === 3100 && bk1.audienceSnapshot.basis === "at_booking" && bk1.audienceSnapshot.market === bk1.market,
    JSON.stringify(bk1.audienceSnapshot));
  const bk1Fresh = await getBooking(biz.client, bk1.id);
  check("an incomplete booking's payload carries no receipt", bk1Fresh.receipt === null, JSON.stringify(bk1Fresh.receipt));
  check("an incomplete booking has no receipt record in the store", receiptKeys(readDb(), bk1.id).length === 0, "");

  // ---------- 3: completion issues the comp receipt, exact math ----------
  await completeVisit(bk1, biz, creator, "https://www.instagram.com/p/RECEIPT1/");
  const bk1Done = await getBooking(biz.client, bk1.id);
  const rc1 = bk1Done.receipt;
  check("completing the visit issues the receipt with no manual step", !!rc1 && bk1Done.status === "completed", JSON.stringify(rc1));
  check("comp receipt: kind comp, $0 paid, comp value $50 stated",
    rc1 && rc1.kind === "comp" && rc1.amountPaid === 0 && rc1.compValue === 50, JSON.stringify(rc1));
  check("comp receipt: local audience delivered is the snapshot's 3,100",
    rc1 && rc1.localAudience === 3100, JSON.stringify(rc1 && rc1.localAudience));
  check("comp receipt: the same reach as ads at the $20 benchmark is $62.00, saved vs ads $62.00",
    rc1 && rc1.adBenchmark.cpmLocal === 20 && rc1.adBenchmark.adCostForSameReach === 62 && rc1.adBenchmark.savedVsAds === 62,
    JSON.stringify(rc1 && rc1.adBenchmark));
  check("comp receipt: no cost-per figures are invented against $0 paid",
    rc1 && rc1.costPerLocalFollower === null && rc1.costPer1000Local === null, JSON.stringify(rc1));
  check("the receipt carries the honesty label and the benchmark basis, verbatim",
    rc1 && rc1.honesty === "Built on the creator's measured local audience, counted when this visit was booked. It is a real number, not a click-by-click count like Google Ads, and we would rather show you a real number than a precise-looking guess."
    && typeof rc1.adBenchmark.basis === "string" && rc1.adBenchmark.basis.includes("Benchmark estimate") && rc1.adBenchmark.basis.includes("per 1,000 local people reached") && rc1.adBenchmark.basis.includes("not a quote"),
    JSON.stringify(rc1 && { honesty: rc1.honesty, basis: rc1.adBenchmark && rc1.adBenchmark.basis }));
  check("the receipt carries the trust lines for both sides (an ad is a stranger interrupting; this reach came from someone followers chose to trust)",
    rc1 && typeof rc1.trust === "string" && rc1.trust.includes("not the same reach") && rc1.trust.includes("stranger interrupting") && rc1.trust.includes("chose to trust") && rc1.trust.includes(bk1.market)
    && typeof rc1.trustCreator === "string" && rc1.trustCreator.includes("stranger interrupting") && rc1.trustCreator.includes("chose to follow you"),
    JSON.stringify(rc1 && { trust: rc1.trust, trustCreator: rc1.trustCreator }));
  check("the receipt names the business's own market and the post that completed the visit",
    rc1 && rc1.market === bk1.market && rc1.postUrl === "https://www.instagram.com/p/RECEIPT1/" && rc1.businessName === "Receipt Kitchen" && rc1.creatorHandle === `receiptcooks${u}`,
    JSON.stringify(rc1));
  checkReceiptIdentity("money identities (comped receipt): saved = ads - (visit + license); all-in paid = visit + license + boost", rc1);
  const rc1CreatedAt = rc1.createdAt;

  // ---------- 4+5: snapshot holds; idempotent ----------
  const chg = await creator.client("PATCH", "/api/me/profile", { localAudiencePct: 20 });
  if (chg.status !== 200) throw new Error(`audience change failed: ${chg.status} ${JSON.stringify(chg.data)}`);
  const bk1After = await getBooking(biz.client, bk1.id);
  check("the creator's audience changed (62 -> 20) and the receipt did not move: still 3,100 local, $62.00 as ads",
    bk1After.receipt && bk1After.receipt.localAudience === 3100 && bk1After.receipt.adBenchmark.adCostForSameReach === 62,
    JSON.stringify(bk1After.receipt));
  await getBooking(biz.client, bk1.id);
  await getBooking(creator.client, bk1.id);
  const dbAfterReads = readDb();
  check("repeated reads leave exactly one receipt record, createdAt unchanged",
    receiptKeys(dbAfterReads, bk1.id).length === 1 && dbAfterReads[`receipt:${bk1.id}`].createdAt === rc1CreatedAt,
    JSON.stringify(receiptKeys(dbAfterReads, bk1.id)));
  const evs = await admin("GET", "/api/admin/events?limit=2000");
  check("exactly one receipt_generated event exists for the booking",
    (evs.data.events || []).filter((e) => e.type === "receipt_generated" && e.subjectId === bk1.id).length === 1, "");

  // ---------- 6: the paid receipt ----------
  await creator.client("PATCH", "/api/me/profile", { localAudiencePct: 62, paidRate: 250 });
  const paidOff = await biz.client("POST", "/api/bookings/paid", { creatorId: creator.user.id });
  if (paidOff.status !== 201) throw new Error(`paid booking failed: ${paidOff.status} ${JSON.stringify(paidOff.data)}`);
  const bk2 = paidOff.data.booking;
  const bk2Full = await getBooking(biz.client, bk2.id);
  check("the paid booking snapshots the same audience (3,100 local)",
    bk2Full.audienceSnapshot && bk2Full.audienceSnapshot.localAudience === 3100 && bk2Full.audienceSnapshot.basis === "at_booking", JSON.stringify(bk2Full.audienceSnapshot));
  check("the paid booking has no receipt before completion", (await getBooking(biz.client, bk2.id)).receipt === null, "");
  await completeVisit(bk2, biz, creator, "https://www.instagram.com/p/RECEIPT2/");
  const rc2 = (await getBooking(biz.client, bk2.id)).receipt;
  check("paid receipt: the business paid $257.50, the creator's net is $242.50",
    rc2 && rc2.kind === "paid" && rc2.amountPaid === 257.5 && rc2.creatorNet === 242.5, JSON.stringify(rc2));
  check("paid receipt: cost per local follower $0.08, per 1,000 local followers $83.06",
    rc2 && rc2.costPerLocalFollower === 0.08 && rc2.costPer1000Local === 83.06,
    JSON.stringify(rc2 && { a: rc2.costPerLocalFollower, b: rc2.costPer1000Local }));
  check("paid receipt: ad comparison still priced off the same snapshot ($62.00), saved vs ads is the honest negative",
    rc2 && rc2.adBenchmark.adCostForSameReach === 62 && rc2.adBenchmark.savedVsAds === -195.5, JSON.stringify(rc2 && rc2.adBenchmark));

  checkReceiptIdentity("money identities (paid receipt): saved = ads - (visit + license); all-in paid = visit + license + boost", rc2);

  // ---------- 7: roll-ups reconcile exactly with the listed receipts ----------
  const home = await biz.client("GET", "/api/me/business-home");
  const bt = home.data.home.receiptTotals;
  const listed = home.data.home.receipts || [];
  const sumLocal = listed.reduce((s, r) => s + (r.localAudience || 0), 0);
  const sumPaid = r2(listed.reduce((s, r) => s + (r.amountPaid || 0), 0));
  const sumAds = r2(listed.reduce((s, r) => s + ((r.adBenchmark && r.adBenchmark.adCostForSameReach) || 0), 0));
  check("business roll-up lists both receipts and its totals equal the sums over them",
    listed.length === 2 && bt.visitsCompleted === 2 && bt.totalLocalAudience === sumLocal && bt.totalPaid === sumPaid && bt.totalAdCostForSameReach === sumAds,
    JSON.stringify({ bt, sumLocal, sumPaid, sumAds }));
  check("business roll-up figures: 6,200 local reached, $257.50 paid, $124.00 as ads, blended $41.53 per 1,000",
    bt.totalLocalAudience === 6200 && bt.totalPaid === 257.5 && bt.totalAdCostForSameReach === 124 && bt.totalSavedVsAds === -133.5 && bt.blendedCostPer1000Local === 41.53 && bt.blendedCostPerLocalFollower === 0.04,
    JSON.stringify(bt));
  checkReceiptIdentity("money identities (mixed comped + paid receipts): saved = ads - (visit + license); all-in paid = visit + license + boost, on every listed receipt", listed);
  checkTotalsIdentity("money identities (mixed comped + paid totals): saved = ads - (visit + license); all-in paid = visit + license + boost", bt, listed);
  const readout = await creator.client("GET", "/api/me/performance-readout");
  const ct = readout.data.receiptTotals;
  check("creator track record reconciles with the same receipts (2 visits, 6,200 local delivered)",
    ct && ct.visitsCompleted === 2 && ct.totalLocalAudience === 6200 && ct.totalPaid === 257.5, JSON.stringify(ct));
  const creatorSees = await getBooking(creator.client, bk1.id);
  check("the creator's own view of the visit carries the same receipt record",
    creatorSees.receipt && creatorSees.receipt.createdAt === rc1CreatedAt && creatorSees.receipt.localAudience === 3100, JSON.stringify(creatorSees.receipt));

  // ---------- 8: the auto-confirm sweep path issues receipts ----------
  const bk3 = await compBooking(biz, creator, 40, "Receipt tasting three");
  const conf3 = await biz.client("POST", `/api/bookings/${bk3.id}/confirm`, {});
  if (conf3.status !== 200) throw new Error(`confirm 3 failed: ${conf3.status}`);
  const post3 = await creator.client("POST", "/api/posts", { bookingId: bk3.id, url: "https://www.instagram.com/p/RECEIPT3/", includesDisclosure: true });
  if (post3.status !== 201) throw new Error(`post 3 failed: ${post3.status} ${JSON.stringify(post3.data)}`);
  // Stage the legacy state: as if the post landed before the
  // receipt engine existed — booking not completed, no receipt,
  // post unverified and past the auto-confirm window.
  await stopServer();
  const db = readDb();
  const bk3Rec = db[`booking:${bk3.id}`];
  const post3Rec = Object.values(db).find((v) => v && v.bookingId === bk3.id && v.url);
  bk3Rec.status = "redeemed";
  delete bk3Rec.receiptAt;
  delete db[`receipt:${bk3.id}`];
  post3Rec.verifiedAt = null;
  post3Rec.submittedAt = new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString();
  fs.writeFileSync(dbFile, JSON.stringify(db));
  await startServer();
  const admin2 = makeClient();
  const relogin = await admin2("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  if (relogin.status !== 200) throw new Error(`admin re-login failed: ${relogin.status}`);
  const sweep = await admin2("POST", "/api/admin/post-followup/sweep", {});
  check("the followup sweep ran and auto-confirmed the staged post", sweep.status === 200 && sweep.data.followup && sweep.data.followup.autoConfirmed >= 1, JSON.stringify(sweep.data).slice(0, 200));
  const bk3After = await getBooking(biz.client, bk3.id);
  check("the sweep's completion issued the receipt (comp, $0 paid, 3,100 local, $62.00 as ads)",
    bk3After.status === "completed" && bk3After.receipt && bk3After.receipt.kind === "comp" && bk3After.receipt.amountPaid === 0 && bk3After.receipt.localAudience === 3100 && bk3After.receipt.adBenchmark.adCostForSameReach === 62,
    JSON.stringify(bk3After.receipt));
  checkReceiptIdentity("money identities (sweep-issued comped receipt): saved = ads - (visit + license); all-in paid = visit + license + boost", bk3After.receipt);
  check("the sweep path also leaves exactly one receipt record",
    receiptKeys(readDb(), bk3.id).length === 1, "");

  // ---------- 9: the living receipt — delivery updates, basis frozen ----------
  const bk1Now = await getBooking(biz.client, bk1.id);
  const post1 = bk1Now.post;
  check("the completed booking's payload carries its post (the living layer's source)",
    !!post1 && !!post1.id, JSON.stringify(post1 && post1.id));
  check("before any numbers are reported, the receipt's delivered layer is honestly empty (no invented views)",
    bk1Now.receipt && bk1Now.receipt.delivery && bk1Now.receipt.delivery.reported === false && bk1Now.receipt.delivery.views === null,
    JSON.stringify(bk1Now.receipt && bk1Now.receipt.delivery));
  const perf1 = await creator.client("POST", `/api/bookings/${bk1.id}/performance`, { views: 1800, likes: 120, comments: 9 });
  if (perf1.status !== 200) throw new Error(`performance report 1 failed: ${perf1.status} ${JSON.stringify(perf1.data)}`);
  const bk1Live1 = await getBooking(biz.client, bk1.id);
  check("the creator's first numbers land on the receipt by themselves: 1,800 views, source creator, as-of date carried",
    bk1Live1.receipt && bk1Live1.receipt.delivery.reported === true && bk1Live1.receipt.delivery.views === 1800 && bk1Live1.receipt.delivery.likes === 120 && bk1Live1.receipt.delivery.source === "creator" && !!bk1Live1.receipt.delivery.asOf,
    JSON.stringify(bk1Live1.receipt && bk1Live1.receipt.delivery));
  check("the living update moved nothing frozen: still 3,100 local, $62.00 as ads, same createdAt, one record, one event",
    bk1Live1.receipt.localAudience === 3100 && bk1Live1.receipt.adBenchmark.adCostForSameReach === 62 && bk1Live1.receipt.createdAt === rc1CreatedAt && receiptKeys(readDb(), bk1.id).length === 1
    && (await admin("GET", "/api/admin/events?limit=2000")).data.events.filter((e) => e.type === "receipt_generated" && e.subjectId === bk1.id).length === 1, "");
  const perf2 = await creator.client("POST", `/api/bookings/${bk1.id}/performance`, { views: 2600 });
  if (perf2.status !== 200) throw new Error(`performance report 2 failed: ${perf2.status} ${JSON.stringify(perf2.data)}`);
  const bk1Live2 = await getBooking(biz.client, bk1.id);
  check("the second count updates the same receipt: 2,600 views, up from the first count of 1,800 (+44.4%)",
    bk1Live2.receipt && bk1Live2.receipt.delivery.views === 2600 && bk1Live2.receipt.delivery.firstViews === 1800 && bk1Live2.receipt.delivery.viewsGrowthPct === 44.4,
    JSON.stringify(bk1Live2.receipt && bk1Live2.receipt.delivery));

  // ---------- 10: add-ons roll into the receipt and the totals ----------
  const feeSet = await creator.client("PATCH", "/api/me/profile", { licensingFee: 60 });
  if (feeSet.status !== 200) throw new Error(`licensing fee set failed: ${feeSet.status} ${JSON.stringify(feeSet.data)}`);
  const licReq = await biz.client("POST", `/api/posts/${post1.id}/license-request`, {});
  if (licReq.status !== 201) throw new Error(`license request failed: ${licReq.status} ${JSON.stringify(licReq.data)}`);
  const licBusinessTotal = licReq.data.licenseRequest.businessTotal;
  const licResp = await creator.client("POST", `/api/license-requests/${licReq.data.licenseRequest.id}/respond`, { decision: "approve" });
  if (licResp.status !== 200) throw new Error(`license approve failed: ${licResp.status} ${JSON.stringify(licResp.data)}`);
  const bk1Lic = await getBooking(biz.client, bk1.id);
  const licAddon = bk1Lic.receipt && (bk1Lic.receipt.addons || []).find((a) => a.type === "license");
  check("the granted license appears on the comp receipt on its own line, at what the business paid for it",
    !!licAddon && licAddon.cost === licBusinessTotal && bk1Lic.receipt.addonsCost === licBusinessTotal && bk1Lic.receipt.totalPaid === licBusinessTotal && bk1Lic.receipt.amountPaid === 0,
    JSON.stringify(bk1Lic.receipt && { addons: bk1Lic.receipt.addons, totalPaid: bk1Lic.receipt.totalPaid }));
  checkReceiptIdentity("money identities (comped receipt + paid license add-on): saved = ads - (visit + license); all-in paid = visit + license + boost", bk1Lic.receipt);
  const boostRes = await biz.client("POST", `/api/bookings/${bk2.id}/boost`, { spend: 40, reach: 2600, platform: "Spark Ads" });
  if (boostRes.status !== 201) throw new Error(`boost report failed: ${boostRes.status} ${JSON.stringify(boostRes.data)}`);
  const bk2Boost = await getBooking(biz.client, bk2.id);
  const boostAddon = bk2Boost.receipt && (bk2Boost.receipt.addons || []).find((a) => a.type === "boost");
  check("the boost rides its own line: $40 spend in the all-in total ($297.50), its 2,600 paid reach kept apart from the 3,100 local followers",
    !!boostAddon && boostAddon.cost === 40 && bk2Boost.receipt.boostReach === 2600 && bk2Boost.receipt.totalPaid === 297.5 && bk2Boost.receipt.localAudience === 3100 && bk2Boost.receipt.delivery.reported === false,
    JSON.stringify(bk2Boost.receipt && { addons: bk2Boost.receipt.addons, totalPaid: bk2Boost.receipt.totalPaid, boostReach: bk2Boost.receipt.boostReach }));
  check("the boost never enters the saved figure: with the $40 boost riding it, the paid receipt's saved vs ads is still the visit's own -$195.50 ($62.00 of reach vs the $257.50 visit), not graded down by ad spend",
    bk2Boost.receipt.adBenchmark.savedVsAds === -195.5 && bk2Boost.receipt.boostCost === 40 && bk2Boost.receipt.creatorPaid === 257.5,
    JSON.stringify(bk2Boost.receipt && { saved: bk2Boost.receipt.adBenchmark.savedVsAds, boostCost: bk2Boost.receipt.boostCost, creatorPaid: bk2Boost.receipt.creatorPaid }));
  checkReceiptIdentity("money identities (paid receipt + boost add-on): saved = ads - (visit + license); all-in paid = visit + license + boost", bk2Boost.receipt);
  const shareRes = await biz.client("POST", `/api/bookings/${bk2.id}/reshare`, {});
  if (shareRes.status !== 200) throw new Error(`reshare failed: ${shareRes.status} ${JSON.stringify(shareRes.data)}`);
  const bk2Share = await getBooking(biz.client, bk2.id);
  const shareAddon = bk2Share.receipt && (bk2Share.receipt.addons || []).find((a) => a.type === "reshare");
  check("the business's share lands on the receipt with a date and no invented reach figure",
    !!shareAddon && shareAddon.cost === 0 && shareAddon.boostReach === undefined && /Shared from the app on [A-Z][a-z]{2} \d{1,2}, \d{4}/.test(shareAddon.detail || ""),
    JSON.stringify(shareAddon));
  const home2 = await biz.client("GET", "/api/me/business-home");
  const bt2 = home2.data.home.receiptTotals;
  const listed2 = home2.data.home.receipts || [];
  const sumAllIn = r2(listed2.reduce((s, r) => s + (r.totalPaid || 0), 0));
  const sumVisit = r2(listed2.reduce((s, r) => s + (r.amountPaid || 0), 0));
  check("roll-ups still reconcile exactly, all-in: totals equal the sums over the listed receipts (visit and add-on components retained as the breakdown)",
    listed2.length === 3 && bt2.totalPaid === sumAllIn && bt2.totalVisitPaid === sumVisit && bt2.totalAddonsCost === r2(sumAllIn - sumVisit) && bt2.blendedCostPer1000Local === r2((bt2.totalPaid / bt2.totalLocalAudience) * 1000),
    JSON.stringify({ bt2, sumAllIn, sumVisit }));
  check("roll-up living figures: 9,300 local followers (boost reach NOT blended in), 2,600 views still counting, 2,600 boost reach on its own line, saved line on the visit + license basis (boost excluded: $186.00 of reach vs visit $257.50 + the license, never vs the $40 boost)",
    bt2.totalLocalAudience === 9300 && bt2.totalViews === 2600 && bt2.totalBoostReach === 2600 && bt2.totalSavedVsAds === r2(186 - (licBusinessTotal + 257.5)) && !!bt2.viewsAsOf,
    JSON.stringify(bt2));
  check("roll-up money split: totals carry the components separately (license with the visit, boost apart, creator money = visit + license)",
    bt2.totalBoostCost === 40 && bt2.totalLicenseCost === licBusinessTotal && bt2.totalCreatorPaid === r2(licBusinessTotal + 257.5) && bt2.totalPaid === r2(bt2.totalCreatorPaid + bt2.totalBoostCost),
    JSON.stringify(bt2));

  checkReceiptIdentity("money identities (mixed comped/license + paid/boost receipts): saved = ads - (visit + license); all-in paid = visit + license + boost, on every listed receipt", listed2);
  checkTotalsIdentity("money identities (mixed comped/license + paid/boost totals): saved = ads - (visit + license); all-in paid = visit + license + boost", bt2, listed2);

  // ---------- 11: Phase 2 — automatic platform metrics, the edge matrix ----------
  // The real metaProvider against a stub Instagram Graph server
  // (INSTAGRAM_GRAPH_BASE seam, the same one platform-connect
  // documents for tests). Seven posts, one per matrix case:
  //   P1 connected + synced        P5 revoked token mid-campaign
  //   P2 connected, TikTok post    P6 post deleted after counting
  //   P3 connected, not own media  P7 partial metrics returned
  //   P4 creator not connected    (P1 also proves case 7: both
  //   sides read the same record with the same labels.)
  const graphStub = http.createServer((req, res) => {
    const u2 = new URL(req.url, "http://stub");
    const token = u2.searchParams.get("access_token") || "";
    const p = u2.pathname;
    const send = (status, obj) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); };
    if (p === "/refresh_access_token") {
      if (token === "tok-revoked") return send(400, { error: { code: 190, message: "The session has been invalidated" } });
      return send(200, { access_token: token, token_type: "bearer", expires_in: 5184000 });
    }
    if (token === "tok-revoked") return send(401, { error: { code: 190, message: "Invalid OAuth access token" } });
    if (p === "/me") return send(200, { id: "ig-111", username: "caseoneig", followers_count: 12400 });
    if (p === "/ig-111/media") return send(200, { data: [
      { id: "m-p1", permalink: "https://www.instagram.com/p/P2CASE1/" },
      { id: "m-p6", permalink: "https://www.instagram.com/p/P2CASE6/" },
      { id: "m-p7", permalink: "https://www.instagram.com/reel/P2CASE7/" },
    ] });
    // ROI extension: the provider's second, best-effort insights
    // call asks for the profile metrics by name.
    if (p === "/m-p1/insights" && (u2.searchParams.get("metric") || "").includes("profile_visits")) return send(200, { data: [
      { name: "profile_visits", values: [{ value: 210 }] },
      { name: "profile_activity", total_value: { value: 26, breakdowns: [
        { dimension_keys: ["action_type:CALL"], value: 9 },
        { dimension_keys: ["action_type:DIRECTION"], value: 17 } ] } } ] });
    if (p === "/m-p1/insights") return send(200, { data: [
      { name: "views", values: [{ value: 5200 }] }, { name: "likes", values: [{ value: 410 }] },
      { name: "comments", values: [{ value: 33 }] }, { name: "shares", values: [{ value: 21 }] },
      { name: "saved", values: [{ value: 17 }] }, { name: "reach", values: [{ value: 6100 }] } ] });
    if (p === "/m-p6/insights") return send(400, { error: { code: 100, error_subcode: 33, message: "Object does not exist" } });
    if (p === "/m-p7/insights") return send(200, { data: [ { name: "views", values: [{ value: 900 }] }, { name: "likes", values: [{ value: 44 }] } ] });
    if (p === "/ig-111/insights") return send(200, { data: [] });
    return send(200, { data: [] });
  });
  await new Promise((r) => graphStub.listen(0, "127.0.0.1", r));
  const graphBase = `http://127.0.0.1:${graphStub.address().port}`;

  const biz2 = await registerBusiness("growth", "Phase Two Diner");
  await approve(biz2.user.id);
  await admin("POST", "/api/admin/businesses/activate", { userId: biz2.user.id });
  const cased = async (tag) => {
    const c = await registerCreator(`p2${tag}${u}`);
    await approve(c.user.id);
    await c.client("PATCH", "/api/me/profile", { maxVisitsPerWeek: 10 });
    return c;
  };
  const C1 = await cased("one");
  const C2 = await cased("two");
  const C3 = await cased("three");
  // Case 2's creator: Instagram-connected, but her largest local
  // audience is TikTok, so her booking resolves to TikTok — a
  // connected creator posting on an unconnected channel.
  const C1T = await (async () => {
    const client = makeClient();
    const r = await client("POST", "/api/auth/register", {
      role: "creator", name: "Receipt Creator p2tiktok", email: `p2tiktok${u}@receipt-verify.invalid`, password: "password123",
      market: "Hampton Roads", city: "Norfolk", handle: `p2tiktok${u}`,
      categories: ["Food & Drink"], compCategories: ["Restaurant meals"], tierBand: "Locals",
      followerCount: 8000, avgViews: 900, localAudiencePct: 62, bio: "",
      audienceStack: { instagram: 3000, tiktok: 5000 }, platformLocalPct: { instagram: 62, tiktok: 80 },
      agreedHonestPosts: true, agreedFtcDisclosure: true, agreedPostCompliance: true, agreedTerms: true,
    });
    if (r.status !== 201 || !r.data.user) throw new Error(`tiktok creator register failed: ${r.status} ${JSON.stringify(r.data)}`);
    await approve(r.data.user.id);
    await client("PATCH", "/api/me/profile", { maxVisitsPerWeek: 10 });
    return { client, user: r.data.user };
  })();
  const mkVisit = async (creator, url, report) => {
    const bk = await compBooking(biz2, creator, 50, `Phase two visit ${url.split("/").filter(Boolean).pop()}`);
    await completeVisit(bk, biz2, creator, url);
    if (report) {
      const pr = await creator.client("POST", `/api/bookings/${bk.id}/performance`, report);
      if (pr.status !== 200) throw new Error(`phase-2 performance report failed: ${pr.status} ${JSON.stringify(pr.data)}`);
    }
    const done = await getBooking(biz2.client, bk.id);
    return { bk, receipt: done.receipt, post: done.post };
  };
  const P1 = await mkVisit(C1, "https://www.instagram.com/p/P2CASE1/", { views: 2400, likes: 200, comments: 10, shares: 5, saves: 8 });
  const P2 = await mkVisit(C1T, "https://www.tiktok.com/@p2tiktok/video/777002", { views: 1500, likes: 90 });
  const P3 = await mkVisit(C1, "https://www.instagram.com/p/P2CASE3/", { views: 700 });
  const P4 = await mkVisit(C2, "https://www.instagram.com/p/P2CASE4/", { views: 800 });
  const P5 = await mkVisit(C3, "https://www.instagram.com/p/P2CASE5/", null);
  const P6 = await mkVisit(C1, "https://www.instagram.com/p/P2CASE6/", null);
  const P7 = await mkVisit(C1, "https://www.instagram.com/reel/P2CASE7/", { views: 400, likes: 30, comments: 4, shares: 2, saves: 1 });
  const basisOf = {};
  for (const x of [P1, P2, P3, P4, P5, P6, P7]) basisOf[x.bk.id] = x.receipt.localAudience;
  check("phase 2 world: seven completed visits, seven receipts on their frozen bases (3,100 each for the single-platform creators; the stacked TikTok creator on her own)",
    [P1, P3, P4, P5, P6, P7].every((x) => x.receipt && x.receipt.localAudience === 3100) && P2.receipt && P2.receipt.localAudience > 0,
    JSON.stringify([P1, P2, P3, P4, P5, P6, P7].map((x) => x.receipt && x.receipt.localAudience)));
  check("before any sync, P1's delivered layer is the creator's own report, labeled creator",
    P1.receipt.delivery.views === 2400 && P1.receipt.delivery.source === "creator" && P1.receipt.delivery.channel === "Instagram" && P1.receipt.delivery.frozen === false,
    JSON.stringify(P1.receipt.delivery));

  // Seed the connection records (exactly the shape
  // saveInstagramConnection writes) and the platform history of
  // P5 (counted, then the token was revoked) and P6 (counted,
  // then the post was deleted), then restart with the flag ON
  // and the Graph base pointed at the stub.
  await stopServer();
  {
    const db = readDb();
    const seedAt = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString();
    const connBase = { platform: "instagram", refreshToken: null, tokenExpiresAt: Date.now() + 30 * 24 * 3600 * 1000, connectedAt: seedAt, lastSyncAt: null, lastCount: null, lastSyncStatus: null };
    db[`platconn:${C1.user.id}:instagram`] = { ...connBase, userId: C1.user.id, accountId: "ig-111", accountLabel: "@caseoneig", accessToken: "tok-good" };
    db[`platconn:${C3.user.id}:instagram`] = { ...connBase, userId: C3.user.id, accountId: "ig-333", accountLabel: "@casethreeig", accessToken: "tok-revoked" };
    db[`platconn:${C1T.user.id}:instagram`] = { ...connBase, userId: C1T.user.id, accountId: "ig-222", accountLabel: "@p2tiktokig", accessToken: "tok-good2" };
    const seedPlatform = (bookingId, views, likes) => {
      const rec = Object.values(db).find((v) => v && v.bookingId === bookingId && v.url);
      rec.views = views; rec.likes = likes;
      rec.metricSources = { views: "platform", likes: "platform" };
      rec.snapshots = [{ at: seedAt, source: "platform", views, likes, comments: null, shares: null, saves: null }];
      rec.reportedAt = seedAt; rec.lastSnapshotAt = seedAt; rec.pulledAt = seedAt;
    };
    seedPlatform(P5.bk.id, 3000, 150);
    seedPlatform(P6.bk.id, 2100, 90);
    fs.writeFileSync(dbFile, JSON.stringify(db));
  }
  await startServer({ METRICS_AUTOSYNC: "1", INSTAGRAM_GRAPH_BASE: graphBase });
  const admin3 = makeClient();
  const relogin3 = await admin3("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  if (relogin3.status !== 200) throw new Error(`phase-2 admin re-login failed: ${relogin3.status}`);
  const sync1 = await admin3("POST", "/api/admin/metrics/sync", {});
  check("the daily sync runs with the flag on and reports what it did (2 synced, 1 gone)",
    sync1.status === 200 && sync1.data.enabled === true && sync1.data.synced >= 2 && sync1.data.gone >= 1,
    `${sync1.status} ${JSON.stringify(sync1.data).slice(0, 250)}`);
  const after = async (x, client) => (await getBooking(client || biz2.client, x.bk.id)).receipt;
  const postRec = (bookingId) => Object.values(readDb()).find((v) => v && v.bookingId === bookingId && v.url);

  const p1After = await after(P1);
  check("case 1 (connected + synced): platform figures replace the report per metric, labeled platform, channel named",
    p1After.delivery.views === 5200 && p1After.delivery.likes === 410 && p1After.delivery.comments === 33 && p1After.delivery.shares === 21 && p1After.delivery.saves === 17
    && p1After.delivery.source === "platform" && p1After.delivery.channel === "Instagram" && p1After.delivery.frozen === false,
    JSON.stringify(p1After.delivery));
  check("case 1 (ROI capture): the same pull counts the post's unique reach (6,100) and profile actions (210 profile visits; 9 calls + 17 directions = 26 actions), each labeled platform",
    p1After.delivery.reach === 6100 && p1After.delivery.reachSource === "platform" && p1After.delivery.profileVisits === 210
    && p1After.delivery.profileActions && p1After.delivery.profileActions.calls === 9 && p1After.delivery.profileActions.directions === 17 && p1After.delivery.profileActions.total === 26
    && postRec(P1.bk.id).metricSources.reach === "platform" && postRec(P1.bk.id).metricSources.profileActions === "platform",
    JSON.stringify({ d: p1After.delivery, ms: postRec(P1.bk.id).metricSources }));
  check("case 1 (ROI on a comped visit): value delivered prices the counted local reach (6,100 x 62% = 3,782 local, $75.64 at the $20 benchmark) with NO multiple — a comped visit put no money in",
    p1After.roi && p1After.roi.counted === true && p1After.roi.deliveredLocalReach === 3782 && p1After.roi.valueDelivered === 75.64
    && p1After.roi.moneyIn === 0 && p1After.roi.multiple === null && p1After.roi.rateSource === "benchmark" && p1After.roi.rateCpmLocal === 20,
    JSON.stringify(p1After.roi));
  check("case 1: every metric source on the post record flipped to platform",
    ["views", "likes", "comments", "shares", "saves"].every((k) => postRec(P1.bk.id).metricSources[k] === "platform"),
    JSON.stringify(postRec(P1.bk.id).metricSources));
  const p1CreatorSide = await after(P1, C1.client);
  check("case 7 (same record, both sides): the creator's own receipt shows the same figures and the same platform label",
    p1CreatorSide.delivery.views === 5200 && p1CreatorSide.delivery.source === "platform" && p1CreatorSide.createdAt === P1.receipt.createdAt,
    JSON.stringify(p1CreatorSide.delivery));
  const p2After = await after(P2);
  check("case 2 (connected creator, unconnected channel): the TikTok post keeps its creator-reported figures, channel named on the receipt",
    p2After.delivery.views === 1500 && p2After.delivery.source === "creator" && p2After.delivery.channel === "TikTok" && postRec(P2.bk.id).metricSources.views === "creator",
    JSON.stringify(p2After.delivery));
  const p3After = await after(P3);
  check("case 2b (Instagram post that is not the connected account's media): sync does not apply, creator figures carry it",
    p3After.delivery.views === 700 && p3After.delivery.source === "creator" && postRec(P3.bk.id).pulledAt === undefined,
    JSON.stringify(p3After.delivery));
  const p4After = await after(P4);
  check("case 3 (creator not connected at all): creator-reported only, and no connection record was created or nagged into being",
    p4After.delivery.views === 800 && p4After.delivery.source === "creator" && !readDb()[`platconn:${C2.user.id}:instagram`],
    JSON.stringify(p4After.delivery));
  const p7After = await after(P7);
  check("case 6 (partial metrics): only the returned metrics flip to platform (views 900, likes 44); comments/shares/saves keep the creator's values and label",
    p7After.delivery.views === 900 && p7After.delivery.likes === 44 && p7After.delivery.comments === 4 && p7After.delivery.shares === 2 && p7After.delivery.saves === 1
    && postRec(P7.bk.id).metricSources.views === "platform" && postRec(P7.bk.id).metricSources.comments === "creator",
    JSON.stringify({ d: p7After.delivery, ms: postRec(P7.bk.id).metricSources }));
  const p5After = await after(P5);
  check("case 4 (token revoked mid-campaign): sync stops gracefully, the last platform values stay on the receipt with their source and date",
    p5After.delivery.views === 3000 && p5After.delivery.likes === 150 && p5After.delivery.source === "platform" && postRec(P5.bk.id).metricSources.views === "platform",
    JSON.stringify(p5After.delivery));
  check("case 4: the revoked connection is marked in error on its own record (nothing surfaces on the business's receipt)",
    readDb()[`platconn:${C3.user.id}:instagram`].lastSyncStatus === "error",
    JSON.stringify(readDb()[`platconn:${C3.user.id}:instagram`] || {}));
  const p5Report = await C3.client("POST", `/api/bookings/${P5.bk.id}/performance`, { views: 3100 });
  if (p5Report.status !== 200) throw new Error(`case-4 manual report failed: ${p5Report.status}`);
  const p5Mixed = await after(P5);
  check("case 4b (manual report after revocation): the layers coexist per metric — views now the creator's 3,100, likes still the platform's 150",
    p5Mixed.delivery.views === 3100 && p5Mixed.delivery.likes === 150
    && postRec(P5.bk.id).metricSources.views === "creator" && postRec(P5.bk.id).metricSources.likes === "platform",
    JSON.stringify({ d: p5Mixed.delivery, ms: postRec(P5.bk.id).metricSources }));
  const p6After = await after(P6);
  check("case 5 (post deleted after counting): figures freeze at the last count, labeled frozen, never zeroed",
    p6After.delivery.views === 2100 && p6After.delivery.source === "platform" && p6After.delivery.frozen === true
    && postRec(P6.bk.id).metricsState === "gone" && !!postRec(P6.bk.id).metricsFrozenAt,
    JSON.stringify({ d: p6After.delivery, state: postRec(P6.bk.id).metricsState }));
  const frozenAt1 = postRec(P6.bk.id).metricsFrozenAt;
  const snapsBefore = (postRec(P6.bk.id).snapshots || []).length;
  const sync2 = await admin3("POST", "/api/admin/metrics/sync", {});
  const p6After2 = await after(P6);
  check("case 5b (second sync): the frozen post does not grow, shrink, or re-stamp — same values, same freeze date, no new snapshot",
    sync2.status === 200 && p6After2.delivery.views === 2100 && postRec(P6.bk.id).metricsFrozenAt === frozenAt1 && (postRec(P6.bk.id).snapshots || []).length === snapsBefore,
    JSON.stringify({ v: p6After2.delivery.views, f: postRec(P6.bk.id).metricsFrozenAt }));
  const home3 = await biz2.client("GET", "/api/me/business-home");
  const listedFinal = home3.data.home.receipts || [];
  const sumBasis = [P1, P2, P3, P4, P5, P6, P7].reduce((s, x) => s + basisOf[x.bk.id], 0);
  check("phase 2 freeze proof: after two syncs the frozen basis never moved — 7 receipts, totals equal the sum of the frozen bases, one record each, createdAt stable",
    home3.data.home.receiptTotals.visitsCompleted === 7 && home3.data.home.receiptTotals.totalLocalAudience === sumBasis
    && listedFinal.length === 7 && listedFinal.every((r) => r.localAudience === basisOf[r.bookingId])
    && [P1, P2, P3, P4, P5, P6, P7].every((x) => receiptKeys(readDb(), x.bk.id).length === 1)
    && p1After.createdAt === P1.receipt.createdAt && p6After.createdAt === P6.receipt.createdAt,
    JSON.stringify(home3.data.home.receiptTotals));
  checkReceiptIdentity("money identities (phase-2 comped receipt set): saved = ads - (visit + license); all-in paid = visit + license + boost, on every listed receipt", listedFinal);
  checkTotalsIdentity("money identities (phase-2 business totals): saved = ads - (visit + license); all-in paid = visit + license + boost", home3.data.home.receiptTotals, listedFinal);
  graphStub.close();

  // ---------- 12: ROI — return on investment, never a negative ----------
  const biz3 = await registerBusiness("growth", "ROI Bistro");
  await approve(biz3.user.id);
  await admin("POST", "/api/admin/businesses/activate", { userId: biz3.user.id });
  const R3 = await registerCreator(`roicooks${u}`);
  await approve(R3.user.id);
  await R3.client("PATCH", "/api/me/profile", { maxVisitsPerWeek: 10, paidRate: 100 });
  const rateSet = await biz3.client("PATCH", "/api/me/profile", { adRateCpmLocal: 50 });
  check("the business's own ad rate saves on their profile ($50 per 1,000 local people reached) and rides the profile payload back",
    rateSet.status === 200 && rateSet.data.user && rateSet.data.user.business && rateSet.data.user.business.adRateCpmLocal === 50,
    `${rateSet.status} ${JSON.stringify(rateSet.data).slice(0, 200)}`);
  const rateBad = await biz3.client("PATCH", "/api/me/profile", { adRateCpmLocal: -5 });
  check("a nonsense ad rate is refused whole (nothing saved)", rateBad.status === 400, `${rateBad.status}`);

  const strongOff = await biz3.client("POST", "/api/bookings/paid", { creatorId: R3.user.id });
  if (strongOff.status !== 201) throw new Error(`ROI strong paid booking failed: ${strongOff.status} ${JSON.stringify(strongOff.data)}`);
  const bkStrong = strongOff.data.booking;
  await completeVisit(bkStrong, biz3, R3, "https://www.instagram.com/p/ROISTRONG/");
  const repStrong = await R3.client("POST", `/api/bookings/${bkStrong.id}/performance`, { views: 9000, reach: 9000 });
  if (repStrong.status !== 200) throw new Error(`ROI strong report failed: ${repStrong.status} ${JSON.stringify(repStrong.data)}`);
  const rcStrong = (await getBooking(biz3.client, bkStrong.id)).receipt;
  check("ROI, strong visit: counted reach 9,000 x the frozen 62% share = 5,580 local people; at the business's OWN $50 rate the value delivered is $279.00 against $103.00 in — a 2.7x return",
    rcStrong && rcStrong.roi && rcStrong.roi.counted === true && rcStrong.roi.deliveredLocalReach === 5580 && rcStrong.roi.valueDelivered === 279
    && rcStrong.roi.moneyIn === 103 && rcStrong.roi.multiple === 2.7 && rcStrong.roi.rateSource === "business" && rcStrong.roi.rateCpmLocal === 50
    && rcStrong.delivery.reach === 9000 && rcStrong.delivery.reachSource === "creator",
    JSON.stringify(rcStrong && rcStrong.roi));

  await R3.client("PATCH", "/api/me/profile", { paidRate: 250 });
  const underOff = await biz3.client("POST", "/api/bookings/paid", { creatorId: R3.user.id });
  if (underOff.status !== 201) throw new Error(`ROI under paid booking failed: ${underOff.status} ${JSON.stringify(underOff.data)}`);
  const bkUnder = underOff.data.booking;
  await completeVisit(bkUnder, biz3, R3, "https://www.instagram.com/p/ROIUNDER/");
  const repUnder = await R3.client("POST", `/api/bookings/${bkUnder.id}/performance`, { views: 1200, reach: 1000 });
  if (repUnder.status !== 200) throw new Error(`ROI under report failed: ${repUnder.status}`);
  const rcUnder = (await getBooking(biz3.client, bkUnder.id)).receipt;
  check("ROI, under-delivering visit: value delivered is the counted truth ($31.00 of local reach at their rate) and there is NO multiple and NO negative anywhere in the roi block — the visit is never graded as a loss",
    rcUnder && rcUnder.roi && rcUnder.roi.counted === true && rcUnder.roi.deliveredLocalReach === 620 && rcUnder.roi.valueDelivered === 31
    && rcUnder.roi.moneyIn === 257.5 && rcUnder.roi.multiple === null
    && Object.values(rcUnder.roi).every((v) => typeof v !== "number" || v >= 0),
    JSON.stringify(rcUnder && rcUnder.roi));
  const homeRoi = await biz3.client("GET", "/api/me/business-home");
  const btRoi = homeRoi.data.home.receiptTotals;
  check("ROI totals sum counted visits only: 2 counted, 6,200 local people reached, $310.00 delivered vs $360.50 in — and the aggregate multiple is null rather than a sub-1x grade",
    btRoi.countedVisits === 2 && btRoi.totalDeliveredLocalReach === 6200 && btRoi.totalValueDelivered === 310 && btRoi.totalRoiMoneyIn === 360.5 && btRoi.totalReturnMultiple === null,
    JSON.stringify(btRoi));

  const biz4 = await registerBusiness("growth", "ROI Nook");
  await approve(biz4.user.id);
  await admin("POST", "/api/admin/businesses/activate", { userId: biz4.user.id });
  const bkCompRoi = await compBooking(biz4, R3, 50, "ROI comped tasting");
  await completeVisit(bkCompRoi, biz4, R3, "https://www.instagram.com/p/ROICOMP/");
  const repComp = await R3.client("POST", `/api/bookings/${bkCompRoi.id}/performance`, { views: 5000, reach: 4000 });
  if (repComp.status !== 200) throw new Error(`ROI comp report failed: ${repComp.status}`);
  const rcCompRoi = (await getBooking(biz4.client, bkCompRoi.id)).receipt;
  check("ROI, comped visit at the benchmark (no own rate on file): 4,000 counted reach x 62% = 2,480 local, $49.60 of value delivered, value only — no multiple against $0 in",
    rcCompRoi && rcCompRoi.roi && rcCompRoi.roi.counted === true && rcCompRoi.roi.deliveredLocalReach === 2480 && rcCompRoi.roi.valueDelivered === 49.6
    && rcCompRoi.roi.moneyIn === 0 && rcCompRoi.roi.multiple === null && rcCompRoi.roi.rateSource === "benchmark" && rcCompRoi.roi.rateCpmLocal === 20,
    JSON.stringify(rcCompRoi && rcCompRoi.roi));
  const bkPre = await compBooking(biz4, R3, 40, "ROI uncounted tasting");
  await completeVisit(bkPre, biz4, R3, "https://www.instagram.com/p/ROIPRE/");
  const rcPre = (await getBooking(biz4.client, bkPre.id)).receipt;
  check("ROI, pre-count receipt: the post has not been counted, so there is no value and no multiple — the booked audience stands as an unpriced fact and nothing is priced on potential",
    rcPre && rcPre.roi && rcPre.roi.counted === false && rcPre.roi.valueDelivered === null && rcPre.roi.multiple === null && rcPre.roi.deliveredLocalReach === null && rcPre.localAudience === 3100,
    JSON.stringify(rcPre && rcPre.roi));
  const homeBiz4 = await biz4.client("GET", "/api/me/business-home");
  check("ROI totals never mix bases: the uncounted visit stays out of the counted totals (1 counted visit, $49.60) while the visit count still shows both",
    homeBiz4.data.home.receiptTotals.countedVisits === 1 && homeBiz4.data.home.receiptTotals.totalValueDelivered === 49.6 && homeBiz4.data.home.receiptTotals.visitsCompleted === 2,
    JSON.stringify(homeBiz4.data.home.receiptTotals));

  const biz5 = await registerBusiness("growth", "ROI Solo");
  await approve(biz5.user.id);
  await admin("POST", "/api/admin/businesses/activate", { userId: biz5.user.id });
  await R3.client("PATCH", "/api/me/profile", { paidRate: 100 });
  const soloOff = await biz5.client("POST", "/api/bookings/paid", { creatorId: R3.user.id });
  if (soloOff.status !== 201) throw new Error(`ROI solo paid booking failed: ${soloOff.status} ${JSON.stringify(soloOff.data)}`);
  const bkSolo = soloOff.data.booking;
  await completeVisit(bkSolo, biz5, R3, "https://www.instagram.com/p/ROISOLO/");
  const repSolo = await R3.client("POST", `/api/bookings/${bkSolo.id}/performance`, { views: 9000, reach: 9000 });
  if (repSolo.status !== 200) throw new Error(`ROI solo report failed: ${repSolo.status}`);
  const rcSolo = (await getBooking(biz5.client, bkSolo.id)).receipt;
  const homeBiz5 = await biz5.client("GET", "/api/me/business-home");
  check("ROI totals multiple: one strong counted visit ($111.60 delivered at the benchmark vs $103.00 in) carries a 1.1x return on the receipt AND in the totals — one format, both surfaces",
    rcSolo && rcSolo.roi && rcSolo.roi.multiple === 1.1 && rcSolo.roi.valueDelivered === 111.6
    && homeBiz5.data.home.receiptTotals.totalReturnMultiple === 1.1 && homeBiz5.data.home.receiptTotals.totalValueDelivered === 111.6 && homeBiz5.data.home.receiptTotals.totalRoiMoneyIn === 103,
    JSON.stringify({ roi: rcSolo && rcSolo.roi, totals: homeBiz5.data.home.receiptTotals }));

  // Counted register outcomes: seed one register event on the
  // strong visit (the redevent: record is the register's own
  // shape) and read the receipt back through the API.
  await stopServer();
  {
    const db = readDb();
    db["redevent:roitest1"] = { id: "roitest1", bookingId: bkStrong.id, creatorId: R3.user.id, businessId: biz3.user.id, amount: 85.5, kind: "sale", at: new Date(Date.now() - 3600 * 1000).toISOString() };
    fs.writeFileSync(dbFile, JSON.stringify(db));
  }
  await startServer();
  const rcStrongOc = (await getBooking(biz3.client, bkStrong.id)).receipt;
  check("counted register outcomes land on the receipt from the register record: $85.50 counted, 1 redemption, dated by the event itself",
    rcStrongOc && rcStrongOc.outcomes && rcStrongOc.outcomes.countedSpend === 85.5 && rcStrongOc.outcomes.redemptions === 1 && !!rcStrongOc.outcomes.asOf,
    JSON.stringify(rcStrongOc && rcStrongOc.outcomes));
  const homeRoi2 = await biz3.client("GET", "/api/me/business-home");
  check("register outcomes roll up: $85.50 counted at the register across the business's receipts",
    homeRoi2.data.home.receiptTotals.totalCountedSpend === 85.5 && homeRoi2.data.home.receiptTotals.totalRedemptions === 1,
    JSON.stringify(homeRoi2.data.home.receiptTotals));

  // ---------- 13: ROI v2 — the blend, collectively for all ----------
  const combStrongBefore = rcStrong.roi && rcStrong.roi.combined;
  check("ROI v2, strong visit before any register revenue: the combined figure blends reach value ($279.00) + weighted engagement ($18.00 from 9,000 views at the lowest weight) = $297.00, a 2.9x combined return on $103.00 in",
    !!combStrongBefore && combStrongBefore.value === 297 && combStrongBefore.reachValue === 279 && combStrongBefore.engagementValue === 18
    && combStrongBefore.registerRevenue === null && combStrongBefore.moneyIn === 103 && combStrongBefore.multiple === 2.9,
    JSON.stringify(combStrongBefore));
  const combStrongAfter = rcStrongOc.roi && rcStrongOc.roi.combined;
  check("ROI v2 (a): the $85.50 counted at the register lands in the SAME visit's combined figure at full weight — $382.50 combined, 3.7x — while its own tile and the reach component stay exactly as they were",
    !!combStrongAfter && combStrongAfter.registerRevenue === 85.5 && combStrongAfter.value === 382.5 && combStrongAfter.multiple === 3.7
    && combStrongAfter.reachValue === 279 && combStrongAfter.engagementValue === 18
    && combStrongAfter.value > combStrongBefore.value && rcStrongOc.outcomes.countedSpend === 85.5,
    JSON.stringify(combStrongAfter));
  const btComb = homeRoi2.data.home.receiptTotals;
  check("ROI v2 (c): the collective totals sum the components separately AND combined — register $85.50, reach $310.00, engagement $20.40, combined $415.90 on $360.50 in — one collective return of 1.2x across both visits",
    btComb.combinedVisits === 2 && btComb.totalRegisterRevenue === 85.5 && btComb.totalCombinedReachValue === 310 && btComb.totalEngagementValue === 20.4
    && btComb.totalCombinedValue === 415.9 && btComb.totalCombinedMoneyIn === 360.5 && btComb.totalCombinedMultiple === 1.2
    && btComb.totalValueDelivered === 310 && btComb.totalCountedSpend === 85.5,
    JSON.stringify(btComb));

  const biz6 = await registerBusiness("growth", "ROI Blend");
  await approve(biz6.user.id);
  await admin("POST", "/api/admin/businesses/activate", { userId: biz6.user.id });
  const bkIntent = await compBooking(biz6, R3, 50, "ROI blend intent tasting");
  await completeVisit(bkIntent, biz6, R3, "https://www.instagram.com/p/ROIBLEND-A/");
  const repIntent = await R3.client("POST", `/api/bookings/${bkIntent.id}/performance`, { views: 2000, reach: 2000, likes: 50, comments: 10, shares: 100, saves: 100 });
  if (repIntent.status !== 200) throw new Error(`ROI blend intent report failed: ${repIntent.status} ${JSON.stringify(repIntent.data)}`);
  const rcIntent = (await getBooking(biz6.client, bkIntent.id)).receipt;
  const bkViews = await compBooking(biz6, R3, 50, "ROI blend views tasting");
  await completeVisit(bkViews, biz6, R3, "https://www.instagram.com/p/ROIBLEND-B/");
  const repViews = await R3.client("POST", `/api/bookings/${bkViews.id}/performance`, { views: 20000, reach: 2000, likes: 50, comments: 10, shares: 2, saves: 2 });
  if (repViews.status !== 200) throw new Error(`ROI blend views report failed: ${repViews.status} ${JSON.stringify(repViews.data)}`);
  const rcViews = (await getBooking(biz6.client, bkViews.id)).receipt;
  check("ROI v2 (b): identical reach, opposite engagement shape — the saves/shares-heavy visit's engagement is worth $56.10 against the views-heavy visit's $43.10 (10x the views does not buy the win), so its combined value is higher ($80.90 vs $67.90) on the same $24.80 of reach value",
    !!rcIntent.roi.combined && !!rcViews.roi.combined
    && rcIntent.roi.combined.engagementValue === 56.1 && rcViews.roi.combined.engagementValue === 43.1
    && rcIntent.roi.combined.reachValue === 24.8 && rcViews.roi.combined.reachValue === 24.8
    && rcIntent.roi.combined.value === 80.9 && rcViews.roi.combined.value === 67.9
    && rcIntent.roi.combined.value > rcViews.roi.combined.value,
    JSON.stringify({ a: rcIntent.roi.combined, b: rcViews.roi.combined }));

  const nonNegDeep = (o) => o === null || typeof o !== "object" ? (typeof o !== "number" || o >= 0) : Object.values(o).every(nonNegDeep);
  check("ROI v2 (d), revenue absent: the under-delivering visit's combined figure is the counted truth ($31.00 reach + $2.40 engagement = $33.40) with NO multiple and no negative number anywhere in its roi block",
    !!rcUnder.roi.combined && rcUnder.roi.combined.value === 33.4 && rcUnder.roi.combined.registerRevenue === null
    && rcUnder.roi.combined.multiple === null && nonNegDeep(rcUnder.roi),
    JSON.stringify(rcUnder.roi));
  await stopServer();
  {
    const db = readDb();
    db["redevent:roitest2"] = { id: "roitest2", bookingId: bkUnder.id, creatorId: R3.user.id, businessId: biz3.user.id, amount: 40, kind: "sale", at: new Date(Date.now() - 1800 * 1000).toISOString() };
    fs.writeFileSync(dbFile, JSON.stringify(db));
  }
  await startServer();
  const rcUnderRev = (await getBooking(biz3.client, bkUnder.id)).receipt;
  check("ROI v2 (d), revenue present but not enough: $40.00 at the register joins the combined figure ($73.40) and the visit STILL shows no multiple and no negative — revenue counts, it does not rescue the grade",
    !!rcUnderRev.roi.combined && rcUnderRev.roi.combined.registerRevenue === 40 && rcUnderRev.roi.combined.value === 73.4
    && rcUnderRev.roi.combined.multiple === null && nonNegDeep(rcUnderRev.roi),
    JSON.stringify(rcUnderRev.roi));
  await stopServer();
  {
    const db = readDb();
    db["redevent:roitest3"] = { id: "roitest3", bookingId: bkUnder.id, creatorId: R3.user.id, businessId: biz3.user.id, amount: 220, kind: "sale", at: new Date(Date.now() - 900 * 1000).toISOString() };
    fs.writeFileSync(dbFile, JSON.stringify(db));
  }
  await startServer();
  const rcUnderRev2 = (await getBooking(biz3.client, bkUnder.id)).receipt;
  check("ROI v2 (a/d): register revenue at full weight carries the under-delivering visit over the line on its own — $260.00 counted lifts the combined figure to $293.40 against $257.50 in, a 1.1x return the reach alone never earned",
    !!rcUnderRev2.roi.combined && rcUnderRev2.roi.combined.registerRevenue === 260 && rcUnderRev2.roi.combined.value === 293.4
    && rcUnderRev2.roi.combined.multiple === 1.1 && rcUnderRev2.roi.multiple === null && nonNegDeep(rcUnderRev2.roi),
    JSON.stringify(rcUnderRev2.roi));

  // ---------- 14: engagement count totals — every metric its own number ----------
  // (Jeff, 2026-12-19 14:24: "Where's likes and saved and
  // shares and comments?" The blend priced the counts; the
  // totals never carried them. Now receiptTotalsFor sums the
  // raw counts from the same reported deliveries, each metric
  // separately, so the Results surface can show each one as
  // its own number tile.)
  check("engagement totals, none reported: biz3's two counted visits reported views and reach only, so all four engagement totals and all three profile totals stay null — the true state, never an invented zero",
    btComb.totalSaves === null && btComb.totalShares === null && btComb.totalComments === null && btComb.totalLikes === null
    && btComb.totalProfileVisits === null && btComb.totalProfileCalls === null && btComb.totalProfileDirections === null,
    JSON.stringify(btComb));
  const homeBiz6 = await biz6.client("GET", "/api/me/business-home");
  const bt6 = homeBiz6.data.home.receiptTotals;
  check("engagement totals, counted across visits: the blend pair reported saves 100 + 2, shares 100 + 2, comments 10 + 10, likes 50 + 50 — the totals carry each metric separately (102 saves, 102 shares, 20 comments, 100 likes), and no profile actions were reported so those totals stay null",
    bt6.totalSaves === 102 && bt6.totalShares === 102 && bt6.totalComments === 20 && bt6.totalLikes === 100
    && bt6.totalProfileVisits === null && bt6.totalProfileCalls === null && bt6.totalProfileDirections === null,
    JSON.stringify(bt6));

  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exitCode = 1; }
} finally {
  await stopServer();
}
