#!/usr/bin/env node
// Build -294 verification — Admin Home "Claims & signups" section.
// Asserts:
//   A. Source pins (stamp, server block wiring in refresh +
//      fallback + GET payload, client section + card source).
//   B. Unit: claimsSignups294 / etDayBounds294 against the brief's
//      ET-boundary cases (Dec = EST, UTC-5), tester fence, and the
//      corrected definition (the claim IS the signup: approved|
//      pending only — a rejected record counts NOWHERE; claims ==
//      signups by construction), DST day lengths, the 02:00 UTC =
//      21:00 ET previous-day fixture, and sigdata's claimsToday
//      returning the identical number on the same fixture.
//   C. Fixture server: GET /api/admin/home-summary (cold-path
//      fallback, no stored summary) carries claims294 whose
//      totals EXACTLY equal GET /api/public/totals over the same
//      store, with the same boundary records relative to the real
//      ET today.
//   D. Bootstrap has no live market.
// Run: node scripts/verify-build294.mjs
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
const PORT = 8994;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_EMAIL = "admin@signl.test";
const ADMIN_PASSWORD = "admin-pass-123";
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

console.log("== A. source pins ==");
const buildJs = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const routerJs = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
check("BUILD_ID is 2026.12.09-294", buildJs.includes('exports.BUILD_ID = "2026.12.09-294"'));
check("shell stamp is 2026.12.09-294 x5", (indexHtml.match(/2026\.12\.09-294/g) || []).length >= 5);
check("server: claimsSignups294 defined with ET bounds + localFollowersByPlatform reuse", routerJs.includes("function claimsSignups294") && routerJs.includes("function etDayBounds294") && routerJs.includes("const pub = localFollowersByPlatform(users);"));
check("server: refresh slice carries claims294", routerJs.includes("claims294: claimsSignups294(scoped)"));
check("server: GET payload serves entry.claims294", routerJs.includes("claims294: entry.claims294 || null"));
const sigdataJs = fs.readFileSync(path.join(root, "netlify/functions/lib/sigdata.js"), "utf8");
check("server: sigdata claimsToday adopts the ONE definition (ET day + approved|pending gate)", sigdataJs.includes("Build -294: claimsToday adopts the ONE claims definition") && !sigdataJs.includes('const claimsToday = realCreators.filter((u) => String(u.createdAt || "").startsWith(today)).length;'));
check("server: console grounding line uses claimsSignups294", routerJs.includes("const claimsToday = claimsSignups294(all).claimsToday;"));
check("server: Admin Stats claimsByDay buckets by ET day over the ONE population", routerJs.includes("const day = etDateStr294(t);") && routerJs.includes("claimsByDay"));
check("client: Claims & signups section in adminHome288Html", appJs.includes("Claims &amp; signups") && appJs.includes('data-ah294="claimsToday"') && appJs.includes('data-ah294="totalFollowers"'));
check("client: section inserted directly below the grid (cards + claimsSection + chart)", appJs.includes("return cards + claimsSection + chart + race;"));
check("client: counts.claimsToday prefers the server block", appJs.includes('if (apps.claims294 && typeof apps.claims294.claimsToday === "number") c.claimsToday = apps.claims294.claimsToday;'));
check("client: adapter rides claims294 on apps", appJs.includes("claims294: s && s.claims294 ? s.claims294 : null"));
check("client: Total followers card prints the FULL number (toLocaleString, not fmtNum compact; sub = local followers)", appJs.includes('${fmtFull294(cs294.totalFollowers)}') && appJs.includes('${fmtFull294(cs294.localFollowers)} local followers') && appJs.includes('const fmtFull294 = (n) => Number(n || 0).toLocaleString("en-US");'));

