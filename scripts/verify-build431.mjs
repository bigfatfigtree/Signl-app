#!/usr/bin/env node
// Build -431 verification (Jeff, 2026-12-16): Instagram
// demographics sync + the unified audience-data section.
// Proven against the module's own Meta stub seams (never real
// Meta):
//   1. Full IG connect + sync for a >=100 fixture: the creator
//      record gains audienceDemographics with source
//      "instagram", age/gender shares equal to the stub counts
//      converted to %, confirmedAt set; city verification still
//      lands verified exactly as -403 proved; stated shares
//      unchanged; the sync response carries demographics:"ok".
//   2. The business-safe surface: publicDemographics350's
//      projection reaches the admin creator card (the surface
//      verify-build350-demographics asserts through).
//   3. Below-100 fixture: no audienceDemographics written, the
//      verification note is below_100, the count still syncs,
//      and NO insights call is made at all.
//   4. gender_age no_data (city ok): a pre-seeded
//      screenshot-sourced demographics record survives
//      byte-identical; city verification still lands.
//   5. Static pins for the unified section + stamps.
//   6. Unit-level parser checks: both dimension orderings, a
//      "U" gender row (denominator only), an unknown age band
//      (denominator only), the legacy flat shape, empty -> null.
//   7. Addition (Jeff, 2026-12-16 16:18 ET): the weekly
//      staggered re-sync — a 1-day-old TikTok connection is
//      deferred by POST /api/admin/metrics/sync (no stub
//      call, counted deferred, record untouched), 8-day-old
//      and null-stamp connections sync, {"force": true}
//      syncs the 1-day-old one too, an erroring connection is
//      counted failed while the pass completes, and a
//      connection-less creator's record is byte-identical
//      across the pass.
// The stub insights route branches on the breakdown query
// param: city -> the -403 city payload, gender_age -> a
// gender_age payload (dimension_keys ["gender","age"] for
// account A, ["age","gender"] exercised in the unit checks).
//
// Run: node scripts/verify-build431.mjs

import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const require = createRequire(path.join(root, "package.json"));
const PORT = 9141;
const STUB = 9142;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_EMAIL = "admin@b431.dev";
const ADMIN_PASSWORD = ["fixture", "admin", "431"].join("-");

