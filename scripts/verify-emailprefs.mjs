#!/usr/bin/env node
// Email preference center verification (Build -451).
//
// Proves, against a throwaway local DB and a FAKE SMTP server
// (the app's TLS SMTP client is patched to dial it, so the REAL
// wire bytes are captured; no real mail is ever sent):
//   1. The taxonomy module: defaults all ON, per-category reads,
//      the Kayla forced-off record, token sign/verify/tamper.
//   2. The win-back automation honors the gate: a dormant
//      business with News off is skipped (event reason
//      pref_category_off, nothing on the wire); a dormant
//      business with everything on is sent, and its wire bytes
//      carry the one-click List-Unsubscribe URL for the news
//      category, the List-Unsubscribe-Post header, and the
//      manage-preferences footer line. A dormant business at
//      Kayla's email (test record) is skipped with NO stored
//      prefs at all — the forced-off record does it alone.
//   3. A second automation (profile completion reminder, tips
//      category): off is skipped, on is sent.
//   4. The notification rail's email leg: opportunities off
//      suppresses the email leg only (outbox row
//      suppressed_pref / pref_category_off:opportunities, no
//      wire send); on sends.
//   5. The API: GET/PATCH /me/email-prefs round trip; the
//      one-click POST flips ONLY its own category; a bad token
//      is refused; the footer-token claim refuses a token that
//      names a different account.
//   6. Static wiring: settings panel in both dashboards, the
//      booking warning, the deep link, the stamp.
//
// Run: node scripts/verify-emailprefs.mjs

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
const PORT = 8995;
const SMTP_PORT = 8996;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_EMAIL = "admin@eprefs.dev";
const ADMIN_PASSWORD = "eprefs-admin-pass";

process.env.SIGNL_SMTP_PASS = "fake-app-password"; // token secret chain parity with the children
const require = createRequire(import.meta.url);
const prefsLib = require(path.join(root, "netlify/functions/lib/email-prefs.js"));

