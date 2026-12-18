#!/usr/bin/env node
// Email preference center — PER-PERSON functionality + tracking
// proof (Build -451 ship addition, Jeff 2026-12-18: "Make sure
// the functionality is there and we are keeping track of it
// properly for each person.").
//
// Against a throwaway local DB and the same fake-SMTP rig as
// verify-emailprefs.mjs, with a REAL test creator and a REAL
// test business (own passwords, own sessions), this proves for
// EACH person:
//   - a mixed preference state set in Settings persists across
//     re-read, across sign-out (session destroyed) and a fresh
//     sign-in;
//   - the stored record in the data store carries that person's
//     own prefs (user.emailPrefs) — and nobody else's;
//   - every change leaves a trail on the person's own record
//     (user.emailPrefsLog): who (the record it sits on), what
//     (category, from, to), when (timestamp), and from where
//     (settings vs one-click), mirrored in the event log;
//   - each automation category honors that person's state: the
//     business's news is ON, so the win-back sweep sends to them
//     on the wire; the creator's messages are OFF, so the gate
//     refuses message-alert mail for their stored record while
//     still allowing their booking mail;
//   - a tokenized link acts on its own person's record only: a
//     one-click for the creator flips the creator's record and
//     leaves the business's untouched, and the business's
//     session cannot claim the creator's footer token (403).
// And for Kayla's forced-off state: a test record at her email
// with stored choices ALL ON still reads all OFF, with the
// hold named in forcedOff, an empty self-change history, and
// her stored record untouched — forced off is distinguishable
// from self-chosen in the tracking itself.
//
// Run: node scripts/verify-emailprefs-tracking.mjs

import { spawn, execFile } from "node:child_process";
const execFileP = (cmd, args, opts) => new Promise((resolve, reject) => {
  execFile(cmd, args, opts, (err, stdout, stderr) => (err ? reject(new Error(String(stderr || stdout || err.message))) : resolve(stdout)));
});
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const PORT = 8997;
const SMTP_PORT = 8998;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_EMAIL = "admin@eptrack.dev";
const ADMIN_PASSWORD = "eptrack-admin-pass";
const CREATOR_EMAIL = "persc@eptrack.dev";
const CREATOR_PASSWORD = "persc-pass-1";
const BIZ_EMAIL = "persb@eptrack.dev";
const BIZ_PASSWORD = "persb-pass-1";
const KAYLA_EMAIL = "kayla@kaylainthecity.com";
const KAYLA_PASSWORD = "kayla-pass-1";
const KAYLA_STORED_AT = "2026-12-01T00:00:00.000Z";

process.env.SIGNL_SMTP_PASS = "fake-app-password";
const require = createRequire(import.meta.url);
const prefsLib = require(path.join(root, "netlify/functions/lib/email-prefs.js"));
const authLib = require(path.join(root, "netlify/functions/lib/auth.js"));

let passed = 0;
let failed = 0;
let currentPart = "boot";
const evidence = {};
function part(name) { currentPart = name; }
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`  ok [${currentPart}] ${name}`); }
  else { failed++; console.error(`FAIL [${currentPart}] ${name}${extra ? " :: " + String(extra).slice(0, 400) : ""}`); }
}

// ---------- fake SMTP server ----------
const smtpMessages = [];
const fakeSmtp = net.createServer((sock) => {
  sock.write("220 fake ESMTP\r\n");
  let buf = "";
  let dataMode = false;
  let cur = null;
  let authStep = 0;
  sock.on("data", (chunk) => {
    if (dataMode) {
      cur.data += chunk.toString("utf8");
      if (cur.data.includes("\r\n.\r\n")) { dataMode = false; smtpMessages.push(cur); cur = null; sock.write("250 OK queued\r\n"); }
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
      else if (up.startsWith("RCPT TO")) { const addr = (line.match(/<([^>]+)>/) || [])[1] || ""; if (cur) cur.rcpt = addr; sock.write("250 OK\r\n"); }
      else if (up === "DATA") { dataMode = true; sock.write("354 End data with <CR><LF>.<CR><LF>\r\n"); }
      else if (up.startsWith("QUIT")) { sock.write("221 Bye\r\n"); sock.end(); }
      else sock.write("250 OK\r\n");
    }
  });
  sock.on("error", () => {});
});
await new Promise((r) => fakeSmtp.listen(SMTP_PORT, "127.0.0.1", r));

