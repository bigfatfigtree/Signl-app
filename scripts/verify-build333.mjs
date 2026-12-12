#!/usr/bin/env node
// verify-build333.mjs — Build -333: Proof of Visit.
//
// Piece 1 of Proprietary Build Set 2. A completion of the
// existing booking check-in: the client sends the creator's
// current geolocation with the check-in (permission-based,
// best effort), the server compares it against the best
// business location the record honestly supports, and stores
// booking.visitProof = { verified, distanceM, at, method }.
// The campaign report shows a "Verified visit" badge (visit
// time + business name) ONLY when visitProof.verified is
// true; a checked-in but unverified visit shows the plain
// checked-in line with no badge.
//
// Business location sourcing, honestly: business records
// carry NO lat/lng and NO street address. The anchor is a
// precise pin on the business record when one exists
// (business.lat/lng, business.geo, business.location), else
// the business ZIP resolved through the Census ZCTA centroid
// table the Build -31 proximity bands already use. Radius:
// 250 m, the same for both anchors, on purpose (see
// lib/visit-proof.js). Fix gates: accuracy worse than 250 m
// or a fix timestamp more than 5 minutes from the check-in
// instant lands unverified; no business location on file
// lands method "none", unverified.
//
// Proven here:
//   A. Source pins: the lib, the router wiring on the
//      check-in write only, the client geo helper on both
//      check-in call sites, the report badge gate, the stamp.
//   B. Lib units: haversine distance math, business location
//      sourcing (pin wins, ZIP fallback, none), and every
//      computeVisitProof333 branch.
//   C. Report states: verified badge / plain checked-in /
//      no-coords plain checked-in / never checked in.
//   D. Behavioral (fixture store, real handler): a creator
//      checks in at the business ZIP centroid and the stored
//      proof verifies; a far-away fix stores unverified geo;
//      a check-in with no fix stores method "none"; the
//      public report page for the verified booking carries
//      the badge, and the unverified one does not.
// Run: node scripts/verify-build333.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build333-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
process.env.APP_URL = "https://app.magpielocal.com";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const vp = require("../netlify/functions/lib/visit-proof.js");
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
const libSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/visit-proof.js"), "utf8");
const reportSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/campaign-report.js"), "utf8");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const buildSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
check("lib: visit-proof exports the comparison + sourcing + storage shape",
  libSrc.includes("function computeVisitProof333")
  && libSrc.includes("function businessLocation333")
  && libSrc.includes("function visitProofForStorage333")
  && libSrc.includes("VERIFIED_RADIUS_M = 250"));
check("router: check-in computes + stores visitProof from the posted geo",
  routerSrc.includes("visitProof333.computeVisitProof333")
  && routerSrc.includes("booking.visitProof = visitProof333.visitProofForStorage333(proof)")
  && routerSrc.includes('type: "visit_proof_recorded"'));
check("router: visit-proof read is scoped to the check-in route (one business read)",
  (routerSrc.match(/businessLocation333/g) || []).length === 1,
  String((routerSrc.match(/businessLocation333/g) || []).length));
check("client: geo helper exists and BOTH check-in call sites send it",
  appJs.includes("function geoFixForCheckin333")
  && (appJs.match(/geoFixForCheckin333\(\)/g) || []).length >= 3
  && appJs.includes("navigator.geolocation.getCurrentPosition"));
check("client: denied location never blocks (helper resolves null, body falls back to {})",
  appJs.includes("() => finish(null)") && appJs.includes("geo ? { geo } : {}"));
check("report: badge gate reads ONLY the stored verified flag",
  reportSrc.includes("booking.visitProof && booking.visitProof.verified === true")
  && reportSrc.includes("Verified visit"));
check("stamp: build id is 2026.12.12-333",
  buildSrc.includes('BUILD_ID = "2026.12.12-333"'));
check("no em dashes in the -333 lib",
  !libSrc.includes("—"));

// --- B: lib units ----------------------------------------------
console.log("== B: lib units ==");
const VB = { lat: 36.846, lng: -76.092 }; // ZIP 23452 centroid
check("distance: same point is 0 m", vp.distanceMeters(VB, VB) === 0);
check("distance: 0.001 deg of latitude is about 111 m",
  Math.abs(vp.distanceMeters(VB, { lat: VB.lat + 0.001, lng: VB.lng }) - 111) <= 2,
  String(vp.distanceMeters(VB, { lat: VB.lat + 0.001, lng: VB.lng })));
