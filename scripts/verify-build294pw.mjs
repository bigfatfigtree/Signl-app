#!/usr/bin/env node
// Build -294pw verification — Admin "Set login password" for
// partner accounts (Jeff, 2026-12-09). Asserts:
//   A. Source pins (stamp, route, UI button + function, and the
//      set-password route body contains no email call at all).
//   B. Non-admin callers are rejected (anonymous + a signed-in
//      creator), and a short password is rejected.
//   C. Admin sets a partner's password: the new password signs
//      in through the real login route and opens the partner
//      console; the old password no longer signs in.
//   D. NO email is emitted by the set action (the store's email
//      event count is identical before and after).
//   E. The partner's existing session is revoked by the set.
//   F. Password only: the partner record (markets, share, code,
//      deal, brand) is byte-identical before and after.
//   G. Regressions: demo-ca and the original USD Demo Media
//      Group still seed, take a password through the NEW action,
//      sign in and render their consoles; the public totals
//      fence is unchanged; no market is live in bootstrap.
// Run: node scripts/verify-build294pw.mjs
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const auth = require("../netlify/functions/lib/auth.js");
const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const PORT = 8994;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_EMAIL = "admin@signl.test";
const ADMIN_PASSWORD = "<redacted>";
const VT = "fixture-verify-token-294pw";
const OLD_PW = "fixture-old-pass-294";
const NEW_PW = "fixture-new-pass-294";
const TS = "2026-08-01T12:00:00.000Z";
const STAMP = "2026.12.09-294";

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

console.log("== source pins ==");
const buildJs = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const routerJs = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
check(`BUILD_ID is ${STAMP}`, buildJs.includes(`exports.BUILD_ID = "${STAMP}"`));
check(`shell stamp is ${STAMP} x5`, (indexHtml.match(new RegExp(STAMP.replace(/\./g, "\\."), "g")) || []).length >= 5);
check("admin route POST /admin/partners/:id/set-password exists", routerJs.includes('seg[3] === "set-password"'));
const routeStart = routerJs.indexOf('seg[3] === "set-password"');
const routeBlock = routerJs.slice(Math.max(0, routeStart - 2000), routeStart + 1500);
check("set-password route reuses the reset machinery (issuePasswordResetToken + handleReset)", routeBlock.includes("issuePasswordResetToken(target)") && routeBlock.includes("handleReset("));
check("set-password route sends NO email (no deliverEmail/sendEmail in its block)", !routeBlock.includes("deliverEmail") && !routeBlock.includes("sendEmail"));
check("Admin UI: partner card carries the Set login password field + button", appJs.includes('id="pt-pw-${p.id}"') && appJs.includes("adminSetPartnerPassword('${p.id}')") && appJs.includes("Set login password"));
check("Admin UI: adminSetPartnerPassword posts ONLY the password to its own endpoint", appJs.includes("`/admin/partners/${id}/set-password`, { password }"));

console.log("== seeded store ==");
const DB = path.join(os.tmpdir(), `signl-verify-build294pw-${Date.now()}.json`);
function pwUser(partial, pw) {
  const { salt, hash } = auth.hashPassword(pw || OLD_PW);
  return { status: "approved", tester: false, market: "Virginia Beach", createdAt: TS, updatedAt: TS, reviewedAt: TS, termsVersion: "2026-10-19", termsAcceptedAt: TS, creator: null, business: null, partner: null, passwordSalt: salt, passwordHash: hash, ...partial };
}
const seed = {};
const realCreator = pwUser({ id: "creator-real-294pw", role: "creator", email: "real@fixtures.dev", name: "Real Creator", creator: { handle: "realcreator", totalAudience: 3000, audienceStack: { instagram: 3000 }, tierBand: "Locals", localAudiencePct: 50, profileComplete: true } });
const partnerUser = pwUser({ id: "partner-fixture-294pw", role: "partner", email: "partner@fixtures.dev", name: "Fixture Media", partner: { code: "fixture-media", name: "Fixture Media", type: "media", contactName: "Fi Fixture", markets: ["Virginia Beach"], sharePct: 65, status: "active", agreementStatus: "unsigned", demo: false } });
for (const u of [realCreator, partnerUser]) { seed[`user:${u.id}`] = u; seed[`email:${u.email}`] = { userId: u.id }; }
fs.writeFileSync(DB, JSON.stringify(seed));
const readDb = () => JSON.parse(fs.readFileSync(DB, "utf8"));
const emailEventCount = () => Object.values(readDb()).filter((v) => v && typeof v.type === "string" && v.type.includes("email")).length;

const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], {
  cwd: root,
  env: { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, ADMIN_EMAIL, ADMIN_PASSWORD, APP_URL: BASE, SIGNL_TEST_ALLOW_BUSINESS: "1", SIGNL_MAIL_STUB: "1", SIGNL_VERIFY_TOKEN: VT },
  stdio: ["ignore", "pipe", "pipe"],
});
server.stderr.on("data", (d) => process.stderr.write("[server] " + d));

