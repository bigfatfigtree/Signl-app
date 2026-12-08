#!/usr/bin/env node
// Build -284 verification (Jeff's order, 2026-12-08: "Build
// the lock") — the STATUS LOCK, after @raleighfamilyadventure
// was approved Dec 4 10:53 ET and sat at pending again by
// Dec 5 with no human action, and her Dec 7 re-approval sent
// no second approval email.
//
//   1. Status monotonicity at the write layer: store.js —
//      the one choke point every write in the backend passes
//      through (the only @netlify/blobs consumer in the
//      codebase) — guards every user:{id} set: when the
//      stored record is decided (approved / rejected) and
//      the incoming object carries "pending" (or no status),
//      the stored decision fields (status, reviewedBy,
//      reviewedAt) are preserved, every other field applies,
//      and a status_regression_blocked event is appended to
//      the record's event log with the calling path.
//   2. Surfacing: the blocked events are ordinary event-log
//      records (subjectId = the user), visible in the Admin
//      Events surface and to the daily trigger-email check.
//   3. Companion email fix: approvalEmailPlan284 (one helper
//      for the fan-out drain, the auto-decision, and the
//      review response) permits ONE approval-email re-send
//      when a blocked regression landed after the original
//      send; queueApprovalFanout246 queues the flagged
//      resend job instead of settling; suppressions are
//      logged (approval_email_suppressed, with the original
//      date) and the admin review response states the outcome
//      plainly (queued / resend_queued / suppressed + the
//      original send's date).
//
// QA map (the brief's a-f):
//   (a) store-level stale write on an approved record (and a
//       rejected one, and a missing-status write): decision
//       preserved, other fields applied, blocked event
//       logged — plus the same save through the live profile
//       PATCH handler on an approved creator.
//   (b) a pending record's profile save works unchanged and
//       logs nothing.
//   (c) manual admin approval and rejection still work.
//   (d) the auto-decision still only acts on pending records
//       (source pin + a cleanup re-run over an approved
//       record changes nothing).
//   (e) re-approval after a blocked regression sends the
//       approval email (drain-level: a second
//       approval_email_sent + an approval_email_resent
//       event; the review response says resend_queued).
//   (f) a plain second approval with no regression sends
//       nothing, logs approval_email_suppressed, and the
//       review response says suppressed with the original
//       date.
//
// Run: node scripts/verify-build284.mjs

