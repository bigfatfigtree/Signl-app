#!/usr/bin/env node
// Build -417 verification: D1 fix from the independent review of
// Build -416. The four aggregate on-time-rate surfaces that still
// divided by ALL posts now divide by clocked posts only, matching
// the pattern -416 established in the two creator-summary helpers
// (typeof p.onTime === "boolean" denominator):
//
//   - business home aggregate      home.onTimeRatePct
//   - creator performance readout  overall.onTimePct
//   - admin stats aggregate        posts.onTimeRate
//   - leaderboard aggregate        leaderboard[].onTimePct
//
// A no-deadline post (onTime null) is neither on time nor late: it
// must not drag a rate down, and a creator with ONLY no-deadline
// posts shows null (no data), never 0%.
//
// Fixtures seed bookings + posts directly into a throwaway local
// DB (the verify-build416 migration-fixture pattern) and read the
// real routes.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const PORT = 8978;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_EMAIL = "admin@signl.test";
const ADMIN_PASSWORD = "AdminPass!417x";
const PW = "FixturePass!417";
const DAY = 24 * 3600 * 1000;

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
const buildSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
check("stamp is 2026.12.15-417 in build.js + shell", buildSrc.includes('exports.BUILD_ID = "2026.12.15-417"') && indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-417"'));
check("no -416 stamp left in build.js + shell", !buildSrc.includes("2026.12.15-416") && !indexHtml.includes("2026.12.15-416"));
check("business home: clocked-only denominator", routerSrc.includes("onTimeRatePct: timedDelivered417.length ? Math.round((onTime.length / timedDelivered417.length) * 100) : null"));
check("creator performance: clocked-only denominator", routerSrc.includes("onTimePct: timedPosts417.length ? Math.round((posts.filter((p) => p.onTime).length / timedPosts417.length) * 100) : null"));
check("admin stats: clocked-only denominator", routerSrc.includes("onTimeRate: timedPosts417.length ? Math.round((onTime / timedPosts417.length) * 100) : null"));
check("leaderboard: clocked-only denominator", routerSrc.includes("onTimePct: timed417 ? Math.round((r.onTime / timed417) * 100) : null") && routerSrc.includes("timedByKey417"));
check("old all-posts denominators gone", !routerSrc.includes("onTimeRatePct: delivered.length ? Math.round((onTime.length / delivered.length) * 100) : null")
  && !routerSrc.includes("onTimePct: posts.length ? Math.round((posts.filter((p) => p.onTime).length / posts.length) * 100) : null")
  && !routerSrc.includes("onTimeRate: posts.length ? Math.round((onTime / posts.length) * 100) : null")
  && !routerSrc.includes("onTimePct: r.posts ? Math.round((r.onTime / r.posts) * 100) : null"));
check("LOADER RULE: router point-get count still 619", (routerSrc.match(/store\.get\(/g) || []).length === 619, String((routerSrc.match(/store\.get\(/g) || []).length));

// ---------- live fixtures ----------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "signl-build417-"));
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
    if (setCookie) for (const part2 of setCookie.split(/,(?=[^;]+=)/)) { const m = part2.trim().match(/^([^=]+)=([^;]*)/); if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); } }
    const text = await res.text();
    let data = null; try { data = JSON.parse(text); } catch (e) {}
    return { status: res.status, data, text };
  };
}
const uniq = () => Math.random().toString(36).slice(2, 9);
let n = 0;
async function registerCreator(handle) {
  n += 1;
  const c = makeClient();
  const r = await c("POST", "/api/auth/register", {
    role: "creator", name: `Rate Creator ${n}`, email: `rate${n}-${uniq()}@fixtures.dev`, password: PW,
    market: "Hampton Roads", city: "Norfolk", handle,
    categories: ["Food & Drink"], compCategories: ["Restaurant meals"], tierBand: "Locals",
    followerCount: 3000, avgViews: 900, localAudiencePct: 62, bio: "",
    agreedHonestPosts: true, agreedFtcDisclosure: true, agreedPostCompliance: true, agreedTerms: true,
  });
  if (r.status !== 201) throw new Error("creator register failed: " + JSON.stringify(r.data));
  return { client: c, user: r.data.user, handle };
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

try {
  startServer();
  await waitUp();
  const admin = await adminClient();
  const biz = await registerBusiness(admin, "Rate Test Kitchen");
  const mix = await registerCreator("ratemix417");
  const clocked = await registerCreator("rateclocked417");
  const ndonly = await registerCreator("ratend417");
  for (const cr of [mix, clocked, ndonly]) await admin("POST", "/api/admin/review", { userId: cr.user.id, decision: "approve" });

  const now0 = Date.now();
  const iso = (ms) => new Date(ms).toISOString();
  // Seed: Mix = on-time + late + 2 no-deadline; Clocked = on-time +
  // late (the same clocked record, no ND posts). Both must read
  // 50% on every per-creator surface; the business/admin
  // aggregates over both creators are 2 on-time / 4 clocked = 50%.
  const seedFor = (db, creator, tag, flags) => {
    flags.forEach((flag, i) => {
      const bid = `${tag}${i}`;
      db[`booking:${bid}`] = {
        id: bid, offerId: null, businessId: biz.user.id, businessName: "Rate Test Kitchen",
        creatorId: creator.user.id, creatorName: creator.user.name, creatorHandle: creator.handle,
        market: "Hampton Roads", title: `Rate ${bid}`, whatComped: "Meal", dollarCap: 50,
        code: "RATE" + bid, codeStatus: "burned", status: "completed", createdAt: iso(now0 - 3 * DAY),
        redeemedAt: iso(now0 - 2 * DAY), redeemMethod: "business_confirm", compliance: {},
      };
      db[`post:${bid}`] = {
        id: `post-${bid}`, bookingId: bid, creatorId: creator.user.id,
        url: `https://www.instagram.com/p/${bid}/`, disclosedComp: true,
        onTime: flag, ...(flag === null ? { noDeadline: true } : {}),
        submittedAt: iso(now0 - DAY), reportedAt: iso(now0 - DAY), views: 500, likes: 40,
      };
    });
  };
  await stopServer();
  editDb((db) => {
    seedFor(db, mix, "mix", [true, false, null, null]);
    seedFor(db, clocked, "clk", [true, false]);
  });
  startServer();
  await waitUp();

  part("phase 1: mix vs clocked-only");
  const bizHome = await biz.client("GET", "/api/me/business-home");
  check("business home route ok", bizHome.status === 200, String(bizHome.status));
  check("business home onTimeRatePct = 50 (ND posts excluded from denominator)", bizHome.data.home.onTimeRatePct === 50, JSON.stringify(bizHome.data.home.onTimeRatePct));
  const lb = bizHome.data.home.leaderboard || [];
  const lbMix = lb.find((r) => r.creatorHandle === "ratemix417");
  const lbClk = lb.find((r) => r.creatorHandle === "rateclocked417");
  check("leaderboard rows present for both creators", !!lbMix && !!lbClk, JSON.stringify(lb.map((r) => r.creatorHandle)));
  check("leaderboard: mix onTimePct = 50", !!lbMix && lbMix.onTimePct === 50, JSON.stringify(lbMix));
  check("leaderboard: clocked onTimePct = 50 (same as mix)", !!lbClk && lbClk.onTimePct === 50, JSON.stringify(lbClk));
  const perfMix = await mix.client("GET", "/api/me/performance-readout");
  const perfClk = await clocked.client("GET", "/api/me/performance-readout");
  check("creator performance: mix onTimePct = 50", perfMix.data.overall.onTimePct === 50, JSON.stringify(perfMix.data.overall));
  check("creator performance: clocked onTimePct = 50 (same as mix)", perfClk.data.overall.onTimePct === 50, JSON.stringify(perfClk.data.overall));
  const admin2 = await adminClient();
  const stats = await admin2("GET", "/api/admin/stats");
  check("admin stats route ok", stats.status === 200, String(stats.status));
  check("admin stats: onTimeRate = 50 (2 on-time / 4 clocked, ND excluded)", stats.data.posts.onTimeRate === 50, JSON.stringify(stats.data.posts));
  check("admin stats: late still counts onTime === false only (2)", stats.data.posts.late === 2, JSON.stringify(stats.data.posts));

  part("phase 2: ND-only creator");
  await stopServer();
  editDb((db) => { seedFor(db, ndonly, "nd", [null, null]); });
  startServer();
  await waitUp();
  const perfNd = await ndonly.client("GET", "/api/me/performance-readout");
  check("ND-only creator performance: onTimePct is null, not 0%", perfNd.data.overall.onTimePct === null, JSON.stringify(perfNd.data.overall));
  const bizHome2 = await biz.client("GET", "/api/me/business-home");
  check("business home rate unchanged at 50 after ND-only posts land", bizHome2.data.home.onTimeRatePct === 50, JSON.stringify(bizHome2.data.home.onTimeRatePct));
  const lbNd = (bizHome2.data.home.leaderboard || []).find((r) => r.creatorHandle === "ratend417");
  check("leaderboard: ND-only creator onTimePct is null, not 0%", !!lbNd && lbNd.onTimePct === null, JSON.stringify(lbNd));
  const admin3 = await adminClient();
  const stats2 = await admin3("GET", "/api/admin/stats");
  check("admin stats rate unchanged at 50 after ND-only posts land", stats2.data.posts.onTimeRate === 50, JSON.stringify(stats2.data.posts));

  await stopServer();
} catch (e) {
  failed++;
  failures.push("harness: " + e.message);
  console.error("HARNESS ERROR", e);
  try { await stopServer(); } catch (e2) {}
}
console.log(`\nverify-build417: ${passed} passed, ${failed} failed`);
if (failures.length) console.log("failures:", failures.join(" | "));
process.exit(failed ? 1 : 0);