check("distance: Virginia Beach to Norfolk is about 24 km",
  Math.abs(vp.distanceMeters(VB, { lat: 36.903, lng: -76.329 }) - 21800) < 1500,
  String(vp.distanceMeters(VB, { lat: 36.903, lng: -76.329 })));
check("distance: invalid points give null, never a number",
  vp.distanceMeters({ lat: 999, lng: 0 }, VB) === null && vp.distanceMeters(null, VB) === null);

check("business location: a precise pin on the record wins over the ZIP",
  (() => { const l = vp.businessLocation333({ business: { lat: 36.85, lng: -76.1, zip: "23452" } }); return l && l.anchor === "record" && l.lat === 36.85; })());
check("business location: geo object on the record is read",
  (() => { const l = vp.businessLocation333({ business: { geo: { lat: 36.85, lng: -76.1 } } }); return l && l.anchor === "record"; })());
check("business location: ZIP-only record falls back to the ZCTA centroid",
  (() => { const l = vp.businessLocation333({ business: { zip: "23452" } }); return l && l.anchor === "zip" && Math.abs(l.lat - 36.846) < 0.01 && Math.abs(l.lng - -76.092) < 0.01; })());
check("business location: no ZIP and no pin gives null (method none territory)",
  vp.businessLocation333({ business: {} }) === null && vp.businessLocation333(null) === null && vp.businessLocation333({ business: { zip: "00000" } }) === null);

const AT = new Date().toISOString();
const ATms = Date.parse(AT);
const goodFix = { lat: VB.lat, lng: VB.lng, accuracy: 12, timestamp: ATms };
check("proof: a clean fix at the anchor verifies, method geo, distance 0",
  (() => { const p = vp.computeVisitProof333(goodFix, { ...VB, anchor: "zip" }, AT); return p.verified === true && p.method === "geo" && p.distanceM === 0; })());
check("proof: a fix about 110 m away still verifies (inside 250 m)",
  vp.computeVisitProof333({ ...goodFix, lat: VB.lat + 0.001 }, { ...VB, anchor: "zip" }, AT).verified === true);
check("proof: a fix about 1.1 km away does not verify",
  (() => { const p = vp.computeVisitProof333({ ...goodFix, lat: VB.lat + 0.01 }, { ...VB, anchor: "zip" }, AT); return p.verified === false && p.method === "geo" && p.distanceM > 1000; })());
check("proof: no fix at all is method none, unverified, no distance",
  (() => { const p = vp.computeVisitProof333(null, { ...VB, anchor: "zip" }, AT); return p.verified === false && p.method === "none" && p.distanceM === null; })());
check("proof: no business location is method none even with a perfect fix",
  (() => { const p = vp.computeVisitProof333(goodFix, null, AT); return p.verified === false && p.method === "none" && p.distanceM === null && p.reason === "no_business_location"; })());
check("proof: a wildly inaccurate fix (accuracy 5000 m) does not verify",
  (() => { const p = vp.computeVisitProof333({ ...goodFix, accuracy: 5000 }, { ...VB, anchor: "zip" }, AT); return p.verified === false && p.reason === "fix_too_inaccurate"; })());
check("proof: a fix with no accuracy reading does not verify",
  (() => { const p = vp.computeVisitProof333({ lat: VB.lat, lng: VB.lng, timestamp: ATms }, { ...VB, anchor: "zip" }, AT); return p.verified === false && p.reason === "fix_too_inaccurate"; })());
check("proof: a stale fix (30 minutes old) does not verify",
  (() => { const p = vp.computeVisitProof333({ ...goodFix, timestamp: ATms - 30 * 60000 }, { ...VB, anchor: "zip" }, AT); return p.verified === false && p.reason === "fix_stale"; })());
check("proof: a fix timestamped in the future does not verify",
  (() => { const p = vp.computeVisitProof333({ ...goodFix, timestamp: ATms + 30 * 60000 }, { ...VB, anchor: "zip" }, AT); return p.verified === false && p.reason === "fix_stale"; })());
check("proof: the browser coords shape (latitude/longitude + nested) normalizes",
  (() => { const p = vp.computeVisitProof333({ coords: { latitude: VB.lat, longitude: VB.lng, accuracy: 20 }, timestamp: ATms }, { ...VB, anchor: "record" }, AT); return p.verified === true; })());
check("storage shape: exactly the four contracted fields",
  (() => { const s = vp.visitProofForStorage333(vp.computeVisitProof333(goodFix, { ...VB, anchor: "zip" }, AT)); return Object.keys(s).sort().join(",") === "at,distanceM,method,verified" && s.verified === true; })());

