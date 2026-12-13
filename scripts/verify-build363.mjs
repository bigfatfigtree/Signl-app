#!/usr/bin/env node
// Build -363 fixture suite: GET /api/public/local-list is
// ADMIN-ONLY (Jeff, 2026-12-13). The market creator list is
// for Jeff's eyes only for now: creators never get it, and
// businesses/partners get it later, only once a market goes
// live. This supersedes the Build -305 gate, which closed the
// feed to everyone. Authorized callers — an admin session, or
// a valid x-signl-sweep-token header (the exact check
// handlePageViewFeed uses) — get the Build -304 serve path
// restored: the precomputed snapshot at
// config:localListSnapshot, served in ONE store.get, stale
// snapshots kicking the throttled off-path refresh. The
// pre--305 one-time inline-compute fallback is GONE (LOADER
// RULE): with no snapshot yet, an authorized caller kicks
// maybeRefreshLocalList304() and gets the same 404 shape; the
// standing 5-minute scheduled refresh guarantees the snapshot
// in production. Everyone else — anonymous, creator, business,
// partner sessions, bad/absent token — gets byte-identical
// the -305 answer: 404 {"error":"Not found."} with the same
// CORS headers, before any store read. OPTIONS unchanged
// (204). Payload is the -304/-31 shape: roster only (approved,
// profile-complete, publicPage opted in, not banned), NO
// counts/totals; pending and non-opted-in creators absent.
// NATIONAL -> 200 empty payload for authorized callers, 404
// for everyone else.
// Run: node scripts/verify-build363.mjs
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
check("BUILD_ID is 2026.12.13-374", buildJs.includes('exports.BUILD_ID = "2026.12.13-374"'));
check("shell stamp matches", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.13-374"'));

console.log("== architecture (static): the admin gate ==");
const hStart = routerJs.indexOf('seg[1] === "local-list"');
const hSlice = hStart >= 0 ? routerJs.slice(hStart, hStart + 4600) : "";
check("GET /public/local-list handler found", hSlice.length > 500, `len=${hSlice.length}`);
check("admin session authorizes (user.role === \"admin\")", hSlice.includes('user && user.role === "admin"'));
check("sweep token authorizes (same header + env as handlePageViewFeed)", hSlice.includes('process.env.SIGNL_SWEEP_TOKEN') && hSlice.includes('"x-signl-sweep-token"') && hSlice.includes('"X-Signl-Sweep-Token"'));
check("unauthorized callers get the -305 404 before any store read", hSlice.includes('if (!authorized361) return json(404, { error: "Not found." }, cors);') && hSlice.indexOf("if (!authorized361)") < hSlice.indexOf("loadLocalListSnapshot304()"));
check("authorized callers serve the -304 snapshot (one store.get)", hSlice.includes("loadLocalListSnapshot304()") && hSlice.includes("snap304.markets[marketName]"));
check("stale snapshot kicks the throttled off-path refresh", hSlice.includes("maybeRefreshLocalList304()"));
check("LOADER RULE: no inline compute fallback on the request path", !hSlice.includes("buildLocalListPayload304(") && !hSlice.includes("allUsers()") && !hSlice.includes("pointsContext("));
check("NATIONAL guard serves authorized callers the empty payload", hSlice.includes("marketName === NATIONAL_MARKET") && hSlice.includes("categories: []"));
check("OPTIONS preflight unchanged (204)", hSlice.includes('if (method === "OPTIONS") return { statusCode: 204, headers: cors, body: "" };'));
check("single-sourced builder still present (background refresh only)", routerJs.includes("function buildLocalListPayload304(users, ctx36, marketName)"));
check("snapshot refresh still present", routerJs.includes("async function refreshLocalListSnapshot304()") && routerJs.includes('"config:localListSnapshot"'));

// ---------- live fixture server ----------
const DB = fs.mkdtempSync("/tmp/signl-build361-") + "/db.json";
const PW = "verify-build361-pass";
const SALT = "verifybuild361salt";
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
  // The roster creator: approved, complete, opted in. Also the
  // creator-session login below (a creator session must NOT
  // unlock the list, even for someone on it).
  mk("vbfx361");
  // Pending: never in the payload, even for admins.
  mk("pend361", { status: "pending" });
  // Approved but NOT opted in (publicPage false): never in it.
  mk("hidden361", { creator: { handle: "hidden361", categories: ["Food & Drink"], audienceStack: { instagram: 7000 }, totalAudience: 7000, localAudiencePct: 60, publicPage: false } });
  // An admin account (seeded directly, like every other role).
  mk("admin361", { role: "admin", creator: undefined });
  // A business and a partner: both locked out for now.
  mk("biz361", { role: "business", creator: undefined, business: { name: "Biz 361" } });
  mk("part361", { role: "partner", creator: undefined, partner: { name: "Partner 361" } });
  fs.writeFileSync(DB, JSON.stringify(seed));
}

