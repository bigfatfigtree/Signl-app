#!/usr/bin/env node
// verify-build334.mjs — Build -334: Walk-in Codes (Piece 2 of
// Proprietary Build Set 2). The pitch promises businesses
// "every visit has its own code scanned at the register";
// this build makes it true: ONE walk-in code per booking,
// minted when the booking is created, shown to the creator
// as a QR + big-type code on her booking card, redeemed by
// the business with one call (scan the signed QR payload or
// type the code), each redemption one counted walk-in under
// walkin:{bookingId}:{id} in the exact record shape the
// data-moat outcome layer reads, with a 60 second double-tap
// guard, cross-business rejection, plain kind failures, and
// the count on the booking's campaign report.
//
// Proven here:
//   A. Source pins: the lib, the mint on the booking creation
//      path, the payload attach, the QR + redeem routes, the
//      report count wiring, the client blocks, the stamp.
//   B. Lib units: code shape + unambiguous alphabet, input
//      normalization, payload sign/verify + tamper failure,
//      expiry derivation.
//   C. Behavioral (fixture store, real handler): the creator
//      payload carries the code; the QR route serves an SVG
//      to the booking's sides and refuses a foreign business;
//      a typed redemption counts one walk-in and stores the
//      exact spec record; an instant repeat dedupes; a scan
//      redemption records source "scan"; the dedupe window
//      opens again after 60 seconds (lib clock); a tampered
//      payload, an unknown code, a malformed code, an expired
//      code and a foreign business all fail plainly and write
//      nothing; a creator cannot redeem; the campaign report
//      page shows "Walk-ins: N" counted from the records.
// Run: node scripts/verify-build334.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build334-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!334";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const wk = require("../netlify/functions/lib/walkin.js");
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
const libSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/walkin.js"), "utf8");
const reportSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/campaign-report.js"), "utf8");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const buildJs = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const pkg = fs.readFileSync(path.join(root, "package.json"), "utf8");
check("lib: mint + redeem + count + sign exported",
  libSrc.includes("async function ensureWalkinCode334")
  && libSrc.includes("async function redeemWalkin334")
  && libSrc.includes("async function countWalkins334")
  && libSrc.includes("function signWalkinPayload334")
  && libSrc.includes("function verifyWalkinPayload334"));
check("lib: redemption records use the walkin:{bookingId}: key shape",
  libSrc.includes("`walkin:${booking.id}:${redemption.id}`")
  && libSrc.includes("`walkin:${bookingId}:`"));
check("router: lib required; mint on the booking creation path",
  routerSrc.includes('require("./walkin")')
  && routerSrc.includes("walkin334.ensureWalkinCode334(store, booking)"));
check("router: payload attach + QR route + redeem route + report count",
  routerSrc.includes("walkinViewForBooking334(store, booking)")
  && routerSrc.includes('seg[2] === "walkin-qr"')
  && routerSrc.includes('seg[0] === "walkin" && seg.length === 2 && seg[1] === "redeem"')
  && routerSrc.includes("countWalkins334(store, booking.id)"));
check("report lib: model carries walkins; page renders the Walk-ins card",
  reportSrc.includes("walkins: typeof walkins334")
  && reportSrc.includes("Walk-ins: ${fmt326(m.walkins)}")
  && reportSrc.includes('class="card walkins"'));
check("client: creator card (QR + code), business redeem block, counter panel, handlers",
  appJs.includes("/walkin-qr") && appJs.includes("Your walk-in code")
  && appJs.includes("Redeem walk-in code") && appJs.includes("walkinRedeemUi")
  && appJs.includes("walkinScanUi") && appJs.includes("walkin-code-counter"));
check("stamp: 2026.12.12-334 in build.js and index.html",
  buildJs.includes('BUILD_ID = "2026.12.12-334"') && indexHtml.includes("__SIGNL_BUILD__ = \"2026.12.12-334\""));
check("package.json: verify-build334 script + chain wiring",
  pkg.includes('"verify-build334": "node scripts/verify-build334.mjs"') && pkg.includes("npm run verify-build334"));
check("no em dashes in the -334 lib or client blocks",
  !libSrc.includes("—")
  && !appJs.slice(appJs.indexOf("walk-in codes (Build -334)"), appJs.indexOf("staff mode ----------")).includes("—"));

