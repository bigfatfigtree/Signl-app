#!/usr/bin/env node
// Build -305 fixture suite — UPDATED by Build -363 (2026-12-13)
// to the superseding doctrine. The original -305 gate closed
// GET /api/public/local-list to EVERYONE (404 for every market,
// every caller). Jeff's 2026-12-13 ruling supersedes it: the
// Local List is ADMIN-ONLY — an admin session or a valid
// x-signl-sweep-token header gets the Build -304 snapshot
// serve path; everyone else (anonymous, creator, business,
// partner, bad token) still gets byte-identical the -305
// answer, 404 {"error":"Not found."}. The full doctrine is
// pinned by scripts/verify-build363.mjs; this suite now asserts
// the same superseding behavior from the -305 seat: the gate
// it built is no longer total, and what remains of it (the
// 404 for the unauthorized) is exact.
// Run: node scripts/verify-build305.mjs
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
check("BUILD_ID is 2026.12.13-364", buildJs.includes('exports.BUILD_ID = "2026.12.13-364"'));
check("shell stamp matches", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.13-364"'));

console.log("== architecture (static): the superseding gate ==");
const hStart = routerJs.indexOf('seg[1] === "local-list"');
const hSlice = hStart >= 0 ? routerJs.slice(hStart, hStart + 4600) : "";
check("GET /public/local-list handler found", hSlice.length > 500, `len=${hSlice.length}`);
check("unauthorized callers still get the -305 404", hSlice.includes('if (!authorized361) return json(404, { error: "Not found." }, cors);'));
check("admin session + sweep token are the only ways in (Build -363)", hSlice.includes('user && user.role === "admin"') && hSlice.includes('"x-signl-sweep-token"'));
check("authorized callers reach the -304 snapshot serve", hSlice.includes("loadLocalListSnapshot304()") && hSlice.includes("snap304.markets[marketName]"));
check("no inline compute fallback on the request path (LOADER RULE)", !hSlice.includes("buildLocalListPayload304(") && !hSlice.includes("allUsers()"));
check("OPTIONS preflight unchanged (204)", hSlice.includes('if (method === "OPTIONS") return { statusCode: 204, headers: cors, body: "" };'));

console.log("== architecture (static): the -304 machinery, now serving authorized callers ==");
check("single-sourced builder still present", routerJs.includes("function buildLocalListPayload304(users, ctx36, marketName)"));
check("snapshot refresh still present", routerJs.includes("async function refreshLocalListSnapshot304()") && routerJs.includes('"config:localListSnapshot"'));
const bgPath = path.join(ROOT, "netlify/functions/local-list-refresh-background.js");
const bg = fs.existsSync(bgPath) ? fs.readFileSync(bgPath, "utf8") : "";
check("background refresh function still exists, token-guarded", bg.includes("runLocalListRefresh304") && bg.includes("SIGNL_SWEEP_TOKEN"));
const schedPath = path.join(ROOT, "netlify/functions/local-list-refresh.mjs");
const sched = fs.existsSync(schedPath) ? fs.readFileSync(schedPath, "utf8") : "";
check("scheduled refresh function still exists (*/5)", sched.includes('schedule: "*/5 * * * *"'));

// ---------- live fixture server ----------
const DB = fs.mkdtempSync("/tmp/signl-build305-") + "/db.json";
const PW = "verify-build305-pass";
const SALT = "verifybuild305salt";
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
  mk("vbfx305");
  // A stored snapshot, as the standing 5-minute refresh would
  // have built it: the authorized serve below reads exactly
  // this record (one store.get).
  seed["config:localListSnapshot"] = {
    computedAt: iso(nowMs),
    markets: {
      "Virginia Beach": {
        market: "Virginia Beach",
        allCategories: ["Food & Drink"],
        categories: [{ name: "Food & Drink", creators: [{ handle: "vbfx305", localAudiencePct: 50, homeMarket: "Virginia Beach", categories: ["Food & Drink"], charter: false, neighborhood: "Oceanfront", streets: [], portfolioSample: null, level: null, levelName: null, primaryPlatform: "instagram", primaryPlatformLabel: "Instagram" }] }],
      },
    },
  };
  fs.writeFileSync(DB, JSON.stringify(seed));
}