const PORT = 9361;
const BASE = `http://127.0.0.1:${PORT}`;
const SWEEP = "suite-sweep-token-361";
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, SIGNL_SWEEP_TOKEN: SWEEP };
for (const k of ["SIG_AI_API_KEY", "SIG_AI_BASE_URL", "OPENAI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY", "MAGGIE_AI_ENABLED", "NETLIFY_BLOBS_SITE_ID", "NETLIFY_BLOBS_TOKEN"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));

const NOT_FOUND_BODY = JSON.stringify({ error: "Not found." });
async function login(id) {
  const r = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: `${id}@fixtures.dev`, password: PW }) });
  const cookies = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
  return { status: r.status, cookie: cookies.map((c) => c.split(";")[0]).join("; ") };
}
async function getList(qs, opts = {}) {
  const headers = {};
  if (opts.cookie) headers.Cookie = opts.cookie;
  if (opts.token) headers["x-signl-sweep-token"] = opts.token;
  const r = await fetch(BASE + "/api/public/local-list" + qs, { headers });
  return { status: r.status, body: await r.text(), headers: r.headers };
}
const VB = "?market=Virginia%20Beach";
const ENTRY_KEYS = ["categories", "charter", "handle", "homeMarket", "level", "levelName", "localAudiencePct", "neighborhood", "portfolioSample", "primaryPlatform", "primaryPlatformLabel", "streets"];

