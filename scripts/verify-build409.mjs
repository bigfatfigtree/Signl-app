#!/usr/bin/env node
// verify-build409.mjs — Build -409: POST /api/admin/bizapps/
// approve-send (Jeff's explicit order, Option B, 2026-12-15).
// Approves named PENDING BUSINESS accounts while suppressing
// the system approval email, and returns each account's genuine
// profile / set-password link. The suppression rides the
// standing machinery: an approval_email_sent STAMP in
// deliverEmail's exact shape (marked customSend) is written
// BEFORE the fan-out job is queued, so the drain's send-time
// plan (approvalEmailPlan284) reads suppressed, logs
// approval_email_suppressed, sends nothing, and closes the job
// done.
//
// Proven here:
//   A. Source pins — stamp 2026.12.15-411, the route + the
//      module-level function, the stamp-before-queue order, the
//      getMany batch (user + approvalfanout job in one batch),
//      the LOADER RULE point-get count unchanged at 619.
//   B. Behavioral, fixture store — a bizapp-converted pending
//      business (fromBizappId, invitePending): dry run reports
//      wouldApprove + linkType set_password + plan + fanout
//      null and the store is byte-identical afterwards; real
//      run approves (reviewedBy "system"), stamps, queues the
//      fan-out, and returns the set-password link; the exported
//      drain then delivers ZERO approval emails, logs
//      approval_email_suppressed, and closes the job done; a
//      follow-up dry run shows already_approved with the job
//      done and the plan still suppressed on the same
//      alreadySentAt. An Elisa-shaped business (invitePending
//      false, has password) gets the plain profile link and no
//      pwreset records. A second real run is already_approved
//      and writes nothing. Creator / rejected / missing are
//      refused with zero writes.
//   C. Plan interaction — approvalEmailPlan284 unchanged: a
//      stamp followed by a LATER status_regression_blocked
//      reports resendPermitted true; a stamp with no later
//      regression reports suppressed true.
//   D. Route over HTTP — no token and no session is 403; the
//      sweep token runs a dry run that refuses a bogus id.
// Run: node scripts/verify-build409.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build409-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.SIGNL_TEST_ALLOW_BUSINESS = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!409";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
process.env.SIGNL_SWEEP_TOKEN = "verify409-sweep-token";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const router = require("../netlify/functions/lib/router.js");
const auth = require("../netlify/functions/lib/auth.js");
const eventsLib = require("../netlify/functions/lib/events.js");
const { handler } = require("../netlify/functions/api.js");
const root = process.cwd();
const approve409 = router.__bizappForTest409.approveBizappSend409;
const plan284 = router.__bizappForTest409.approvalEmailPlan284;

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

// --- A: source pins -------------------------------------------
console.log("== A: source pins ==");
const buildJs = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const routerSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");