// --- C: report states -------------------------------------------
console.log("== C: report states ==");
const basePost = { id: "post-333", url: "https://www.instagram.com/reel/PROOF333/", platform: "instagram", caption: "Proof post", views: 1200, metricSources: { views: "creator" }, snapshots: [] };
const creatorU = { name: "Maya Reyes", creator: { handle: "mayabites757" } };
const bizU = { business: { businessName: "Bella Notte" } };
const checkinIso = new Date(Date.now() - 3600000).toISOString();
function htmlFor(booking) {
  return cr.campaignReportHtml326(cr.reportModel326(basePost, booking, creatorU, bizU), {});
}
const verifiedHtml = htmlFor({ businessName: "Bella Notte", market: "Virginia Beach", checkinAt: checkinIso, visitProof: { verified: true, distanceM: 42, at: checkinIso, method: "geo" } });
check("report (verified): the badge renders with business name + visit time",
  verifiedHtml.includes("Verified visit") && verifiedHtml.includes("checked in at Bella Notte") && verifiedHtml.includes("visitproof"));
const unverifiedHtml = htmlFor({ businessName: "Bella Notte", market: "Virginia Beach", checkinAt: checkinIso, visitProof: { verified: false, distanceM: 1400, at: checkinIso, method: "geo" } });
check("report (checked in, out of radius): plain checked-in line, NO badge",
  unverifiedHtml.includes("checked in") && !unverifiedHtml.includes("Verified visit") && unverifiedHtml.includes("visitplain"));
const noCoordsHtml = htmlFor({ businessName: "Bella Notte", market: "Virginia Beach", checkinAt: checkinIso, visitProof: { verified: false, distanceM: null, at: checkinIso, method: "none" } });
check("report (checked in, no coords): plain checked-in line, NO badge",
  noCoordsHtml.includes("checked in") && !noCoordsHtml.includes("Verified visit"));
const legacyHtml = htmlFor({ businessName: "Bella Notte", market: "Virginia Beach", checkinAt: checkinIso });
check("report (legacy booking, no visitProof at all): plain checked-in, NO badge",
  legacyHtml.includes("checked in") && !legacyHtml.includes("Verified visit"));
const neverHtml = htmlFor({ businessName: "Bella Notte", market: "Virginia Beach" });
check("report (never checked in): no visit line of either kind",
  !neverHtml.includes("Verified visit") && !neverHtml.includes("checked in ·") && !neverHtml.includes("checked in at"));
check("report model: verified requires the stored flag, not checkinAt alone",
  cr.reportModel326(basePost, { checkinAt: checkinIso }, creatorU, bizU).visit.verified === false
  && cr.reportModel326(basePost, { checkinAt: checkinIso, visitProof: { verified: true, at: checkinIso, method: "geo" } }, creatorU, bizU).visit.verified === true);

// --- D: behavioral ----------------------------------------------
console.log("== D: behavioral (fixture store, real handler) ==");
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
      body: body === undefined ? null : JSON.stringify(body), isBase64Encoded: false,
    });
    let data = null;
    try { data = JSON.parse(res.body); } catch (e) { data = res.body; }
    return { status: res.statusCode, data, raw: res.body };
  };
}
await store.set("config:markets", { flags: { "Virginia Beach": true } });
const creatorId = "creator-333";
const businessId = "business-333";
await store.set(`user:${creatorId}`, {
  id: creatorId, role: "creator", name: "Maya Reyes", email: "maya@example.test", status: "approved",
  market: "Virginia Beach", creator: { handle: "mayabites757" },
});
await store.set(`user:${businessId}`, {
  id: businessId, role: "business", name: "Bella Notte", email: "owner@example.test", status: "approved",
  market: "Virginia Beach", business: { businessName: "Bella Notte", zip: "23452" },
});
const bizNoLocId = "business-333-noloc";
await store.set(`user:${bizNoLocId}`, {
  id: bizNoLocId, role: "business", name: "No Pin Noodles", email: "noloc@example.test", status: "approved",
  market: "Virginia Beach", business: { businessName: "No Pin Noodles" },
});
async function seedBooking(id, bizId, bizName) {
  await store.set(`booking:${id}`, {
    id, creatorId, businessId: bizId, businessName: bizName, creatorName: "Maya Reyes",
    market: "Virginia Beach", title: "Dinner visit", status: "booked", code: "PROOF333",
    whatComped: "Dinner for two", dollarCap: 120,
  });
}
const creatorToken = await auth.createSession(creatorId);
const cre = makeClient();
const CRE = { Cookie: `signl_session=${creatorToken}` };
const nowMs = Date.now();

