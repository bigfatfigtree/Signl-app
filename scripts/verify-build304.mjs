#!/usr/bin/env node
// Build -304 fixture suite — UPDATED by Build -363 (2026-12-13,
// originally numbered -361 before the renumber) to the
// superseding doctrine. The -304 architecture stands exactly
// as built: GET /api/public/local-list is PRECOMPUTED. It used
// to run allUsers() + pointsContext() (five full prefix scans)
// plus totalPointsFor() for every creator — O(N^2) on the
// request path behind an in-process memo that is effectively
// always cold on Netlify (live probe 2026-12-10: Virginia
// Beach 504 at 31s, Tampa 200 in 30.09s, Denver 504 at 31s;
// National, which returns before any store read, 0.88s). The
// compute runs only in the local-list-refresh background
// function (5-minute schedule + throttled read-path nudge) and
// stores one record at config:localListSnapshot; the GET
// serves that record in one store.get.
//
// What Build -305 and then Jeff's 2026-12-13 ruling (Build
// -363) superseded is WHO is served and what happens with no
// snapshot yet:
//   - The list is ADMIN-ONLY: an admin session or a valid
//     x-signl-sweep-token header is served; everyone else
//     (anonymous, creator, business, partner, bad token) gets
//     404 {"error":"Not found."} before any store read.
//   - The pre--305 one-time inline-compute fallback is GONE
//     for good (LOADER RULE): with no snapshot yet, an
//     authorized read kicks maybeRefreshLocalList304() and
//     answers the same 404 shape; the payload, once the
//     snapshot lands, is byte-for-byte the pre--304 shape
//     (Build -31: no counts).
//
// This suite asserts the ARCHITECTURE (static: the handler
// serves the snapshot and never runs the points math; the
// builder is the handler's own predicates) and the BEHAVIOR
// (live fixture: anonymous 404 everywhere; authorized
// no-snapshot read 404s and kicks the refresh -> background
// refresh lands the snapshot -> second authorized read serves
// the snapshot and EQUALS the stored record; National +
// OPTIONS unchanged for their callers).
// Run: node scripts/verify-build304.mjs
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) { pass++; console.log(`  PASS  ${name}`); } else { fail++; console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`); } };

const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");

console.log("== stamp ==");
check("BUILD_ID is 2026.12.13-376", buildJs.includes('exports.BUILD_ID = "2026.12.13-376"'));
check("shell stamp matches", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.13-376"'));

console.log("== architecture (static): the compute is off the read path ==");
const hStart = routerJs.indexOf('seg[1] === "local-list"');
// Window widened by Build -363: the -361/-363 gate comment
// block pushed maybeRefreshLocalList304() ~85 chars past the
// old 2600-char window; the slice must measure the code, not
// the comment length (same 4600 window verify-build305 uses).
const hSlice = hStart >= 0 ? routerJs.slice(hStart, hStart + 4600) : "";
check("GET /public/local-list handler found", hSlice.length > 500, `len=${hSlice.length}`);
check("unauthorized callers get the 404 before any store read (Build -363 gate)", hSlice.includes('if (!authorized361) return json(404, { error: "Not found." }, cors);') && hSlice.indexOf("if (!authorized361)") < hSlice.indexOf("loadLocalListSnapshot304()"));
check("GET serves the stored snapshot (loadLocalListSnapshot304)", hSlice.includes("loadLocalListSnapshot304()") && hSlice.includes("snap304.markets[marketName]"));
check("National guard still returns before any store read", hSlice.indexOf("marketName === NATIONAL_MARKET") > -1 && hSlice.indexOf("marketName === NATIONAL_MARKET") < hSlice.indexOf("loadLocalListSnapshot304()"));
check("no inline-compute fallback on the request path (LOADER RULE, supersedes the -304 fallback pin)", !hSlice.includes("buildLocalListPayload304(") && !hSlice.includes("totalPointsFor(") && !hSlice.includes("allUsers()") && !hSlice.includes("byCategory"));
check("stale snapshot nudges the background refresh, never computes", hSlice.includes("maybeRefreshLocalList304()"));
check("builder exists, single-sourced on the handler's own predicates", routerJs.includes("function buildLocalListPayload304(users, ctx36, marketName)") && routerJs.includes('isRosterCreator(u) && profileCompleteOf(u) && standingState(u) !== "banned" && u.creator && u.creator.publicPage === true && isListedInMarket(u, marketName)'));
check("points map is memoized on the shared ctx (paid once per refresh, not per market)", routerJs.includes("ctx36.__pointsById304"));
check("refresh compute stores config:localListSnapshot, one users+context pass for all markets",
  routerJs.includes("async function refreshLocalListSnapshot304()") && routerJs.includes("store.set(LOCAL_LIST_SNAPSHOT_KEY") && routerJs.includes('"config:localListSnapshot"') && routerJs.includes("await pointsContext(users)"));
check("runner is freshness-guarded like runAdminHomeRefresh212", routerJs.includes("async function runLocalListRefresh304(opts)") && routerJs.includes('skipped: "fresh"') && routerJs.includes('skipped: "in-flight"'));
check("router exports the background runner + builder", routerJs.includes("runLocalListRefresh304") && routerJs.includes("buildLocalListPayload304,"));
check("allReviews/allBizReviews route through listMemoized210 (Build -304 one-liners)",
  routerJs.includes('return listMemoized210("review:");') && routerJs.includes('return listMemoized210("bizreview:");') && !routerJs.includes('store.list("review:")') && !routerJs.includes('store.list("bizreview:")'));
const bgPath = path.join(ROOT, "netlify/functions/local-list-refresh-background.js");
const bg = fs.existsSync(bgPath) ? fs.readFileSync(bgPath, "utf8") : "";
check("background refresh function exists, token-guarded, runs the exported runner",
  bg.includes("runLocalListRefresh304") && bg.includes("SIGNL_SWEEP_TOKEN") && bg.includes("exports.handler"));
const schedPath = path.join(ROOT, "netlify/functions/local-list-refresh.mjs");
const sched = fs.existsSync(schedPath) ? fs.readFileSync(schedPath, "utf8") : "";
check("scheduled refresh function exists (*/5) and fires the background function",
  sched.includes('schedule: "*/5 * * * *"') && sched.includes("/.netlify/functions/local-list-refresh-background") && sched.includes("x-signl-sweep-token"));

// ---------- live fixture server ----------
const DB = fs.mkdtempSync("/tmp/signl-build304-") + "/db.json";
const PW = "verify-build304-pass";
const SALT = "verifybuild304salt";
const HASH = crypto.scryptSync(PW, SALT, 64).toString("hex");
const nowMs = Date.now();
const iso = (ms) => new Date(ms).toISOString();
{
  const seed = {};
  const mk = (id, over) => {
    const u = Object.assign({ id, role: "creator", email: `${id}@fixtures.dev`, name: id, passwordHash: HASH, passwordSalt: SALT, status: "approved", market: "Virginia Beach", city: "Virginia Beach", createdAt: iso(nowMs - 20 * 86400000), updatedAt: iso(nowMs), tester: false,
      creator: { handle: id, categories: ["Food & Drink"], audienceStack: { instagram: 7000 }, totalAudience: 7000, localAudiencePct: 50, publicPage: true, neighborhood: "Oceanfront", streets: [], charter: false } }, over);
    seed[`user:${u.id}`] = u; seed[`email:${u.email}`] = { userId: u.id };
  };
  mk("vbfx304");
  mk("hidden304", { creator: { handle: "hidden304", categories: ["Food & Drink"], audienceStack: { instagram: 7000 }, totalAudience: 7000, localAudiencePct: 60, publicPage: false } });
  mk("pend304", { status: "pending" });
  fs.writeFileSync(DB, JSON.stringify(seed));
}

const PORT = 9314;
const BASE = `http://127.0.0.1:${PORT}`;
const SWEEP = "suite-sweep-token-304";
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, SIGNL_SWEEP_TOKEN: SWEEP };
for (const k of ["SIG_AI_API_KEY", "SIG_AI_BASE_URL", "OPENAI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY", "MAGGIE_AI_ENABLED", "NETLIFY_BLOBS_SITE_ID", "NETLIFY_BLOBS_TOKEN"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));
const NOT_FOUND_BODY = JSON.stringify({ error: "Not found." });
const AUTH = { headers: { "x-signl-sweep-token": SWEEP } };

