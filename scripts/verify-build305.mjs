#!/usr/bin/env node
// Build -305 fixture suite: GET /api/public/local-list is DARK.
// Jeff's standing ruling (2026-12-02, reaffirmed 2026-12-10):
// a creator's public presence stays dark until Jeff approves
// them. The public Local List feed is closed for every market
// and answers 404, exactly like a pending creator's profile,
// until a future build reopens it on terms Jeff signs off.
// The Build -304 snapshot machinery stays in place behind the
// gate, unused: this suite asserts the gate (static: the GET
// branch returns 404 and never reaches the snapshot/builder;
// the machinery and its refresh functions still exist,
// dormant) and the behavior (live fixture: every market,
// including the National sentinel and a missing market param,
// answers 404 with no creator data; OPTIONS unchanged).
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
check("BUILD_ID is 2026.12.10-305", buildJs.includes('exports.BUILD_ID = "2026.12.10-305"'));
check("shell stamp matches", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.10-305"'));

console.log("== architecture (static): the gate ==");
const hStart = routerJs.indexOf('seg[1] === "local-list"');
const hSlice = hStart >= 0 ? routerJs.slice(hStart, hStart + 2600) : "";
check("GET /public/local-list handler found", hSlice.length > 500, `len=${hSlice.length}`);
check("GET answers 404 with the standard error body", hSlice.includes('return json(404, { error: "Not found." }, cors);'));
check("GET never reaches the snapshot or the builder", !hSlice.includes("loadLocalListSnapshot304()") && !hSlice.includes("buildLocalListPayload304(") && !hSlice.includes("maybeRefreshLocalList304()"));
check("OPTIONS preflight unchanged (204)", hSlice.includes('if (method === "OPTIONS") return { statusCode: 204, headers: cors, body: "" };'));

console.log("== architecture (static): the -304 machinery stays, dormant ==");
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
  // An approved, complete, opted-in creator: exactly the record
  // the pre--305 feed would have listed first. Dark means even
  // this record serves nothing.
  mk("vbfx305");
  fs.writeFileSync(DB, JSON.stringify(seed));
}

const PORT = 9315;
const BASE = `http://127.0.0.1:${PORT}`;
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, SIGNL_SWEEP_TOKEN: "suite-sweep-token-305" };
for (const k of ["SIG_AI_API_KEY", "SIG_AI_BASE_URL", "OPENAI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY", "MAGGIE_AI_ENABLED", "NETLIFY_BLOBS_SITE_ID", "NETLIFY_BLOBS_TOKEN"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  for (let i = 0; i < 120; i++) { try { const r = await fetch(BASE + "/api/boot"); if (r.status < 500) break; } catch (e) {} await sleepMs(250); }
  console.log("== behavior (live fixture): dark for every market ==");
  for (const [label, qs] of [["Virginia Beach", "?market=Virginia%20Beach"], ["Tampa", "?market=Tampa"], ["Myrtle Beach", "?market=Myrtle%20Beach"], ["National sentinel", "?market=National"], ["no market param", ""]]) {
    const r = await fetch(BASE + "/api/public/local-list" + qs);
    const body = await r.text();
    let parsed = null; try { parsed = JSON.parse(body); } catch (e) {}
    check(`${label}: 404, error body, no creator data`, r.status === 404 && !!parsed && typeof parsed.error === "string" && !body.includes("vbfx305") && !body.includes("categories"), `${r.status} ${body.slice(0, 120)}`);
  }
  const opt = await fetch(BASE + "/api/public/local-list?market=Virginia%20Beach", { method: "OPTIONS" });
  check("OPTIONS: 204 with GET, OPTIONS allowed", opt.status === 204 && (opt.headers.get("access-control-allow-methods") || "").includes("GET"), `${opt.status}`);
} finally {
  server.kill("SIGKILL");
}

console.log(`\nBuild -305 verification: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
