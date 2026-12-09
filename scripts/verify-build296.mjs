#!/usr/bin/env node
// Build -296 verification — the -294 "Claims & signups" section is
// REMOVED whole from Admin Home (Jeff, 2026-12-09: "Remove that
// whole section"). Asserts:
//   A. Source pins: stamp -296; the section markup is GONE from
//      app.js (no title, no ah294 grid, no claimsSection in the
//      Admin Home return); the shared claims definition and every
//      other surface that reads it (grid Claims today card, Next
//      Steps line, sigdata claimsToday, Admin Stats claimsByDay,
//      server claims294 block) are UNTOUCHED.
//   B. Unit: claimsSignups294 still returns the -294 numbers on
//      the boundary fixture (definition unchanged by -296).
//   C. Fixture server: home-summary still carries claims294 whose
//      totals EXACTLY equal /api/public/totals (the block the
//      surviving surfaces read is intact).
//   D. Bootstrap has no live market.
// Run: node scripts/verify-build296.mjs
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const auth = require("../netlify/functions/lib/auth.js");
const router = require("../netlify/functions/lib/router.js");
const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const PORT = 8996;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_EMAIL = "admin@signl.test";
const ADMIN_PASSWORD = "fixture-admin-pass-123";
const PW = "fixture-pass-123";