check("BUILD_ID is 2026.12.15-411", buildJs.includes('exports.BUILD_ID = "2026.12.15-411"'));
check("shell stamp matches", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-411"') && (indexHtml.match(/2026\.12\.15-411/g) || []).length >= 5);
check("route present with convert-mirrored sweep-token auth", routerSrc.includes('seg[2] === "approve-send"') && routerSrc.includes("const results = await approveBizappSend409(cleanIds409(b && b.userIds), { dryRun, relink: !!(b && b.relink) });"));
check("module-level function exported for tests", typeof approve409 === "function" && typeof plan284 === "function");
const fnStart = routerSrc.indexOf("async function approveBizappSend409");
const fnSlice = routerSrc.slice(fnStart, routerSrc.indexOf("// Reconciliation:", fnStart));
check("reads ride one getMany batch carrying user + approvalfanout keys; fanout re-read after queue also getMany",
  fnSlice.includes("await store.getMany(ids.flatMap((id) => [`user:${id}`, approvalFanoutKey246(id)]))")
  && fnSlice.includes("await store.getMany([approvalFanoutKey246(target.id)])")
  && fnSlice.includes("fanoutJobView409"));
check("STAMP is written BEFORE the fan-out queue call, in deliverEmail's shape with the customSend markers",
  fnSlice.indexOf('type: "approval_email_sent"') > -1
  && fnSlice.indexOf('type: "approval_email_sent"') < fnSlice.indexOf("queueApprovalFanout246(target, null)")
  && fnSlice.includes('subject: "Your Magpie profile is ready, and we are launching soon"')
  && fnSlice.includes('via: "build_409_approve_send", customSend: true')
  && fnSlice.includes('actorId: target.id, actorRole: target.role, subjectId: target.id'));
check("decision writes mirror the review path with reviewedBy system; application_approved carries the via marker",
  fnSlice.includes('target.reviewedBy = "system";') && fnSlice.includes('type: "application_approved", actorId: null, actorRole: "admin"')
  && fnSlice.includes("delete target.rejectionReason;") && fnSlice.includes("delete target.underMinimum;"));
check("link logic matches the drain's exact condition and shapes",
  fnSlice.includes('target.business && target.business.fromBizappId && target.invitePending ? "set_password" : "profile"')
  && fnSlice.includes("/?open=profile&reset=${token}") && fnSlice.includes('"https://app.magpielocal.com/?open=profile"'));
check("LOADER RULE: router point-get count unchanged at 619 (zero new point gets in the -409 code)",
  (routerSrc.match(/store\.get\(/g) || []).length === 619 && !fnSlice.includes("store.get("),
  String((routerSrc.match(/store\.get\(/g) || []).length));

// --- B: behavioral --------------------------------------------
console.log("== B: behavioral (fixture store) ==");
const convPw = auth.hashPassword("TempNobodyKnows!409");
await store.set("user:biz409-converted", {
  id: "biz409-converted", role: "business", email: "conv@fixtures.dev", name: "Connie Converted",
  passwordSalt: convPw.salt, passwordHash: convPw.hash, status: "pending", tester: false,
  market: "Denver", city: "Denver", state: "CO", country: "United States", invitePending: true,
  createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
  business: { businessName: "Converted Fixture Biz", fromBizappId: "bizapp-409-a", accessState: "founding" },
});
const elisaPw = auth.hashPassword("ElisaChosen!409");
await store.set("user:biz409-elisa", {
  id: "biz409-elisa", role: "business", email: "elisa409@fixtures.dev", name: "Elisa Fixture",
  passwordSalt: elisaPw.salt, passwordHash: elisaPw.hash, status: "pending", tester: false,
  market: "Denver", city: "Denver", state: "CO", country: "United States", invitePending: false,
  createdAt: "2026-11-20T00:00:00.000Z", updatedAt: "2026-11-20T00:00:00.000Z",
  business: { businessName: "Elisa Fixture Biz", accessState: "founding" },
});
await store.set("user:creator409", { id: "creator409", role: "creator", email: "cre@fixtures.dev", name: "Cory Creator", status: "pending", tester: false, market: "Denver", createdAt: "2026-12-01T00:00:00.000Z", creator: { handle: "cory409" }, business: null });
await store.set("user:biz409-rejected", { id: "biz409-rejected", role: "business", email: "rej@fixtures.dev", name: "Rex Rejected", status: "rejected", tester: false, market: "Denver", createdAt: "2026-12-01T00:00:00.000Z", business: { businessName: "Rejected Fixture Biz" } });
await settle(60);

// B1: dry run on the converted fixture — preview, zero writes.
const snap0 = await snapshot();
const dry = await approve409(["biz409-converted"], { dryRun: true });
const d0 = dry[0] || {};
check("dry run: wouldApprove, linkType set_password, empty plan, fanout null, no link/token returned",
  dry.length === 1 && d0.wouldApprove === true && d0.linkType === "set_password"
  && d0.plan && d0.plan.alreadySentAt === null && d0.plan.suppressed === false && d0.plan.resendPermitted === false
  && d0.fanout === null && !("link" in d0),
  JSON.stringify(d0).slice(0, 300));
check("dry run: store byte-identical afterwards (zero writes, no pwreset records)",
  (await snapshot()) === snap0 && (await pwresetKeys()).length === 0);

// B2: real run on the converted fixture.
const real = await approve409(["biz409-converted"], { dryRun: false });
const r0 = real[0] || {};
const tokenMatch = String(r0.link || "").match(/\?open=profile&reset=([0-9a-f]{64})$/);
check("real run: approved, set_password link with a 64-hex reset token, fanout queued pending",
  r0.approved === true && r0.linkType === "set_password" && !!tokenMatch
  && r0.fanoutOutcome && r0.fanoutOutcome.queued === true
  && r0.fanout && r0.fanout.state === "pending" && r0.fanout.via === "review",
  JSON.stringify(r0).slice(0, 300));
const convAfter = await store.get("user:biz409-converted");
check("record approved with reviewedBy system and reviewedAt stamped",
  !!convAfter && convAfter.status === "approved" && convAfter.reviewedBy === "system" && !!convAfter.reviewedAt);
const convEvents = await eventsFor("biz409-converted");
const approvedEv = convEvents.find((e) => e.type === "application_approved");
const stampEv = convEvents.find((e) => e.type === "approval_email_sent");
check("application_approved event present with the build_409 via marker",
  !!approvedEv && approvedEv.actorRole === "admin" && approvedEv.actorId === null && !!approvedEv.data && approvedEv.data.via === "build_409_approve_send" && approvedEv.data.applicantRole === "business",
  JSON.stringify(approvedEv || {}).slice(0, 240));
check("approval_email_sent STAMP present in deliverEmail's exact shape with customSend data",
  !!stampEv && stampEv.actorId === "biz409-converted" && stampEv.actorRole === "business" && stampEv.subjectId === "biz409-converted"
  && !!stampEv.data && stampEv.data.kind === "approval" && stampEv.data.to === "conv@fixtures.dev"
  && stampEv.data.subject === "Your Magpie profile is ready, and we are launching soon"
  && stampEv.data.band === null && stampEv.data.profile === "default"
  && stampEv.data.via === "build_409_approve_send" && stampEv.data.customSend === true,
  JSON.stringify(stampEv || {}).slice(0, 300));
check("stamp precedes the fan-out job's queuedAt (no unstamped window)",
  !!stampEv && !!r0.fanout && stampEv.ts <= r0.fanout.queuedAt, `${stampEv && stampEv.ts} vs ${r0.fanout && r0.fanout.queuedAt}`);
const pwrUser = await store.get("pwreset-user:biz409-converted");
check("set-password token minted exactly once for the converted account (pwreset pair present)",
  !!pwrUser && !!pwrUser.tokenHash && (await pwresetKeys()).length === 2, JSON.stringify(await pwresetKeys()));

// B3: the drain — suppressed, nothing delivered, job done.
const drain = await router.runApprovalFanout246();
await settle(60);
const convEventsAfterDrain = await eventsFor("biz409-converted");
check("drain: zero approval emails delivered (no approval_email_queued, exactly one approval_email_sent — the stamp)",
  !convEventsAfterDrain.some((e) => e.type === "approval_email_queued")
  && convEventsAfterDrain.filter((e) => e.type === "approval_email_sent").length === 1
  && drain.alreadySent >= 1,
  JSON.stringify(drain));
check("drain: approval_email_suppressed event logged",
  convEventsAfterDrain.some((e) => e.type === "approval_email_suppressed" && !!e.data && e.data.originalSentAt === stampEv.ts),
  JSON.stringify(convEventsAfterDrain.map((e) => e.type)));
const jobAfterDrain = await store.get("approvalfanout:biz409-converted");
check("drain: fan-out job closed done", !!jobAfterDrain && jobAfterDrain.state === "done" && !!jobAfterDrain.doneAt, JSON.stringify(jobAfterDrain || {}).slice(0, 200));

// B4: follow-up dry run — the coordinator's post-drain evidence.
const follow = await approve409(["biz409-converted"], { dryRun: true });
const f0 = follow[0] || {};
check("follow-up dry run: already_approved, job state done, plan suppressed with alreadySentAt unchanged (the stamp)",
  f0.alreadyApproved === true && f0.reason === "already_approved"
  && !!f0.fanout && f0.fanout.state === "done" && !!f0.fanout.doneAt
  && !!f0.plan && f0.plan.suppressed === true && f0.plan.alreadySentAt === stampEv.ts && f0.plan.resendPermitted === false,
  JSON.stringify(f0).slice(0, 300));

// B5: Elisa shape — profile link, no token.
const pwCountBeforeElisa = (await pwresetKeys()).length;
const elisaRun = await approve409(["biz409-elisa"], { dryRun: false });
const e0 = elisaRun[0] || {};
check("Elisa shape: approved with the plain profile link, linkType profile",
  e0.approved === true && e0.linkType === "profile" && e0.link === "https://app.magpielocal.com/?open=profile",
  JSON.stringify(e0).slice(0, 240));
check("Elisa shape: NO pwreset records minted for her, pwreset key count unchanged",
  !(await store.get("pwreset-user:biz409-elisa")) && (await pwresetKeys()).length === pwCountBeforeElisa);

// B6: idempotency — second real run on the approved account.
await settle(60);
const evCountBefore = (await store.listKeys("event:")).length;
const pwrBefore = clone(await store.get("pwreset-user:biz409-converted"));
const again = await approve409(["biz409-converted"], { dryRun: false });
const a0 = again[0] || {};
check("second real run: already_approved, no new events, no new token",
  a0.alreadyApproved === true && a0.reason === "already_approved" && !("link" in a0)
  && (await store.listKeys("event:")).length === evCountBefore
  && JSON.stringify(await store.get("pwreset-user:biz409-converted")) === JSON.stringify(pwrBefore),
  JSON.stringify(a0).slice(0, 240));

// B7: refusals — creator, rejected business, missing id.
await settle(60);
const snapRefuse = await snapshot();
const refusals = await approve409(["creator409", "biz409-rejected", "no-such-id-409"], { dryRun: false });
const byId = Object.fromEntries(refusals.map((r) => [r.userId, r]));
check("refusals: creator not_business, rejected business not_pending (status named), missing id missing — each with plan + fanout fields",
  !!byId.creator409 && byId.creator409.reason === "not_business" && byId.creator409.role === "creator"
  && !!byId["biz409-rejected"] && byId["biz409-rejected"].reason === "not_pending" && byId["biz409-rejected"].status === "rejected"
  && !!byId["no-such-id-409"] && byId["no-such-id-409"].reason === "missing"
  && refusals.every((r) => r.approved === false && "plan" in r && "fanout" in r),
  JSON.stringify(refusals).slice(0, 300));
check("refusals wrote nothing (store byte-identical)", (await snapshot()) === snapRefuse);

// --- C: plan interaction --------------------------------------
console.log("== C: approvalEmailPlan284 interaction (unchanged -284 carve-out) ==");
await eventsLib.logEvent({ type: "approval_email_sent", actorId: "plan409-a", actorRole: "business", subjectId: "plan409-a", market: "Denver", data: { kind: "approval" }, ts: "2026-12-14T10:00:00.000Z" });
await eventsLib.logEvent({ type: "status_regression_blocked", actorId: null, actorRole: "system", subjectId: "plan409-a", market: "Denver", data: { attemptedStatus: "pending", preservedStatus: "approved" }, ts: "2026-12-14T11:00:00.000Z" });
const planA = await plan284("plan409-a");
check("stamp + LATER regression blocked: resendPermitted true, suppressed false (the one permitted re-send)",
  planA.resendPermitted === true && planA.suppressed === false && planA.alreadySentAt === "2026-12-14T10:00:00.000Z" && planA.regressionBlockedAt === "2026-12-14T11:00:00.000Z",
  JSON.stringify(planA));
await eventsLib.logEvent({ type: "approval_email_sent", actorId: "plan409-b", actorRole: "business", subjectId: "plan409-b", market: "Denver", data: { kind: "approval" }, ts: "2026-12-14T10:00:00.000Z" });
const planB = await plan284("plan409-b");
check("stamp with NO later regression: suppressed true, resendPermitted false (the drain would not send)",
  planB.suppressed === true && planB.resendPermitted === false && planB.alreadySentAt === "2026-12-14T10:00:00.000Z" && planB.regressionBlockedAt === null,
  JSON.stringify(planB));

// --- D: route over HTTP ---------------------------------------
console.log("== D: route over HTTP ==");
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
const noAuth = await anon("POST", "/api/admin/bizapps/approve-send", { userIds: ["biz409-elisa"], dryRun: true });
check("route: no sweep token and no admin session is 403", noAuth.status === 403, JSON.stringify(noAuth.data).slice(0, 160));
const bogus = await anon("POST", "/api/admin/bizapps/approve-send", { userIds: ["no-such-id-409"], dryRun: true }, { "x-signl-sweep-token": "verify409-sweep-token" });
check("route: sweep-token dry run on a bogus id returns the { ok, dryRun, results } shape with a missing refusal",
  bogus.status === 200 && !!bogus.data && bogus.data.ok === true && bogus.data.dryRun === true
  && Array.isArray(bogus.data.results) && bogus.data.results.length === 1 && bogus.data.results[0].reason === "missing" && bogus.data.results[0].fanout === null,
  JSON.stringify(bogus.data).slice(0, 300));

console.log(`\nverify-build409: ${passed} passed, ${failed} failed`);
if (failures.length) console.log("FAILURES:\n - " + failures.join("\n - "));
try { fs.unlinkSync(DB_PATH); } catch (e) { /* fixture cleanup is best-effort */ }
process.exit(failed ? 1 : 0);
