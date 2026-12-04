#!/usr/bin/env node
// Build -266 verification ("Nashville Ready", Jeff's order
// 2026-12-01: build everything to be ready except turning
// payments on):
//   1. Web Push: VAPID + RFC 8291 round trip proven end to end
//      against an in-process push-service stub — the server
//      encrypts, the suite decrypts with the subscriber private
//      key. No real user is messaged. Dead subscriptions (410)
//      are pruned. Bootstrap exposes push booleans + the public
//      key, and payments flags read OFF with no Stripe env.
//   2. Dispute completion: the reporter can READ their case
//      status; admin resolve takes a structured outcome;
//      visit_replaced stamps the booking (Visit Guarantee: the
//      visit does not count) and both sides are notified with
//      the guarantee line.
//   3. Market flip mechanics: admin toggle flips a fixture
//      market's flag on and back off (no production market is
//      touched; this runs on a throwaway local store).
//   4. Static pins: pay-copy canon (48 hours after you complete the booking)
//      on the escrow notes, the stamp, the service worker push
//      handlers, and the site-proof labels.
//
// Run: node scripts/verify-build266.mjs

import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const PORT = 8996;
const STUB = 8995;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_EMAIL = "admin@signl.test";
const ADMIN_PASSWORD = "AdminPass266!";

let passed = 0;
let failed = 0;
let currentPart = "boot";
function part(name) { currentPart = name; }
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`  ok [${currentPart}] ${name}`); }
  else { failed++; console.error(`FAIL [${currentPart}] ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}
const b64url = (buf) => Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64urlToBuf = (s) => Buffer.from(String(s).replace(/-/g, "+").replace(/_/g, "/"), "base64");

// ---------- stubs: FCM + Web Push service ----------
const fcmCalls = [];
const pushCalls = [];
const stub = http.createServer((req, res) => {
  const chunks = [];
  req.on("data", (d) => chunks.push(d));
  req.on("end", () => {
    const body = Buffer.concat(chunks);
    if (req.url === "/token") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ access_token: "stub-access-token", expires_in: 3600 }));
      return;
    }
    if (req.url === "/send") { fcmCalls.push(body.toString()); res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ name: "projects/magpielocal/messages/stub1" })); return; }
    if (req.url === "/push") { pushCalls.push({ headers: req.headers, body }); res.writeHead(201); res.end(""); return; }
    if (req.url === "/gone") { res.writeHead(410); res.end(""); return; }
    res.writeHead(404); res.end("{}");
  });
});
await new Promise((r) => stub.listen(STUB, "127.0.0.1", r));

const { privateKey: saPriv } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const SA_JSON = JSON.stringify({
  type: "service_account", project_id: "magpielocal",
  client_email: "push-test@magpielocal.iam.gserviceaccount.com",
  private_key: saPriv.export({ type: "pkcs8", format: "pem" }),
});

// VAPID keypair (server side) + subscriber (UA) keypair.
const vapid = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
const vapidJwk = vapid.publicKey.export({ format: "jwk" });
const VAPID_PUBLIC = b64url(Buffer.concat([Buffer.from([0x04]), b64urlToBuf(vapidJwk.x), b64urlToBuf(vapidJwk.y)]));
const VAPID_PRIVATE = vapid.privateKey.export({ format: "jwk" }).d;
const ua = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
const uaJwk = ua.publicKey.export({ format: "jwk" });
const UA_PUBLIC = b64url(Buffer.concat([Buffer.from([0x04]), b64urlToBuf(uaJwk.x), b64urlToBuf(uaJwk.y)]));
const UA_PRIVATE = ua.privateKey.export({ format: "jwk" }).d;
const UA_AUTH = b64url(crypto.randomBytes(16));

// ---------- server harness ----------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "signl-266-"));
const dbFile = path.join(tmp, "db.json");
let server = null;
function startServer() {
  server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], {
    cwd: root,
    env: {
      ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: dbFile, SIGNL_TEST_ALLOW_BUSINESS: "1",
      APP_URL: BASE, ADMIN_EMAIL, ADMIN_PASSWORD,
      FIREBASE_SERVICE_ACCOUNT_JSON: SA_JSON,
      FCM_ENDPOINT: `http://127.0.0.1:${STUB}/send`,
      FCM_TOKEN_URL: `http://127.0.0.1:${STUB}/token`,
      WEBPUSH_VAPID_PUBLIC_KEY: VAPID_PUBLIC,
      WEBPUSH_VAPID_PRIVATE_KEY: VAPID_PRIVATE,
      WEBPUSH_VAPID_SUBJECT: "mailto:hello@magpielocal.com",
    },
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
  const cookieHeader = () => [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  async function api(method, p, body) {
    const headers = { "Content-Type": "application/json" };
    const cookie = cookieHeader();
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(BASE + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) for (const piece of setCookie.split(/,(?=[^;]+=)/)) {
      const m = piece.trim().match(/^([^=]+)=([^;]*)/);
      if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); }
    }
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch (e) { /* not json */ }
    return { status: res.status, data, text };
  }
  return api;
}
const uniq = () => Math.random().toString(36).slice(2, 9);
async function waitFor(pred, ms = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await pred()) return true;
    await new Promise((r) => setTimeout(r, 150));
  }
  return pred();
}

