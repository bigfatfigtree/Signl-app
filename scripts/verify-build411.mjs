#!/usr/bin/env node
// verify-build411.mjs — Build -411: set-password links stay
// until they sign up (Jeff, 2026-12-15: "Approve it, links stay
// until they sign up").
//
//   1. issuePasswordResetToken gains opts.neverExpires: the
//      token record's expiresAt is null and handleReset treats
//      it as never-expiring. The token still dies on use. Every
//      default caller keeps the 60-minute TTL.
//   2. approveBizappSend409 mints with { neverExpires: true },
//      every per-account result gains a read-only linkState
//      (index presence + createdAt + the token record's
//      expiresAt + live; never the token or its hash), and a new
//      RELINK mode mints a fresh never-expiring link for an
//      already-approved invite-pending business, writing
//      nothing except the pwreset pair.
//   3. Drain fix: runApprovalFanout246 mints the business
//      set-password token ONLY after the final suppression
//      check (plan284b) passes, so a suppressed drain job can
//      no longer delete the link Jeff already emailed.
//
// SIGNL_RESET_TTL_MS is set short BEFORE the module loads (the
// verify-passwordreset.mjs pattern) so the default-TTL expiry
// path is exercised in seconds.
// Run: node scripts/verify-build411.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build411-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.SIGNL_TEST_ALLOW_BUSINESS = "1";
process.env.SIGNL_RESET_TTL_MS = "6000";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!411";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
process.env.SIGNL_SWEEP_TOKEN = "verify411-sweep-token";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const router = require("../netlify/functions/lib/router.js");
const auth = require("../netlify/functions/lib/auth.js");
const eventsLib = require("../netlify/functions/lib/events.js");
const { handler } = require("../netlify/functions/api.js");
const root = process.cwd();
const approve411 = router.__bizappForTest409.approveBizappSend409;

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}
const clone = (v) => JSON.parse(JSON.stringify(v));
const settle = (ms) => new Promise((r) => setTimeout(r, ms));
const snapshot = async () => JSON.stringify(await store.list(""));
const eventsFor = async (uid) => (await eventsLib.listEventsForSubject(uid, { limit: 100 })).events;
const pwresetKeys = async () => store.listKeys("pwreset");

function makeClient() {
  const jar = new Map();
  return async function api(method, p, body, extraHeaders) {
    const headers = Object.assign({ "Content-Type": "application/json" }, extraHeaders || {});
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const url = new URL(p, "http://localhost");
    const res = await handler({
      httpMethod: method, path: url.pathname, headers,
      queryStringParameters: Object.fromEntries(url.searchParams.entries()),
      body: body === undefined ? null : (typeof body === "string" ? body : JSON.stringify(body)), isBase64Encoded: false,
    });
    let data = null;
    try { data = JSON.parse(res.body); } catch (e) { data = res.body; }
    return { status: res.statusCode, data, headers: res.headers || {} };
  };
}
const anon = makeClient();

// --- A: source pins -------------------------------------------
console.log("== A: source pins ==");
const buildJs = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const routerSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");