try {
  for (let i = 0; i < 120; i++) { try { const r = await fetch(BASE + "/api/boot"); if (r.status < 500) break; } catch (e) {} await sleepMs(250); }
  console.log("== behavior (live fixture): dark for the unauthorized (Build -363 doctrine) ==");
  const natAnon = await fetch(BASE + "/api/public/local-list?market=National");
  check("National sentinel, anonymous: 404, exact error body", natAnon.status === 404 && (await natAnon.text()) === NOT_FOUND_BODY, `${natAnon.status}`);
  const nat = await fetch(BASE + "/api/public/local-list?market=National", AUTH);
  const natJson = await nat.json();
  check("National sentinel, authorized: 200, categories [], 20 allCategories (the Build -366 unified list)", nat.status === 200 && Array.isArray(natJson.categories) && natJson.categories.length === 0 && JSON.stringify(natJson.allCategories) === JSON.stringify(["Food & Drink", "Coffee & Bakeries", "Bars & Nightlife", "Beauty & Hair", "Spa & Wellness", "Fitness", "Health & Medical", "Shopping & Retail", "Fashion & Style", "Things To Do & Events", "Hotels & Travel", "Home Services", "Cars & Auto", "Pets", "Family & Kids", "Sports", "Music", "Gaming & Tech", "Local Life", "Other"]), `${nat.status}`);
  const opt = await fetch(BASE + "/api/public/local-list?market=Virginia%20Beach", { method: "OPTIONS" });
  check("OPTIONS: 204 with GET, OPTIONS allowed", opt.status === 204 && (opt.headers.get("access-control-allow-methods") || "").includes("GET"), `${opt.status}`);

  console.log("== behavior (live fixture): authorized serve from the snapshot ==");
  const t0 = Date.now();
  const r1 = await fetch(BASE + "/api/public/local-list?market=Virginia%20Beach", AUTH);
  check("first authorized read (no snapshot): 404 shape, no inline compute (kicks the refresh instead)", r1.status === 404 && (await r1.text()) === NOT_FOUND_BODY, `${r1.status} in ${Date.now() - t0}ms`);

  // The first read's nudge fires the background refresh; poll
  // the DB file for the snapshot record it stores.
  let dbAfter = JSON.parse(fs.readFileSync(DB, "utf8"));
  for (let i = 0; i < 60 && !dbAfter["config:localListSnapshot"]; i++) { await sleepMs(250); dbAfter = JSON.parse(fs.readFileSync(DB, "utf8")); }
  const snap = dbAfter["config:localListSnapshot"];
  check("background refresh stored the snapshot at config:localListSnapshot", !!(snap && snap.computedAt && snap.markets && snap.markets["Virginia Beach"]), snap ? Object.keys(snap.markets || {}).slice(0, 5).join(",") : "none");
  check("snapshot covers every market (50+ markets)", snap && Object.keys(snap.markets).length >= 50, snap ? `${Object.keys(snap.markets).length}` : "none");
  check("the compute ran in the background function (runner stamp written)", !!(dbAfter["config:localListSnapshotRefresh"] && dbAfter["config:localListSnapshotRefresh"].ok === true));

  const r2 = await fetch(BASE + "/api/public/local-list?market=Virginia%20Beach", AUTH);
  const j2 = await r2.json();
  check("second authorized read serves the snapshot and EQUALS the stored record", r2.status === 200 && JSON.stringify(j2) === JSON.stringify(snap.markets["Virginia Beach"]), `${r2.status}`);
  const cats2 = (j2 && j2.categories) || [];
  const food = cats2.find((c) => c.name === "Food & Drink") || { creators: [] };
  const handles = food.creators.map((c) => c.handle);
  check("snapshot payload lists only the opted-in approved creator", handles.includes("vbfx304") && !handles.includes("hidden304") && !handles.includes("pend304"), JSON.stringify(handles));
  const entry = food.creators.find((c) => c.handle === "vbfx304") || {};
  const ENTRY_KEYS = ["categories", "charter", "handle", "homeMarket", "level", "levelName", "localAudiencePct", "neighborhood", "portfolioSample", "primaryPlatform", "primaryPlatformLabel", "streets"];
  check("entry carries exactly the documented fields", JSON.stringify(Object.keys(entry).sort()) === JSON.stringify(ENTRY_KEYS), JSON.stringify(Object.keys(entry).sort()));
  check("payload shape: market + 20 allCategories (the Build -366 unified list) + grouped categories, NO counts/totals anywhere",
    j2.market === "Virginia Beach" && JSON.stringify(j2.allCategories) === JSON.stringify(["Food & Drink", "Coffee & Bakeries", "Bars & Nightlife", "Beauty & Hair", "Spa & Wellness", "Fitness", "Health & Medical", "Shopping & Retail", "Fashion & Style", "Things To Do & Events", "Hotels & Travel", "Home Services", "Cars & Auto", "Pets", "Family & Kids", "Sports", "Music", "Gaming & Tech", "Local Life", "Other"]) && !JSON.stringify(j2).includes('"count"') && !JSON.stringify(j2).includes('"total"'));

  const r3 = await fetch(BASE + "/api/public/local-list?market=Tampa", AUTH);
  const j3 = await r3.json();
  check("another market serves from the same snapshot (empty categories, correct market)", r3.status === 200 && j3.market === "Tampa" && Array.isArray(j3.categories) && j3.categories.length === 0, `${r3.status}`);
  const anonAfter = await fetch(BASE + "/api/public/local-list?market=Virginia%20Beach");
  check("anonymous read still 404s once the snapshot exists (the gate is not the snapshot)", anonAfter.status === 404 && (await anonAfter.text()) === NOT_FOUND_BODY, `${anonAfter.status}`);

  const bgNoTok = await fetch(BASE + "/.netlify/functions/local-list-refresh-background", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  check("background function refuses a tokenless call", bgNoTok.status === 403, `${bgNoTok.status}`);
} finally {
  server.kill("SIGKILL");
}

console.log(`\nBuild -304 verification: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