console.log("== B. unit: ET boundaries (brief's exact cases, now = 2026-12-09 ET) ==");
const NOW = Date.parse("2026-12-09T17:00:00.000Z"); // Dec 9, 12:00 EST
const b = router.etDayBounds294(NOW);
check("ET day 2026-12-09 starts 05:00Z (EST, UTC-5)", new Date(b.start).toISOString() === "2026-12-09T05:00:00.000Z", new Date(b.start).toISOString());
check("ET day 2026-12-09 ends 2026-12-10T05:00:00Z", new Date(b.end).toISOString() === "2026-12-10T05:00:00.000Z", new Date(b.end).toISOString());
const mk = (id, status, createdAt, extra = {}) => ({ id, role: "creator", status, createdAt, creator: { audienceStack: { instagram: 100 }, platformLocalPct: { instagram: 50 } }, ...extra });
const unitUsers = [
  mk("u1", "approved", "2026-12-09T00:30:00Z"), // Dec 8 19:30 ET — NOT today
  mk("u2", "pending", "2026-12-09T04:30:00Z"),  // Dec 8 23:30 ET — NOT today
  mk("u3", "pending", "2026-12-09T05:30:00Z"),  // Dec 9 00:30 ET — today
  mk("u4", "rejected", "2026-12-09T15:00:00Z"), // today but rejected — counts NOWHERE (claim is the signup)
  mk("u5", "approved", "2026-12-08T15:00:00Z"), // yesterday, totals only
  mk("u6", "approved", "2026-12-09T15:00:00Z", { tester: true }), // tester — excluded everywhere
  { id: "u7", role: "business", status: "approved", createdAt: "2026-12-09T15:00:00Z" }, // not a creator
  mk("u8", "approved", "2026-12-09T02:00:00Z"), // 02:00 UTC = Dec 8 21:00 ET — ET-yesterday, NOT today (UTC day != ET day)
];
const unit = router.claimsSignups294(unitUsers, NOW);
check("claimsToday = 1 (only the 05:30Z pending; 00:30Z, 04:30Z and 02:00Z are all Dec 8 ET)", unit.claimsToday === 1, JSON.stringify(unit));
check("signupsToday === claimsToday (one definition, one population)", unit.signupsToday === unit.claimsToday, JSON.stringify(unit));
check("totalClaims = 5 (approved+pending non-tester creators: u1,u2,u3,u5,u8)", unit.totalClaims === 5, JSON.stringify(unit));
check("totalSignups === totalClaims", unit.totalSignups === unit.totalClaims, JSON.stringify(unit));
check("totalFollowers = 500 (signed-up population only, tester + rejected out)", unit.totalFollowers === 500, JSON.stringify(unit));
check("localFollowers = 250 (per-platform 50% of 500)", unit.localFollowers === 250, JSON.stringify(unit));
check("etDate reported as 2026-12-09", unit.etDate === "2026-12-09", unit.etDate);
check("etDateStr294: 2026-12-10T02:00Z is Dec 9 ET (21:00 ET)", router.etDateStr294(Date.parse("2026-12-10T02:00:00Z")) === "2026-12-09");
check("etDateStr294: 2026-12-09T02:00Z is Dec 8 ET (21:00 ET)", router.etDateStr294(Date.parse("2026-12-09T02:00:00Z")) === "2026-12-08");
const sigdata = require("../netlify/functions/lib/sigdata.js");
const sigFacts = sigdata.buildAdminFacts({ users: unitUsers, offers: [], bookings: [], posts: [], partners: [], marketFlags: {}, marketNames: [], isTester: (u) => !!u.tester, profileCompleteOf: () => false, businessAccessState: () => "founding", planNameOf: () => "No plan picked", now: NOW });
check("sigdata claimsToday === section claimsToday === Admin Home card number (1) on the same fixture", sigFacts.creators.claimsToday === unit.claimsToday, `sig=${sigFacts.creators.claimsToday} block=${unit.claimsToday}`);
const spring = router.etDayBounds294(Date.parse("2026-03-08T12:00:00Z"));
check("DST spring-forward day is 23h (05:00Z -> 04:00Z)", spring.end - spring.start === 23 * 3600000, `${spring.start}..${spring.end}`);
const fall = router.etDayBounds294(Date.parse("2026-11-01T12:00:00Z"));
check("DST fall-back day is 25h (04:00Z -> 05:00Z)", fall.end - fall.start === 25 * 3600000, `${fall.start}..${fall.end}`);