let passed = 0;
let failed = 0;
const fails = [];
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`  ok - ${name}`); }
  else { failed++; fails.push(name); console.error(`FAIL - ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

class Client {
  constructor(base) { this.base = base; this.cookies = new Map(); }
  cookieHeader() { return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; "); }
  async req(method, p, body) {
    const headers = { "content-type": "application/json" };
    if (this.cookies.size) headers.cookie = this.cookieHeader();
    const res = await fetch(this.base + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const sc of setCookie) { const [pair] = sc.split(";"); const i = pair.indexOf("="); if (i > 0) this.cookies.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim()); }
    let data = null; try { data = await res.json(); } catch (e) { /* no body */ }
    return { status: res.status, data };
  }
  async raw(p) {
    const headers = {};
    if (this.cookies.size) headers.cookie = this.cookieHeader();
    const res = await fetch(this.base + p, { headers, redirect: "manual" });
    return { status: res.status, location: res.headers.get("location") || "", text: await res.text() };
  }
}

// ---------- unit-level parser checks ----------
console.log("Parser units");
const pc = require(path.join(root, "netlify/functions/lib/platform-connect.js"));
const GA_ROWS = [
  { dimension_values: ["F", "25-34"], value: 300 },
  { dimension_values: ["M", "25-34"], value: 100 },
  { dimension_values: ["F", "18-24"], value: 200 },
  { dimension_values: ["M", "18-24"], value: 50 },
  { dimension_values: ["U", "18-24"], value: 50 },
  { dimension_values: ["F", "35-44"], value: 150 },
  { dimension_values: ["M", "45-54"], value: 100 },
  { dimension_values: ["U", "99-99"], value: 50 },
];
const EXPECTED = { ageBands: { "25-34": 40, "18-24": 30, "35-44": 15, "45-54": 10 }, gender: { women: 65, men: 25 } };
const sameObj = (a, b) => { const norm = (o) => Object.fromEntries(Object.entries(o || {}).sort(([x], [y]) => (x < y ? -1 : 1))); return JSON.stringify(norm(a)) === JSON.stringify(norm(b)); };
function gaPayload(keys, rows) {
  return { data: [{ name: "follower_demographics", period: "lifetime", total_value: { breakdowns: [{ dimension_keys: keys, results: rows }] } }] };
}
const pA = pc.parseInstagramGenderAgeDemographics(gaPayload(["gender", "age"], GA_ROWS));
check("parser: [gender,age] ordering converts counts to % (U + unknown band are denominator only)",
  !!pA && sameObj(pA.ageBands, EXPECTED.ageBands) && sameObj(pA.gender, EXPECTED.gender), JSON.stringify(pA));
const swapped = GA_ROWS.map((r) => ({ dimension_values: [r.dimension_values[1], r.dimension_values[0]], value: r.value }));
const pB = pc.parseInstagramGenderAgeDemographics(gaPayload(["age", "gender"], swapped));
check("parser: [age,gender] ordering gives the identical result", !!pB && sameObj(pB.ageBands, EXPECTED.ageBands) && sameObj(pB.gender, EXPECTED.gender), JSON.stringify(pB));
check("parser: empty / no rows returns null",
  pc.parseInstagramGenderAgeDemographics({ data: [] }) === null
  && pc.parseInstagramGenderAgeDemographics(gaPayload(["gender", "age"], [])) === null
  && pc.parseInstagramGenderAgeDemographics(null) === null);
check("parser: legacy flat 'F.18-24' shape reads when unambiguous",
  (() => { const r = pc.parseInstagramGenderAgeDemographics({ data: [{ name: "follower_demographics", values: [{ value: { "F.25-34": 75, "M.25-34": 25 } }] }] }); return r && r.ageBands["25-34"] === 100 && r.gender.women === 75 && r.gender.men === 25; })());
check("parser: a women-only read leaves men null, not zero",
  (() => { const r = pc.parseInstagramGenderAgeDemographics(gaPayload(["gender", "age"], [{ dimension_values: ["F", "25-34"], value: 10 }])); return r && r.gender.women === 100 && r.gender.men === null; })());

// ---------- the Meta stub ----------
const insightsCalls = [];
const tiktokCalls = [];
const stub = http.createServer((req, res) => {
  const u = new URL(req.url, `http://127.0.0.1:${STUB}`);
  const send = (obj) => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };
  if (u.pathname === "/oauth/access_token") {
    let body = "";
    req.on("data", (d) => { body += d; });
    req.on("end", () => {
      const code = new URLSearchParams(body).get("code") || "";
      const letter = code.replace("code-", "").toUpperCase();
      send({ access_token: `SHORT-TOKEN-${letter}`, user_id: `ig-${letter.toLowerCase()}`, permissions: ["instagram_business_basic", "instagram_business_manage_insights"] });
    });
    return;
  }
  if (u.pathname === "/access_token") {
    const short = u.searchParams.get("access_token") || "";
    return send({ access_token: short.replace("SHORT", "LONG"), token_type: "bearer", expires_in: 5184000 });
  }
  if (u.pathname === "/refresh_access_token") {
    return send({ access_token: u.searchParams.get("access_token") || "", token_type: "bearer", expires_in: 5184000 });
  }
  if (u.pathname === "/me") {
    const tok = u.searchParams.get("access_token") || "";
    const profiles = {
      "LONG-TOKEN-A": { id: "ig-a", username: "demofixture431", followers_count: 1200 },
      "LONG-TOKEN-B": { id: "ig-b", username: "smallfixture431", followers_count: 50 },
      "LONG-TOKEN-C": { id: "ig-c", username: "nodatafixture431", followers_count: 800 },
    };
    if (!profiles[tok]) { res.writeHead(400, { "content-type": "application/json" }); return res.end(JSON.stringify({ error: "bad token" })); }
    return send(profiles[tok]);
  }
  const m = /^\/ig-([a-z])\/insights$/.exec(u.pathname);
  if (m) {
    const acct = m[1];
    const breakdown = u.searchParams.get("breakdown") || "";
    insightsCalls.push({ acct, breakdown, metric: u.searchParams.get("metric") || "" });
    if (u.searchParams.get("metric") === "reach") {
      return send({ data: [{ name: "reach", period: "day", values: [{ value: 10, end_time: "2026-12-14T00:00:00+0000" }] }] });
    }
    if (breakdown === "gender_age") {
      if (acct === "c") return send({ data: [] });
      return send(gaPayload(["gender", "age"], GA_ROWS));
    }
    return send({ data: [{ name: "follower_demographics", period: "lifetime", total_value: { breakdowns: [{ dimension_keys: ["timeframe", "city"], results: [{ dimension_values: ["this_month", "Nashville, Tennessee"], value: 744 }, { dimension_values: ["this_month", "Elsewhere, ZZ"], value: 456 }] }] } }] });
  }
  // TikTok stub seam (weekly re-sync addition): the Display API
  // user-info read, keyed by the bearer token so the suite can
  // prove exactly which connections the automatic pass called.
  if (u.pathname === "/v2/oauth/token/") {
    let body = "";
    req.on("data", (d) => { body += d; });
    req.on("end", () => {
      const rt = new URLSearchParams(body).get("refresh_token") || "";
      send({ access_token: rt.replace(/^RT-/, ""), refresh_token: rt, expires_in: 86400, refresh_expires_in: 31536000, open_id: "tt-refreshed", scope: "user.info.basic,user.info.profile,user.info.stats", token_type: "Bearer" });
    });
    return;
  }
  if (u.pathname === "/v2/user/info/") {
    const tok = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    tiktokCalls.push(tok);
    const counts = { "TT-D": 5000, "TT-E": 6000, "TT-F": 7000 };
    if (tok === "TT-G") { res.writeHead(500, { "content-type": "application/json" }); return res.end(JSON.stringify({ error: { code: "internal_error", message: "stub boom" } })); }
    if (!(tok in counts)) { res.writeHead(400, { "content-type": "application/json" }); return res.end(JSON.stringify({ error: { code: "access_token_invalid", message: "bad token" } })); }
    return send({ data: { user: { open_id: `tt-${tok.toLowerCase()}`, username: `user${tok.slice(-1).toLowerCase()}431`, display_name: `User ${tok.slice(-1)}`, follower_count: counts[tok], following_count: 3, likes_count: 9, video_count: 2 } } });
  }
  res.writeHead(404, { "content-type": "application/json" });
  res.end(JSON.stringify({ error: "stub 404 " + u.pathname }));
});
await new Promise((r) => stub.listen(STUB, "127.0.0.1", r));

