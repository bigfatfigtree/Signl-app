#!/usr/bin/env node
// Build -304 fixture suite: GET /api/public/local-list is
// PRECOMPUTED. It used to run allUsers() + pointsContext()
// (five full prefix scans) plus totalPointsFor() for every
// creator — O(N^2) on the request path behind an in-process
// memo that is effectively always cold on Netlify (live probe
// 2026-12-10: Virginia Beach 504 at 31s, Tampa 200 in 30.09s,
// Denver 504 at 31s; National, which returns before any store
// read, 0.88s). The compute now runs only in the
// local-list-refresh background function (5-minute schedule +
// throttled read-path nudge) and stores one record at
// config:localListSnapshot; the GET serves that record in one
// store.get. With no snapshot yet it fires the refresh and
// falls back to the inline compute ONCE via the single-sourced
// builder (buildLocalListPayload304), so the payload is
// byte-for-byte the pre--304 shape (Build -31: no counts).
//
// This suite asserts the ARCHITECTURE (static: the handler
// serves the snapshot and never runs the points math; the
// builder is the handler's own predicates) and the BEHAVIOR
// (live fixture: fallback compute -> background refresh lands
// the snapshot -> second read serves the snapshot and EQUALS
// the fallback payload; National + OPTIONS unchanged).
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
check("BUILD_ID is 2026.12.10-304", buildJs.includes('exports.BUILD_ID = "2026.12.10-304"'));
check("shell stamp matches", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.10-304"'));

console.log("== architecture (static): the compute is off the read path ==");
const hStart = routerJs.indexOf('seg[1] === "local-list"');
const hSlice = hStart >= 0 ? routerJs.slice(hStart, hStart + 2600) : "";
check("GET /public/local-list handler found", hSlice.length > 500, `len=${hSlice.length}`);
check("GET serves the stored snapshot (loadLocalListSnapshot304)", hSlice.includes("loadLocalListSnapshot304()") && hSlice.includes("snap304.markets[marketName]"));
check("National guard still returns before any store read", hSlice.indexOf("marketName === NATIONAL_MARKET") > -1 && hSlice.indexOf("marketName === NATIONAL_MARKET") < hSlice.indexOf("loadLocalListSnapshot304()"));
check("fallback computes ONLY through the single-sourced builder", hSlice.includes("buildLocalListPayload304(users, ctx36, marketName)") && !hSlice.includes("totalPointsFor(") && !hSlice.includes("byCategory"));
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
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, SIGNL_SWEEP_TOKEN: "suite-sweep-token-304" };
for (const k of ["SIG_AI_API_KEY", "SIG_AI_BASE_URL", "OPENAI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY", "MAGGIE_AI_ENABLED", "NETLIFY_BLOBS_SITE_ID", "NETLIFY_BLOBS_TOKEN"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  for (let i = 0; i < 120; i++) { try { const r = await fetch(BASE + "/api/boot"); if (r.status < 500) break; } catch (e) {} await sleepMs(250); }
  console.log("== behavior (live fixture) ==");
  const nat = await fetch(BASE + "/api/public/local-list?market=National");
  const natJson = await nat.json();
  check("National sentinel: 200, categories [], 12 allCategories", nat.status === 200 && Array.isArray(natJson.categories) && natJson.categories.length === 0 && Array.isArray(natJson.allCategories) && natJson.allCategories.length === 12, `${nat.status}`);
  const opt = await fetch(BASE + "/api/public/local-list?market=Virginia%20Beach", { method: "OPTIONS" });
  check("OPTIONS: 204 with GET, OPTIONS allowed", opt.status === 204 && (opt.headers.get("access-control-allow-methods") || "").includes("GET"), `${opt.status}`);

  const t0 = Date.now();
  const r1 = await fetch(BASE + "/api/public/local-list?market=Virginia%20Beach");
  const j1 = await r1.json();
  check("first read (no snapshot): 200 via the one-time fallback compute", r1.status === 200, `${r1.status} in ${Date.now() - t0}ms`);
  const cats1 = (j1 && j1.categories) || [];
  const food = cats1.find((c) => c.name === "Food & Drink") || { creators: [] };
  const handles = food.creators.map((c) => c.handle);
  check("fallback payload lists only the opted-in approved creator", handles.includes("vbfx304") && !handles.includes("hidden304") && !handles.includes("pend304"), JSON.stringify(handles));
  const entry = food.creators.find((c) => c.handle === "vbfx304") || {};
  const ENTRY_KEYS = ["categories", "charter", "handle", "homeMarket", "level", "levelName", "localAudiencePct", "neighborhood", "portfolioSample", "primaryPlatform", "primaryPlatformLabel", "streets"];
  check("entry carries exactly the documented fields", JSON.stringify(Object.keys(entry).sort()) === JSON.stringify(ENTRY_KEYS), JSON.stringify(Object.keys(entry).sort()));
  check("payload shape: market + 12 allCategories + grouped categories, NO counts/totals anywhere",
    j1.market === "Virginia Beach" && j1.allCategories.length === 12 && !JSON.stringify(j1).includes('"count"') && !JSON.stringify(j1).includes('"total"'));

  // The first read's nudge fires the background refresh; poll
  // the DB file for the snapshot record it stores.
  let dbAfter = JSON.parse(fs.readFileSync(DB, "utf8"));
  for (let i = 0; i < 60 && !dbAfter["config:localListSnapshot"]; i++) { await sleepMs(250); dbAfter = JSON.parse(fs.readFileSync(DB, "utf8")); }
  const snap = dbAfter["config:localListSnapshot"];
  check("background refresh stored the snapshot at config:localListSnapshot", !!(snap && snap.computedAt && snap.markets && snap.markets["Virginia Beach"]), snap ? Object.keys(snap.markets || {}).slice(0, 5).join(",") : "none");
  check("snapshot covers every market (50+ markets)", snap && Object.keys(snap.markets).length >= 50, snap ? `${Object.keys(snap.markets).length}` : "none");
  check("the compute ran in the background function (runner stamp written)", !!(dbAfter["config:localListSnapshotRefresh"] && dbAfter["config:localListSnapshotRefresh"].ok === true));

  const r2 = await fetch(BASE + "/api/public/local-list?market=Virginia%20Beach");
  const j2 = await r2.json();
  check("second read serves the snapshot and EQUALS the fallback payload", r2.status === 200 && JSON.stringify(j2) === JSON.stringify(j1), `${r2.status}`);
  const r3 = await fetch(BASE + "/api/public/local-list?market=Tampa");
  const j3 = await r3.json();
  check("another market serves from the same snapshot (empty categories, correct market)", r3.status === 200 && j3.market === "Tampa" && Array.isArray(j3.categories) && j3.categories.length === 0, `${r3.status}`);

  const bgNoTok = await fetch(BASE + "/.netlify/functions/local-list-refresh-background", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  check("background function refuses a tokenless call", bgNoTok.status === 403, `${bgNoTok.status}`);
} finally {
  server.kill("SIGKILL");
}

console.log(`\nBuild -304 verification: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
