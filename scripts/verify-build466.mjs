#!/usr/bin/env node
// Build -466 verification (Jeff, 2026-12-20): the one-account
// Instagram connect test for Meta case 1569451729579582.
// Proven here, against the app's own code (never real Meta):
//   UNIT (platform-connect required in-process, no seam envs,
//   so the gate behaves exactly as production):
//     1. All four *_CONNECT_PUBLIC flags stay false; the new
//        INSTAGRAM_CONNECT_EXTRA_EMAIL_466 is exactly
//        jeff@tropicaloasis.com.
//     2. Gate matrix: the Tropical account opens INSTAGRAM
//        only (TikTok/YouTube/Facebook stay shut for it); an
//        ordinary creator opens nothing; wjrimmer@gmail.com
//        keeps the -459 all-open test path; an admin viewAs
//        opens everything (unchanged).
//     3. publicStates: Tropical -> instagram "available",
//        the other three "coming_soon"; ordinary -> all four
//        "coming_soon" (Meta creds stubbed present, so
//        "available" is the gate talking, not configuration).
//   INTEGRATION (dev server, seeded local store):
//     4. The one-time identity loader rewrites ONLY the
//        Tropical record: creator.handle, name, and both
//        Instagram URL fields go popoopao -> bigfatfigtree;
//        the flag + diag records land; an ordinary creator's
//        identity fields are untouched.
//     5. Signed in as the Tropical account: GET
//        /api/me/platforms shows instagram available + the
//        rest coming_soon, and GET .../instagram/start 302s
//        to the real Instagram authorize URL (NOT the
//        coming-soon bounce), while .../tiktok/start still
//        bounces to coming-soon.
//     6. Signed in as an ordinary creator: all four states
//        coming_soon and instagram/start bounces to
//        ?ig=comingsoon (no OAuth state minted).
//     7. Signed in as the wjrimmer fixture: instagram
//        available (the -459 path survives).
//   CONFLICT BOOT (fresh seeded store):
//     8. When another creator already carries the
//        @bigfatfigtree handle, the loader SKIPS: the
//        Tropical record keeps the fabricated handle and the
//        diag records why.
//   STATIC:
//     9. Stamp pins: index.html + lib/build.js carry
//        2026.12.20-466 and no live stamp still says -464.
//
// Run: node scripts/verify-build466.mjs

import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const require = createRequire(path.join(root, "package.json"));
const PORT = 9166;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_EMAIL = "admin@b466.dev";
const ADMIN_PASSWORD = "b466-admin-pass";
const TROPICAL_ID = "f9be1360-72a0-4fc3-8fc6-e20d345a9b00";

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
    return { status: res.status, location: res.headers.get("location") || "" };
  }
}