// --- B: lib units ----------------------------------------------
console.log("== B: lib units ==");
check("alphabet carries no ambiguous characters (no I, L, O, 0, 1)",
  !/[ILO01]/.test(wk.WALKIN_CHARS_334) && wk.WALKIN_CHARS_334.length >= 30);
let shapesOk = true;
for (let i = 0; i < 200; i++) {
  const c = wk.newWalkinCodeText334();
  if (!/^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(c) || /[ILO01]/.test(c)) shapesOk = false;
}
check("generated codes: XXXX-XXXX from the unambiguous alphabet (200 samples)", shapesOk);
check("normalization: dashless, lowercase, spaced and canonical forms agree",
  wk.normalizeWalkinCode334("k7qx9mdp") === "K7QX-9MDP"
  && wk.normalizeWalkinCode334("K7QX-9MDP") === "K7QX-9MDP"
  && wk.normalizeWalkinCode334(" k7qx 9mdp ") === "K7QX-9MDP"
  && wk.normalizeWalkinCode334("K7QX-9MD") === null
  && wk.normalizeWalkinCode334("K7QX-9MDO") === null
  && wk.normalizeWalkinCode334("hello") === null);
const payload = wk.signWalkinPayload334({ codeId: "code-x", bookingId: "booking-x", exp: "2027-01-01T00:00:00.000Z" });
const verified = wk.verifyWalkinPayload334(payload);
check("payload: sign/verify roundtrip", verified.ok && verified.codeId === "code-x" && verified.bookingId === "booking-x");
const tampered = payload.slice(0, -2) + (payload.endsWith("AA") ? "BB" : "AA");
check("payload: tampered signature fails", !wk.verifyWalkinPayload334(tampered).ok);
check("payload: shape sniffing", wk.looksLikeWalkinPayload334(payload) && !wk.looksLikeWalkinPayload334("K7QX-9MDP"));
check("expiry: 30 days past the later of redeem-by and post deadline; 45 day default",
  wk.walkinExpiryFor334({ redeemBy: "2026-12-20T00:00:00.000Z", postDeadline: "2026-12-15T00:00:00.000Z" }, "2026-12-12T00:00:00.000Z") === "2027-01-19T00:00:00.000Z"
  && wk.walkinExpiryFor334({}, "2026-12-12T00:00:00.000Z") === "2027-01-26T00:00:00.000Z");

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

const now = Date.now();
const iso = (ms) => new Date(ms).toISOString();
await store.set("config:markets", { flags: { "Virginia Beach": true } });
const creatorId = "creator-334";
const businessId = "business-334";
const business2Id = "business-334-b";
await store.set(`user:${creatorId}`, {
  id: creatorId, role: "creator", name: "Maya Reyes", email: "maya@example.test", status: "approved",
  handle: "mayabites757", localAudiencePct: 78, market: "Virginia Beach",
  creator: { handle: "mayabites757" },
});
await store.set(`user:${businessId}`, {
  id: businessId, role: "business", name: "Bella Notte", email: "owner@example.test", status: "approved", market: "Virginia Beach",
  business: { businessName: "Bella Notte", accessState: "active" },
});
await store.set(`user:${business2Id}`, {
  id: business2Id, role: "business", name: "Other Place", email: "other@example.test", status: "approved", market: "Virginia Beach",
  business: { businessName: "Other Place", accessState: "active" },
});
function seedBooking(id, bizId) {
  return {
    id, offerId: `offer-${id}`, businessId: bizId, businessName: bizId === businessId ? "Bella Notte" : "Other Place",
    creatorId, creatorName: "Maya Reyes", creatorHandle: "mayabites757",
    market: "Virginia Beach", category: "Restaurant", title: "Dinner visit",
    whatComped: "Dinner for two", covers: null, dollarCap: 150, visitWindow: "7 days",
    redeemBy: iso(now + 5 * 86400000), visitDate: "",
    code: "SGNL-ABC234", codeStatus: "issued", status: "booked",
    createdAt: iso(now), updatedAt: iso(now), checkinAt: null, redeemedAt: null,
    creatorCode: "MAYA-AB12", discountPct: 0, countedResult: "door", compCostActual: 150,
  };
}
const bookingId = "booking-334";
await store.set(`booking:${bookingId}`, seedBooking(bookingId, businessId));
const creatorClient = makeClient();
const CRE = { Cookie: `signl_session=${await auth.createSession(creatorId)}` };
const bizClient = makeClient();
const BIZ = { Cookie: `signl_session=${await auth.createSession(businessId)}` };
const biz2Client = makeClient();
const BIZ2 = { Cookie: `signl_session=${await auth.createSession(business2Id)}` };