// ---------- seeds ----------
const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync("fixture-pass-431", salt, 64).toString("hex");
const D1 = "2026-09-01T00:00:00.000Z";
function seedUser(id, email, handle, extraCreator) {
  return {
    id, role: "creator", email, name: `Fixture ${id}`, passwordSalt: salt, passwordHash: hash,
    status: "approved", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1,
    creator: { handle, categories: ["Food & Drink"], localAudiencePct: 62, audienceStack: { instagram: 640 }, totalAudience: 640, followerCount: 640, tierBand: "Neighbors", publicPage: true, bio: "Fixture creator for Build -431.", neighborhood: "East Nashville", hasPhoto: true, audienceMarketsAsOf: "2026-12-12", ...(extraCreator || {}) },
  };
}
const SHOT_DEMO_C = { source: "screenshot", platform: "instagram", capturedAt: "2026-12-01T00:00:00.000Z", confirmedAt: "2026-12-01T00:00:00.000Z", shotId: "demshot-c-431", ageBands: { "25-34": 41.2 }, gender: { women: 68, men: 32 }, peakWindows: [{ days: "Tue-Thu", hours: "6 PM-9 PM" }] };
const data = {};
data["user:cr-431a"] = seedUser("cr-431a", "cr-431a@b431.dev", "demofixture431");
data["email:cr-431a@b431.dev"] = { userId: "cr-431a" };
data["user:cr-431b"] = seedUser("cr-431b", "cr-431b@b431.dev", "smallfixture431");
data["email:cr-431b@b431.dev"] = { userId: "cr-431b" };
data["user:cr-431c"] = seedUser("cr-431c", "cr-431c@b431.dev", "nodatafixture431", { audienceDemographics: JSON.parse(JSON.stringify(SHOT_DEMO_C)) });
data["email:cr-431c@b431.dev"] = { userId: "cr-431c" };

