#!/usr/bin/env node
// Email-fix build verification (the full email-audit fix list).
//
// Proves, against a throwaway local DB and a FAKE SMTP server
// (a plain TCP server the app's TLS SMTP client is patched to
// dial via NODE_OPTIONS, so the REAL wire bytes are captured;
// no real mail is ever sent):
//   Fix 1  the notification rail's email leg sends through the
//          app's SMTP path when no Resend/Postmark key exists:
//          outbox records sent/transmitted/provider "smtp" on
//          success and failed + reason on failure; the SMS leg
//          (no fallback exists) records its sandbox row with
//          reason "sms_provider_not_configured".
//   Fix 2a approval flows return the email outcome: manager
//          application approval + manager creation carry
//          emailSent; /admin/review returns approvalEmail for
//          approvals and emailOutcome for rejections; app.js
//          renders them (static).
//   Fix 2b GET /admin/email-health carries criticalFailures +
//          criticalFailureCount; GET /admin/automations carries
//          criticalEmailAlert from the same event records.
//   Fix 2c the Automations "Last sent" indicator reads the
//          event `ts`: seeded team_welcome / password_reset
//          sends to jeff+manager@magpielocal.com (the Dec 16
//          production case) read back as sent, with the time.
//   Fix 3  critical kinds retry in-request: a failing reset
//          address sees exactly 3 SMTP attempts and exactly ONE
//          password_reset_email_not_sent event with attempts=3;
//          POST /admin/email-health/resend re-issues a fresh
//          reset email and the old failure reads resolved.
//   Fix 4  List-Unsubscribe: a non-critical rejection email
//          carries the header on the wire; a critical password
//          reset email does not.
//
// Run: node scripts/verify-emailfix.mjs

import { spawn, execFile } from "node:child_process";
const execFileP = (cmd, args, opts) => new Promise((resolve, reject) => {
  execFile(cmd, args, opts, (err, stdout, stderr) => (err ? reject(new Error(String(stderr || err.message))) : resolve(stdout)));
});
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const PORT = 8997;
const SMTP_PORT = 8998;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_EMAIL = "admin@efix.dev";
const ADMIN_PASSWORD = "efix-admin-password-1";

