#!/usr/bin/env node
// verify-build489.mjs — Build -489 "Admin Stats blank cards,
// third recurrence" (Jeff's order, 2026-12-23: "fix it, with
// our next push", on the morning platform health check).
//
// The symptom, recurring since 2026-12-12: Admin Stats >
// Overview tiles paint label-only — Businesses "Signed up" /
// "Approved" / "Founding" in varying subsets (Active always
// numbered), Engagement "Saves" nearly every day. The values
// exist elsewhere (Admin Home showed 29 businesses signed up
// the same morning the Overview showed three of its four
// Businesses tiles blank).
//
// Diagnosis (this build, proven two ways):
//   1. The shipped path CANNOT paint the reported blanks.
//      The compute writes all four Businesses values and all
//      seven Engagement values as finite numbers; the serve
//      guard (server) and its mirror (client) refuse any
//      record short of that shape; the renderer turns any
//      missing value into "0". verify-build422's behavioral
//      suite passes in full on this tree, and sections B + D
//      below re-prove it at the live store's shape (29
//      businesses; no post carrying saves).
//   2. The one mechanism that lets a live screen disagree
//      with the shipped code is a stale tab whose self-heal
//      is dead — and the heal was dead AGAIN. The heal fires
//      only when the server's x-signl-build (lib/build.js
//      BUILD_ID) is NEWER than the tab's shell stamp
//      (index.html __SIGNL_BUILD__). Builds -469 through
//      -482 (2026-12-22) bumped index.html by hand and left
//      build.js at 2026.12.21-468, so for that whole window
//      the server never reported a newer build and no tab
//      ever healed — the same desync that killed the heal
//      from -434 to -461 before -462 re-synced it and stated
//      the lockstep rule in build.js's own header. Nothing
//      mechanical enforced the rule; the Dec 22 builds' own
//      verify scripts pinned the shell stamp only.
//
// Fix (this build): the lockstep is now a machine-checked
// invariant, not a comment. scripts/verify-stampsync.mjs
// asserts build.js BUILD_ID === index.html __SIGNL_BUILD__
// === every build-shaped ?v= asset stamp, stamp-agnostic,
// and it runs FIRST in the package.json verify chain, so a
// desync fails the build's own verification before anything
// ships. No payload shapes, screens or behavior change.
//
// Run: node scripts/verify-build489.mjs
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DB_PATH = path.join(os.tmpdir(), `signl-verify-build489-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!489";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
for (const k of ["SIG_AI_API_KEY", "SIG_AI_BASE_URL", "OPENAI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY"]) delete process.env[k];
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const { runAdminStatsSummary244 } = require("../netlify/functions/lib/router.js");
const { handler: apiHandler } = require("../netlify/functions/api.js");

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

// --- A: source pins (the fix and the machinery it guards) -----
console.log("== A: source pins ==");
const pkg = fs.readFileSync(path.join(ROOT, "package.json"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const apiJs = fs.readFileSync(path.join(ROOT, "netlify/functions/api.js"), "utf8");
check("the standing lockstep guard exists", fs.existsSync(path.join(ROOT, "scripts/verify-stampsync.mjs")));
check("the guard runs FIRST in the package.json verify chain",
  pkg.includes('"verify": "node scripts/verify-stampsync.mjs && node scripts/verify-flow.mjs'));
check("the server stamps x-signl-build from lib/build.js BUILD_ID",
  apiJs.includes('"x-signl-build": BUILD_ID'));
check("the client self-heal is intact (noteServerBuild + isNewerBuild)",
  appJs.includes("function noteServerBuild(serverBuild)") && appJs.includes("function isNewerBuild(serverBuild, runningBuild)"));
check("the -462 paint check is intact", appJs.includes("function astOverviewPaintCheck462(host)"));

// --- B: behavioral (fixture store at the live shape) ----------
console.log("== B: behavioral (fixture store, real handler, live-store shape) ==");
function makeClient() { const jar = new Map(); return async function api(method, p, body, extraHeaders) { const headers = Object.assign({ "Content-Type": "application/json" }, extraHeaders || {}); const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; "); if (cookie) headers.Cookie = cookie; const url = new URL(p, "http://localhost"); const res = await apiHandler({ httpMethod: method, path: url.pathname, headers, queryStringParameters: Object.fromEntries(url.searchParams.entries()), body: body === undefined ? null : JSON.stringify(body), isBase64Encoded: false }); const sc = res.headers && (res.headers["Set-Cookie"] || res.headers["set-cookie"]); if (sc) for (const piece of String(sc).split(/,(?=[^;]+=)/)) { const m = piece.trim().match(/^([^=]+)=([^;]*)/); if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); } } let data = null; try { data = JSON.parse(res.body); } catch (e) { data = res.body; } return { status: res.statusCode, data, raw: res.body }; }; }
const admin = makeClient();
const login = await admin("POST", "/api/auth/login", { email: process.env.ADMIN_EMAIL, password: ADMIN_PW });
check("admin signs in (env admin)", login.status === 200, String(login.status));

const NOW = Date.now();
const iso = (ms) => new Date(ms).toISOString();
// Businesses at the 2026-12-23 live shape: 29 signed up —
// 17 approved + accessState active, 11 approved founding,
// 1 pending — plus one tester the counts must exclude.
const bizFixtures = [];
for (let i = 0; i < 17; i++) bizFixtures.push({ id: `biz489act${i}`, role: "business", status: "approved", tester: false, business: { accessState: "active" } });
for (let i = 0; i < 11; i++) bizFixtures.push({ id: `biz489fnd${i}`, role: "business", status: "approved", tester: false, business: {} });
bizFixtures.push({ id: "biz489pen0", role: "business", status: "pending", tester: false, business: {} });
bizFixtures.push({ id: "biz489tst0", role: "business", status: "approved", tester: true, business: { accessState: "active" } });
for (const f of bizFixtures) {
  await store.set(`user:${f.id}`, { id: f.id, role: "business", name: `Biz ${f.id}`, email: `${f.id}@example.test`, status: f.status, tester: f.tester || undefined, market: "Nashville", city: "Nashville", createdAt: iso(NOW - 86400000), updatedAt: iso(NOW), business: { businessName: `Biz ${f.id}`, category: "Restaurants", ...(f.business || {}) } });
}
// Creators: 3 approved, 1 pending, 1 tester approved.
const crFixtures = [];
for (let i = 0; i < 3; i++) crFixtures.push({ id: `cr489a${i}`, status: "approved", tester: false });
crFixtures.push({ id: "cr489p0", status: "pending", tester: false });
crFixtures.push({ id: "cr489t0", status: "approved", tester: true });
for (const f of crFixtures) {
  await store.set(`user:${f.id}`, { id: f.id, role: "creator", name: `Creator ${f.id}`, email: `${f.id}@example.test`, status: f.status, tester: f.tester || undefined, market: "Nashville", city: "Nashville", createdAt: iso(NOW - 86400000), updatedAt: iso(NOW), creator: { handle: f.id, categories: ["Food & Drink"], audienceStack: { instagram: 1500 }, totalAudience: 1500, localAudiencePct: 40, profileComplete: true } });
}
// Posts: real metrics, NO saves field on any of them — the
// live store's shape, where Saves must land as a numeric 0.
const postFixtures = [
  { id: "p489a", views: 100, likes: 10, comments: 2, shares: 1 },
  { id: "p489b", views: 50, likes: 5 },
  { id: "p489c", views: 7 },
];
for (const p of postFixtures) {
  await store.set(`post:${p.id}`, { id: p.id, bookingId: `bk-${p.id}`, creatorId: "cr489a0", businessId: "biz489act0", url: `https://www.instagram.com/p/${p.id}/`, submittedAt: iso(NOW - 8000000), createdAt: iso(NOW - 8000000), ...p });
}
// The independent recount: the plain-language definitions,
// applied to the fixture list by the test itself — never by
// the code under test.
const real = bizFixtures.filter((f) => !f.tester);
const recount = {
  signedUp: real.filter((f) => f.status === "approved" || f.status === "pending").length,
  approved: real.filter((f) => f.status === "approved").length,
  active: real.filter((f) => f.status === "approved" && f.business && f.business.accessState === "active").length,
};
recount.founding = recount.approved - recount.active;
const crReal = crFixtures.filter((f) => !f.tester);
const crSignedUp = crReal.filter((f) => f.status === "approved" || f.status === "pending").length;
const sum = (k) => postFixtures.reduce((s, p) => s + (typeof p[k] === "number" ? p[k] : 0), 0);
const engRecount = { views: sum("views"), likes: sum("likes"), comments: sum("comments"), shares: sum("shares"), saves: 0 };
engRecount.total = engRecount.views + engRecount.likes + engRecount.comments + engRecount.shares + engRecount.saves;
check("fixture recount is the live shape (29 / 28 / 11 / 17, saves 0)",
  recount.signedUp === 29 && recount.approved === 28 && recount.founding === 11 && recount.active === 17 && engRecount.saves === 0,
  JSON.stringify({ recount, engRecount }));