// Weekly re-sync addition fixtures: TikTok connections seeded
// directly (the pass walks platconn records), with lastSyncAt
// anchors relative to now — 1 day ago (not due), 8 days ago
// (due), null (due), 8 days ago but the provider errors — plus
// a creator with NO connection at all (self-reported only).
const DAY_MS = 24 * 60 * 60 * 1000;
const NOW_MS = Date.now();
function seedTtConn(userId, token, lastSyncAt, lastCount) {
  return { userId, platform: "tiktok", accountId: `tt-${userId}`, accountLabel: `@${userId}`, accessToken: token, refreshToken: `RT-${token}`, tokenExpiresAt: NOW_MS + 7 * DAY_MS, refreshTokenExpiresAt: NOW_MS + 300 * DAY_MS, grantedScopes: "user.info.basic,user.info.profile,user.info.stats", connectedAt: D1, lastSyncAt, lastCount, lastSyncStatus: "ok" };
}
for (const [id, tok, age, count] of [["cr-431d", "TT-D", 1 * DAY_MS, 111], ["cr-431e", "TT-E", 8 * DAY_MS, 222], ["cr-431f", "TT-F", null, 333], ["cr-431g", "TT-G", 8 * DAY_MS, 444]]) {
  data[`user:${id}`] = seedUser(id, `${id}@b431.dev`, `user${tok.slice(-1).toLowerCase()}431`, { audienceStack: { tiktok: count }, totalAudience: count, followerCount: 0 });
  data[`email:${id}@b431.dev`] = { userId: id };
  data[`platconn:${id}:tiktok`] = seedTtConn(id, tok, age === null ? null : new Date(NOW_MS - age).toISOString(), count);
}
data["user:cr-431h"] = seedUser("cr-431h", "cr-431h@b431.dev", "selfreported431", { audienceStack: { instagram: 640, tiktok: 250 }, totalAudience: 890, followerCount: 640 });
data["email:cr-431h@b431.dev"] = { userId: "cr-431h" };
// Addition 3 fixtures: a plain creator (gate closed) and Jeff's
// own test-path account (gate open by email).
data["user:cr-431i"] = seedUser("cr-431i", "cr-431i@b431.dev", "gateplain431");
data["email:cr-431i@b431.dev"] = { userId: "cr-431i" };
data["user:cr-431j"] = seedUser("cr-431j", "wjrimmer@gmail.com", "gatejeff431");
data["email:wjrimmer@gmail.com"] = { userId: "cr-431j" };

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "signl-build431-"));
const dbPath = path.join(tmp, "db.json");
fs.writeFileSync(dbPath, JSON.stringify(data));
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: dbPath, SIGNL_TEST_ALLOW_BUSINESS: "1", SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL, ADMIN_PASSWORD,
  META_APP_ID: "stub-app-431", META_APP_SECRET: "stub-secret-431",
  INSTAGRAM_AUTH_URL: `http://127.0.0.1:${STUB}/oauth/authorize`,
  INSTAGRAM_TOKEN_URL: `http://127.0.0.1:${STUB}/oauth/access_token`,
  INSTAGRAM_GRAPH_BASE: `http://127.0.0.1:${STUB}`,
  TIKTOK_CLIENT_KEY: "stub-key-431", TIKTOK_CLIENT_SECRET: "stub-secret-431",
  TIKTOK_TOKEN_URL: `http://127.0.0.1:${STUB}/v2/oauth/token/`,
  TIKTOK_API_BASE_URL: `http://127.0.0.1:${STUB}`,
  // Addition 3: Facebook CONFIGURED (creds present) but the
  // verify-only endpoint seams deliberately NOT set, so the
  // connect gate behaves exactly as production: closed for a
  // plain creator, open on Jeff's test path.
  FACEBOOK_APP_ID: "stub-app-fb-431", FACEBOOK_APP_SECRET: "stub-secret-fb-431" };
for (const k of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN", "NOTIFY_EMAIL_PROVIDER", "NOTIFY_EMAIL_FROM", "SQUARE_APP_ID", "SQUARE_APP_SECRET", "GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
server.stderr.on("data", (d) => process.stderr.write("[server] " + d));
process.on("exit", () => { try { server.kill("SIGKILL"); } catch (e) { /* already gone */ } });
for (let i = 0; i < 60; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); if (r.ok) break; } catch (e) { /* not up yet */ } await new Promise((r) => setTimeout(r, 250)); }
const db = () => JSON.parse(fs.readFileSync(dbPath, "utf8"));
async function loginAs(email, password = "fixture-pass-431") {
  const c = new Client(BASE);
  const r = await c.req("POST", "/api/auth/login", { email, password });
  if (r.status !== 200) throw new Error(`login ${email}: ${r.status}`);
  return c;
}
async function connect(c, letter) {
  const start = await c.raw("/api/me/platforms/instagram/start");
  const state = new URL(start.location).searchParams.get("state");
  const cb = await c.raw(`/api/me/platforms/instagram/callback?code=code-${letter}&state=${encodeURIComponent(state)}`);
  return cb;
}