let passed = 0;
let failed = 0;
let currentPart = "boot";
function part(name) { currentPart = name; }
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`  ok [${currentPart}] ${name}`); }
  else { failed++; console.error(`FAIL [${currentPart}] ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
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
        if (cur) cur.rcpt = addr;
        sock.write("250 OK\r\n");
      } else if (up === "DATA") { dataMode = true; sock.write("354 End data with <CR><LF>.<CR><LF>\r\n"); }
      else if (up.startsWith("QUIT")) { sock.write("221 Bye\r\n"); sock.end(); }
      else sock.write("250 OK\r\n");
    }
  });
  sock.on("error", () => {});
});
await new Promise((r) => fakeSmtp.listen(SMTP_PORT, "127.0.0.1", r));

// ---------- TLS patch ----------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "signl-eprefs-"));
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
const D = 86400000;
const seedUser = (id, extra) => ({ id, passwordSalt: "seed", passwordHash: "seed", createdAt: iso(nowMs - 90 * D), updatedAt: iso(nowMs - 90 * D), tester: false, ...extra });
const bizExtra = (name) => ({ role: "business", status: "approved", name, market: "Nashville", business: { name, businessName: name }, lastSignInAt: iso(nowMs - 30 * D), reviewedAt: iso(nowMs - 60 * D) });
const seed = {};
seed["user:wbon"] = seedUser("wbon", { email: "wbon@eprefs.dev", ...bizExtra("Eprefs Bistro On") });
seed["email:wbon@eprefs.dev"] = { userId: "wbon" };
seed["user:wboff"] = seedUser("wboff", { email: "wboff@eprefs.dev", emailPrefs: { news: false }, ...bizExtra("Eprefs Bistro Off") });
seed["email:wboff@eprefs.dev"] = { userId: "wboff" };
seed["user:msgbiz"] = seedUser("msgbiz", { email: "msgbiz@eprefs.dev", emailPrefs: { messages: false }, ...bizExtra("Eprefs Msg Bistro") });
seed["email:msgbiz@eprefs.dev"] = { userId: "msgbiz" };
seed["user:kayla451"] = seedUser("kayla451", { email: "kayla@kaylainthecity.com", ...bizExtra("Kayla Test Biz") });
seed["email:kayla@kaylainthecity.com"] = { userId: "kayla451" };
seed["user:tipoff"] = seedUser("tipoff", { role: "creator", status: "approved", email: "tipoff@eprefs.dev", name: "Tip Off", market: "Nashville", creator: { handle: "tipoff" }, business: null, reviewedAt: iso(nowMs - 10 * D), emailPrefs: { tips: false } });
seed["email:tipoff@eprefs.dev"] = { userId: "tipoff" };
seed["user:tipon"] = seedUser("tipon", { role: "creator", status: "approved", email: "tipon@eprefs.dev", name: "Tip On", market: "Nashville", creator: { handle: "tipon" }, business: null, reviewedAt: iso(nowMs - 10 * D) });
seed["email:tipon@eprefs.dev"] = { userId: "tipon" };
seed["user:railoff"] = seedUser("railoff", { role: "creator", status: "approved", email: "railoff@eprefs.dev", name: "Rail Off", market: "Nashville", phone: "+15550001111", creator: { handle: "railoff" }, business: null, emailPrefs: { opportunities: false } });
seed["email:railoff@eprefs.dev"] = { userId: "railoff" };
seed["user:railon"] = seedUser("railon", { role: "creator", status: "approved", email: "railon@eprefs.dev", name: "Rail On", market: "Nashville", phone: "+15550002222", creator: { handle: "railon" }, business: null });
seed["email:railon@eprefs.dev"] = { userId: "railon" };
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

try {
  // ---------- 1. taxonomy module ----------
  part("taxonomy module");
  const bare = { id: "x1", email: "someone@example.com" };
  check("defaults: a bare record reads every category ON", Object.values(prefsLib.prefsOf(bare)).every((v) => v === true));
  check("billing always allowed, even with everything else off", prefsLib.categoryAllowed({ email: "a@b.c", emailPrefs: { booking: false, opportunities: false, news: false, tips: false, community: false } }, "billing") === true);
  check("one category off leaves the others on", prefsLib.categoryAllowed({ email: "a@b.c", emailPrefs: { news: false } }, "news") === false && prefsLib.categoryAllowed({ email: "a@b.c", emailPrefs: { news: false } }, "tips") === true);
  check("kind map: win_back is news, approval is billing, post_reminder_2 is booking", prefsLib.kindCategory("win_back") === "news" && prefsLib.kindCategory("approval") === "billing" && prefsLib.kindCategory("post_reminder_2") === "booking");
  check("kind map: message_received is its OWN category (messages), not booking", prefsLib.kindCategory("message_received") === "messages" && prefsLib.kindCategory("booking_confirmed") === "booking" && prefsLib.kindCategory("offer_deadline") === "booking");
  check("six switchable categories, messages among them", prefsLib.SWITCHABLE_CATEGORIES.length === 6 && prefsLib.SWITCHABLE_CATEGORIES.includes("messages"));
  const msgOff = { email: "m@b.c", emailPrefs: { messages: false } };
  check("messages-off record: message alert gated, booking mail still allowed", prefsLib.kindAllowed(msgOff, "message_received") === false && prefsLib.kindAllowed(msgOff, "booking_confirmed") === true && prefsLib.kindAllowed(msgOff, "win_back") === true);
  check("rail map: creator_offer_new is opportunities, roster_drop is opportunities, creator_booked is booking", prefsLib.railCategory("creator_offer_new") === "opportunities" && prefsLib.railCategory("roster_drop") === "opportunities" && prefsLib.railCategory("creator_booked") === "booking");
  const kayla = { id: "k1", email: "kayla@kaylainthecity.com" };
  check("KAYLA: every switchable category reads OFF with no stored record", ["booking", "opportunities", "messages", "news", "tips", "community"].every((c) => prefsLib.categoryAllowed(kayla, c) === false), JSON.stringify(prefsLib.prefsOf(kayla)));
  check("KAYLA: a stored all-ON record does not resurrect her mail", prefsLib.categoryAllowed({ id: "k1", email: "kayla@kaylainthecity.com", emailPrefs: { booking: true, opportunities: true, news: true, tips: true, community: true } }, "news") === false);
  const tok = prefsLib.signPrefsToken("user-123", "news");
  const ver = prefsLib.verifyPrefsToken(tok);
  check("token round trip", !!ver && ver.userId === "user-123" && ver.category === "news");
  check("tampered token refused", prefsLib.verifyPrefsToken(tok.slice(0, -2) + "zz") === null && prefsLib.verifyPrefsToken("garbage") === null && prefsLib.verifyPrefsToken("") === null);
  check("token for a non-switchable category cannot be minted into a valid claim", prefsLib.verifyPrefsToken(prefsLib.signPrefsToken("user-123", "billing")) === null);

  // ---------- static wiring ----------
  part("static wiring");
  const routerJs = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
  const notifyJs = fs.readFileSync(path.join(root, "netlify/functions/lib/notify.js"), "utf8");
  const emailJs = fs.readFileSync(path.join(root, "netlify/functions/lib/email.js"), "utf8");
  const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
  const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
  check("deliverEmail gates by category before queueing", routerJs.includes('reason: "pref_category_off"') && routerJs.includes("emailPrefsLib.kindCategory(kind)"));
  check("marketing sender gates news", routerJs.includes('reason: "pref_news_off"'));
  check("rail gates its email leg by category", notifyJs.includes("pref_category_off:") && notifyJs.includes("emailPrefsLib.railCategory(eventType)"));
  check("one-click headers exist in the mail layer", emailJs.includes("List-Unsubscribe-Post: List-Unsubscribe=One-Click") && emailJs.includes("listUnsubscribeUrlHeaders"));
  check("settings panel ships in the client with all six switches", appJs.includes("emailPrefsPanelHtml") && ["ep-booking", "ep-opportunities", "ep-messages", "ep-news", "ep-tips", "ep-community"].every((id) => appJs.includes(id)));
  check("booking warning copy present", appJs.includes("you will miss bookings"));
  check("business label for opportunities present", appJs.includes("New creators in your market"));
  check("deep link handled (?open=emailprefs + token claim)", appJs.includes('"emailprefs"') && appJs.includes("claimEmailPrefsToken451") && appJs.includes("/me/email-prefs/claim"));
  check("panel included in BOTH settings branches", (appJs.match(/\$\{emailPrefsPanelHtml\(u\)\}/g) || []).length === 2);
  check("stamp is 2026.12.18-451 in index.html (6 spots)", (indexHtml.match(/2026\.12\.18-451/g) || []).length === 6 && !indexHtml.includes("2026.12.18-450"));
  check("no em dashes in the new client copy", !/ep-booking[\s\S]{0,400}—/.test(appJs));

  // ---------- 2-4. lib drives (sweeps + rail) ----------
  part("automation drives");
  const drive = `
    const routerLib = require(${JSON.stringify(path.join(root, "netlify/functions/lib/router.js"))});
    const notifyLib = require(${JSON.stringify(path.join(root, "netlify/functions/lib/notify.js"))});
    const store = require(${JSON.stringify(path.join(root, "netlify/functions/lib/store.js"))});
    (async () => {
      const railoff = await store.get("user:railoff");
      const railon = await store.get("user:railon");
      await notifyLib.notify(railoff, "creator_offer_new", { businessName: "Eprefs Bistro", offerTitle: "Tasting night" });
      await notifyLib.notify(railon, "creator_offer_new", { businessName: "Eprefs Bistro", offerTitle: "Tasting night" });
      const wb = await routerLib.runWinbackSweep();
      const pr = await routerLib.runProfileCompletionReminderSweep();
      console.log("drives done", JSON.stringify({ wb, pr }));
    })().catch((e) => { console.error(e); process.exit(1); });
  `;
  await execFileP("node", ["-e", drive], { cwd: root, env: baseEnv });
  const db = JSON.parse(fs.readFileSync(dbFile, "utf8"));
  const events = Object.values(db).filter((v) => v && v.type && v.subjectId);
  const evFor = (uid, type) => events.find((e) => e.subjectId === uid && e.type === type);
  const wireTo = (addr) => smtpMessages.filter((m) => m.rcpt === addr);

  check("win-back: control business was SENT", !!evFor("wbon", "win_back_email_sent") && wireTo("wbon@eprefs.dev").length === 1, JSON.stringify(evFor("wbon", "win_back_email_sent")));
  const wbWire = wireTo("wbon@eprefs.dev")[0];
  check("win-back wire carries the one-click List-Unsubscribe URL for news", !!wbWire && wbWire.data.includes("/api/email-prefs/unsubscribe?t="), wbWire ? wbWire.data.slice(0, 400) : "no wire");
  check("win-back wire carries List-Unsubscribe-Post one-click", !!wbWire && wbWire.data.includes("List-Unsubscribe-Post: List-Unsubscribe=One-Click"));
  check("win-back wire carries the manage-preferences footer line", !!wbWire && wbWire.data.includes("Choose which emails you get from Magpie:") && wbWire.data.includes("?open=emailprefs&ept="));
  check("win-back: news-off business SKIPPED with pref_category_off, nothing on the wire", !!evFor("wboff", "win_back_email_not_sent") && evFor("wboff", "win_back_email_not_sent").data.reason === "pref_category_off" && evFor("wboff", "win_back_email_not_sent").data.category === "news" && wireTo("wboff@eprefs.dev").length === 0, JSON.stringify(evFor("wboff", "win_back_email_not_sent")));
  check("win-back: Kayla test record SKIPPED by the forced-off record alone", !!evFor("kayla451", "win_back_email_not_sent") && evFor("kayla451", "win_back_email_not_sent").data.reason === "pref_category_off" && wireTo("kayla@kaylainthecity.com").length === 0, JSON.stringify(evFor("kayla451", "win_back_email_not_sent")));
  check("win-back: messages-off business still SENT its news mail (no bleed across categories)", !!evFor("msgbiz", "win_back_email_sent") && wireTo("msgbiz@eprefs.dev").length === 1, JSON.stringify(evFor("msgbiz", "win_back_email_sent")));

  check("profile reminder: control creator was SENT", wireTo("tipon@eprefs.dev").length === 1);
  check("profile reminder: tips-off creator SKIPPED with pref_category_off (tips)", !!evFor("tipoff", "profile_completion_reminder_email_not_sent") && evFor("tipoff", "profile_completion_reminder_email_not_sent").data.reason === "pref_category_off" && evFor("tipoff", "profile_completion_reminder_email_not_sent").data.category === "tips" && wireTo("tipoff@eprefs.dev").length === 0, JSON.stringify(evFor("tipoff", "profile_completion_reminder_email_not_sent")));

  const outbox = Object.values(db).filter((v) => v && v.channel === "email" && v.eventType === "creator_offer_new");
  const railOffRow = outbox.find((e) => e.userId === "railoff");
  const railOnRow = outbox.find((e) => e.userId === "railon");
  check("rail: opportunities-off email leg suppressed with the category reason, nothing on the wire", !!railOffRow && railOffRow.status === "suppressed_pref" && railOffRow.reason === "pref_category_off:opportunities" && railOffRow.transmitted === false && wireTo("railoff@eprefs.dev").length === 0, JSON.stringify(railOffRow));
  check("rail: control email leg SENT through the SMTP fallback", !!railOnRow && railOnRow.status === "sent" && railOnRow.transmitted === true && wireTo("railon@eprefs.dev").length === 1, JSON.stringify(railOnRow));

  // ---------- 5. API ----------
  part("api");
  const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: root, env: baseEnv, stdio: ["ignore", "pipe", "pipe"] });
  server.stderr.on("data", (d) => process.stderr.write("[server] " + d));
  const jar = new Map();
  const api = async (method, p, body, rawHeaders) => {
    const h = { "Content-Type": "application/json", ...(rawHeaders || {}) };
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie && !rawHeaders) h.Cookie = cookie;
    const res = await fetch(BASE + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie && !rawHeaders) for (const piece of setCookie.split(/,(?=[^;]+=)/)) { const m = piece.trim().match(/^([^=]+)=([^;]*)/); if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); } }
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

  const g1 = await api("GET", "/api/me/email-prefs");
  check("GET /me/email-prefs: defaults all ON", g1.status === 200 && g1.data.emailPrefs && Object.values(g1.data.emailPrefs).every((v) => v === true), JSON.stringify(g1.data));
  const patch = await api("PATCH", "/api/me/email-prefs", { news: false, booking: false });
  check("PATCH saves choices", patch.status === 200 && patch.data.emailPrefs.news === false && patch.data.emailPrefs.booking === false && patch.data.emailPrefs.tips === true, JSON.stringify(patch.data));
  check("PATCH answers with the change trail (updatedAt + history entry naming both flips)", !!patch.data.updatedAt && Array.isArray(patch.data.history) && patch.data.history.length === 1 && patch.data.history[0].source === "settings" && patch.data.history[0].changes.some((c) => c.category === "news" && c.from === true && c.to === false) && patch.data.history[0].changes.some((c) => c.category === "booking" && c.from === true && c.to === false), JSON.stringify(patch.data.history));
  const g2 = await api("GET", "/api/me/email-prefs");
  check("choices persist on re-read", g2.status === 200 && g2.data.emailPrefs.news === false && g2.data.emailPrefs.opportunities === true);
  check("GET carries the same trail (updatedAt + history)", g2.data.updatedAt === patch.data.updatedAt && Array.isArray(g2.data.history) && g2.data.history.length === 1);

  // The one-click token from the actual win-back email sent above.
  const m = wbWire && wbWire.data.match(/unsubscribe\?t=([A-Za-z0-9_\-.]+)/);
  check("one-click token extractable from the real wire bytes", !!m);
  if (m) {
    const oc = await fetch(`${BASE}/api/email-prefs/unsubscribe?t=${m[1]}`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "List-Unsubscribe=One-Click" });
    const ocData = await oc.json().catch(() => ({}));
    check("one-click POST answers 200 and names its category", oc.status === 200 && ocData.ok === true && ocData.category === "news", `status=${oc.status} ${JSON.stringify(ocData)}`);
    const db2 = JSON.parse(fs.readFileSync(dbFile, "utf8"));
    check("one-click flipped ONLY news off for that user (tips and the rest untouched)", db2["user:wbon"].emailPrefs && db2["user:wbon"].emailPrefs.news === false && db2["user:wbon"].emailPrefs.tips === undefined && db2["user:wbon"].emailPrefs.booking === undefined, JSON.stringify(db2["user:wbon"].emailPrefs));
    const again = await fetch(`${BASE}/api/email-prefs/unsubscribe?t=${m[1]}`, { method: "POST", body: "" });
    check("one-click POST is idempotent (repeat answers 200)", again.status === 200);
    // The footer claim with someone else's token must refuse.
    const claimWrong = await api("POST", "/api/me/email-prefs/claim", { token: m[1] });
    check("footer claim refuses a token naming a different account", claimWrong.status === 403, `status=${claimWrong.status}`);
    const dbLog = JSON.parse(fs.readFileSync(dbFile, "utf8"));
    check("one-click left a trail entry on the person's own record", Array.isArray(dbLog["user:wbon"].emailPrefsLog) && dbLog["user:wbon"].emailPrefsLog.length === 1 && dbLog["user:wbon"].emailPrefsLog[0].source === "list_unsubscribe_oneclick" && dbLog["user:wbon"].emailPrefsLog[0].changes.length === 1 && dbLog["user:wbon"].emailPrefsLog[0].changes[0].category === "news" && dbLog["user:wbon"].emailPrefsLog[0].changes[0].from === true && dbLog["user:wbon"].emailPrefsLog[0].changes[0].to === false && !!dbLog["user:wbon"].emailPrefsLog[0].at, JSON.stringify(dbLog["user:wbon"].emailPrefsLog));
    // A one-click on a message-alert email flips ONLY messages.
    const msgTok = prefsLib.signPrefsToken("wbon", "messages");
    const ocMsg = await fetch(`${BASE}/api/email-prefs/unsubscribe?t=${msgTok}`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "List-Unsubscribe=One-Click" });
    const ocMsgData = await ocMsg.json().catch(() => ({}));
    check("one-click on a message alert answers 200 for messages", ocMsg.status === 200 && ocMsgData.category === "messages", `status=${ocMsg.status} ${JSON.stringify(ocMsgData)}`);
    const dbMsg = JSON.parse(fs.readFileSync(dbFile, "utf8"));
    check("one-click flipped ONLY messages for that user (booking and the rest untouched)", dbMsg["user:wbon"].emailPrefs.messages === false && dbMsg["user:wbon"].emailPrefs.booking === undefined && dbMsg["user:wbon"].emailPrefs.tips === undefined && dbMsg["user:wbon"].emailPrefs.opportunities === undefined && dbMsg["user:wbon"].emailPrefs.community === undefined, JSON.stringify(dbMsg["user:wbon"].emailPrefs));
    check("the messages flip appended its own trail entry", dbMsg["user:wbon"].emailPrefsLog.length === 2 && dbMsg["user:wbon"].emailPrefsLog[1].changes[0].category === "messages", JSON.stringify(dbMsg["user:wbon"].emailPrefsLog));
  }
  const bad = await fetch(`${BASE}/api/email-prefs/unsubscribe?t=garbage.token`, { method: "POST", body: "" });
  check("bad token refused with 400", bad.status === 400, `status=${bad.status}`);
  const db3 = JSON.parse(fs.readFileSync(dbFile, "utf8"));
  const adminRow = Object.values(db3).find((v) => v && v.email === ADMIN_EMAIL);
  check("admin record carries only its own PATCH (news+booking off, tips on)", !!adminRow && adminRow.emailPrefs && adminRow.emailPrefs.news === false && adminRow.emailPrefs.booking === false && adminRow.emailPrefs.tips === undefined, JSON.stringify(adminRow && adminRow.emailPrefs));

  server.kill("SIGTERM");
} catch (e) {
  failed++;
  console.error("SUITE ERROR:", e && e.stack || e);
} finally {
  fakeSmtp.close();
  console.log(`\nverify-emailprefs: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