try {
  check("dev server comes up", await waitUp());
  const admin = client();
  const al = await admin("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  check("admin logs in", al.status === 200, JSON.stringify(al.data).slice(0, 200));
  const anon = client();
  const totalsPre = await anon("GET", "/api/public/totals");
  check("pre totals respond", totalsPre.status === 200, JSON.stringify(totalsPre.data).slice(0, 200));
  const stripAsOf = (t) => { const c = { ...t }; delete c.asOf; return JSON.stringify(c); };

  // Partner signs in with the OLD password first, so the set has
  // a live session to revoke.
  const partnerOld = client();
  const oldLogin = await partnerOld("POST", "/api/auth/login", { email: "partner@fixtures.dev", password: OLD_PW });
  check("partner signs in with the old password before the set", oldLogin.status === 200, JSON.stringify(oldLogin.data).slice(0, 200));
  const preSummary = await partnerOld("GET", "/api/partner/summary");
  check("partner console answers before the set", preSummary.status === 200, `${preSummary.status}`);

  const partnerBefore = JSON.stringify(readDb()[`user:${partnerUser.id}`].partner);
  const emailsBefore = emailEventCount();

  console.log("== authorization ==");
  const anonSet = await anon("POST", `/api/admin/partners/${partnerUser.id}/set-password`, { password: NEW_PW });
  check("B: anonymous caller is rejected (401/403)", anonSet.status === 401 || anonSet.status === 403, `${anonSet.status}`);
  const creatorClient = client();
  await creatorClient("POST", "/api/auth/login", { email: "real@fixtures.dev", password: OLD_PW });
  const creatorSet = await creatorClient("POST", `/api/admin/partners/${partnerUser.id}/set-password`, { password: NEW_PW });
  check("B: signed-in non-admin (creator) is rejected (401/403)", creatorSet.status === 401 || creatorSet.status === 403, `${creatorSet.status}`);
  const shortSet = await admin("POST", `/api/admin/partners/${partnerUser.id}/set-password`, { password: "short" });
  check("B: a short password is rejected (400)", shortSet.status === 400, `${shortSet.status} ${JSON.stringify(shortSet.data).slice(0, 150)}`);
  const wrongRole = await admin("POST", `/api/admin/partners/${realCreator.id}/set-password`, { password: NEW_PW });
  check("B: set-password on a non-partner account 404s", wrongRole.status === 404, `${wrongRole.status}`);

  console.log("== the set ==");
  const set = await admin("POST", `/api/admin/partners/${partnerUser.id}/set-password`, { password: NEW_PW });
  check("C: admin set-password returns 200 + the partner email", set.status === 200 && set.data.ok === true && set.data.email === "partner@fixtures.dev", JSON.stringify(set.data).slice(0, 250));
  check("D: no email event was emitted by the set action", emailEventCount() === emailsBefore, `before=${emailsBefore} after=${emailEventCount()}`);
  const dbAfter = readDb();
  check("D: no live reset token is left behind for the partner (consumed by the set)", !dbAfter[`pwreset-user:${partnerUser.id}`] && !Object.entries(dbAfter).some(([k, v]) => k.startsWith("pwreset:") && v && v.userId === partnerUser.id));
  check("F: partner record fields are byte-identical after the set (password only)", JSON.stringify(dbAfter[`user:${partnerUser.id}`].partner) === partnerBefore);
  check("F: an audit event records the admin set", Object.values(dbAfter).some((v) => v && v.type === "admin_set_partner_password" && v.subjectId === partnerUser.id));

  const afterSummary = await partnerOld("GET", "/api/partner/summary");
  check("E: the partner's pre-set session is revoked (old session no longer authenticates)", afterSummary.status === 401 || afterSummary.status === 403, `${afterSummary.status}`);
  const oldRetry = await client()("POST", "/api/auth/login", { email: "partner@fixtures.dev", password: OLD_PW });
  check("C: the old password no longer signs in", oldRetry.status === 401 || oldRetry.status === 400, `${oldRetry.status}`);
  const partnerNew = client();
  const newLogin = await partnerNew("POST", "/api/auth/login", { email: "partner@fixtures.dev", password: NEW_PW });
  check("C: the new password signs in through the real login route", newLogin.status === 200, JSON.stringify(newLogin.data).slice(0, 200));
  const newSummary = await partnerNew("GET", "/api/partner/summary");
  check("C: the partner console renders for the new login", newSummary.status === 200 && newSummary.data.partner && newSummary.data.partner.code === "fixture-media", `${newSummary.status}`);

  console.log("== regressions ==");
  for (const [route, email, label] of [
    ["demo", "jeff+partnerdemo@magpielocal.com", "original USD Demo Media Group"],
    ["demo-ca", "jeff+partnerdemoca@magpielocal.com", "demo-ca"],
  ]) {
    const seeded = await admin("POST", `/api/admin/partners/${route}`);
    check(`G: ${label} still seeds`, seeded.status === 200 && seeded.data.partner && !!seeded.data.partner.id, JSON.stringify(seeded.data).slice(0, 200));
    const pid = seeded.data.partner.id;
    const setPw = await admin("POST", `/api/admin/partners/${pid}/set-password`, { password: "demo-set-pass-294pw" });
    check(`G: ${label} takes a password through the NEW action`, setPw.status === 200 && setPw.data.ok === true, JSON.stringify(setPw.data).slice(0, 200));
    const c = client();
    const li = await c("POST", "/api/auth/login", { email, password: "demo-set-pass-294pw" });
    const sum = await c("GET", "/api/partner/summary");
    check(`G: ${label} signs in and its console renders`, li.status === 200 && sum.status === 200, `login=${li.status} summary=${sum.status}`);
  }
  const totalsPost = await anon("GET", "/api/public/totals");
  check("G: /api/public/totals identical pre/post (asOf aside)", stripAsOf(totalsPre.data) === stripAsOf(totalsPost.data), `pre=${JSON.stringify(totalsPre.data)} post=${JSON.stringify(totalsPost.data)}`);
  const boot = await anon("GET", "/api/bootstrap");
  check("G: no market live in bootstrap", !JSON.stringify(boot.data).includes('"marketLive":true'));
} finally {
  server.kill("SIGTERM");
}
console.log(`\nverify-build294pw: ${passed} passed, ${failed} failed`);
if (fails.length) console.log("fails:", fails.join(" | "));
process.exit(failed ? 1 : 0);