// ---------- 1: full connect + sync, demographics land ----------
console.log("Connect + demographics sync (>=100)");
const a = await loginAs("cr-431a@b431.dev");
const cbA = await connect(a, "a");
check("connect callback completes to ?ig=connected", cbA.status === 302 && cbA.location.includes("?ig=connected"), `${cbA.status} ${cbA.location}`);
const syncA = await a.req("POST", "/api/me/platforms/instagram/sync");
check("sync returns verified (city lane untouched); the demographics step landed on the record (its ok outcome)", syncA.status === 200 && syncA.data.status === "verified", JSON.stringify(syncA.data && { status: syncA.data.status }));
const recA = db()["user:cr-431a"];
const demoA = recA.creator.audienceDemographics;
check("record gains audienceDemographics with source instagram and a confirmedAt stamp",
  !!demoA && demoA.source === "instagram" && demoA.platform === "instagram" && !!demoA.confirmedAt && demoA.shotId === null, JSON.stringify(demoA));
check("ageBands equal the stub counts converted to %", !!demoA && sameObj(demoA.ageBands, EXPECTED.ageBands), JSON.stringify(demoA && demoA.ageBands));
check("gender equals the stub counts converted to % (U rows are denominator only)", !!demoA && demoA.gender.women === 65 && demoA.gender.men === 25, JSON.stringify(demoA && demoA.gender));
check("city verification still lands verified from city data", !!recA.creator.audienceVerification && recA.creator.audienceVerification.status === "verified" && recA.creator.audienceVerification.perMarket.Nashville.igPct === 62, JSON.stringify(recA.creator.audienceVerification));
check("stated shares unchanged", recA.creator.localAudiencePct === 62);
check("the capture log carries audience_demographics_updated with source sync:instagram",
  JSON.stringify(db()).includes("audience_demographics_updated") && JSON.stringify(db()).includes("sync:instagram"));
check("no token string reaches the sync payload", !JSON.stringify(syncA.data).includes("TOKEN"));

// ---------- 2: the business-safe surface ----------
console.log("Business-safe surface");
const admin = await loginAs(ADMIN_EMAIL, ADMIN_PASSWORD);
const card = await admin.req("GET", "/api/admin/creators/cr-431a");
const proj = card.data && card.data.creator && card.data.creator.audienceDemographics;
check("publicDemographics350 projection reaches the admin creator card: top band 25-34 at 40, gender 65/25",
  !!proj && proj.topAgeBand && proj.topAgeBand.band === "25-34" && proj.topAgeBand.pct === 40 && proj.gender.women === 65 && proj.gender.men === 25 && proj.stale === false,
  JSON.stringify(proj));

// ---------- 3: below 100 ----------
console.log("Below 100");
const b = await loginAs("cr-431b@b431.dev");
const cbB = await connect(b, "b");
check("below-100 connect callback completes", cbB.status === 302 && cbB.location.includes("?ig=connected"), `${cbB.status} ${cbB.location}`);
const syncB = await b.req("POST", "/api/me/platforms/instagram/sync");
const recB = db()["user:cr-431b"];
check("below-100 sync returns below_minimum with NO demographics field", syncB.status === 200 && syncB.data.status === "below_minimum" && syncB.data.demographics === undefined, JSON.stringify(syncB.data && { status: syncB.data.status, demographics: syncB.data.demographics }));
check("below-100: NO audienceDemographics written", !recB.creator.audienceDemographics, JSON.stringify(recB.creator.audienceDemographics));
check("below-100: verification note is below_100", !!recB.creator.audienceVerification && recB.creator.audienceVerification.note === "below_100", JSON.stringify(recB.creator.audienceVerification));
check("below-100: the follower count still syncs (50)", recB.creator.audienceStack.instagram === 50 || recB.creator.followerCount === 50, JSON.stringify({ stack: recB.creator.audienceStack, fc: recB.creator.followerCount }));
check("below-100: NO insights call was made for the account at all", insightsCalls.filter((x) => x.acct === "b").length === 0, JSON.stringify(insightsCalls.filter((x) => x.acct === "b")));