check("BUILD_ID is 2026.12.15-411", buildJs.includes('exports.BUILD_ID = "2026.12.15-411"'));
check("shell stamp matches", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-411"') && (indexHtml.match(/2026\.12\.15-411/g) || []).length >= 5);
check("issuePasswordResetToken gains the opts param and the null-expiresAt write for neverExpires",
  routerSrc.includes("async function issuePasswordResetToken(targetUser, opts)")
  && routerSrc.includes("expiresAt: opts && opts.neverExpires === true ? null : new Date(Date.now() + RESET_TTL_MS).toISOString()"));
check("handleReset treats a null expiresAt as never-expiring (explicit guard)",
  routerSrc.includes("if (rec.expiresAt && Date.now() > Date.parse(rec.expiresAt))"));
const fnStart = routerSrc.indexOf("async function approveBizappSend409");
const fnSlice = routerSrc.slice(fnStart, routerSrc.indexOf("// Reconciliation:", fnStart));
check("approve-send mint passes { neverExpires: true } (approve + relink paths)",
  (fnSlice.match(/issuePasswordResetToken\(target, \{ neverExpires: true \}\)/g) || []).length === 2,
  String((fnSlice.match(/neverExpires/g) || []).length));
check("relink mode present in the function (wouldRelink / relinked / refusal reasons)",
  fnSlice.includes("const relink = !!(opts && opts.relink);") && fnSlice.includes("wouldRelink: true")
  && fnSlice.includes("relinked: true") && fnSlice.includes('reason: "not_approved"')
  && fnSlice.includes('reason: "not_invite_pending"'));
check("route passes relink through to approveBizappSend409",
  routerSrc.includes("const results = await approveBizappSend409(cleanIds409(b && b.userIds), { dryRun, relink: !!(b && b.relink) });"));
const drainStart = routerSrc.indexOf("async function runApprovalFanout246()");
const drainSlice = routerSrc.slice(drainStart, drainStart + 20000);
const planBIdx = drainSlice.indexOf("const plan284b = await approvalEmailPlan284(target.id);");
const drainMintIdx = drainSlice.indexOf("issuePasswordResetToken(target)");
const mailBuildSlice = drainSlice.slice(drainSlice.indexOf("let mail = null;"), drainSlice.indexOf("const stillMine"));
check("drain: the ONLY mint in runApprovalFanout246 sits AFTER the plan284b suppression check",
  drainMintIdx > -1 && planBIdx > -1 && drainMintIdx > planBIdx
  && drainMintIdx > drainSlice.indexOf("if (plan284b.suppressed)")
  && (drainSlice.match(/issuePasswordResetToken\(target\)/g) || []).length === 1,
  `mint=${drainMintIdx} planB=${planBIdx}`);
check("drain: the mail-build block no longer mints; it sets the defer flag instead",
  !mailBuildSlice.includes("issuePasswordResetToken") && mailBuildSlice.includes("deferBizappSetPassword411 = true"));
check("drain: the -402 pinned strings survive the restructure",
  drainSlice.includes("target.business.fromBizappId && target.invitePending")
  && drainSlice.includes("mailOpts = { setPasswordUrl: `${appBase}/?open=profile&reset=${token}` }"));
check("LOADER RULE: router point-get count still 619 (zero new point gets in the -411 code)",
  (routerSrc.match(/store\.get\(/g) || []).length === 619 && !fnSlice.includes("store.get("),
  String((routerSrc.match(/store\.get\(/g) || []).length));

// --- B: approve-send mints a never-expiring link --------------
console.log("== B: approve-send real run: never-expiring token, dies on use ==");
const convPw = auth.hashPassword("TempNobodyKnows!411");
await store.set("user:biz411-converted", {
  id: "biz411-converted", role: "business", email: "conv411@fixtures.dev", name: "Connie Converted",
  passwordSalt: convPw.salt, passwordHash: convPw.hash, status: "pending", tester: false,
  market: "Denver", city: "Denver", state: "CO", country: "United States", invitePending: true,
  createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
  business: { businessName: "Converted Fixture Biz 411", fromBizappId: "bizapp-411-a", accessState: "founding" },
});
await settle(60);
const real = await approve411(["biz411-converted"], { dryRun: false });
const r0 = real[0] || {};
const tokenMatch = String(r0.link || "").match(/\?open=profile&reset=([0-9a-f]{64})$/);
check("real run: approved with a set_password link", r0.approved === true && r0.linkType === "set_password" && !!tokenMatch, JSON.stringify(r0).slice(0, 300));
const pwrUserB = await store.get("pwreset-user:biz411-converted");
const tokRecB = pwrUserB ? await store.get(`pwreset:${pwrUserB.tokenHash}`) : null;
check("token record expiresAt is null (never expires)", !!tokRecB && tokRecB.expiresAt === null, JSON.stringify(tokRecB || {}));
check("result linkState: index present, live, expiresAt null, createdAt stamped, and NO token/hash exposed",
  !!r0.linkState && r0.linkState.indexPresent === true && r0.linkState.live === true
  && r0.linkState.expiresAt === null && !!r0.linkState.createdAt
  && !("tokenHash" in r0.linkState) && !("token" in r0.linkState)
  && !(pwrUserB && JSON.stringify(r0.linkState).includes(pwrUserB.tokenHash)),
  JSON.stringify(r0.linkState || {}));
const tokenB = tokenMatch[1];
const resetB = await anon("POST", "/api/auth/reset", { token: tokenB, password: "ConvertedNew!411" });
check("POST /api/auth/reset with the approve-send token succeeds (200)", resetB.status === 200 && !!resetB.data && resetB.data.ok === true, JSON.stringify(resetB.data).slice(0, 200));
const convAfterReset = await store.get("user:biz411-converted");
check("reset cleared invitePending on the user", !!convAfterReset && !convAfterReset.invitePending && !!convAfterReset.inviteAcceptedAt);
check("the token died on use: pwreset pair deleted",
  !(await store.get("pwreset-user:biz411-converted")) && !(await store.get(`pwreset:${pwrUserB.tokenHash}`)));
const resetB2 = await anon("POST", "/api/auth/reset", { token: tokenB, password: "ConvertedNew!411" });
check("a second reset POST with the same token is refused (400)", resetB2.status === 400, JSON.stringify(resetB2.data).slice(0, 200));

// --- C: default TTL intact; neverExpires survives it ----------
console.log("== C: default TTL still expires; a neverExpires token outlives it ==");
const forgotPw = auth.hashPassword("ForgotStart!411");
await store.set("user:biz411-forgot", {
  id: "biz411-forgot", role: "business", email: "forgot411@fixtures.dev", name: "Fred Forgot",
  passwordSalt: forgotPw.salt, passwordHash: forgotPw.hash, status: "approved", tester: false,
  market: "Denver", createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
  business: { businessName: "Forgot Fixture Biz", accessState: "founding" },
});
await store.set("email:forgot411@fixtures.dev", { userId: "biz411-forgot" });
await store.set("user:biz411-neverexp", {
  id: "biz411-neverexp", role: "business", email: "never411@fixtures.dev", name: "Nora Neverexp",
  passwordSalt: forgotPw.salt, passwordHash: forgotPw.hash, status: "approved", tester: false,
  market: "Denver", city: "Denver", state: "CO", country: "United States", invitePending: true,
  createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
  business: { businessName: "Neverexp Fixture Biz", fromBizappId: "bizapp-411-b", accessState: "founding" },
});
await settle(60);
const forgot = await anon("POST", "/api/auth/forgot", { email: "forgot411@fixtures.dev" });
check("forgot answers 200 and TEST_MODE echoes the default-TTL token", forgot.status === 200 && !!forgot.data && !!forgot.data.devResetToken, JSON.stringify(forgot.data).slice(0, 200));
const forgotIdx = await store.get("pwreset-user:biz411-forgot");
const forgotRec = forgotIdx ? await store.get(`pwreset:${forgotIdx.tokenHash}`) : null;
check("the forgot token record carries a real (non-null) expiresAt about one TTL out",
  !!forgotRec && typeof forgotRec.expiresAt === "string" && Date.parse(forgotRec.expiresAt) > Date.now() && Date.parse(forgotRec.expiresAt) <= Date.now() + 6000 + 5000,
  JSON.stringify(forgotRec || {}));
const relinkC = await approve411(["biz411-neverexp"], { dryRun: false, relink: true });
const rc = relinkC[0] || {};
const rcToken = String(rc.link || "").match(/reset=([0-9a-f]{64})/);
check("relink mints the neverExpires comparison token", rc.relinked === true && !!rcToken, JSON.stringify(rc).slice(0, 240));
console.log("  ... waiting out the 6s test TTL ...");
await settle(7000);
const expiredTry = await anon("POST", "/api/auth/reset", { token: forgot.data.devResetToken, password: "WhateverPass!411" });
check("the default-TTL token is refused after the TTL with the expired message",
  expiredTry.status === 400 && /expired/i.test((expiredTry.data && expiredTry.data.error) || ""), JSON.stringify(expiredTry.data).slice(0, 200));
const neverTry = await anon("POST", "/api/auth/reset", { token: rcToken[1], password: "NeverExpires!411" });
check("the neverExpires token still completes a reset after the TTL has passed",
  neverTry.status === 200 && !!neverTry.data && neverTry.data.ok === true, JSON.stringify(neverTry.data).slice(0, 200));

// --- D: drain supersession proof -------------------------------
console.log("== D: drain on a suppressed job mints nothing over a live link ==");
await store.set("user:biz411-drain", {
  id: "biz411-drain", role: "business", email: "drain411@fixtures.dev", name: "Dana Drain",
  passwordSalt: forgotPw.salt, passwordHash: forgotPw.hash, status: "approved", tester: false,
  market: "Denver", city: "Denver", state: "CO", country: "United States", invitePending: true,
  createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
  business: { businessName: "Drain Fixture Biz", fromBizappId: "bizapp-411-c", accessState: "founding" },
});
await eventsLib.logEvent({ type: "approval_email_sent", actorId: "biz411-drain", actorRole: "business", subjectId: "biz411-drain", market: "Denver", data: { kind: "approval", to: "drain411@fixtures.dev", via: "build_409_approve_send", customSend: true } });
const relinkD = await approve411(["biz411-drain"], { dryRun: false, relink: true });
check("pre-existing live link minted via relink for the drain fixture", (relinkD[0] || {}).relinked === true && (relinkD[0] || {}).linkState && relinkD[0].linkState.live === true, JSON.stringify(relinkD[0] || {}).slice(0, 240));
const pwrUserBeforeDrain = clone(await store.get("pwreset-user:biz411-drain"));
const pwrTokBeforeDrain = clone(await store.get(`pwreset:${pwrUserBeforeDrain.tokenHash}`));
await store.set("approvalfanout:biz411-drain", {
  userId: "biz411-drain", role: "business", state: "pending",
  queuedAt: new Date().toISOString(), queuedBy: null,
  attempts: 0, claimId: null, claimedAt: null, lastError: null, via: "review",
});
await settle(60);
const drain = await router.runApprovalFanout246();
await settle(60);
const drainEvents = await eventsFor("biz411-drain");
check("drain: zero approval emails delivered for the suppressed record (no approval_email_queued; the only approval_email_sent is the stamp)",
  !drainEvents.some((e) => e.type === "approval_email_queued")
  && drainEvents.filter((e) => e.type === "approval_email_sent").length === 1
  && drainEvents.some((e) => e.type === "approval_email_suppressed"),
  JSON.stringify(drainEvents.map((e) => e.type)));
const jobAfterDrain = await store.get("approvalfanout:biz411-drain");
check("drain: the job closed done", !!jobAfterDrain && jobAfterDrain.state === "done" && !!jobAfterDrain.doneAt, JSON.stringify(jobAfterDrain || {}).slice(0, 200));
check("drain: the pre-existing pwreset-user record is byte-identical afterwards (nothing minted over it)",
  JSON.stringify(await store.get("pwreset-user:biz411-drain")) === JSON.stringify(pwrUserBeforeDrain));
check("drain: the pre-existing token record is byte-identical too, still never-expiring",
  JSON.stringify(await store.get(`pwreset:${pwrUserBeforeDrain.tokenHash}`)) === JSON.stringify(pwrTokBeforeDrain) && pwrTokBeforeDrain.expiresAt === null);

// --- E: relink mode --------------------------------------------
console.log("== E: relink on a hand-expired link, plus refusals ==");
const PAST = "2026-12-14T00:00:00.000Z";
await store.set("user:biz411-stale", {
  id: "biz411-stale", role: "business", email: "stale411@fixtures.dev", name: "Stan Stale",
  passwordSalt: forgotPw.salt, passwordHash: forgotPw.hash, status: "approved", tester: false,
  market: "Denver", city: "Denver", state: "CO", country: "United States", invitePending: true,
  createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
  business: { businessName: "Stale Fixture Biz", fromBizappId: "bizapp-411-d", accessState: "founding" },
});
await store.set("pwreset:stalehash411", { userId: "biz411-stale", email: "stale411@fixtures.dev", createdAt: PAST, expiresAt: PAST });
await store.set("pwreset-user:biz411-stale", { tokenHash: "stalehash411", createdAt: PAST });
await store.set("approvalfanout:biz411-stale", {
  userId: "biz411-stale", role: "business", state: "done", sent: true,
  queuedAt: PAST, queuedBy: null, attempts: 1, claimId: null, claimedAt: null, lastError: null, via: "review", doneAt: PAST,
});
await settle(60);
const snapE0 = await snapshot();
const dryRelink = await approve411(["biz411-stale"], { dryRun: true, relink: true });
const dr = dryRelink[0] || {};
check("relink dry run: wouldRelink, linkType set_password, linkState shows the dead link (live false, past expiresAt), no link returned",
  dr.wouldRelink === true && dr.linkType === "set_password" && !("link" in dr)
  && !!dr.linkState && dr.linkState.indexPresent === true && dr.linkState.live === false && dr.linkState.expiresAt === PAST,
  JSON.stringify(dr).slice(0, 300));
check("relink dry run: store byte-identical afterwards", (await snapshot()) === snapE0);
const staleUserBefore = clone(await store.get("user:biz411-stale"));
const staleJobBefore = clone(await store.get("approvalfanout:biz411-stale"));
const staleEventCount = (await store.listKeys("event:")).length;
const realRelink = await approve411(["biz411-stale"], { dryRun: false, relink: true });
const rr = realRelink[0] || {};
const rrToken = String(rr.link || "").match(/reset=([0-9a-f]{64})/);
check("relink real run: relinked with a fresh set_password link and post-mint linkState live with expiresAt null",
  rr.relinked === true && rr.linkType === "set_password" && !!rrToken
  && !!rr.linkState && rr.linkState.indexPresent === true && rr.linkState.live === true && rr.linkState.expiresAt === null,
  JSON.stringify(rr).slice(0, 300));
const staleIdxAfter = await store.get("pwreset-user:biz411-stale");
const staleTokAfter = staleIdxAfter ? await store.get(`pwreset:${staleIdxAfter.tokenHash}`) : null;
check("relink real run: the fresh token record has expiresAt null and the stale token record is gone",
  !!staleTokAfter && staleTokAfter.expiresAt === null && !(await store.get("pwreset:stalehash411")));
check("relink real run: user record byte-identical, no new events, fanout record untouched",
  JSON.stringify(await store.get("user:biz411-stale")) === JSON.stringify(staleUserBefore)
  && (await store.listKeys("event:")).length === staleEventCount
  && JSON.stringify(await store.get("approvalfanout:biz411-stale")) === JSON.stringify(staleJobBefore));
// Refusals.
await store.set("user:biz411-pending", {
  id: "biz411-pending", role: "business", email: "pend411@fixtures.dev", name: "Pete Pending",
  passwordSalt: forgotPw.salt, passwordHash: forgotPw.hash, status: "pending", tester: false,
  market: "Denver", invitePending: true, createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
  business: { businessName: "Pending Fixture Biz", fromBizappId: "bizapp-411-e", accessState: "founding" },
});
await store.set("user:biz411-settled", {
  id: "biz411-settled", role: "business", email: "settled411@fixtures.dev", name: "Sue Settled",
  passwordSalt: forgotPw.salt, passwordHash: forgotPw.hash, status: "approved", tester: false,
  market: "Denver", invitePending: false, createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
  business: { businessName: "Settled Fixture Biz", fromBizappId: "bizapp-411-f", accessState: "founding" },
});
await store.set("user:creator411", { id: "creator411", role: "creator", email: "cre411@fixtures.dev", name: "Cory Creator", status: "approved", tester: false, market: "Denver", createdAt: "2026-12-01T00:00:00.000Z", creator: { handle: "cory411" }, business: null });
await settle(60);
const snapRef = await snapshot();
const refusals = await approve411(["biz411-pending", "biz411-settled", "creator411", "no-such-id-411"], { dryRun: false, relink: true });
const byId = Object.fromEntries(refusals.map((r) => [r.userId, r]));
check("relink refusals: pending not_approved (status named), approved non-invitePending not_invite_pending, creator not_business, missing missing; each carries linkState",
  !!byId["biz411-pending"] && byId["biz411-pending"].reason === "not_approved" && byId["biz411-pending"].status === "pending"
  && !!byId["biz411-settled"] && byId["biz411-settled"].reason === "not_invite_pending"
  && !!byId.creator411 && byId.creator411.reason === "not_business"
  && !!byId["no-such-id-411"] && byId["no-such-id-411"].reason === "missing"
  && refusals.every((r) => !!r.linkState && typeof r.linkState.live === "boolean"),
  JSON.stringify(refusals).slice(0, 300));
check("relink refusals: missing-id linkState is the empty shape",
  !!byId["no-such-id-411"] && byId["no-such-id-411"].linkState.indexPresent === false && byId["no-such-id-411"].linkState.createdAt === null && byId["no-such-id-411"].linkState.expiresAt === null && byId["no-such-id-411"].linkState.live === false);
check("relink refusals wrote nothing (store byte-identical)", (await snapshot()) === snapRef);

// --- F: route over HTTP ----------------------------------------
console.log("== F: route over HTTP ==");
const noAuth = await anon("POST", "/api/admin/bizapps/approve-send", { userIds: ["biz411-stale"], dryRun: true, relink: true });
check("route: no sweep token and no admin session is 403", noAuth.status === 403, JSON.stringify(noAuth.data).slice(0, 160));
const diag = await anon("POST", "/api/admin/bizapps/approve-send", { userIds: ["biz411-stale"], dryRun: true, relink: true }, { "x-signl-sweep-token": "verify411-sweep-token" });
const dg = (diag.data && diag.data.results && diag.data.results[0]) || {};
check("route: sweep-token relink dry diagnostic returns wouldRelink with a live linkState",
  diag.status === 200 && !!diag.data && diag.data.ok === true && diag.data.dryRun === true
  && dg.wouldRelink === true && !!dg.linkState && dg.linkState.indexPresent === true && dg.linkState.live === true && dg.linkState.expiresAt === null,
  JSON.stringify(diag.data).slice(0, 300));
const bogus = await anon("POST", "/api/admin/bizapps/approve-send", { userIds: ["no-such-id-411"], dryRun: true }, { "x-signl-sweep-token": "verify411-sweep-token" });
const bg = (bogus.data && bogus.data.results && bogus.data.results[0]) || {};
check("route: sweep-token approve-send dry diagnostic on a bogus id returns the empty linkState",
  bogus.status === 200 && bg.reason === "missing" && !!bg.linkState && bg.linkState.indexPresent === false && bg.linkState.live === false,
  JSON.stringify(bogus.data).slice(0, 300));

console.log(`\nverify-build411: ${passed} passed, ${failed} failed`);
if (failures.length) console.log("FAILURES:\n - " + failures.join("\n - "));
try { fs.unlinkSync(DB_PATH); } catch (e) { /* fixture cleanup is best-effort */ }
process.exit(failed ? 1 : 0);