try {
  for (let i = 0; i < 120; i++) { try { const r = await fetch(BASE + "/api/boot"); if (r.status < 500) break; } catch (e) {} await sleepMs(250); }

  console.log("== behavior (live fixture): everyone else stays dark ==");
  const anon = await getList(VB);
  check("anonymous: 404 with the exact -305 body", anon.status === 404 && anon.body === NOT_FOUND_BODY, `${anon.status} ${anon.body.slice(0, 120)}`);
  const wrongTok = await getList(VB, { token: "wrong-token-361" });
  check("wrong sweep token: 404, byte-identical body", wrongTok.status === 404 && wrongTok.body === anon.body, `${wrongTok.status}`);
  const sessions = {};
  for (const id of ["vbfx361", "biz361", "part361"]) {
    const l = await login(id);
    sessions[id] = l.cookie;
    check(`${id}: login works (session is real)`, l.status === 200 && !!l.cookie, `${l.status}`);
    const r = await getList(VB, { cookie: l.cookie });
    check(`${id} session: 404, byte-identical body`, r.status === 404 && r.body === anon.body, `${r.status} ${r.body.slice(0, 120)}`);
  }
  const anonNat = await getList("?market=National");
  check("anonymous NATIONAL: 404, byte-identical body", anonNat.status === 404 && anonNat.body === anon.body, `${anonNat.status}`);
  const creatorNat = await getList("?market=National", { cookie: sessions.vbfx361 });
  check("creator NATIONAL: 404, byte-identical body", creatorNat.status === 404 && creatorNat.body === anon.body, `${creatorNat.status}`);

  console.log("== behavior (live fixture): authorized callers are served ==");
  const adminLogin = await login("admin361");
  check("admin361: login works", adminLogin.status === 200 && !!adminLogin.cookie, `${adminLogin.status}`);
  // No snapshot exists yet in this fixture: the authorized
  // answer is the same 404 shape (LOADER RULE — no inline
  // compute), and the read kicks the background refresh.
  const firstAdmin = await getList(VB, { cookie: adminLogin.cookie });
  check("admin, no snapshot yet: 404 shape, refresh kicked (no inline compute)", firstAdmin.status === 404 && firstAdmin.body === NOT_FOUND_BODY, `${firstAdmin.status} ${firstAdmin.body.slice(0, 120)}`);
  let dbAfter = JSON.parse(fs.readFileSync(DB, "utf8"));
  for (let i = 0; i < 80 && !dbAfter["config:localListSnapshot"]; i++) { await sleepMs(250); dbAfter = JSON.parse(fs.readFileSync(DB, "utf8")); }
  const snap = dbAfter["config:localListSnapshot"];
  check("background refresh stored the snapshot at config:localListSnapshot", !!(snap && snap.computedAt && snap.markets && snap.markets["Virginia Beach"]), snap ? Object.keys(snap.markets || {}).slice(0, 5).join(",") : "none");

  const adminRes = await getList(VB, { cookie: adminLogin.cookie });
  let payload = null; try { payload = JSON.parse(adminRes.body); } catch (e) {}
  check("admin session: 200", adminRes.status === 200, `${adminRes.status} ${adminRes.body.slice(0, 120)}`);
  check("payload top-level keys are exactly market + allCategories + categories", !!payload && JSON.stringify(Object.keys(payload).sort()) === JSON.stringify(["allCategories", "categories", "market"]), payload ? Object.keys(payload).join(",") : "unparseable");
  const cats = (payload && payload.categories) || [];
  const food = cats.find((c) => c.name === "Food & Drink") || { creators: [] };
  const handles = food.creators.map((c) => c.handle);
  check("payload lists the approved opted-in roster creator", handles.includes("vbfx361"), JSON.stringify(handles));
  check("pending creator absent from the payload", !handles.includes("pend361") && !adminRes.body.includes("pend361"));
  check("non-opted-in creator absent from the payload", !handles.includes("hidden361") && !adminRes.body.includes("hidden361"));
  const entry = food.creators.find((c) => c.handle === "vbfx361") || {};
  check("entry carries exactly the documented fields", JSON.stringify(Object.keys(entry).sort()) === JSON.stringify(ENTRY_KEYS), JSON.stringify(Object.keys(entry).sort()));
  check("payload shape: market + 20 allCategories (the Build -366 unified list), NO counts/totals anywhere",
    !!payload && payload.market === "Virginia Beach" && JSON.stringify(payload.allCategories) === JSON.stringify(["Food & Drink", "Coffee & Bakeries", "Bars & Nightlife", "Beauty & Hair", "Spa & Wellness", "Fitness", "Health & Medical", "Shopping & Retail", "Fashion & Style", "Things To Do & Events", "Hotels & Travel", "Home Services", "Cars & Auto", "Pets", "Family & Kids", "Sports", "Music", "Gaming & Tech", "Local Life", "Other"]) && !adminRes.body.includes('"count"') && !adminRes.body.includes('"total"'));

  const sweepRes = await getList(VB, { token: SWEEP });
  check("valid sweep token: 200 with the same payload the admin got", sweepRes.status === 200 && sweepRes.body === adminRes.body, `${sweepRes.status}`);

  const adminNat = await getList("?market=National", { cookie: adminLogin.cookie });
  let natPayload = null; try { natPayload = JSON.parse(adminNat.body); } catch (e) {}
  check("admin NATIONAL: 200 empty payload", adminNat.status === 200 && !!natPayload && Array.isArray(natPayload.categories) && natPayload.categories.length === 0 && Array.isArray(natPayload.allCategories) && natPayload.allCategories.length === 20, `${adminNat.status} ${adminNat.body.slice(0, 120)}`);
  const sweepNat = await getList("?market=National", { token: SWEEP });
  check("sweep token NATIONAL: 200 empty payload", sweepNat.status === 200 && sweepNat.body === adminNat.body, `${sweepNat.status}`);

  const opt = await fetch(BASE + "/api/public/local-list" + VB, { method: "OPTIONS" });
  check("OPTIONS: 204 with GET, OPTIONS allowed", opt.status === 204 && (opt.headers.get("access-control-allow-methods") || "").includes("GET"), `${opt.status}`);
} finally {
  server.kill("SIGKILL");
}

console.log(`\nBuild -363 verification: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