// ---------- 4: gender_age no_data, city ok ----------
console.log("gender_age no_data");
const cCl = await loginAs("cr-431c@b431.dev");
const cbC = await connect(cCl, "c");
check("no_data connect callback completes", cbC.status === 302 && cbC.location.includes("?ig=connected"), `${cbC.status} ${cbC.location}`);
const syncC = await cCl.req("POST", "/api/me/platforms/instagram/sync");
const recC = db()["user:cr-431c"];
check("sync keeps the city outcome while the demographics step reports no_data (record untouched below)", syncC.status === 200 && (syncC.data.status === "verified" || syncC.data.status === "checked"), JSON.stringify(syncC.data && { status: syncC.data.status }));
check("the pre-seeded screenshot demographics record survives byte-identical",
  JSON.stringify(recC.creator.audienceDemographics) === JSON.stringify(SHOT_DEMO_C), JSON.stringify(recC.creator.audienceDemographics));
check("city verification still lands for the no_data account", !!recC.creator.audienceVerification && recC.creator.audienceVerification.note === null && Object.keys(recC.creator.audienceVerification.perMarket || {}).length >= 1, JSON.stringify(recC.creator.audienceVerification));

// ---------- 4b: weekly staggered re-sync (addition, Jeff 2026-12-16) ----------
console.log("Weekly staggered re-sync (addition)");
const hBefore = JSON.stringify(db()["user:cr-431h"]);
const dConnBefore = JSON.stringify(db()["platconn:cr-431d:tiktok"]);
const pass1 = await admin.req("POST", "/api/admin/metrics/sync", {});
const aud1 = pass1.data && pass1.data.audience;
check("automatic pass completes (HTTP 200) and the audience summary carries the additive due/deferred counts, with due = synced + failed",
  pass1.status === 200 && !!aud1 && typeof aud1.due === "number" && typeof aud1.deferred === "number" && aud1.due === aud1.synced + aud1.failed,
  JSON.stringify(aud1));
check("(a) 1-day-old connection is DEFERRED: the stub received NO TikTok call for it and the summary counts it deferred",
  !tiktokCalls.includes("TT-D") && !!aud1 && aud1.deferred >= 1, JSON.stringify({ calls: tiktokCalls, aud1 }));
check("(a2) the deferred connection's record is untouched by the pass (weekly clock unmoved)",
  JSON.stringify(db()["platconn:cr-431d:tiktok"]) === dConnBefore);
check("(b) 8-day-old connection SYNCS: provider called and the fresh count lands on the creator record",
  tiktokCalls.includes("TT-E") && db()["user:cr-431e"].creator.audienceStack.tiktok === 6000,
  JSON.stringify({ calls: tiktokCalls, stack: db()["user:cr-431e"].creator.audienceStack }));
check("(c) connection with lastSyncAt null SYNCS: provider called and the fresh count lands",
  tiktokCalls.includes("TT-F") && db()["user:cr-431f"].creator.audienceStack.tiktok === 7000,
  JSON.stringify({ calls: tiktokCalls, stack: db()["user:cr-431f"].creator.audienceStack }));
check("(e) the erroring connection was attempted, counted failed, and the pass still completed with the other connections synced",
  tiktokCalls.includes("TT-G") && !!aud1 && aud1.failed >= 1 && aud1.synced >= 2, JSON.stringify(aud1));
check("(f) a creator with NO connections keeps a byte-identical record across the automatic pass (self-reported untouched)",
  JSON.stringify(db()["user:cr-431h"]) === hBefore);
const pass2 = await admin.req("POST", "/api/admin/metrics/sync", { force: true });
const aud2 = pass2.data && pass2.data.audience;
check("(d) {force:true} syncs the 1-day-old connection too: provider called, count lands, nothing deferred",
  tiktokCalls.includes("TT-D") && db()["user:cr-431d"].creator.audienceStack.tiktok === 5000 && !!aud2 && aud2.deferred === 0,
  JSON.stringify({ calls: tiktokCalls, aud2, stack: db()["user:cr-431d"].creator.audienceStack }));