const PORT = 9315;
const BASE = `http://127.0.0.1:${PORT}`;
const SWEEP = "suite-sweep-token-305";
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, SIGNL_SWEEP_TOKEN: SWEEP };
for (const k of ["SIG_AI_API_KEY", "SIG_AI_BASE_URL", "OPENAI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY", "MAGGIE_AI_ENABLED", "NETLIFY_BLOBS_SITE_ID", "NETLIFY_BLOBS_TOKEN"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));
const NOT_FOUND_BODY = JSON.stringify({ error: "Not found." });

try {
  for (let i = 0; i < 120; i++) { try { const r = await fetch(BASE + "/api/boot"); if (r.status < 500) break; } catch (e) {} await sleepMs(250); }
  console.log("== behavior (live fixture): dark for the unauthorized, every market ==");
  for (const [label, qs] of [["Virginia Beach", "?market=Virginia%20Beach"], ["Tampa", "?market=Tampa"], ["Myrtle Beach", "?market=Myrtle%20Beach"], ["National sentinel", "?market=National"], ["no market param", ""]]) {
    const r = await fetch(BASE + "/api/public/local-list" + qs);
    const body = await r.text();
    check(`${label}: anonymous 404, exact error body, no creator data`, r.status === 404 && body === NOT_FOUND_BODY && !body.includes("vbfx305"), `${r.status} ${body.slice(0, 120)}`);
  }
  const login = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "vbfx305@fixtures.dev", password: PW }) });
  const cookies = login.headers.getSetCookie ? login.headers.getSetCookie() : [];
  const cookie = cookies.map((c) => c.split(";")[0]).join("; ");
  check("creator login works (session is real)", login.status === 200 && !!cookie, `${login.status}`);
  const creatorRes = await fetch(BASE + "/api/public/local-list?market=Virginia%20Beach", { headers: { Cookie: cookie } });
  const creatorBody = await creatorRes.text();
  check("creator session: 404, byte-identical body (creators never get the list)", creatorRes.status === 404 && creatorBody === NOT_FOUND_BODY, `${creatorRes.status}`);
  const wrongTok = await fetch(BASE + "/api/public/local-list?market=Virginia%20Beach", { headers: { "x-signl-sweep-token": "wrong-token-305" } });
  check("wrong sweep token: 404, byte-identical body", wrongTok.status === 404 && (await wrongTok.text()) === NOT_FOUND_BODY, `${wrongTok.status}`);

  console.log("== behavior (live fixture): authorized callers are served (Build -363) ==");
  const sweepRes = await fetch(BASE + "/api/public/local-list?market=Virginia%20Beach", { headers: { "x-signl-sweep-token": SWEEP } });
  const sweepBody = await sweepRes.text();
  check("valid sweep token: 200 with the snapshot payload", sweepRes.status === 200 && sweepBody.includes("vbfx305") && sweepBody.includes('"market":"Virginia Beach"'), `${sweepRes.status} ${sweepBody.slice(0, 120)}`);
  const sweepNat = await fetch(BASE + "/api/public/local-list?market=National", { headers: { "x-signl-sweep-token": SWEEP } });
  const sweepNatJson = await sweepNat.json();
  check("valid sweep token, National: 200 empty payload", sweepNat.status === 200 && Array.isArray(sweepNatJson.categories) && sweepNatJson.categories.length === 0, `${sweepNat.status}`);

  const opt = await fetch(BASE + "/api/public/local-list?market=Virginia%20Beach", { method: "OPTIONS" });
  check("OPTIONS: 204 with GET, OPTIONS allowed", opt.status === 204 && (opt.headers.get("access-control-allow-methods") || "").includes("GET"), `${opt.status}`);
} finally {
  server.kill("SIGKILL");
}

console.log(`\nBuild -305 verification: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