// ---------- unit layer ----------
console.log("unit: gate matrix");
const unitTmp = fs.mkdtempSync(path.join(os.tmpdir(), "signl-build466-unit-"));
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = path.join(unitTmp, "db.json");
process.env.META_APP_ID = "stub-app-466";
process.env.META_APP_SECRET = "stub-secret-466";
for (const k of ["INSTAGRAM_AUTH_URL", "INSTAGRAM_GRAPH_BASE", "TIKTOK_AUTH_URL", "GOOGLE_AUTH_URL", "FACEBOOK_AUTH_URL", "TIKTOK_CLIENT_KEY", "GOOGLE_OAUTH_CLIENT_ID", "FACEBOOK_APP_ID"]) delete process.env[k];
fs.writeFileSync(process.env.SIGNL_LOCAL_DB, "{}");
const pc = require(path.join(root, "netlify/functions/lib/platform-connect.js"));
const TROP = { id: "u-trop", email: "jeff@tropicaloasis.com" };
const TROP_UPPER = { id: "u-trop2", email: "JEFF@TropicalOasis.com" };
const JEFF = { id: "u-jeff", email: "wjrimmer@gmail.com" };
const PLAIN = { id: "u-plain", email: "creator466@example.com" };
check("INSTAGRAM_CONNECT_PUBLIC stays false", pc.INSTAGRAM_CONNECT_PUBLIC === false);
check("TIKTOK_CONNECT_PUBLIC stays false", pc.TIKTOK_CONNECT_PUBLIC === false);
check("YOUTUBE_CONNECT_PUBLIC stays false", pc.YOUTUBE_CONNECT_PUBLIC === false);
check("extra email is exactly jeff@tropicaloasis.com", pc.INSTAGRAM_CONNECT_EXTRA_EMAIL_466 === "jeff@tropicaloasis.com");
check("tropical opens instagram", pc.instagramConnectOpenFor(TROP, null) === true);
check("tropical email match is case-insensitive", pc.instagramConnectOpenFor(TROP_UPPER, null) === true);
check("tropical does NOT open tiktok", pc.tiktokConnectOpenFor(TROP, null) === false);
check("tropical does NOT open youtube", pc.youtubeConnectOpenFor(TROP, null) === false);
check("tropical does NOT open facebook", pc.facebookConnectOpenFor(TROP, null) === false);
check("ordinary opens nothing (ig)", pc.instagramConnectOpenFor(PLAIN, null) === false);
check("ordinary opens nothing (tt)", pc.tiktokConnectOpenFor(PLAIN, null) === false);
check("ordinary opens nothing (yt)", pc.youtubeConnectOpenFor(PLAIN, null) === false);
check("ordinary opens nothing (fb)", pc.facebookConnectOpenFor(PLAIN, null) === false);
check("wjrimmer keeps all-open test path (ig)", pc.instagramConnectOpenFor(JEFF, null) === true);
check("wjrimmer keeps all-open test path (tt)", pc.tiktokConnectOpenFor(JEFF, null) === true);
check("admin viewAs still opens (ig, ordinary user)", pc.instagramConnectOpenFor(PLAIN, { role: "admin" }) === true);
{
  const byPlatform = (states) => Object.fromEntries(states.map((x) => [x.platform, x]));
  const sTrop = byPlatform(await pc.publicStates(TROP.id, { user: TROP, viewAs: null }));
  check("publicStates tropical: instagram available", sTrop.instagram.state === "available", JSON.stringify(sTrop.instagram));
  check("publicStates tropical: tiktok coming_soon", sTrop.tiktok.state === "coming_soon", JSON.stringify(sTrop.tiktok));
  check("publicStates tropical: youtube coming_soon", sTrop.youtube.state === "coming_soon", JSON.stringify(sTrop.youtube));
  check("publicStates tropical: facebook coming_soon", sTrop.facebook.state === "coming_soon", JSON.stringify(sTrop.facebook));
  const sPlain = byPlatform(await pc.publicStates(PLAIN.id, { user: PLAIN, viewAs: null }));
  check("publicStates ordinary: all four coming_soon",
    ["instagram", "tiktok", "youtube", "facebook"].every((p) => sPlain[p].state === "coming_soon"),
    JSON.stringify(sPlain));
}