let passed = 0, failed = 0; const fails = [];
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`  ok - ${name}`); }
  else { failed++; fails.push(name); console.error(`FAIL - ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}
function client() {
  const jar = new Map();
  return async function call(method, p, body, headers = {}) {
    const h = { ...headers };
    if (body) h["Content-Type"] = "application/json";
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) h.Cookie = cookie;
    const res = await fetch(BASE + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
    const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const sc of setCookies) { const pair = sc.split(";")[0]; const i = pair.indexOf("="); if (i > -1) { const k = pair.slice(0, i).trim(); const v = pair.slice(i + 1).trim(); if (v) jar.set(k, v); else jar.delete(k); } }
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
    return { status: res.status, data };
  };
}
async function waitUp() {
  for (let i = 0; i < 60; i++) { try { const r = await fetch(`${BASE}/api/bootstrap`); if (r.ok) return true; } catch (e) {} await new Promise((r) => setTimeout(r, 250)); }
  return false;
}

console.log("== A. source pins: section gone, definition + other surfaces intact ==");
const buildJs = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const routerJs = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
const sigdataJs = fs.readFileSync(path.join(root, "netlify/functions/lib/sigdata.js"), "utf8");
check("BUILD_ID is 2026.12.09-298", buildJs.includes('exports.BUILD_ID = "2026.12.09-298"'));
check("shell stamp is 2026.12.09-298 x5", (indexHtml.match(/2026\.12\.09-298/g) || []).length >= 5);
check("client: 'Claims & signups' section title is GONE", !appJs.includes("Claims &amp; signups"));
check("client: no ah294 grid/cells render anywhere in app.js", !appJs.includes("ah294-grid") && !appJs.includes("ah294-cell") && !appJs.includes('data-ah294='));
check("client: no claimsSection variable remains", !appJs.includes("claimsSection"));
check("client: Admin Home return is cards + chart + race (no section slot)", appJs.includes("return cards + chart + race;"));
check("client: -296 removal note present at the old section site", appJs.includes("Build -298 (Jeff, 2026-12-09): the -294 \"Claims & signups\""));
check("client: grid's own Claims today card UNTOUCHED", appJs.includes('data-ah288="claimsToday"') && appJs.includes("creator pages claimed so far today"));
check("client: Next Steps still prefers apps.claims294 (-295 fix intact)", appJs.includes('const n294 = apps.claims294.claimsToday;') && appJs.includes("apps.claims294.claimsTodayByMarket"));
check("client: counts.claimsToday still prefers the server block", appJs.includes('if (apps.claims294 && typeof apps.claims294.claimsToday === "number") c.claimsToday = apps.claims294.claimsToday;'));
check("client: adapter still rides claims294 on apps", appJs.includes("claims294: s && s.claims294 ? s.claims294 : null"));
check("server: claimsSignups294 + ET bounds UNTOUCHED", routerJs.includes("function claimsSignups294") && routerJs.includes("function etDayBounds294") && routerJs.includes("const pub = localFollowersByPlatform(users);"));
check("server: refresh slice still carries claims294", routerJs.includes("claims294: claimsSignups294(scoped)"));
check("server: console grounding line still uses claimsSignups294", routerJs.includes("const claimsToday = claimsSignups294(all).claimsToday;"));
check("server: Admin Stats claimsByDay still on the ONE definition", routerJs.includes("const day = etDateStr294(t);") && routerJs.includes("claimsByDay"));
check("server: sigdata claimsToday still on the ONE definition", sigdataJs.includes("Build -294: claimsToday adopts the ONE claims definition"));

console.log("== B. unit: the shared definition is unchanged ==");
const NOW = Date.parse("2026-12-09T17:00:00.000Z");
const mk = (id, status, createdAt, extra = {}) => ({ id, role: "creator", status, createdAt, creator: { audienceStack: { instagram: 100 }, platformLocalPct: { instagram: 50 } }, ...extra });
const unitUsers = [
  mk("u1", "approved", "2026-12-09T00:30:00Z"),
  mk("u2", "pending", "2026-12-09T04:30:00Z"),
  mk("u3", "pending", "2026-12-09T05:30:00Z"),
  mk("u4", "rejected", "2026-12-09T15:00:00Z"),
  mk("u5", "approved", "2026-12-08T15:00:00Z"),
  mk("u6", "approved", "2026-12-09T15:00:00Z", { tester: true }),
  { id: "u7", role: "business", status: "approved", createdAt: "2026-12-09T15:00:00Z" },
  mk("u8", "approved", "2026-12-09T02:00:00Z"),
];
const unit = router.claimsSignups294(unitUsers, NOW);
check("claimsToday = 1 (same as -294/-295)", unit.claimsToday === 1, JSON.stringify(unit));
check("totalClaims = 5, totalSignups === totalClaims", unit.totalClaims === 5 && unit.totalSignups === 5, JSON.stringify(unit));
check("totalFollowers = 500, localFollowers = 250", unit.totalFollowers === 500 && unit.localFollowers === 250, JSON.stringify(unit));

console.log("== C. fixture server: home-summary block == public totals ==");
const nowB = router.etDayBounds294(Date.now());
const at = (ms) => new Date(ms).toISOString();
const TS_OLD = "2026-08-01T12:00:00.000Z";
function pwUser(partial) {
  const { salt, hash } = auth.hashPassword(PW);
  return { status: "approved", tester: false, market: "Virginia Beach", createdAt: TS_OLD, updatedAt: TS_OLD, creator: null, business: null, partner: null, passwordSalt: salt, passwordHash: hash, ...partial };
}
const stack = (n, pct) => ({ audienceStack: { instagram: n }, platformLocalPct: { instagram: pct } });
const seedUsers = [
  pwUser({ id: "c-a", role: "creator", email: "a@fixtures.dev", name: "A", status: "pending", createdAt: at(nowB.start + 30 * 60000), creator: { handle: "a", ...stack(200, 50) } }),
  pwUser({ id: "c-b", role: "creator", email: "b@fixtures.dev", name: "B", status: "rejected", createdAt: at(nowB.start + 10 * 3600000), creator: { handle: "b", ...stack(300, 50) } }),
  pwUser({ id: "c-c", role: "creator", email: "c@fixtures.dev", name: "C", status: "approved", createdAt: at(nowB.start - 30 * 60000), creator: { handle: "c", ...stack(100, 50) } }),
  pwUser({ id: "c-d", role: "creator", email: "d@fixtures.dev", name: "D", status: "approved", createdAt: at(nowB.start - 5.5 * 3600000), creator: { handle: "d", ...stack(400, 25) } }),
  pwUser({ id: "c-e", role: "creator", email: "e@fixtures.dev", name: "E", status: "approved", tester: true, createdAt: at(nowB.start + 3600000), creator: { handle: "e", ...stack(999, 50) } }),
  pwUser({ id: "c-f", role: "business", email: "f@fixtures.dev", name: "F", status: "approved", createdAt: at(nowB.start + 3600000), business: { businessName: "F" } }),
];
const DB = path.join(os.tmpdir(), `signl-verify-build296-${Date.now()}.json`);
const seed = {};
for (const u of seedUsers) { seed[`user:${u.id}`] = u; seed[`email:${u.email}`] = { userId: u.id }; }
fs.writeFileSync(DB, JSON.stringify(seed));
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], {
  cwd: root,
  env: { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, ADMIN_EMAIL, ADMIN_PASSWORD, APP_URL: BASE, SIGNL_TEST_ALLOW_BUSINESS: "1", SIGNL_MAIL_STUB: "1" },
  stdio: ["ignore", "pipe", "pipe"],
});
server.stderr.on("data", (d) => process.stderr.write("[server] " + d));
try {
  check("dev server comes up", await waitUp());
  const admin = client();
  const al = await admin("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  check("admin logs in", al.status === 200, JSON.stringify(al.data).slice(0, 200));
  const anon = client();
  const totals = await anon("GET", "/api/public/totals");
  check("public totals over fixture = {creators:3,totalFollowers:700,localFollowers:250}", totals.status === 200 && totals.data.creators === 3 && totals.data.totalFollowers === 700 && totals.data.localFollowers === 250, JSON.stringify(totals.data));
  const hs = await admin("GET", "/api/admin/home-summary");
  const cs = hs.data && hs.data.claims294;
  check("home-summary STILL carries claims294 (surviving surfaces read it)", hs.status === 200 && !!cs, JSON.stringify(hs.data).slice(0, 300));
  if (cs) {
    check("claimsToday = 1", cs.claimsToday === 1, JSON.stringify(cs));
    check("block totals EXACTLY equal /api/public/totals", cs.totalSignups === totals.data.creators && cs.totalFollowers === totals.data.totalFollowers && cs.localFollowers === totals.data.localFollowers, `block=${JSON.stringify(cs)} totals=${JSON.stringify(totals.data)}`);
  }
  const boot = await anon("GET", "/api/bootstrap");
  check("D: bootstrap has zero live markets", boot.status === 200 && !(boot.data.markets || []).some((m) => m.live), JSON.stringify((boot.data.markets || []).filter((m) => m.live)));
} finally {
  server.kill("SIGTERM");
}
console.log(`\nverify-build298: ${passed} passed, ${failed} failed${fails.length ? " — FAILS: " + fails.join(" | ") : ""}`);
process.exit(failed ? 1 : 0);