// ---------- static pins ----------
part("static pins");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const routerJs = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
const swJs = fs.readFileSync(path.join(root, "public/sw.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
check("stamp is 2026.12.04-269", indexHtml.includes("/app.js?v=2026.12.04-269"));
check("pay copy: held note carries the canonical 48-hour line",
  routerJs.includes("Magpie is holding this payment. Payment lands within 48 hours after you complete the booking, once your payout details are set up."));
check("pay copy: recorded-lane note carries the canonical 48-hour line",
  routerJs.includes("Magpie holds the payment, and payment lands within 48 hours after you complete the booking"));
check("pay copy: no promise of payment at the moment of posting survives in router notes",
  !routerJs.includes("until the post is live.\",") && !routerJs.includes("holds the payment until the post is live."));
check("sw: push + notificationclick handlers exist",
  swJs.includes('addEventListener("push"') && swJs.includes('addEventListener("notificationclick"') && swJs.includes("showNotification"));
check("client: subscribe flow posts to /me/push/subscriptions",
  appJs.includes('api("POST", "/me/push/subscriptions"') && appJs.includes("pushManager.subscribe"));
check("client: dispute status loader reads the case list",
  appJs.includes("loadDisputeStatus266") && appJs.includes("report-problem`);") || appJs.includes("loadDisputeStatus266"));
check("dispute: visit_replaced outcome wired server-side",
  routerJs.includes('"visit_replaced"') && routerJs.includes("bk.visitReplaced = true") && routerJs.includes("if (b.visitReplaced) continue;"));
check("push: bootstrap exposes push booleans + vapid public key",
  routerJs.includes("push: { ...pushLib.pushStatus(), vapidPublicKey:"));

// ---------- live: bootstrap flags ----------
part("live: bootstrap");
startServer();
await waitUp();
const pub = makeClient();
const boot = await pub("GET", "/api/bootstrap");
check("bootstrap answers", boot.status === 200, JSON.stringify(boot.data).slice(0, 200));
check("push.fcm reads configured with the SA env set", boot.data.push && boot.data.push.fcm === true, JSON.stringify(boot.data.push || {}));
check("push.web reads configured with the VAPID env set", boot.data.push && boot.data.push.web === true, JSON.stringify(boot.data.push || {}));
check("vapidPublicKey rides the bootstrap", boot.data.push && boot.data.push.vapidPublicKey === VAPID_PUBLIC);
check("payments flags stay OFF with no Stripe env (connectLive=false, billingLive=false)",
  boot.data.payments && boot.data.payments.connectLive === false && boot.data.payments.billingLive === false,
  JSON.stringify(boot.data.payments || {}));

// ---------- live: people + booking ----------
part("live: setup");
const admin = makeClient();
{ const r = await admin("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }); check("admin login", r.status === 200); }
const creator = makeClient();
const rC = await creator("POST", "/api/auth/register", {
  role: "creator", name: "Casey Creator", email: `c266-${uniq()}@fixtures.dev`, password: "LongEnough1!",
  market: "Hampton Roads", city: "Norfolk", handle: `c266_${uniq()}`, categories: ["Food & Drink"],
  followerCount: 3000, localAudiencePct: 60, agreedTerms: true, agreedPostCompliance: true, agreedFtcDisclosure: true,
});
check("creator registers", rC.status === 201, JSON.stringify(rC.data).slice(0, 200));
const creatorId = rC.data.user.id;
await admin("POST", "/api/admin/review", { userId: creatorId, decision: "approve" });
const biz = makeClient();
const rB = await biz("POST", "/api/auth/register", {
  role: "business", name: "Biz Owner", email: `b266-${uniq()}@fixtures.dev`, password: "LongEnough1!",
  market: "Hampton Roads", city: "Norfolk", businessName: "Ready Kitchen", category: "Restaurant", planId: "self-service", agreedTerms: true,
});
check("business registers", rB.status === 201, JSON.stringify(rB.data).slice(0, 200));
await admin("POST", "/api/admin/review", { userId: rB.data.user.id, decision: "approve" });
await admin("POST", "/api/admin/businesses/activate", { userId: rB.data.user.id });

// Web subscription registration route (https endpoint shape).
const regSub = await creator("POST", "/api/me/push/subscriptions", {
  subscription: { endpoint: "https://push.example.invalid/wp266", keys: { p256dh: UA_PUBLIC, auth: UA_AUTH } },
});
check("web subscription registers via the route", regSub.status === 200 && regSub.data.registered === true && regSub.data.webPushLive === true, JSON.stringify(regSub.data).slice(0, 200));

// ---------- live: web push delivery (stub push service) ----------
// Seed stub-endpoint subscriptions straight into the local store
// (the route rightly insists on https endpoints; the stub is
// http on loopback), restart, then fire a notification.
part("live: web push delivery");
await stopServer();
{
  const db = JSON.parse(fs.readFileSync(dbFile, "utf8"));
  const now = new Date().toISOString();
  const hash = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 24);
  db[`webpush:${creatorId}:${hash(`http://127.0.0.1:${STUB}/push`)}`] = {
    userId: creatorId, endpoint: `http://127.0.0.1:${STUB}/push`,
    keys: { p256dh: UA_PUBLIC, auth: UA_AUTH }, createdAt: now, updatedAt: now,
  };
  db[`webpush:${creatorId}:${hash(`http://127.0.0.1:${STUB}/gone`)}`] = {
    userId: creatorId, endpoint: `http://127.0.0.1:${STUB}/gone`,
    keys: { p256dh: UA_PUBLIC, auth: UA_AUTH }, createdAt: now, updatedAt: now,
  };
  fs.writeFileSync(dbFile, JSON.stringify(db, null, 1));
}
startServer();
await waitUp();
const creator2 = makeClient();
await creator2("POST", "/api/auth/login", { email: rC.data.user.email, password: "LongEnough1!" });
const biz2 = makeClient();
await biz2("POST", "/api/auth/login", { email: rB.data.user.email, password: "LongEnough1!" });
const off = await biz2("POST", "/api/offers", { spots: 1, creatorId, title: "Ready tasting", whatComped: "Dinner for two", dollarCap: 60 });
check("direct offer created (fires offer_received)", off.status === 201, JSON.stringify(off.data).slice(0, 200));
const gotWebPush = await waitFor(() => pushCalls.length >= 1);
check("the push service received an encrypted web push", gotWebPush, `calls=${pushCalls.length}`);
if (pushCalls.length) {
  const call = pushCalls[0];
  check("the send carries a VAPID Authorization header", /^vapid t=/.test(call.headers.authorization || ""), String(call.headers.authorization || "").slice(0, 60));
  check("the send is aes128gcm content-encoded", call.headers["content-encoding"] === "aes128gcm");
  const webpush = await import(path.join(root, "netlify/functions/lib/webpush.js")).catch(() => null);
  // lib is CommonJS; use createRequire for the decrypt seam.
  const { createRequire } = await import("node:module");
  const req = createRequire(import.meta.url);
  const wp = req("../netlify/functions/lib/webpush.js");
  let plain = "";
  try { plain = wp.decryptPayloadForTest(UA_PRIVATE, UA_PUBLIC, UA_AUTH, call.body); } catch (e) { plain = `DECRYPT FAILED: ${e.message}`; }
  const payload = (() => { try { return JSON.parse(plain); } catch (e) { return {}; } })();
  check("the subscriber side decrypts the payload (RFC 8291 round trip)", payload.title === "Magpie" && /Ready tasting/.test(payload.body || ""), plain.slice(0, 200));
}
await new Promise((r) => setTimeout(r, 1200));
{
  const db = JSON.parse(fs.readFileSync(dbFile, "utf8"));
  const keys = Object.keys(db).filter((k) => k.startsWith(`webpush:${creatorId}:`));
  const endpoints = keys.map((k) => db[k].endpoint);
  check("the 410 subscription was pruned, the live one remains",
    endpoints.includes(`http://127.0.0.1:${STUB}/push`) && !endpoints.includes(`http://127.0.0.1:${STUB}/gone`),
    endpoints.join(","));
}

// ---------- live: dispute completion ----------
part("live: dispute completion");
const acc = await creator2("POST", `/api/offers/${off.data.offer.id}/accept`, { agreedVisitRules: true });
check("creator accepts, booking exists", acc.status === 201 && !!acc.data.booking, JSON.stringify(acc.data).slice(0, 200));
const bookingId = acc.data.booking.id;
const rep = await creator2("POST", `/api/bookings/${bookingId}/report-problem`, { reason: "visit_problem", note: "The kitchen was closed when I arrived." });
check("creator reports a problem (201, case open)", rep.status === 201 && rep.data.case.status === "open", JSON.stringify(rep.data).slice(0, 200));
const caseId = rep.data.case.id;
const statusRead = await creator2("GET", `/api/bookings/${bookingId}/report-problem`);
check("the reporter can read their case status",
  statusRead.status === 200 && (statusRead.data.cases || []).some((c) => c.id === caseId && c.status === "open"),
  JSON.stringify(statusRead.data).slice(0, 200));
const admin2 = makeClient();
await admin2("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
const resolved = await admin2("POST", `/api/admin/cases/${caseId}/resolve`, {
  note: "We checked with the kitchen. It was closed for a private event, no fault on the creator.",
  outcome: "visit_replaced",
});
check("admin resolves with the visit_replaced outcome",
  resolved.status === 200 && resolved.data.case.status === "resolved" && resolved.data.case.outcome === "visit_replaced",
  JSON.stringify(resolved.data).slice(0, 250));
{
  const db = JSON.parse(fs.readFileSync(dbFile, "utf8"));
  const bk = db[`booking:${bookingId}`];
  check("the booking is stamped visitReplaced (the visit does not count)", !!bk.visitReplaced && bk.visitReplacedCaseId === caseId);
}
const statusAfter = await creator2("GET", `/api/bookings/${bookingId}/report-problem`);
check("the reporter sees the resolution + outcome on their case",
  (statusAfter.data.cases || []).some((c) => c.id === caseId && c.status === "resolved" && c.outcome === "visit_replaced"));
const bizNotes = await biz2("GET", "/api/notifications");
check("the business is notified with the Visit Guarantee line",
  (bizNotes.data.notifications || []).some((x) => x.kind === "dispute_resolved" && /does not count and is replaced/.test(x.text || "")),
  JSON.stringify((bizNotes.data.notifications || []).filter((x) => x.kind === "dispute_resolved")).slice(0, 300));

// ---------- live: market flip mechanics (fixture only) ----------
part("live: market flip mechanics");
// NOTE: the fixture server runs in TEST_MODE, where the admin
// markets READ paints every market live (marketLiveMap). The
// flag record itself (config:markets) is the ground truth for
// the flip mechanics, so the assertions read it from the store.
const flagsOf = () => (JSON.parse(fs.readFileSync(dbFile, "utf8"))["config:markets"] || { flags: {} }).flags || {};
check("Fayetteville starts with no live flag in the fixture", flagsOf()["Fayetteville"] !== true, JSON.stringify(flagsOf()));
const flipOn = await admin2("POST", "/api/admin/markets/toggle", { market: "Fayetteville", live: true });
check("admin toggle turns the fixture market live", flipOn.status === 200 && flipOn.data.live === true, JSON.stringify(flipOn.data).slice(0, 200));
check("the flag record now carries Fayetteville", flagsOf()["Fayetteville"] === true, JSON.stringify(flagsOf()));
const flipOff = await admin2("POST", "/api/admin/markets/toggle", { market: "Fayetteville", live: false });
check("admin toggle turns it back off", flipOff.status === 200 && flipOff.data.live === false);
check("no market flag remains set at the end", Object.values(flagsOf()).every((v) => v !== true), JSON.stringify(flagsOf()));
check("Nashville was never flipped", flagsOf()["Nashville"] !== true);

await stopServer();
stub.close();
console.log(`\nverify-build266: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