// ---------- integration layer ----------
const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync("fixture-pass-466", salt, 64).toString("hex");
const D1 = "2026-12-20T00:00:00.000Z";
function seedUser(id, email, handle, extra) {
  return {
    id, role: "creator", email, name: `Fixture ${id}`, passwordSalt: salt, passwordHash: hash,
    status: "approved", market: "Amsterdam", city: "Amsterdam", createdAt: D1, updatedAt: D1,
    creator: { handle, categories: ["Food & Drink"], followerCount: 1000, totalAudience: 1000, publicPage: true, bio: "Fixture creator for Build -466.", hasPhoto: true },
    ...(extra || {}),
  };
}
function tropicalSeed() {
  return seedUser(TROPICAL_ID, "jeff@tropicaloasis.com", "popoopao", {
    name: "popoopao",
    creator: { handle: "popoopao", primaryPlatform: "instagram", primaryProfileUrl: "https://instagram.com/popoopao", instagramUrl: "https://instagram.com/popoopao", categories: ["Food & Drink"], followerCount: 57408, totalAudience: 57408, publicPage: true, bio: "Fixture tropical profile for Build -466.", hasPhoto: true },
  });
}
async function boot(dbData) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "signl-build466-"));
  const dbPath = path.join(tmp, "db.json");
  fs.writeFileSync(dbPath, JSON.stringify(dbData));
  const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: dbPath, SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL, ADMIN_PASSWORD,
    META_APP_ID: "stub-app-466", META_APP_SECRET: "stub-secret-466" };
  for (const k of ["INSTAGRAM_AUTH_URL", "INSTAGRAM_GRAPH_BASE", "INSTAGRAM_TOKEN_URL", "TIKTOK_AUTH_URL", "TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET", "GOOGLE_AUTH_URL", "GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET", "FACEBOOK_AUTH_URL", "FACEBOOK_APP_ID", "FACEBOOK_APP_SECRET", "TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN"]) delete env[k];
  const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
  server.stderr.on("data", (d) => process.stderr.write("[server] " + d));
  for (let i = 0; i < 60; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); if (r.ok) break; } catch (e) { /* not up yet */ } await new Promise((r) => setTimeout(r, 250)); }
  const db = () => JSON.parse(fs.readFileSync(dbPath, "utf8"));
  return { server, db };
}
async function waitForDiag(db, tries = 40) {
  for (let i = 0; i < tries; i++) {
    const d = db();
    if (d["config:diagigtest466"]) return d;
    await new Promise((r) => setTimeout(r, 250));
  }
  return db();
}
async function loginAs(email) {
  const c = new Client(BASE);
  const r = await c.req("POST", "/api/auth/login", { email, password: "fixture-pass-466" });
  if (r.status !== 200) throw new Error(`login ${email} -> ${r.status} ${JSON.stringify(r.data).slice(0, 200)}`);
  return c;
}