const got = await creatorClient("GET", `/api/bookings/${bookingId}`, undefined, CRE);
check("creator booking payload answers 200", got.status === 200, String(got.status));
const wv = got.data && got.data.booking ? got.data.booking.walkin : null;
check("creator payload carries the walk-in code (lazily minted for a pre-build booking)",
  !!wv && /^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(wv.code || "") && wv.walkins === 0, JSON.stringify(wv));
const CODE = wv.code;
const codeRec = await wk.walkinCodeForBooking334(store, bookingId);
check("code record: the spec fields, active, indexed by booking",
  !!codeRec && codeRec.code === CODE && codeRec.bookingId === bookingId && codeRec.status === "active"
  && typeof codeRec.codeId === "string" && typeof codeRec.createdAt === "string");
const again = await wk.ensureWalkinCode334(store, seedBooking(bookingId, businessId));
check("ensure is idempotent: one booking, one code", again.codeId === codeRec.codeId && again.code === CODE);

const qr = await creatorClient("GET", `/api/bookings/${bookingId}/walkin-qr`, undefined, CRE);
check("walk-in QR route serves an SVG to the creator", qr.status === 200 && String(qr.raw).includes("<svg"), String(qr.status));
const qrForeign = await biz2Client("GET", `/api/bookings/${bookingId}/walkin-qr`, undefined, BIZ2);
check("walk-in QR route refuses a foreign business", qrForeign.status === 403, String(qrForeign.status));

const r1 = await bizClient("POST", "/api/walkin/redeem", { code: CODE.toLowerCase().replace("-", "") }, BIZ);
check("typed redemption counts one walk-in", r1.status === 200 && r1.data.walkins === 1 && r1.data.deduped === false, JSON.stringify(r1.data).slice(0, 200));
const rows1 = (await store.list(`walkin:${bookingId}:`)).map((r) => r.value);
check("exactly one redemption record, under the walkin:{bookingId}: prefix", rows1.length === 1);
const rec1 = rows1[0] || {};
check("redemption record is EXACTLY the spec shape",
  JSON.stringify(Object.keys(rec1).sort()) === JSON.stringify(["bookingId", "businessId", "codeId", "creatorId", "id", "market", "redeemedAt", "source"])
  && rec1.bookingId === bookingId && rec1.creatorId === creatorId && rec1.businessId === businessId
  && rec1.market === "Virginia Beach" && rec1.codeId === codeRec.codeId && rec1.source === "entry"
  && typeof rec1.redeemedAt === "string", JSON.stringify(rec1));
const r2 = await bizClient("POST", "/api/walkin/redeem", { code: CODE }, BIZ);
check("an instant repeat is a double tap: success, deduped, still one walk-in",
  r2.status === 200 && r2.data.deduped === true && r2.data.walkins === 1, JSON.stringify(r2.data).slice(0, 200));
check("the double tap wrote no second record", (await store.list(`walkin:${bookingId}:`)).length === 1);

const foreign = await biz2Client("POST", "/api/walkin/redeem", { code: CODE }, BIZ2);
check("a code from another business never redeems (plain foreign message, nothing written)",
  foreign.status === 403 && /different business/.test(String(foreign.data.error || ""))
  && (await store.list(`walkin:${bookingId}:`)).length === 1, String(foreign.status));
const asCreator = await creatorClient("POST", "/api/walkin/redeem", { code: CODE }, CRE);
check("a creator cannot redeem walk-ins", asCreator.status === 403, String(asCreator.status));
const unknown = await bizClient("POST", "/api/walkin/redeem", { code: "ZZZZ-ZZZZ" }, BIZ);
check("an unknown code fails plainly", unknown.status === 404 && /does not match any walk-in code/.test(String(unknown.data.error || "")), String(unknown.status));
const malformed = await bizClient("POST", "/api/walkin/redeem", { code: "HELLO" }, BIZ);
check("a malformed code fails plainly", malformed.status === 400 && /does not look like a walk-in code/.test(String(malformed.data.error || "")), String(malformed.status));