console.log("== C. fixture server: home-summary block == public totals ==");
// Records relative to the REAL ET today, built from the server's
// own bounds so the battery is date-independent.
const nowB = router.etDayBounds294(Date.now());
const at = (ms) => new Date(ms).toISOString();
const TS_OLD = "2026-08-01T12:00:00.000Z";
function pwUser(partial) {
  const { salt, hash } = auth.hashPassword(PW);
  return { status: "approved", tester: false, market: "Virginia Beach", createdAt: TS_OLD, updatedAt: TS_OLD, creator: null, business: null, partner: null, passwordSalt: salt, passwordHash: hash, ...partial };
}
const stack = (n, pct) => ({ audienceStack: { instagram: n }, platformLocalPct: { instagram: pct } });
const seedUsers = [
  pwUser({ id: "c-a", role: "creator", email: "a@fixtures.dev", name: "A", status: "pending", createdAt: at(nowB.start + 30 * 60000), creator: { handle: "a", ...stack(200, 50) } }), // today 00:30 ET
  pwUser({ id: "c-b", role: "creator", email: "b@fixtures.dev", name: "B", status: "rejected", createdAt: at(nowB.start + 10 * 3600000), creator: { handle: "b", ...stack(300, 50) } }), // today but rejected — counts nowhere
  pwUser({ id: "c-c", role: "creator", email: "c@fixtures.dev", name: "C", status: "approved", createdAt: at(nowB.start - 30 * 60000), creator: { handle: "c", ...stack(100, 50) } }), // yesterday 23:30 ET
  pwUser({ id: "c-d", role: "creator", email: "d@fixtures.dev", name: "D", status: "approved", createdAt: at(nowB.start - 5.5 * 3600000), creator: { handle: "d", ...stack(400, 25) } }), // yesterday evening ET
  pwUser({ id: "c-e", role: "creator", email: "e@fixtures.dev", name: "E", status: "approved", tester: true, createdAt: at(nowB.start + 3600000), creator: { handle: "e", ...stack(999, 50) } }), // tester today
  pwUser({ id: "c-f", role: "business", email: "f@fixtures.dev", name: "F", status: "approved", createdAt: at(nowB.start + 3600000), business: { businessName: "F" } }),
];
const DB = path.join(os.tmpdir(), `signl-verify-build294-${Date.now()}.json`);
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
  check("home-summary carries claims294 (fallback path)", hs.status === 200 && !!cs, JSON.stringify(hs.data).slice(0, 300));
  if (cs) {
    check("claimsToday = 1 (only today's pending; rejected counts nowhere)", cs.claimsToday === 1, JSON.stringify(cs));
    check("signupsToday === claimsToday", cs.signupsToday === cs.claimsToday, JSON.stringify(cs));
    check("totalClaims = 3 (A,C,D — rejected, tester + business excluded)", cs.totalClaims === 3, JSON.stringify(cs));
    const sigC = sigdata.buildAdminFacts({ users: seedUsers, offers: [], bookings: [], posts: [], partners: [], marketFlags: {}, marketNames: [], isTester: (u) => !!u.tester, profileCompleteOf: () => false, businessAccessState: () => "founding", planNameOf: () => "No plan picked", now: Date.now() });
    check("sigdata claimsToday === home-summary claimsToday on the server fixture", sigC.creators.claimsToday === cs.claimsToday, `sig=${sigC.creators.claimsToday} block=${cs.claimsToday}`);
    check("block totals EXACTLY equal /api/public/totals", cs.totalSignups === totals.data.creators && cs.totalFollowers === totals.data.totalFollowers && cs.localFollowers === totals.data.localFollowers, `block=${JSON.stringify(cs)} totals=${JSON.stringify(totals.data)}`);
    check("block etDate is the real ET today", cs.etDate === nowB.etDate, cs.etDate);
  }
  const boot = await anon("GET", "/api/bootstrap");
  check("D: bootstrap has zero live markets", boot.status === 200 && !(boot.data.markets || []).some((m) => m.live), JSON.stringify((boot.data.markets || []).filter((m) => m.live)));
} finally {
  server.kill("SIGTERM");
}
console.log(`\nverify-build294: ${passed} passed, ${failed} failed${fails.length ? " — FAILS: " + fails.join(" | ") : ""}`);
process.exit(failed ? 1 : 0);