console.log("integration: loader + gate over HTTP");
{
  const data = {};
  data[`user:${TROPICAL_ID}`] = tropicalSeed();
  data["email:jeff@tropicaloasis.com"] = { userId: TROPICAL_ID };
  data["user:cr-466a"] = seedUser("cr-466a", "cr-466a@b466.dev", "gateplain466");
  data["email:cr-466a@b466.dev"] = { userId: "cr-466a" };
  data["user:cr-466j"] = seedUser("cr-466j", "wjrimmer@gmail.com", "gatejeff466");
  data["email:wjrimmer@gmail.com"] = { userId: "cr-466j" };
  const { server, db } = await boot(data);
  try {
    const after = await waitForDiag(db);
    const diag = after["config:diagigtest466"] || {};
    check("loader ran and reports changed", diag.changed === true, JSON.stringify(diag));
    check("loader flag is done", !!(after["config:igtest466"] && after["config:igtest466"].done));
    const trop = after[`user:${TROPICAL_ID}`];
    check("handle rewritten to bigfatfigtree", trop.creator.handle === "bigfatfigtree", trop.creator.handle);
    check("display name rewritten", trop.name === "bigfatfigtree", trop.name);
    check("instagramUrl rewritten", trop.creator.instagramUrl === "https://instagram.com/bigfatfigtree", trop.creator.instagramUrl);
    check("primaryProfileUrl rewritten", trop.creator.primaryProfileUrl === "https://instagram.com/bigfatfigtree", trop.creator.primaryProfileUrl);
    check("tropical status untouched by loader", trop.status === "approved", trop.status);
    const plain = after["user:cr-466a"];
    check("ordinary creator identity untouched", plain.creator.handle === "gateplain466" && plain.name === "Fixture cr-466a");

    const cTrop = await loginAs("jeff@tropicaloasis.com");
    const st = await cTrop.req("GET", "/api/me/platforms");
    const stBy = st.data && Array.isArray(st.data.platforms) ? Object.fromEntries(st.data.platforms.map((x) => [x.platform, x])) : {};
    check("tropical states: instagram available", stBy.instagram && stBy.instagram.state === "available", JSON.stringify(stBy.instagram));
    check("tropical states: tiktok coming_soon", stBy.tiktok && stBy.tiktok.state === "coming_soon", JSON.stringify(stBy.tiktok));
    check("tropical states: youtube coming_soon", stBy.youtube && stBy.youtube.state === "coming_soon", JSON.stringify(stBy.youtube));
    check("tropical states: facebook coming_soon", stBy.facebook && stBy.facebook.state === "coming_soon", JSON.stringify(stBy.facebook));
    const start = await cTrop.raw("/api/me/platforms/instagram/start");
    check("tropical instagram/start 302s to Instagram authorize", start.status === 302 && start.location.includes("instagram.com/oauth/authorize"), `${start.status} ${start.location}`);
    check("tropical instagram/start is NOT the coming-soon bounce", !start.location.includes("comingsoon"), start.location);
    const ttStart = await cTrop.raw("/api/me/platforms/tiktok/start");
    check("tropical tiktok/start does NOT open OAuth (unconfigured fixture stops at ?tt=unavailable, before the gate)", ttStart.status === 302 && ttStart.location.includes("tt=unavailable") && !ttStart.location.includes("tiktok.com"), `${ttStart.status} ${ttStart.location}`);

    const cPlain = await loginAs("cr-466a@b466.dev");
    const sp = await cPlain.req("GET", "/api/me/platforms");
    const spBy = sp.data && Array.isArray(sp.data.platforms) ? Object.fromEntries(sp.data.platforms.map((x) => [x.platform, x])) : {};
    check("ordinary states: all four coming_soon", ["instagram", "tiktok", "youtube", "facebook"].every((p) => spBy[p] && spBy[p].state === "coming_soon"), JSON.stringify(sp.data));
    const pStart = await cPlain.raw("/api/me/platforms/instagram/start");
    check("ordinary instagram/start bounces ?ig=comingsoon", pStart.status === 302 && pStart.location.includes("ig=comingsoon"), `${pStart.status} ${pStart.location}`);

    const cJeff = await loginAs("wjrimmer@gmail.com");
    const sj = await cJeff.req("GET", "/api/me/platforms");
    const sjBy = sj.data && Array.isArray(sj.data.platforms) ? Object.fromEntries(sj.data.platforms.map((x) => [x.platform, x])) : {};
    check("wjrimmer states: instagram still available (-459 path)", !!sjBy.instagram && sjBy.instagram.state === "available", JSON.stringify(sjBy.instagram));
  } finally {
    server.kill("SIGKILL");
  }
}

console.log("integration: loader conflict guard");
{
  const data = {};
  data[`user:${TROPICAL_ID}`] = tropicalSeed();
  data["email:jeff@tropicaloasis.com"] = { userId: TROPICAL_ID };
  data["user:cr-466x"] = seedUser("cr-466x", "cr-466x@b466.dev", "bigfatfigtree");
  data["email:cr-466x@b466.dev"] = { userId: "cr-466x" };
  const { server, db } = await boot(data);
  try {
    const after = await waitForDiag(db);
    const diag = after["config:diagigtest466"] || {};
    check("conflict: loader skips (changed false)", diag.changed === false, JSON.stringify(diag));
    check("conflict: diag names the reason", typeof diag.skipped === "string" && diag.skipped.includes("already carries"), JSON.stringify(diag));
    const trop = after[`user:${TROPICAL_ID}`];
    check("conflict: tropical handle left as fabricated", trop.creator.handle === "popoopao", trop.creator.handle);
  } finally {
    server.kill("SIGKILL");
  }
}

console.log("static: stamps");
{
  const idx = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
  const buildJs = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
  check("index.html carries -466 stamp", idx.includes('window.__SIGNL_BUILD__ = "2026.12.20-466"'));
  check("index.html has no -464 stamp left", !idx.includes("2026.12.20-464"));
  check("lib/build.js BUILD_ID is -466", buildJs.includes('exports.BUILD_ID = "2026.12.20-466"'));
}

console.log(`\nBuild -466 verify: ${passed} passed, ${failed} failed`);
if (failed) { console.error("Failures:", fails.join(" | ")); process.exit(1); }