await store.del("config:adminStatsSummaryRefresh");
await runAdminStatsSummary244({ force: true });
const stats = await admin("GET", "/api/admin/stats-overview");
check("stats-overview serves a ready payload", stats.status === 200 && stats.data && stats.data.preparing === false, `${stats.status} ${JSON.stringify(stats.data).slice(0, 160)}`);
{
  const b = (stats.data && stats.data.businesses) || {};
  check("Businesses Signed up equals the independent recount", b.signedUp === recount.signedUp, JSON.stringify(b));
  check("Businesses Approved equals the independent recount", b.approved === recount.approved, JSON.stringify(b));
  check("Businesses Founding equals the independent recount", b.founding === recount.founding, JSON.stringify(b));
  check("Businesses Active equals the independent recount", b.active === recount.active, JSON.stringify(b));
  const c = (stats.data && stats.data.creators) || {};
  check("Creators Signed up equals the independent recount", c.signedUp === crSignedUp, JSON.stringify(c));
  const e = (stats.data && stats.data.engagement) || {};
  check("Engagement Saves is the numeric 0 the live store implies (never missing)",
    e.saves === 0 && typeof e.saves === "number", JSON.stringify(e));
  check("Engagement totals equal the independent recount",
    e.views === engRecount.views && e.likes === engRecount.likes && e.comments === engRecount.comments && e.shares === engRecount.shares && e.total === engRecount.total && e.reportedPosts === 3,
    JSON.stringify(e));
  const a = (stats.data && stats.data.activity) || {};
  check("Activity Posts delivered counts every tracked post (3)", a.postsDelivered === 3, JSON.stringify(a));
}