// Scan path on a second booking: a signed payload redeems
// with source "scan".
const booking2Id = "booking-334-scan";
await store.set(`booking:${booking2Id}`, seedBooking(booking2Id, businessId));
const rec2 = await wk.ensureWalkinCode334(store, seedBooking(booking2Id, businessId));
const scanPayload = wk.signWalkinPayload334({ codeId: rec2.codeId, bookingId: booking2Id, exp: rec2.expiresAt });
const rs = await bizClient("POST", "/api/walkin/redeem", { payload: scanPayload }, BIZ);
check("a scanned QR payload redeems one walk-in", rs.status === 200 && rs.data.walkins === 1, JSON.stringify(rs.data).slice(0, 200));
const scanRows = (await store.list(`walkin:${booking2Id}:`)).map((r) => r.value);
check("the scan redemption records source scan", scanRows.length === 1 && scanRows[0].source === "scan");
const forged = scanPayload.slice(0, -2) + (scanPayload.endsWith("AA") ? "BB" : "AA");
const rf = await bizClient("POST", "/api/walkin/redeem", { payload: forged }, BIZ);
check("a forged payload fails with the kind verify message and writes nothing",
  rf.status === 400 && /could not be verified/.test(String(rf.data.error || ""))
  && (await store.list(`walkin:${booking2Id}:`)).length === 1, String(rf.status));

// Dedupe window, lib clock: +30s dedupes, +61s counts.
const booking3Id = "booking-334-window";
await store.set(`booking:${booking3Id}`, seedBooking(booking3Id, businessId));
const rec3 = await wk.ensureWalkinCode334(store, seedBooking(booking3Id, businessId));
const T0 = now + 3600000;
const w1 = await wk.redeemWalkin334(store, { businessId, input: rec3.code, nowMs: T0 });
const w2 = await wk.redeemWalkin334(store, { businessId, input: rec3.code, nowMs: T0 + 30000 });
const w3 = await wk.redeemWalkin334(store, { businessId, input: rec3.code, nowMs: T0 + 61000 });
check("dedupe window: first counts, +30s dedupes, +61s counts again",
  w1.ok && !w1.deduped && w2.ok && w2.deduped === true && w3.ok && !w3.deduped && w3.walkins === 2,
  JSON.stringify([w1.deduped, w2.deduped, w3.deduped, w3.walkins]));

// Expired code: minted already past its expiry.
const booking4Id = "booking-334-expired";
await store.set(`booking:${booking4Id}`, seedBooking(booking4Id, businessId));
const rec4 = await wk.ensureWalkinCode334(store, seedBooking(booking4Id, businessId), { expiresAt: iso(now - 86400000) });
const rx = await bizClient("POST", "/api/walkin/redeem", { code: rec4.code }, BIZ);
check("an expired code fails with the plain expired message and writes nothing",
  rx.status === 409 && /has expired/.test(String(rx.data.error || ""))
  && (await store.list(`walkin:${booking4Id}:`)).length === 0, String(rx.status));

// The campaign report for the booking shows the count.
await store.set("post:post-334", {
  id: "post-334", bookingId, creatorId, businessId,
  url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", platform: "youtube",
  caption: "The rigatoni worth driving across town for.",
  submittedAt: iso(now - 86400000), views: 42000, likes: 3100, comments: 150, shares: 400, saves: 620,
  metricSources: { views: "creator", likes: "creator", comments: "creator", shares: "creator", saves: "creator" },
  snapshots: [{ at: iso(now - 86400000), source: "creator", views: 42000, likes: 3100, comments: 150, shares: 400, saves: 620 }],
  reportToken: "33400000-0000-4000-8000-000000000334",
});
await store.set("postreport:33400000-0000-4000-8000-000000000334", { postId: "post-334", createdAt: iso(now - 86400000) });
const pub = makeClient();
const page = await pub("GET", "/report/33400000-0000-4000-8000-000000000334");
check("campaign report renders and shows Walk-ins: 1 counted from the records",
  page.status === 200 && page.raw.includes("Walk-ins: 1") && page.raw.includes('class="card walkins"'), String(page.status));
const bizView = await bizClient("GET", `/api/bookings/${bookingId}`, undefined, BIZ);
check("business booking payload shows the same counted walk-ins",
  bizView.status === 200 && bizView.data.booking.walkin && bizView.data.booking.walkin.walkins === 1,
  JSON.stringify(bizView.data && bizView.data.booking && bizView.data.booking.walkin));

console.log(`\nverify-build334: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