// D1: check in standing at the business ZIP centroid.
await seedBooking("booking-333-verified", businessId, "Bella Notte");
const r1 = await cre("POST", "/api/bookings/booking-333-verified/checkin", {
  geo: { lat: VB.lat, lng: VB.lng, accuracy: 15, timestamp: nowMs },
}, CRE);
check("check-in at the anchor: accepted", r1.status === 200, String(r1.status) + " " + String(r1.raw).slice(0, 200));
const b1 = await store.get("booking:booking-333-verified");
check("stored proof: verified, method geo, distance 0, at = checkinAt",
  !!(b1 && b1.visitProof && b1.visitProof.verified === true && b1.visitProof.method === "geo" && b1.visitProof.distanceM === 0 && b1.visitProof.at === b1.checkinAt),
  JSON.stringify(b1 && b1.visitProof));

// D2: check in from across town.
await seedBooking("booking-333-far", businessId, "Bella Notte");
const r2 = await cre("POST", "/api/bookings/booking-333-far/checkin", {
  geo: { lat: 36.903, lng: -76.329, accuracy: 15, timestamp: nowMs },
}, CRE);
check("check-in far away: accepted (the visit still proceeds)", r2.status === 200, String(r2.status));
const b2 = await store.get("booking:booking-333-far");
check("stored proof: unverified geo with an honest distance",
  !!(b2 && b2.visitProof && b2.visitProof.verified === false && b2.visitProof.method === "geo" && b2.visitProof.distanceM > 10000),
  JSON.stringify(b2 && b2.visitProof));

// D3: check in with location denied (no geo in the body).
await seedBooking("booking-333-nogeo", businessId, "Bella Notte");
const r3 = await cre("POST", "/api/bookings/booking-333-nogeo/checkin", {}, CRE);
check("check-in with no geo: accepted", r3.status === 200, String(r3.status));
const b3 = await store.get("booking:booking-333-nogeo");
check("stored proof: method none, unverified, no distance",
  !!(b3 && b3.visitProof && b3.visitProof.verified === false && b3.visitProof.method === "none" && b3.visitProof.distanceM === null),
  JSON.stringify(b3 && b3.visitProof));

// D4: business with no location on file, perfect fix sent.
await seedBooking("booking-333-noloc", bizNoLocId, "No Pin Noodles");
const r4 = await cre("POST", "/api/bookings/booking-333-noloc/checkin", {
  geo: { lat: VB.lat, lng: VB.lng, accuracy: 10, timestamp: nowMs },
}, CRE);
check("check-in at a no-location business: accepted", r4.status === 200, String(r4.status));
const b4 = await store.get("booking:booking-333-noloc");
check("stored proof: method none (nothing honest to compare), unverified",
  !!(b4 && b4.visitProof && b4.visitProof.verified === false && b4.visitProof.method === "none"),
  JSON.stringify(b4 && b4.visitProof));

// D5: the public report page end to end for the verified booking.
await store.set("post:post-333-live", {
  id: "post-333-live", bookingId: "booking-333-verified", creatorId, businessId,
  url: "https://www.instagram.com/reel/PROOF333/", platform: "instagram",
  caption: "Proof post", submittedAt: new Date().toISOString(), reportToken: "token-333-live",
});
await store.set("postreport:token-333-live", { postId: "post-333-live", createdAt: new Date().toISOString() });
const pub = makeClient();
const pageV = await pub("GET", "/report/token-333-live");
check("public report for the verified booking carries the badge",
  pageV.status === 200 && pageV.raw.includes("Verified visit") && pageV.raw.includes("Bella Notte"),
  String(pageV.status));
await store.set("post:post-333-far", {
  id: "post-333-far", bookingId: "booking-333-far", creatorId, businessId,
  url: "https://www.instagram.com/reel/PROOF334/", platform: "instagram",
  caption: "Far post", submittedAt: new Date().toISOString(), reportToken: "token-333-far",
});
await store.set("postreport:token-333-far", { postId: "post-333-far", createdAt: new Date().toISOString() });
const pageF = await pub("GET", "/report/token-333-far");
check("public report for the unverified booking has NO badge but the plain line",
  pageF.status === 200 && !pageF.raw.includes("Verified visit") && pageF.raw.includes("checked in"),
  String(pageF.status));

console.log(`\nverify-build333: ${passed} passed, ${failed} failed`);
if (failed) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