import { spawn, execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const execFileP = promisify(execFile);
const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const PORT = 8994;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_EMAIL = "admin@signl.test";
const ADMIN_PASSWORD = "b284-admin-pass";

let passed = 0;
let failed = 0;
const fails = [];
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`  ok - ${name}`); }
  else { failed++; fails.push(name); console.error(`FAIL - ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

class Client {
  constructor(base) { this.base = base; this.cookies = new Map(); }
  async req(method, p, body) {
    const headers = { "content-type": "application/json" };
    if (this.cookies.size) headers.cookie = [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    const res = await fetch(this.base + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const sc of setCookie) { const [pair] = sc.split(";"); const i = pair.indexOf("="); if (i > 0) this.cookies.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim()); }
    let data = null; try { data = await res.json(); } catch (e) { /* no body */ }
    return { status: res.status, data };
  }
}

function startServer(db, port) {
  const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: db, SIGNL_TEST_ALLOW_BUSINESS: "", SIGNL_MAIL_STUB: "1", APP_URL: `http://127.0.0.1:${port}`, ADMIN_EMAIL, ADMIN_PASSWORD };
  const s = spawn("node", ["scripts/dev-server.mjs", String(port)], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
  s.stderr.on("data", (d) => process.stderr.write("[server] " + d));
  return s;
}
async function waitUp(base) {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`${base}/api/bootstrap`); if (r.ok) return; } catch (e) { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`server did not come up on ${base}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function stopServer(s) { try { s.kill(); } catch (e) { /* already down */ } await sleep(700); }

async function runChild(script, args) {
  const { stdout } = await execFileP("node", [path.join(root, "scripts", script), ...args], { cwd: root, env: { ...process.env } });
  return JSON.parse(stdout.trim().split("\n").filter(Boolean).pop());
}
const readDb = (db) => JSON.parse(fs.readFileSync(db, "utf8"));
const writeDb = (db, obj) => fs.writeFileSync(db, JSON.stringify(obj));
function eventsFor(dbObj, userId, type) {
  return Object.values(dbObj)
    .filter((v) => v && typeof v === "object" && v.subjectId === userId && (!type || v.type === type))
    .sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
}

console.log("== source pins ==");
const buildJs = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const storeJs = fs.readFileSync(path.join(root, "netlify/functions/lib/store.js"), "utf8");
const routerJs = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
check("BUILD_ID is 2026.12.08-287", buildJs.includes('exports.BUILD_ID = "2026.12.08-287"'));
check("shell stamp is 2026.12.08-287 x5", (indexHtml.match(/2026\.12\.08-287/g) || []).length >= 5);
check("store carries the lock: guardedSet284 wraps every set", storeJs.includes("async function guardedSet284(key, value)") && storeJs.includes("set: guardedSet284"));
check("store lock preserves the decision fields", storeJs.includes("status: stored.status") && storeJs.includes("reviewedBy: stored.reviewedBy") && storeJs.includes("reviewedAt: stored.reviewedAt"));
check("store lock logs status_regression_blocked with the calling path", storeJs.includes('"status_regression_blocked"') && storeJs.includes("callerPath284()"));
check("store is still the only @netlify/blobs consumer", !fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8").includes("@netlify/blobs"));
check("router carries the shared plan: approvalEmailPlan284", routerJs.includes("async function approvalEmailPlan284(userId)") && routerJs.includes("resendPermitted"));
check("the drain plans twice (guard + re-plan after the sending transition)", (routerJs.match(/await approvalEmailPlan284\(target\.id\)/g) || []).length >= 2);
check("the queue pierces a done+sent settle only for the resend permit", routerJs.includes("resend284 = true") && routerJs.includes("!(existing.state === \"done\" && existing.sent)"));
check("suppressions and re-sends are named events", routerJs.includes('"approval_email_suppressed"') && routerJs.includes('"approval_email_resent"'));
check("the review response states the email outcome", routerJs.includes('action: "suppressed"') && routerJs.includes('action: "resend_queued"') && routerJs.includes("Approval email not sent again: one was already sent on"));
check("auto-decision still early-returns unless pending (the decision paths are untouched in kind)", routerJs.includes('if (!u || u.role !== "creator" || u.status !== "pending") return null'));
check("auto-decision leaves the done+sent ledger after an inline send", routerJs.includes('via: "auto_decision"'));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "signl-build284-"));

console.log("== (a) store level: stale writes cannot regress a decision ==");
const DB1 = path.join(tmp, "db-store.json");
writeDb(DB1, {
  "user:fix284-approved": { id: "fix284-approved", role: "creator", status: "approved", reviewedBy: "admin-1", reviewedAt: "2026-12-01T10:00:00.000Z", email: "approved284@fixtures.dev", name: "Approved Ann", market: "Nashville", createdAt: "2026-12-01T09:00:00.000Z", updatedAt: "2026-12-01T10:00:00.000Z", creator: { handle: "approved284", totalAudience: 2400 } },
  "user:fix284-rejected": { id: "fix284-rejected", role: "business", status: "rejected", reviewedBy: "admin-1", reviewedAt: "2026-12-01T11:00:00.000Z", email: "rejected284@fixtures.dev", name: "Rejected Biz", market: "Nashville", createdAt: "2026-12-01T09:30:00.000Z", updatedAt: "2026-12-01T11:00:00.000Z", business: { businessName: "Rejected Biz" } },
  "user:fix284-pending": { id: "fix284-pending", role: "creator", status: "pending", reviewedBy: null, reviewedAt: null, email: "pending284@fixtures.dev", name: "Pending Pam", market: "Nashville", createdAt: "2026-12-01T09:45:00.000Z", updatedAt: "2026-12-01T09:45:00.000Z", creator: { handle: "pending284", totalAudience: 900 } },
});
{
  const r = await runChild("fixture284-stalewrite.mjs", [DB1, "fix284-approved", "pending"]);
  check("stale pending write on an APPROVED record: status preserved", r.afterStatus === "approved", JSON.stringify(r));
  check("decision fields preserved (reviewedBy)", r.afterReviewedBy === "admin-1", JSON.stringify(r));
  check("the rest of the stale write still applies (marker landed)", !!r.marker);
  const r2 = await runChild("fixture284-stalewrite.mjs", [DB1, "fix284-approved", "missing"]);
  check("missing-status write on an APPROVED record: status preserved", r2.afterStatus === "approved", JSON.stringify(r2));
  const r3 = await runChild("fixture284-stalewrite.mjs", [DB1, "fix284-rejected", "pending"]);
  check("stale pending write on a REJECTED record: status preserved", r3.afterStatus === "rejected", JSON.stringify(r3));
  const r4 = await runChild("fixture284-stalewrite.mjs", [DB1, "fix284-pending", "pending"]);
  check("(b, store level) pending record's write applies unchanged", r4.afterStatus === "pending" && !!r4.marker, JSON.stringify(r4));
  const db = readDb(DB1);
  const blockedA = eventsFor(db, "fix284-approved", "status_regression_blocked");
  check("blocked events logged for the approved record (pending + missing attempts)", blockedA.length === 2, `n=${blockedA.length}`);
  check("blocked event carries attempted + preserved + path", blockedA.length >= 1 && blockedA[0].data.attemptedStatus === "pending" && blockedA[0].data.preservedStatus === "approved" && typeof blockedA[0].data.path === "string" && blockedA[0].data.path.length > 3, JSON.stringify(blockedA[0] && blockedA[0].data));
  check("missing-status attempt is logged as (missing)", blockedA.some((e) => e.data.attemptedStatus === "(missing)"));
  const blockedR = eventsFor(db, "fix284-rejected", "status_regression_blocked");
  check("blocked event logged for the rejected record", blockedR.length === 1 && blockedR[0].data.preservedStatus === "rejected", `n=${blockedR.length}`);
  check("NO blocked event for the pending record (nothing to protect)", eventsFor(db, "fix284-pending", "status_regression_blocked").length === 0);
}

console.log("== API level: register fixtures ==");
const DB2 = path.join(tmp, "db-api.json");
let server = startServer(DB2, PORT);
const ids = {};
try {
  await waitUp(BASE);
  async function claimCreator(handle) {
    const c = new Client(BASE);
    const r = await c.req("POST", "/api/auth/register", { role: "creator", quickClaim: true, handle, market: "Nashville", email: `${handle}@fixtures.dev`, password: `${handle}-pass-123`, agreedTerms: true, agreedPostCompliance: true, agreedFtcDisclosure: true, agreedHonestPosts: true, followerCount: 2400, localAudiencePct: 40 });
    check(`register ${handle}`, r.status === 201 && r.data.user && r.data.user.status === "pending", `status=${r.status} ${JSON.stringify(r.data).slice(0, 160)}`);
    return { client: c, id: r.data.user.id };
  }
  const P = await claimCreator("lock284p"); ids.P = P.id;
  const F = await claimCreator("lock284f"); ids.F = F.id;
  const E = await claimCreator("lock284e"); ids.E = E.id;
  const R = await claimCreator("lock284r"); ids.R = R.id;

  console.log("== (b) pending profile save works unchanged ==");
  {
    const patch = await P.client.req("PATCH", "/api/me/profile", { name: "Pam Named" });
    check("pending creator profile PATCH succeeds", patch.status === 200, `status=${patch.status}`);
    const me = await P.client.req("GET", "/api/auth/me");
    check("name applied, status still pending", me.data.user.name === "Pam Named" && me.data.user.status === "pending", JSON.stringify(me.data.user && { name: me.data.user.name, status: me.data.user.status }));
  }

  const admin = new Client(BASE);
  {
    const r = await admin.req("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
    check("admin login", r.status === 200 && r.data.user && r.data.user.role === "admin", `status=${r.status}`);
  }

  console.log("== (c) manual rejection still works ==");
  {
    const r = await admin.req("POST", "/api/admin/review", { userId: ids.R, decision: "reject", reason: "Other" });
    check("reject returns 200 with the record rejected", r.status === 200 && r.data.user && r.data.user.status === "rejected", `status=${r.status} ${JSON.stringify(r.data).slice(0, 160)}`);
    await stopServer(server);
    const db = readDb(DB2);
    check("rejection email sent (stub) and logged", eventsFor(db, ids.R, "rejection_email_sent").length === 1);
    check("no blocked event from a decision-path write", eventsFor(db, ids.R, "status_regression_blocked").length === 0);
    server = startServer(DB2, PORT); await waitUp(BASE);
    await admin.req("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  }

  console.log("== (c)+(f) first approval of F, then a plain second approval ==");
  let fFirstSentTs = null;
  {
    const r = await admin.req("POST", "/api/admin/review", { userId: ids.F, decision: "approve" });
    check("approve F returns 200, record approved", r.status === 200 && r.data.user && r.data.user.status === "approved", `status=${r.status}`);
    check("first approval response: approvalEmail queued", !!r.data.approvalEmail && r.data.approvalEmail.action === "queued", JSON.stringify(r.data.approvalEmail));
    await stopServer(server);
    const drain = await runChild("fixture284-drain.mjs", [DB2]);
    check("drain delivered F's approval email", drain.approval && drain.approval.sent === 1, JSON.stringify(drain.approval));
    const db = readDb(DB2);
    const sent = eventsFor(db, ids.F, "approval_email_sent");
    check("exactly one approval_email_sent for F", sent.length === 1, `n=${sent.length}`);
    fFirstSentTs = sent.length ? sent[0].ts : null;
    const job = db[`approvalfanout:${ids.F}`];
    check("F's fan-out job closed done+sent", !!job && job.state === "done" && job.sent === true, JSON.stringify(job));
    server = startServer(DB2, PORT); await waitUp(BASE);
    await admin.req("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  }
  {
    // Simulate Jeff's manual return to pending (a direct
    // record edit — no stale write, so NO blocked event).
    await stopServer(server);
    const db = readDb(DB2);
    db[`user:${ids.F}`].status = "pending";
    writeDb(DB2, db);
    server = startServer(DB2, PORT); await waitUp(BASE);
    await admin.req("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
    const r = await admin.req("POST", "/api/admin/review", { userId: ids.F, decision: "approve" });
    check("(f) second approval applies (record approved again)", r.status === 200 && r.data.user && r.data.user.status === "approved", `status=${r.status}`);
    check("(f) response says suppressed", !!r.data.approvalEmail && r.data.approvalEmail.action === "suppressed", JSON.stringify(r.data.approvalEmail));
    check("(f) response names the original send date", !!r.data.approvalEmail && !!r.data.approvalEmail.originalSentAt && /not sent again/.test(r.data.approvalEmail.note || "") && /December/.test(r.data.approvalEmail.note || ""), JSON.stringify(r.data.approvalEmail));
    await stopServer(server);
    await runChild("fixture284-drain.mjs", [DB2]);
    const db2 = readDb(DB2);
    check("(f) NO second approval email after the drain", eventsFor(db2, ids.F, "approval_email_sent").length === 1);
    const supp = eventsFor(db2, ids.F, "approval_email_suppressed");
    check("(f) the suppression is logged with the original date", supp.length >= 1 && supp[0].data.originalSentAt === fFirstSentTs, JSON.stringify(supp[0] && supp[0].data));
    server = startServer(DB2, PORT); await waitUp(BASE);
    await admin.req("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  }

  console.log("== (e) re-approval after a blocked regression re-sends ==");
  let eFirstSentTs = null;
  {
    const r = await admin.req("POST", "/api/admin/review", { userId: ids.E, decision: "approve" });
    check("approve E: queued", r.status === 200 && !!r.data.approvalEmail && r.data.approvalEmail.action === "queued", JSON.stringify(r.data.approvalEmail));
    await stopServer(server);
    await runChild("fixture284-drain.mjs", [DB2]);
    let db = readDb(DB2);
    const sent = eventsFor(db, ids.E, "approval_email_sent");
    check("E's first approval email sent", sent.length === 1, `n=${sent.length}`);
    eFirstSentTs = sent.length ? sent[0].ts : null;
    // The raleigh mechanism, through the real store: a stale
    // pending copy written over the approved record.
    const stale = await runChild("fixture284-stalewrite.mjs", [DB2, ids.E, "pending"]);
    check("(e) stale write blocked: E stays approved", stale.afterStatus === "approved", JSON.stringify(stale));
    db = readDb(DB2);
    const blocked = eventsFor(db, ids.E, "status_regression_blocked");
    check("(e) blocked event logged after the first send", blocked.length === 1 && !!eFirstSentTs && blocked[0].ts > eFirstSentTs, JSON.stringify(blocked.map((e) => e.ts)));
    // Jeff's manual return to pending (direct edit).
    db[`user:${ids.E}`].status = "pending";
    writeDb(DB2, db);
    server = startServer(DB2, PORT); await waitUp(BASE);
    await admin.req("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
    const r2 = await admin.req("POST", "/api/admin/review", { userId: ids.E, decision: "approve" });
    check("(e) re-approval applies", r2.status === 200 && r2.data.user && r2.data.user.status === "approved", `status=${r2.status}`);
    check("(e) response says resend_queued", !!r2.data.approvalEmail && r2.data.approvalEmail.action === "resend_queued" && /re-send is queued/.test(r2.data.approvalEmail.note || ""), JSON.stringify(r2.data.approvalEmail));
    await stopServer(server);
    const drain = await runChild("fixture284-drain.mjs", [DB2]);
    check("(e) drain reports the re-send", drain.approval && drain.approval.resent === 1, JSON.stringify(drain.approval));
    db = readDb(DB2);
    check("(e) a SECOND approval_email_sent exists for E", eventsFor(db, ids.E, "approval_email_sent").length === 2);
    const resent = eventsFor(db, ids.E, "approval_email_resent");
    check("(e) approval_email_resent logged against the original send", resent.length === 1 && resent[0].data.originalSentAt === eFirstSentTs, JSON.stringify(resent[0] && resent[0].data));
    const job = db[`approvalfanout:${ids.E}`];
    check("(e) the resend job was flagged resend284 and closed done+sent", !!job && job.resend284 === true && job.state === "done" && job.sent === true, JSON.stringify(job));
    server = startServer(DB2, PORT); await waitUp(BASE);
  }

  console.log("== (a) HTTP level: profile save on an approved record ==");
  {
    const ec = new Client(BASE);
    const login = await ec.req("POST", "/api/auth/login", { email: "lock284e@fixtures.dev", password: "lock284e-pass-123" });
    check("E logs in", login.status === 200, `status=${login.status}`);
    const patch = await ec.req("PATCH", "/api/me/profile", { name: "E Named" });
    check("approved creator profile PATCH succeeds", patch.status === 200, `status=${patch.status}`);
    const me = await ec.req("GET", "/api/auth/me");
    check("name applied, status still approved", me.data.user.name === "E Named" && me.data.user.status === "approved", JSON.stringify(me.data.user && { name: me.data.user.name, status: me.data.user.status }));
  }

  console.log("== (d) auto-decision cleanup re-run touches nothing decided ==");
  {
    await stopServer(server);
    const db = readDb(DB2);
    const eApprovedEventsBefore = eventsFor(db, ids.E, "application_approved").length;
    delete db["config:autoDecisionCleanupV1"];
    writeDb(DB2, db);
    server = startServer(DB2, PORT); await waitUp(BASE);
    // Any routed call runs the preamble; poll the DB file for
    // the cleanup flag's return (proof the pass re-ran).
    let flagBack = false;
    for (let i = 0; i < 24 && !flagBack; i++) {
      try { await (await fetch(`${BASE}/api/bootstrap`)).json(); } catch (e) { /* keep polling */ }
      await sleep(400);
      try { flagBack = !!readDb(DB2)["config:autoDecisionCleanupV1"]; } catch (e) { /* mid-write; retry */ }
    }
    check("cleanup pass re-ran (flag record rewritten)", flagBack);
    const db2 = readDb(DB2);
    check("(d) approved record untouched by the cleanup", db2[`user:${ids.E}`].status === "approved" && eventsFor(db2, ids.E, "application_approved").length === eApprovedEventsBefore);
    check("(d) evidence-less pending record stays pending", db2[`user:${ids.P}`].status === "pending");
    check("(d) no new approval email for E from the cleanup", eventsFor(db2, ids.E, "approval_email_sent").length === 2);
  }
} finally {
  try { server.kill(); } catch (e) { /* already down */ }
}

console.log(`\nverify-build284: ${passed} passed, ${failed} failed`);
if (failed) { console.error("FAILURES:", fails.join(" | ")); process.exit(1); }