// ---------- TLS patch + DB ----------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "signl-eptrack-"));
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
const nowMs = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const D = 86400000;
const pw = (p) => { const { salt, hash } = authLib.hashPassword(p); return { passwordSalt: salt, passwordHash: hash }; };
const seed = {};
seed["user:persc"] = { id: "persc", ...pw(CREATOR_PASSWORD), role: "creator", status: "approved", email: CREATOR_EMAIL, name: "Pers Creator", market: "Nashville", creator: { handle: "persc" }, business: null, createdAt: iso(nowMs - 90 * D), updatedAt: iso(nowMs - 90 * D), reviewedAt: iso(nowMs - 10 * D), tester: false };
seed["email:" + CREATOR_EMAIL] = { userId: "persc" };
seed["user:persb"] = { id: "persb", ...pw(BIZ_PASSWORD), role: "business", status: "approved", email: BIZ_EMAIL, name: "Pers Bistro", market: "Nashville", business: { name: "Pers Bistro", businessName: "Pers Bistro" }, creator: null, createdAt: iso(nowMs - 90 * D), updatedAt: iso(nowMs - 90 * D), reviewedAt: iso(nowMs - 60 * D), lastSignInAt: iso(nowMs - 30 * D), tester: false };
seed["email:" + BIZ_EMAIL] = { userId: "persb" };
seed["user:kaylatrk"] = { id: "kaylatrk", ...pw(KAYLA_PASSWORD), role: "creator", status: "approved", email: KAYLA_EMAIL, name: "Kayla Track", market: "New York City", creator: { handle: "kaylatrk" }, business: null, createdAt: iso(nowMs - 90 * D), updatedAt: iso(nowMs - 90 * D), reviewedAt: iso(nowMs - 10 * D), tester: false, emailPrefs: { booking: true, opportunities: true, messages: true, news: true, tips: true, community: true, updatedAt: KAYLA_STORED_AT } };
seed["email:" + KAYLA_EMAIL] = { userId: "kaylatrk" };
fs.writeFileSync(dbFile, JSON.stringify(seed));

const baseEnv = {
  ...process.env,
  SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: dbFile, SIGNL_TEST_ALLOW_BUSINESS: "1",
  APP_URL: BASE, ADMIN_EMAIL, ADMIN_PASSWORD,
  SIGNL_SMTP_USER: "hello@magpielocal.com", SIGNL_SMTP_PASS: "fake-app-password",
  SIGNL_SMTP_HOST: "127.0.0.1", SIGNL_SMTP_PORT: "465",
  NODE_OPTIONS: `--require ${patchFile}`,
};
for (const k of ["SIGNL_MAIL_STUB", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN", "NOTIFY_EMAIL_PROVIDER", "NOTIFY_EMAIL_FROM", "TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "SIGNL_PREFS_SECRET", "SIGNL_TOKEN_ENC_KEY"]) delete baseEnv[k];

const readDb = () => JSON.parse(fs.readFileSync(dbFile, "utf8"));
const wireTo = (addr) => smtpMessages.filter((m) => m.rcpt === addr);