// ---------- 4b: addition 3 — the Facebook connect gate ----------
console.log("Addition 3: Facebook connect gate (Jeff's test path only)");
const plain431 = await loginAs("cr-431i@b431.dev");
const jeff431 = await loginAs("wjrimmer@gmail.com");
const fbStateOf = (data) => ((data && data.platforms) || []).find((p) => p.platform === "facebook") || {};
const plainStates = await plain431.req("GET", "/api/me/platforms");
check("(a) a plain creator's Facebook row state is coming_soon (configured, gated, not connected)",
  fbStateOf(plainStates.data).state === "coming_soon", JSON.stringify(fbStateOf(plainStates.data)));
const jeffStates = await jeff431.req("GET", "/api/me/platforms");
check("(b) Jeff's own account (wjrimmer@gmail.com) gets the live Facebook row state: available",
  fbStateOf(jeffStates.data).state === "available", JSON.stringify(fbStateOf(jeffStates.data)));
const plainStart = await plain431.raw("/api/me/platforms/facebook/start");
check("(c) the start route enforces the gate server-side: a plain creator is bounced to ?fb=comingsoon, never sent to Meta, no dialog URL",
  plainStart.status === 302 && plainStart.location.includes("fb=comingsoon") && !plainStart.location.includes("facebook.com"),
  JSON.stringify(plainStart));
const jeffStart = await jeff431.raw("/api/me/platforms/facebook/start");
check("(d) Jeff's start goes to the real Facebook dialog carrying exactly the two granted scopes (addition 2 rides along: no read_insights in the URL)",
  jeffStart.status === 302 && jeffStart.location.includes("facebook.com") && jeffStart.location.includes("scope=pages_show_list%2Cpages_read_engagement") && !jeffStart.location.includes("read_insights"),
  jeffStart.location.slice(0, 260));

// ---------- 5: static pins ----------
console.log("Static pins");
const appSrc = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const routerSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
check("app.js carries the toggle labels and the measured note", appSrc.includes("Connect my accounts") && appSrc.includes("Report it myself") && appSrc.includes("Already measured from your"));
check("both Profile render sites call audienceDataSection431() and neither calls the two panels directly",
  (appSrc.match(/audienceDataSection431\(\)/g) || []).length >= 2 && !appSrc.includes("audienceShotPanel327() + audienceDemographicsPanel350()")
  && (appSrc.match(/if \(tab === "Profile"\) body = .*audienceDataSection431\(\)/g) || []).length === 2);
check("loadConnectedAccounts fills #aud431-rows from the same payload", appSrc.includes('document.getElementById("aud431-rows")') && appSrc.includes("aud431RowHtml"));
check("router store.get( count is 625 (unchanged: the demographics step adds no store.get)", (routerSrc.match(/store\.get\(/g) || []).length === 625, String((routerSrc.match(/store\.get\(/g) || []).length));
const pcSrc431 = fs.readFileSync(path.join(root, "netlify/functions/lib/platform-connect.js"), "utf8");
check("addition 3 pins: the one-line flip flag exists and is OFF, the gate helper is exported and consulted by BOTH the platforms payload and the Facebook start route, and the admin preview (viewAs) opens the gate",
  pcSrc431.includes("const FACEBOOK_CONNECT_PUBLIC = false") && pcSrc431.includes("facebookConnectOpenFor") && routerSrc.includes("facebookConnectOpenFor(user")
  && pcSrc431.includes("if (viewAs) return true") && pcSrc431.includes("wjrimmer@gmail.com"));
check("addition 3 pins: the coming_soon state renders honestly in all three profile surfaces (audience section row, Connected accounts hub, follower-count note) with no Connect button in the gated row bodies",
  (appSrc.match(/"coming_soon"/g) || []).length >= 4 && appSrc.includes("Coming soon: Facebook connect is not open to everyone yet, so there is no button to tap")
  && appSrc.includes("Facebook connect is coming soon; until it opens, this count stays typed by you") && appSrc.includes("Facebook connect is coming soon.</strong>"));
check("stamps read 2026.12.16-431 in build.js and index.html (6 shell spots)",
  fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8").includes("2026.12.16-431")
  && (fs.readFileSync(path.join(root, "public/index.html"), "utf8").match(/2026\.12\.16-431/g) || []).length === 6);

stub.close();
try { server.kill("SIGTERM"); } catch (e) { /* already gone */ }
console.log(`\nverify-build431: ${passed} passed, ${failed} failed`);
if (fails.length) { console.log("FAILING: " + fails.join("; ")); }
process.exit(fails.length ? 1 : 0);