// --- C: the lockstep guard bites ------------------------------
console.log("== C: stamp lockstep guard (the -489 fix) ==");
{
  const guard = path.join(ROOT, "scripts/verify-stampsync.mjs");
  const runGuard = (root) => spawnSync(process.execPath, [guard, root], { encoding: "utf8" }).status;
  check("guard passes on this tree (stamps in lockstep)", runGuard(ROOT) === 0);
  const mkRoot = (serverStamp, shellStamp, assetStamps) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "signl-stampsync-"));
    fs.mkdirSync(path.join(dir, "netlify/functions/lib"), { recursive: true });
    fs.mkdirSync(path.join(dir, "public"), { recursive: true });
    fs.writeFileSync(path.join(dir, "netlify/functions/lib/build.js"), `exports.BUILD_ID = "${serverStamp}";\n`);
    const assets = assetStamps.map((s) => `<script src="/app.js?v=${s}"></script>`).join("\n");
    fs.writeFileSync(path.join(dir, "public/index.html"), `<script>window.__SIGNL_BUILD__ = "${shellStamp}";</script>\n${assets}\n`);
    return dir;
  };
  check("guard FAILS the -469..-482 shape (shell bumped, build.js left behind)",
    runGuard(mkRoot("2026.12.21-468", "2026.12.22-475", ["2026.12.22-475"])) === 1);
  check("guard FAILS a single stale ?v= asset stamp",
    runGuard(mkRoot("2099.01.01-999", "2099.01.01-999", ["2099.01.01-999", "2099.01.01-997"])) === 1);
  check("guard passes a synthetic in-lockstep tree",
    runGuard(mkRoot("2099.01.01-999", "2099.01.01-999", ["2099.01.01-999"])) === 0);
}

// --- D: client render proof (real renderer, served payload) ---
console.log("== D: client render proof (real renderer, extracted) ==");
{
  const seg = (src, from, to) => { const a = src.indexOf(from); const b = src.indexOf(to, a); return a > -1 && b > a ? src.slice(a, b) : ""; };
  const parts = [
    seg(appJs, "function astFull(n)", "\n"),
    seg(appJs, "function astDataCell(", "\n"),
    seg(appJs, "function astOverviewRoi244(roi)", "function adminOverviewHtml244"),
    seg(appJs, "function adminOverviewHtml244(d)", "let astOverviewRetries244"),
  ];
  check("renderer extraction found all four pieces", parts.every((p) => p.length > 20), parts.map((p) => p.length).join(","));
  const esc = (s) => String(s == null ? "" : s);
  const render = new Function("esc", "asOfLine212", "uxMoreBtn", "ccMoneyFmt",
    `${parts.join("\n")}\nreturn adminOverviewHtml244;`)(esc, () => "", () => "", (v) => "$" + (Number(v) || 0).toLocaleString("en-US"));
  const payload = JSON.parse(JSON.stringify(stats.data));
  const html = render(payload);
  const cellText = (lbl) => {
    const re = new RegExp(`<div class="stat-num">([^<]*)</div><div class="stat-lbl">${lbl}</div>`, "g");
    return [...html.matchAll(re)].map((m) => m[1]);
  };
  check("painted: Businesses Signed up shows the recount (29)", cellText("Signed up").includes("29"), JSON.stringify(cellText("Signed up")));
  check("painted: Businesses Approved shows the recount (28)", cellText("Approved").includes("28"), JSON.stringify(cellText("Approved")));
  check("painted: Businesses Founding shows the recount (11)", cellText("Founding").includes("11"), JSON.stringify(cellText("Founding")));
  check("painted: Businesses Active shows the recount (17)", cellText("Active").includes("17"), JSON.stringify(cellText("Active")));
  check("painted: Engagement Saves shows an explicit 0, never blank",
    cellText("Saves").length === 1 && cellText("Saves")[0] === "0", JSON.stringify(cellText("Saves")));
  check("painted: no stat cell anywhere in the Overview is empty",
    ![...html.matchAll(/<div class="stat-num">([^<]*)<\/div>/g)].some((m) => !m[1].trim()));
}

console.log(`\nverify-build489: ${passed} passed, ${failed} failed`);
if (failures.length) console.log("failures:", failures.join(" | "));
process.exit(failed ? 1 : 0);