let passed = 0;
let failed = 0;
let currentPart = "boot";
function part(name) { currentPart = name; }
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`  ok [${currentPart}] ${name}`); }
  else { failed++; console.error(`FAIL [${currentPart}] ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

// ---------- fake SMTP server (plain TCP; the app's tls.connect
// is patched to dial it, so smtpSend speaks its line protocol
// unchanged and we capture the real message bytes) ----------
const smtpMessages = [];   // completed messages { rcpt, data }
const smtpRcptAttempts = []; // every RCPT TO address, in order
const fakeSmtp = net.createServer((sock) => {
  sock.write("220 fake ESMTP\r\n");
  let buf = "";
  let dataMode = false;
  let cur = null;
  let authStep = 0;
  sock.on("data", (chunk) => {
    if (dataMode) {
      cur.data += chunk.toString("utf8");
      if (cur.data.includes("\r\n.\r\n")) {
        dataMode = false;
        smtpMessages.push(cur);
        cur = null;
        sock.write("250 OK queued\r\n");
      }
      return;
    }
    buf += chunk.toString("utf8");
    let idx;
    while ((idx = buf.indexOf("\r\n")) > -1) {
      const line = buf.slice(0, idx);
      buf = buf.slice(idx + 2);
      const up = line.toUpperCase();
      if (up.startsWith("EHLO") || up.startsWith("HELO")) sock.write("250 fake greets\r\n");
      else if (up.startsWith("AUTH LOGIN")) { authStep = 1; sock.write("334 VXNlcm5hbWU6\r\n"); }
      else if (authStep === 1) { authStep = 2; sock.write("334 UGFzc3dvcmQ6\r\n"); }
      else if (authStep === 2) { authStep = 0; sock.write("235 Authentication successful\r\n"); }
      else if (up.startsWith("MAIL FROM")) { cur = { rcpt: null, data: "" }; sock.write("250 OK\r\n"); }
      else if (up.startsWith("RCPT TO")) {
        const addr = (line.match(/<([^>]+)>/) || [])[1] || "";
        smtpRcptAttempts.push(addr);
        if (/stubfail/i.test(addr)) sock.write("550 No such user\r\n");
        else { if (cur) cur.rcpt = addr; sock.write("250 OK\r\n"); }
      } else if (up === "DATA") { dataMode = true; sock.write("354 End data with <CR><LF>.<CR><LF>\r\n"); }
      else if (up.startsWith("QUIT")) { sock.write("221 Bye\r\n"); sock.end(); }
      else sock.write("250 OK\r\n");
    }
  });
  sock.on("error", () => {});
});
await new Promise((r) => fakeSmtp.listen(SMTP_PORT, "127.0.0.1", r));

// ---------- TLS patch: redirect tls.connect to the fake ----------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "signl-efix-"));
const patchFile = path.join(tmp, "tls-patch.cjs");
fs.writeFileSync(patchFile, `
const net = require("net");
const tls = require("tls");
tls.connect = function (port, host, opts, cb) {
  if (typeof opts === "function") { cb = opts; }
  return net.connect(${SMTP_PORT}, "127.0.0.1", cb);
};
`);
const dbFile = path.join(tmp, "db.json");

// ---------- seed ----------
const nowMs = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const day = iso(nowMs).slice(0, 10);
const seedUser = (id, extra) => ({ id, passwordSalt: "seed", passwordHash: "seed", createdAt: iso(nowMs - 86400000), updatedAt: iso(nowMs - 86400000), tester: false, ...extra });
const seed = {};
seed["user:good1"] = seedUser("good1", { role: "creator", status: "approved", email: "good1@efix.dev", name: "Good One", market: "Nashville", creator: { handle: "goodone" }, business: null });
seed["email:good1@efix.dev"] = { userId: "good1" };
seed["user:fail1"] = seedUser("fail1", { role: "creator", status: "approved", email: "stubfail@efix.dev", name: "Fail One", market: "Nashville", creator: { handle: "failone" }, business: null });
seed["email:stubfail@efix.dev"] = { userId: "fail1" };
seed["user:mgrfail"] = seedUser("mgrfail", { role: "creator", status: "approved", email: "mgrfail@efix.dev", name: "Mgr Fail", market: "Nashville", creator: { handle: "mgrfail" }, business: null });
seed["email:mgrfail@efix.dev"] = { userId: "mgrfail" };
seed["user:pend1"] = seedUser("pend1", { role: "creator", status: "pending", email: "pend1@efix.dev", name: "Pend One", market: "Nashville", creator: { handle: "pendone" }, business: null });
seed["email:pend1@efix.dev"] = { userId: "pend1" };
seed["user:pend2"] = seedUser("pend2", { role: "creator", status: "pending", email: "pend2@efix.dev", name: "Pend Two", market: "Nashville", creator: { handle: "pendtwo" }, business: null });
seed["email:pend2@efix.dev"] = { userId: "pend2" };
seed["user:railgood"] = seedUser("railgood", { role: "creator", status: "approved", email: "railgood@efix.dev", name: "Rail Good", market: "Nashville", phone: "+15550009999", creator: { handle: "railgood" }, business: null });
seed["user:railfail"] = seedUser("railfail", { role: "creator", status: "approved", email: "stubfail-rail@efix.dev", name: "Rail Fail", market: "Nashville", phone: "+15550008888", creator: { handle: "railfail" }, business: null });
seed["mgrapply:mg1"] = { id: "mg1", email: "mgrapply@efix.dev", contactName: "Mgr Applicant", agencyName: "Efix Agency", status: "pending", createdAt: iso(nowMs - 3600000), updatedAt: iso(nowMs - 3600000) };
// The Dec 16 production case (fix 2c): real sends of team_welcome
// and password_reset to jeff+manager@magpielocal.com exist in the
// event log; the Automations indicator must read them as sent.
const T_TEAM = iso(nowMs - 20 * 60000);
const T_RESET = iso(nowMs - 10 * 60000);
const T_FAIL = iso(nowMs - 30 * 60000);
seed[`event:${day}:efix-ev-1`] = { id: "efix-ev-1", ts: T_TEAM, type: "team_welcome_email_sent", actorId: "admin1", actorRole: "admin", subjectId: "mgrjeff", market: null, data: { kind: "team_welcome", to: "jeff+manager@magpielocal.com", subject: "Welcome", profile: "default" } };
seed[`event:${day}:efix-ev-2`] = { id: "efix-ev-2", ts: T_RESET, type: "password_reset_email_sent", actorId: "admin1", actorRole: "admin", subjectId: "mgrjeff", market: null, data: { kind: "password_reset", to: "jeff+manager@magpielocal.com", subject: "Reset", profile: "default" } };
seed[`event:${day}:efix-ev-3`] = { id: "efix-ev-3", ts: T_FAIL, type: "password_reset_email_not_sent", actorId: "mgrfail", actorRole: "creator", subjectId: "mgrfail", market: "Nashville", data: { kind: "password_reset", to: "mgrfail@efix.dev", subject: "Reset", profile: "default", reason: "SMTP timeout", attempts: 3 } };
fs.writeFileSync(dbFile, JSON.stringify(seed));

const baseEnv = {
  ...process.env,
  SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: dbFile, SIGNL_TEST_ALLOW_BUSINESS: "1",
  APP_URL: BASE, ADMIN_EMAIL, ADMIN_PASSWORD,
  SIGNL_SMTP_USER: "hello@magpielocal.com", SIGNL_SMTP_PASS: "fake-app-password",
  SIGNL_SMTP_HOST: "127.0.0.1", SIGNL_SMTP_PORT: "465",
  NODE_OPTIONS: `--require ${patchFile}`,
};
for (const k of ["SIGNL_MAIL_STUB", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN", "NOTIFY_EMAIL_PROVIDER", "NOTIFY_EMAIL_FROM", "TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER"]) delete baseEnv[k];

// ---------- static wiring ----------
const notifyJs = fs.readFileSync(path.join(root, "netlify/functions/lib/notify.js"), "utf8");
const routerJs = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
try {
  part("static wiring");
  check("fix1: rail has the SMTP fallback (emailTransport + transmitEmailSmtp)", notifyJs.includes("function emailTransport()") && notifyJs.includes("transmitEmailSmtp") && notifyJs.includes('provider: "smtp"'));
  check("fix1: no-transport rows are honestly labelled", notifyJs.includes("email_transport_not_configured") && notifyJs.includes("sms_provider_not_configured"));
  check("fix3: deliverEmail retries critical kinds, bounded", routerJs.includes("const maxAttempts = criticalKind ? 3 : 1") && routerJs.includes("automationsCatalog.CRITICAL_KINDS.has(kind)"));
  check("fix4: deliverEmail defaults List-Unsubscribe on for non-critical kinds", routerJs.includes("const wantUnsubscribe = opts && typeof opts.listUnsubscribe === \"boolean\" ? opts.listUnsubscribe : !criticalKind"));
  check("fix4: two named call sites pass the flag explicitly; win_back rides the default (its exact call shape is pinned by verify-build273-routerb)", routerJs.includes('deliverEmail("profile_completion_reminder", u, mail.subject, mail.text, null, { html: mail.html, listUnsubscribe: true })') && routerJs.includes("listUnsubscribe: true }); } catch (e) { /* best-effort; the note below is the in-app record */ }") && routerJs.includes('deliverEmail("win_back", u, mail.subject, mail.text, null, { html: mail.html })'));
  check("fix2c: Last sent reads the event ts", routerJs.includes("at: hit.ts || hit.at || hit.createdAt || null"));
  check("fix2b: criticalEmailFailures derives from the event log", routerJs.includes("async function criticalEmailFailures(") && routerJs.includes("criticalEmailAlert"));
  check("fix3: resend endpoint exists", routerJs.includes('seg[1] === "email-health" && seg[2] === "resend"'));
  check("fix2a: review UI renders approvalEmail + emailOutcome", appJs.includes("r.approvalEmail.note") && appJs.includes("r.emailOutcome"));
  check("fix2a: manager review UI reports emailSent truthfully", appJs.includes("the set-password email did NOT go out"));
  check("fix2b/3 UI: critical failure banner + resend handler", appJs.includes("Critical email failures:") && appJs.includes("a138EmailResend"));

  // ---------- fix 1: drive the rail lib directly (pre-server,
  // so the child's file writes are what the server boots with) --
  part("fix1 rail fallback (lib drive)");
  const drive = `
    const notifyLib = require(${JSON.stringify(path.join(root, "netlify/functions/lib/notify.js"))});
    const store = require(${JSON.stringify(path.join(root, "netlify/functions/lib/store.js"))});
    (async () => {
      const g = await store.get("user:railgood");
      const f = await store.get("user:railfail");
      await notifyLib.notify(g, "creator_offer_new", { businessName: "Efix Bistro", offerTitle: "Tasting night" });
      await notifyLib.notify(f, "creator_offer_new", { businessName: "Efix Bistro", offerTitle: "Tasting night" });
      console.log("rail drive done");
    })().catch((e) => { console.error(e); process.exit(1); });
  `;
  // Async on purpose: the fake SMTP server lives in THIS
  // process, so the suite's event loop must stay free to answer
  // the child's SMTP session while the drive runs.
  await execFileP("node", ["-e", drive], { cwd: root, env: baseEnv });
  const dbAfterDrive = JSON.parse(fs.readFileSync(dbFile, "utf8"));
  const outboxFor = (uid) => Object.values(dbAfterDrive).filter((v) => v && v.userId === uid && v.channel && v.eventType === "creator_offer_new");
  const gRows = outboxFor("railgood");
  const gMail = gRows.find((e) => e.channel === "email");
  const gSms = gRows.find((e) => e.channel === "sms");
  check("rail email SENT through SMTP fallback", !!gMail && gMail.status === "sent" && gMail.transmitted === true && gMail.provider === "smtp" && gMail.sandbox === false, JSON.stringify(gMail));
  check("rail SMS stays sandbox, honestly labelled", !!gSms && gSms.status === "sandbox" && gSms.transmitted === false && gSms.reason === "sms_provider_not_configured", JSON.stringify(gSms));
  const fRows = outboxFor("railfail");
  const fMail = fRows.find((e) => e.channel === "email");
  check("rail email failure recorded as failed + reason, never sandbox success", !!fMail && fMail.status === "failed" && fMail.transmitted === false && /SMTP expected 250/.test(fMail.reason || ""), JSON.stringify(fMail));
  check("fake SMTP actually received the railgood message", smtpMessages.some((m) => m.rcpt === "railgood@efix.dev"));

  // ---------- server ----------
  part("server boot");
  const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: root, env: baseEnv, stdio: ["ignore", "pipe", "pipe"] });
  server.stderr.on("data", (d) => process.stderr.write("[server] " + d));
  const jar = new Map();
  const api = async (method, p, body) => {
    const h = { "Content-Type": "application/json" };
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) h.Cookie = cookie;
    const res = await fetch(BASE + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) for (const piece of setCookie.split(/,(?=[^;]+=)/)) { const m = piece.trim().match(/^([^=]+)=([^;]*)/); if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); } }
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch (e) { /* not json */ }
    return { status: res.status, data, text };
  };
  let up = false;
  for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${BASE}/api/bootstrap`); if (r.ok) up = true; } catch (e) { /* not up yet */ } if (!up) await new Promise((r) => setTimeout(r, 250)); }
  check("server up", up);
  const login = await api("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  check("admin login", login.status === 200, `status=${login.status}`);

  // ---------- fix 2c ----------
  part("fix2c last sent");
  const tw = await api("GET", "/api/admin/automations/team_welcome");
  check("team_welcome Last sent = the Dec 16-style send", tw.status === 200 && tw.data.lastSent && tw.data.lastSent.at === T_TEAM && tw.data.lastSent.to === "jeff+manager@magpielocal.com", JSON.stringify(tw.data && tw.data.lastSent));
  const pr = await api("GET", "/api/admin/automations/password_reset");
  check("password_reset Last sent = the seeded send", pr.status === 200 && pr.data.lastSent && pr.data.lastSent.at === T_RESET && pr.data.lastSent.to === "jeff+manager@magpielocal.com", JSON.stringify(pr.data && pr.data.lastSent));

  // ---------- fix 2b ----------
  part("fix2b critical failure visibility");
  const health = await api("GET", "/api/admin/email-health");
  const mgrFailure = (health.data.criticalFailures || []).find((f) => f.userId === "mgrfail" && f.kind === "password_reset");
  check("email-health lists the critical failure, unresolved + resendable", health.status === 200 && !!mgrFailure && mgrFailure.resolved === false && mgrFailure.resendable === true && mgrFailure.domain === "efix.dev", JSON.stringify(health.data.criticalFailures));
  check("email-health criticalFailureCount >= 1", (health.data.criticalFailureCount || 0) >= 1, `count=${health.data.criticalFailureCount}`);
  const autos = await api("GET", "/api/admin/automations");
  check("automations room carries criticalEmailAlert with the failure", autos.status === 200 && autos.data.criticalEmailAlert && autos.data.criticalEmailAlert.count >= 1 && autos.data.criticalEmailAlert.failures.some((f) => f.userId === "mgrfail"), JSON.stringify(autos.data.criticalEmailAlert).slice(0, 250));
  const conn = await api("GET", "/api/admin/connections");
  const resendRow = (conn.data.rows || []).find((r) => r.id === "resend");
  check("connections board: rail email live via the main mailbox", !!resendRow && /Live via the main mailbox/.test(resendRow.state), resendRow && resendRow.state);
  const railEntry = (autos.data.groups || []).flatMap((g) => g.entries).find((e) => e.lane === "rail");
  check("automations rail envNote: texts sandbox, email sends", !!railEntry && /Texts are in sandbox/.test(railEntry.envNote || "") && /Rail email sends/.test(railEntry.envNote || ""), railEntry && railEntry.envNote);

  // ---------- fix 3: manual resend ----------
  part("fix3 manual resend");
  const resend = await api("POST", "/api/admin/email-health/resend", { kind: "password_reset", userId: "mgrfail" });
  check("resend password_reset -> emailSent true", resend.status === 200 && resend.data.emailSent === true, JSON.stringify(resend.data));
  check("resend really sent a fresh reset email", smtpMessages.some((m) => m.rcpt === "mgrfail@efix.dev"));
  const health2 = await api("GET", "/api/admin/email-health");
  const mgrFailure2 = (health2.data.criticalFailures || []).find((f) => f.userId === "mgrfail" && f.kind === "password_reset" && f.ts === T_FAIL);
  check("the old failure now reads resolved", !!mgrFailure2 && mgrFailure2.resolved === true, JSON.stringify(mgrFailure2));
  const resendBad = await api("POST", "/api/admin/email-health/resend", { kind: "account_deletion", userId: "mgrfail" });
  check("account_deletion resend refused in plain words (400)", resendBad.status === 400, `status=${resendBad.status}`);

  // ---------- fix 3: in-request retry ----------
  part("fix3 retry + fix4 critical header");
  const rcptsBefore = smtpRcptAttempts.filter((a) => a === "stubfail@efix.dev").length;
  const forgotFail = await api("POST", "/api/auth/forgot", { email: "stubfail@efix.dev" });
  check("forgot stays neutral on failure (200 ok)", forgotFail.status === 200 && forgotFail.data && forgotFail.data.ok === true, `status=${forgotFail.status}`);
  const rcptsAfter = smtpRcptAttempts.filter((a) => a === "stubfail@efix.dev").length;
  check("SMTP saw exactly 3 attempts for the failing reset", rcptsAfter - rcptsBefore === 3, `attempts=${rcptsAfter - rcptsBefore}`);
  const failEvents = await api("GET", "/api/admin/events?type=password_reset_email_not_sent");
  const fail1Events = (failEvents.data.events || []).filter((e) => e.subjectId === "fail1");
  check("exactly ONE not_sent event, carrying attempts=3", fail1Events.length === 1 && fail1Events[0].data && fail1Events[0].data.attempts === 3, JSON.stringify(fail1Events.map((e) => e.data)));
  const forgotGood = await api("POST", "/api/auth/forgot", { email: "good1@efix.dev" });
  check("forgot good address ok", forgotGood.status === 200 && forgotGood.data.ok === true);
  const resetMsg = smtpMessages.filter((m) => m.rcpt === "good1@efix.dev").pop();
  check("password reset email sent on the wire", !!resetMsg);
  check("critical reset email carries NO List-Unsubscribe", !!resetMsg && !/List-Unsubscribe/i.test(resetMsg.data), resetMsg && resetMsg.data.slice(0, 200));

  // ---------- fix 2a + fix 4: review flows ----------
  part("fix2a review outcomes + fix4 non-critical header");
  const reject = await api("POST", "/api/admin/review", { userId: "pend2", decision: "reject" });
  check("reject returns emailOutcome sent=true", reject.status === 200 && reject.data.emailOutcome && reject.data.emailOutcome.sent === true, JSON.stringify(reject.data));
  const rejMsg = smtpMessages.filter((m) => m.rcpt === "pend2@efix.dev").pop();
  check("non-critical rejection email carries List-Unsubscribe on the wire", !!rejMsg && /List-Unsubscribe: <mailto:hello@magpielocal\.com\?subject=unsubscribe>/.test(rejMsg.data), rejMsg && rejMsg.data.slice(0, 300));
  const approve = await api("POST", "/api/admin/review", { userId: "pend1", decision: "approve" });
  check("approve returns approvalEmail with a plain note", approve.status === 200 && approve.data.approvalEmail && typeof approve.data.approvalEmail.note === "string" && approve.data.approvalEmail.note.length > 0, JSON.stringify(approve.data.approvalEmail));

  // ---------- fix 2a: manager flows ----------
  part("fix2a manager flows");
  const mgrReview = await api("POST", "/api/admin/manager-applications/mg1/review", { decision: "approve" });
  check("manager application approval returns emailSent=true", mgrReview.status === 200 && mgrReview.data.emailSent === true, JSON.stringify(mgrReview.data).slice(0, 250));
  check("manager welcome email really sent", smtpMessages.some((m) => m.rcpt === "mgrapply@efix.dev"));
  const mgrCreate = await api("POST", "/api/admin/managers", { email: "newmgr@efix.dev", name: "New Mgr", agencyName: "Efix" });
  check("manager creation returns emailSent=true", mgrCreate.status === 201 && mgrCreate.data.emailSent === true, JSON.stringify(mgrCreate.data).slice(0, 250));

  server.kill("SIGTERM");
} catch (e) {
  failed++;
  console.error("SUITE ERROR", e);
} finally {
  fakeSmtp.close();
}
console.log(`\nverify-emailfix: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