try {
  // ---------- drive: the business's ON category sends ----------
  part("per-person automation honoring (drive)");
  const drive = `
    const routerLib = require(${JSON.stringify(path.join(root, "netlify/functions/lib/router.js"))});
    (async () => { const wb = await routerLib.runWinbackSweep(); console.log("winback", JSON.stringify(wb)); })().catch((e) => { console.error(e); process.exit(1); });
  `;
  await execFileP("node", ["-e", drive], { cwd: root, env: baseEnv });
  check("business (news ON, nothing turned off): win-back SENT to them on the wire", wireTo(BIZ_EMAIL).length === 1, `wire=${wireTo(BIZ_EMAIL).length}`);
  check("creator (not a win-back audience): nothing sent", wireTo(CREATOR_EMAIL).length === 0);
  const dbAfterDrive = readDb();
  const persbRecDrive = dbAfterDrive["user:persb"];
  check("gate reads the business's own stored record: news allowed, messages allowed (nothing off yet)", prefsLib.kindAllowed(persbRecDrive, "win_back") === true && prefsLib.kindAllowed(persbRecDrive, "message_received") === true);

  // ---------- server ----------
  part("api boot");
  const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: root, env: baseEnv, stdio: ["ignore", "pipe", "pipe"] });
  server.stderr.on("data", (d) => process.stderr.write("[server] " + d));
  const mkClient = () => {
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
    return api;
  };
  let up = false;
  for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(`${BASE}/api/bootstrap`); if (r.ok) up = true; } catch (e) { /* not up yet */ } if (!up) await new Promise((r) => setTimeout(r, 250)); }
  check("server up", up);

  // ---------- creator flow ----------
  part("creator: set, persist, trail");
  const cApi = mkClient();
  const cLogin = await cApi("POST", "/api/auth/login", { email: CREATOR_EMAIL, password: CREATOR_PASSWORD });
  check("creator signs in with their own password", cLogin.status === 200, `status=${cLogin.status}`);
  const c0 = await cApi("GET", "/api/me/email-prefs");
  check("creator starts all six ON, no history, no updatedAt", c0.status === 200 && Object.values(c0.data.emailPrefs).every((v) => v === true) && Object.keys(c0.data.emailPrefs).length === 6 && (c0.data.history || []).length === 0 && c0.data.updatedAt === null, JSON.stringify(c0.data));
  const cPatch = await cApi("PATCH", "/api/me/email-prefs", { news: false, messages: false, tips: true });
  check("creator saves a mixed state (news + messages off)", cPatch.status === 200 && cPatch.data.emailPrefs.news === false && cPatch.data.emailPrefs.messages === false && cPatch.data.emailPrefs.booking === true && cPatch.data.emailPrefs.tips === true, JSON.stringify(cPatch.data && cPatch.data.emailPrefs));
  const c1 = await cApi("GET", "/api/me/email-prefs");
  check("state persists across re-read (reload)", c1.data.emailPrefs.news === false && c1.data.emailPrefs.messages === false && c1.data.emailPrefs.community === true);
  const cLogout = await cApi("POST", "/api/auth/logout", {});
  const cAfterLogout = await cApi("GET", "/api/me/email-prefs");
  check("sign-out destroys the session (prefs read now 401)", cLogout.status === 200 && cAfterLogout.status === 401, `logout=${cLogout.status} after=${cAfterLogout.status}`);
  const cApi2 = mkClient();
  const cLogin2 = await cApi2("POST", "/api/auth/login", { email: CREATOR_EMAIL, password: CREATOR_PASSWORD });
  const c2 = await cApi2("GET", "/api/me/email-prefs");
  check("state persists across sign-out + fresh sign-in", cLogin2.status === 200 && c2.data.emailPrefs.news === false && c2.data.emailPrefs.messages === false && c2.data.emailPrefs.opportunities === true, JSON.stringify(c2.data && c2.data.emailPrefs));
  const dbC = readDb();
  const perscRec = dbC["user:persc"];
  evidence.creatorRecord = { emailPrefs: perscRec.emailPrefs, emailPrefsLog: perscRec.emailPrefsLog };
  check("stored record carries the creator's own prefs", perscRec.emailPrefs.news === false && perscRec.emailPrefs.messages === false && perscRec.emailPrefs.tips === true && typeof perscRec.emailPrefs.updatedAt === "string", JSON.stringify(perscRec.emailPrefs));
  check("trail on the creator's record: ONE entry, settings source, both flips with from/to + timestamp", Array.isArray(perscRec.emailPrefsLog) && perscRec.emailPrefsLog.length === 1 && perscRec.emailPrefsLog[0].source === "settings" && !!perscRec.emailPrefsLog[0].at && perscRec.emailPrefsLog[0].changes.length === 2 && perscRec.emailPrefsLog[0].changes.some((x) => x.category === "news" && x.from === true && x.to === false) && perscRec.emailPrefsLog[0].changes.some((x) => x.category === "messages" && x.from === true && x.to === false), JSON.stringify(perscRec.emailPrefsLog));
  const evSaved = Object.values(dbC).find((v) => v && v.type === "email_prefs_saved" && v.subjectId === "persc");
  check("the same change is mirrored in the event log", !!evSaved && Array.isArray(evSaved.data.changes) && evSaved.data.changes.length === 2, JSON.stringify(evSaved && evSaved.data));
  check("gate on the creator's stored record: message alert REFUSED, booking mail ALLOWED", prefsLib.kindAllowed(perscRec, "message_received") === false && prefsLib.kindAllowed(perscRec, "booking_confirmed") === true && prefsLib.kindAllowed(perscRec, "win_back") === false && prefsLib.kindAllowed(perscRec, "profile_completion_reminder") === true);

  // creator flips news back on -> second trail entry
  const cPatch2 = await cApi2("PATCH", "/api/me/email-prefs", { news: true });
  const dbC2 = readDb();
  check("second change appends a second trail entry (news false -> true)", cPatch2.status === 200 && dbC2["user:persc"].emailPrefsLog.length === 2 && dbC2["user:persc"].emailPrefsLog[1].changes.length === 1 && dbC2["user:persc"].emailPrefsLog[1].changes[0].category === "news" && dbC2["user:persc"].emailPrefsLog[1].changes[0].from === false && dbC2["user:persc"].emailPrefsLog[1].changes[0].to === true, JSON.stringify(dbC2["user:persc"].emailPrefsLog));

  // ---------- one-click acts on its own person only ----------
  part("token isolation");
  const ocTok = prefsLib.signPrefsToken("persc", "community");
  const oc = await fetch(`${BASE}/api/email-prefs/unsubscribe?t=${ocTok}`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "List-Unsubscribe=One-Click" });
  check("creator's one-click POST answers 200 (community)", oc.status === 200);
  const dbT = readDb();
  check("one-click flipped the CREATOR's community off and trailed it (source named)", dbT["user:persc"].emailPrefs.community === false && dbT["user:persc"].emailPrefsLog.length === 3 && dbT["user:persc"].emailPrefsLog[2].source === "list_unsubscribe_oneclick" && dbT["user:persc"].emailPrefsLog[2].changes[0].category === "community", JSON.stringify(dbT["user:persc"].emailPrefsLog && dbT["user:persc"].emailPrefsLog[2]));
  check("the BUSINESS's record is untouched by the creator's one-click", dbT["user:persb"].emailPrefs === undefined && dbT["user:persb"].emailPrefsLog === undefined, JSON.stringify(dbT["user:persb"].emailPrefs));

  // ---------- business flow ----------
  part("business: own state, own trail");
  const bApi = mkClient();
  const bLogin = await bApi("POST", "/api/auth/login", { email: BIZ_EMAIL, password: BIZ_PASSWORD });
  check("business signs in with their own password", bLogin.status === 200, `status=${bLogin.status}`);
  const claimByBiz = await bApi("POST", "/api/me/email-prefs/claim", { token: prefsLib.signPrefsToken("persc", "news") });
  check("business session cannot claim the creator's footer token (403)", claimByBiz.status === 403, `status=${claimByBiz.status}`);
  const b0 = await bApi("GET", "/api/me/email-prefs");
  check("business starts all six ON with the business labels", b0.status === 200 && Object.values(b0.data.emailPrefs).every((v) => v === true) && b0.data.labels.opportunities === "New creators in your market" && b0.data.labels.messages === "Messages", JSON.stringify(b0.data && b0.data.labels));
  const bPatch = await bApi("PATCH", "/api/me/email-prefs", { opportunities: false });
  check("business turns off new-creator alerts only", bPatch.status === 200 && bPatch.data.emailPrefs.opportunities === false && bPatch.data.emailPrefs.news === true && bPatch.data.emailPrefs.messages === true, JSON.stringify(bPatch.data && bPatch.data.emailPrefs));
  const dbB = readDb();
  evidence.businessRecord = { emailPrefs: dbB["user:persb"].emailPrefs, emailPrefsLog: dbB["user:persb"].emailPrefsLog };
  check("business's stored record + trail carry only their own change", dbB["user:persb"].emailPrefs.opportunities === false && dbB["user:persb"].emailPrefsLog.length === 1 && dbB["user:persb"].emailPrefsLog[0].changes.length === 1 && dbB["user:persb"].emailPrefsLog[0].changes[0].category === "opportunities", JSON.stringify(dbB["user:persb"].emailPrefsLog));
  check("gate on the business's stored record: roster digest REFUSED, booking + messages ALLOWED", prefsLib.kindAllowed(dbB["user:persb"], "roster_digest") === false && prefsLib.kindAllowed(dbB["user:persb"], "booking_confirmed") === true && prefsLib.kindAllowed(dbB["user:persb"], "message_received") === true);
  check("creator's record unaffected by the business's save", dbB["user:persc"].emailPrefs.opportunities === undefined && dbB["user:persc"].emailPrefs.community === false);

  // ---------- Kayla: forced off, distinguishable ----------
  part("kayla forced-off tracking");
  const kApi = mkClient();
  const kLogin = await kApi("POST", "/api/auth/login", { email: KAYLA_EMAIL, password: KAYLA_PASSWORD });
  check("kayla test record signs in", kLogin.status === 200, `status=${kLogin.status}`);
  const k0 = await kApi("GET", "/api/me/email-prefs");
  evidence.kaylaGet = k0.data;
  check("effective state reads ALL OFF despite stored all-ON choices", k0.status === 200 && Object.values(k0.data.emailPrefs).every((v) => v === false), JSON.stringify(k0.data && k0.data.emailPrefs));
  check("the hold is NAMED in forcedOff (all six), separate from her choices", Array.isArray(k0.data.forcedOff) && k0.data.forcedOff.length === 6 && k0.data.forcedOff.includes("messages"), JSON.stringify(k0.data.forcedOff));
  check("her history is empty and updatedAt is her own stored one (no self-change, nothing rewritten)", (k0.data.history || []).length === 0 && k0.data.updatedAt === KAYLA_STORED_AT, JSON.stringify({ updatedAt: k0.data.updatedAt, history: k0.data.history }));
  const dbK = readDb();
  evidence.kaylaRecord = { emailPrefs: dbK["user:kaylatrk"].emailPrefs, emailPrefsLog: dbK["user:kaylatrk"].emailPrefsLog || null };
  check("stored record still carries her all-ON choices (the hold lives in code, not in her record)", dbK["user:kaylatrk"].emailPrefs.news === true && dbK["user:kaylatrk"].emailPrefs.messages === true && dbK["user:kaylatrk"].emailPrefsLog === undefined, JSON.stringify(dbK["user:kaylatrk"].emailPrefs));
  check("module read of her stored record: stored values say ON, effective prefs say OFF", prefsLib.storedCategoryValue(dbK["user:kaylatrk"], "news") === true && prefsLib.prefsOf(dbK["user:kaylatrk"]).news === false && prefsLib.forcedOffCategories(dbK["user:kaylatrk"]).length === 6);

  server.kill("SIGTERM");
  console.log("\nEVIDENCE (stored records):");
  console.log("creator:", JSON.stringify(evidence.creatorRecord));
  console.log("business:", JSON.stringify(evidence.businessRecord));
  console.log("kayla GET:", JSON.stringify(evidence.kaylaGet));
  console.log("kayla record:", JSON.stringify(evidence.kaylaRecord));
} catch (e) {
  failed++;
  console.error("SUITE ERROR:", e && e.stack || e);
} finally {
  fakeSmtp.close();
  console.log(`\nverify-emailprefs-tracking: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
