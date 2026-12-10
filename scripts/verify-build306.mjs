#!/usr/bin/env node
// Build -306 fixture suite: the public roster pages are DARK.
// Jeff's ruling (2026-12-10): no public roster at all — it gives
// away what businesses pay for, and creator handles stay hidden
// until a booking is accepted. GET /roster/<market>[/<category>]
// (seg "rosterpage") answers the branded 404 page for EVERY
// market, with no creator data and no store read, exactly like
// the below-threshold answer the route already served. The
// Build -102 machinery (rosterMembers, buildRosterPageHtml,
// qualifyingRosterPaths, publicRoster) stays in place behind
// the gate, dormant. This suite proves the fixture roster
// CROSSES the old threshold (the live sitemap still lists the
// fixture market's roster URL from the dormant machinery), so
// the 404s below come from the -306 gate, not the old rule —
// and that unrelated routes (totals, local-list's -305 gate,
// the app shell, boot) are untouched.
// Run: node scripts/verify-build306.mjs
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
check("BUILD_ID is 2026.12.10-306", buildJs.includes('exports.BUILD_ID = "2026.12.10-306"'));
check("shell stamp matches", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.10-306"'));

console.log("== architecture (static): the gate ==");
const gStart = routerJs.indexOf('seg[0] === "rosterpage"');
const gSlice = gStart >= 0 ? routerJs.slice(gStart - 40, gStart + 700) : "";
check("rosterpage handler found", gSlice.length > 300, `len=${gSlice.length}`);
check("handler answers 404 with the branded not-found page", gSlice.includes("statusCode: 404") && gSlice.includes("buildRosterNotFoundHtml()"));
check("handler never builds a roster (no members, no page, no momentum load)", !gSlice.includes("rosterMembers(") && !gSlice.includes("buildRosterPageHtml(") && !gSlice.includes("momentumContext()"));

console.log("== architecture (static): the -102 machinery stays, dormant ==");
check("roster builder still present", routerJs.includes("function rosterMembers(users, marketName, categoryName, momentum)"));
check("roster page renderer still exported", fs.readFileSync(path.join(ROOT, "netlify/functions/lib/profile-meta.js"), "utf8").includes("function buildRosterPageHtml("));
check("sitemap roster paths still computed by the dormant machinery", routerJs.includes("function qualifyingRosterPaths(users)"));
check("the -305 local-list gate is untouched", routerJs.includes('if (seg[0] === "public" && seg[1] === "local-list" && seg.length === 2)') && routerJs.includes('return json(404, { error: "Not found." }, cors);'));

// ---------- live fixture server ----------
const DB = fs.mkdtempSync("/tmp/signl-build306-") + "/db.json";
const PW = "verify-build306-pass";
const SALT = "verifybuild306salt";
const HASH = crypto.scryptSync(PW, SALT, 64).toString("hex");
const nowMs = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const HANDLES = [];
{
  const seed = {};
  const mk = (id, over) => {
    const u = Object.assign({ id, role: "creator", email: `${id}@fixtures.dev`, name: `Fixture ${id}`, passwordHash: HASH, passwordSalt: SALT, status: "approved", market: "Virginia Beach", city: "Virginia Beach", createdAt: iso(nowMs - 20 * 86400000), updatedAt: iso(nowMs), tester: false,
      creator: { handle: id, categories: ["Food & Drink"], audienceStack: { instagram: 7000 }, totalAudience: 7000, localAudiencePct: 50, publicPage: true, neighborhood: "Oceanfront", streets: [], charter: false } }, over);
    seed[`user:${u.id}`] = u; seed[`email:${u.email}`] = { userId: u.id };
  };
  // Six approved, complete, opted-in Virginia Beach creators:
  // one MORE than the old ROSTER_MIN of 5, so pre--306 this
  // market's roster page rendered with all six cards.
  for (let i = 1; i <= 6; i++) { const id = `vbfx306n${i}`; HANDLES.push(id); mk(id); }
  fs.writeFileSync(DB, JSON.stringify(seed));
}

const PORT = 9316;
const BASE = `http://127.0.0.1:${PORT}`;
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, SIGNL_SWEEP_TOKEN: "suite-sweep-token-306" };
for (const k of ["SIG_AI_API_KEY", "SIG_AI_BASE_URL", "OPENAI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY", "MAGGIE_AI_ENABLED", "NETLIFY_BLOBS_SITE_ID", "NETLIFY_BLOBS_TOKEN"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  for (let i = 0; i < 120; i++) { try { const r = await fetch(BASE + "/api/boot"); if (r.status < 500) break; } catch (e) {} await sleepMs(250); }

  console.log("== behavior (live fixture): the fixture roster qualifies under the old rule ==");
  const sm = await fetch(BASE + "/sitemap.xml");
  const smBody = await sm.text();
  check("sitemap (dormant machinery) still lists /roster/virginia-beach for the fixture", sm.status === 200 && smBody.includes("/roster/virginia-beach"), `${sm.status}`);

  console.log("== behavior (live fixture): dark for every market ==");
  for (const [label, p] of [["Virginia Beach (over old threshold)", "/roster/virginia-beach"], ["Virginia Beach category cell", "/roster/virginia-beach/food-and-drink"], ["Nashville", "/roster/nashville"], ["Miami", "/roster/miami"], ["Fayetteville", "/roster/fayetteville"], ["bogus market", "/roster/not-a-real-market-zzz"], ["no market segment", "/roster/"]]) {
    const r = await fetch(BASE + p);
    const body = await r.text();
    const leaked = HANDLES.find((h) => body.includes(h) || body.includes(`@${h}`));
    check(`${label}: 404 branded page, no creator data`, r.status === 404 && body.includes("not public yet") && !leaked && !body.includes("Fixture vbfx306"), `${r.status} leaked=${leaked || "none"} ${body.slice(0, 80)}`);
  }

  console.log("== behavior (live fixture): unrelated routes untouched ==");
  const totals = await fetch(BASE + "/api/public/totals");
  const totalsBody = await totals.text();
  check("GET /api/public/totals still 200 with aggregate counts only", totals.status === 200 && totalsBody.includes('"creators"') && !HANDLES.some((h) => totalsBody.includes(h)), `${totals.status}`);
  const ll = await fetch(BASE + "/api/public/local-list?market=Virginia%20Beach");
  check("GET /api/public/local-list still dark (-305 gate intact)", ll.status === 404, `${ll.status}`);
  const home = await fetch(BASE + "/");
  const homeBody = await home.text();
  check("app shell still serves with the -306 stamp", home.status === 200 && homeBody.includes("2026.12.10-306"), `${home.status}`);
  const prof = await fetch(BASE + "/api/c/" + HANDLES[0]);
  check("book-me API for an approved public creator still resolves (not darkened)", prof.status === 200, `${prof.status}`);
} finally {
  server.kill("SIGKILL");
}

console.log(`\nBuild -306 verification: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
