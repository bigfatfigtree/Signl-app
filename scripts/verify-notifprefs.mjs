#!/usr/bin/env node
// Push notification preference center verification (Build -452).
//
// Proves, against a throwaway local DB and a FAKE FCM endpoint
// (push.js's own test seams: FCM_ENDPOINT + FCM_TOKEN_URL point
// at a local stub, and a throwaway RSA service account satisfies
// the JWT grant, so the REAL dispatch path runs end to end; no
// real push is ever sent):
//   1. The taxonomy module: defaults all ON, per-category reads,
//      the Messages category, the account bucket always sending,
//      unmapped kinds sending (the -451 rule), input normalize.
//   2. Kind coverage: every notifyUser note kind greppable in
//      the codebase is in the map (no kind ships ungoverned).
//   3. The dispatch gate on the real path: a booking push to a
//      booking-off creator never reaches the FCM stub and logs
//      push_not_sent / pref_category_off / booking; an
//      opportunities push to the same creator DOES send; a
//      messages push to a messages-off business is skipped; an
//      account-bucket push sends even with every switch off.
//   4. The API: GET/PATCH /me/push-prefs round trip, persistence
//      across a fresh sign-in, the per-person change trail
//      (channel "push", who/what/when), the email PATCH writing
//      the SAME trail (channel "email"), and channel
//      independence (an email save never touches pushPrefs and
//      the reverse).
//   5. Static wiring: the panel in both dashboards, all six
//      switches, the booking warning, the OS-denied honesty
//      copy, the gate in push.js, the stamp.
//
// Run: node scripts/verify-notifprefs.mjs
// NOTE: run suites sequentially — parallel suites collide on
// their fixed ports (the -451 lesson).

import { spawn, execFile } from "node:child_process";
const execFileP = (cmd, args, opts) => new Promise((resolve, reject) => {
  execFile(cmd, args, opts, (err, stdout, stderr) => (err ? reject(new Error(String(stderr || stdout || err.message))) : resolve(stdout)));
});
import fs from "node:fs";
import http from "node:http";
import crypto from "node:crypto";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const PORT = 8997;
const STUB_PORT = 8998;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_EMAIL = "admin@nprefs.dev";
const ADMIN_PASSWORD = "nprefs-admin-pass";

const require = createRequire(import.meta.url);
const pushPrefsLib = require(path.join(root, "netlify/functions/lib/push-prefs.js"));
const emailPrefsLib = require(path.join(root, "netlify/functions/lib/email-prefs.js"));
const pushLib = require(path.join(root, "netlify/functions/lib/push.js"));

let passed = 0;
let failed = 0;
let currentPart = "boot";
function part(name) { currentPart = name; }
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`  ok [${currentPart}] ${name}`); }
  else { failed++; console.error(`FAIL [${currentPart}] ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

// ---------- fake FCM + OAuth stub ----------
const fcmSends = [];
const stub = http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => { body += c; });
  req.on("end", () => {
    if (req.url.startsWith("/token")) {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ access_token: "fake-access-token", expires_in: 3600 }));
      return;
    }
    if (req.url.startsWith("/send")) {
      let parsed = null;
      try { parsed = JSON.parse(body); } catch (e) { /* keep null */ }
      fcmSends.push(parsed);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ name: "projects/magpielocal/messages/fake" }));
      return;
    }
    res.writeHead(404); res.end("{}");
  });
});
await new Promise((r) => stub.listen(STUB_PORT, "127.0.0.1", r));

// Throwaway RSA service account for the JWT grant.
const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const serviceAccount = {
  client_email: "fake@magpielocal.iam.gserviceaccount.com",
  private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
};

// ---------- seed ----------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "signl-nprefs-"));
const dbFile = path.join(tmp, "db.json");
const nowMs = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const D = 86400000;
const seedUser = (id, extra) => ({ id, passwordSalt: "seed", passwordHash: "seed", createdAt: iso(nowMs - 90 * D), updatedAt: iso(nowMs - 90 * D), tester: false, ...extra });
const seed = {};
const device = (userId, token) => ({ [`pushdevice:${userId}:${pushLib.tokenHash(token)}`]: { userId, token, platform: "android", createdAt: iso(nowMs - D), updatedAt: iso(nowMs - D), lastSeenAt: iso(nowMs - D) } });
seed["user:pushon"] = seedUser("pushon", { role: "creator", status: "approved", email: "pushon@nprefs.dev", name: "Push On", market: "Nashville", creator: { handle: "pushon" }, business: null });
seed["email:pushon@nprefs.dev"] = { userId: "pushon" };
Object.assign(seed, device("pushon", "fcm-token-pushon-0001"));
seed["user:bookoff"] = seedUser("bookoff", { role: "creator", status: "approved", email: "bookoff@nprefs.dev", name: "Book Off", market: "Nashville", creator: { handle: "bookoff" }, business: null, pushPrefs: { booking: false } });
seed["email:bookoff@nprefs.dev"] = { userId: "bookoff" };
Object.assign(seed, device("bookoff", "fcm-token-bookoff-0002"));
seed["user:msgoff"] = seedUser("msgoff", { role: "business", status: "approved", email: "msgoff@nprefs.dev", name: "Msg Off", market: "Nashville", business: { name: "Msg Off Biz" }, pushPrefs: { messages: false } });
seed["email:msgoff@nprefs.dev"] = { userId: "msgoff" };
Object.assign(seed, device("msgoff", "fcm-token-msgoff-0003"));
seed["user:alloff"] = seedUser("alloff", { role: "creator", status: "approved", email: "alloff@nprefs.dev", name: "All Off", market: "Nashville", creator: { handle: "alloff" }, business: null, pushPrefs: { booking: false, opportunities: false, messages: false, news: false, tips: false, community: false } });
seed["email:alloff@nprefs.dev"] = { userId: "alloff" };
Object.assign(seed, device("alloff", "fcm-token-alloff-0004"));
fs.writeFileSync(dbFile, JSON.stringify(seed));

const baseEnv = {
  ...process.env,
  SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: dbFile, SIGNL_TEST_ALLOW_BUSINESS: "1",
  APP_URL: BASE, ADMIN_EMAIL, ADMIN_PASSWORD,
  FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify(serviceAccount),
  FCM_ENDPOINT: `http://127.0.0.1:${STUB_PORT}/send`,
  FCM_TOKEN_URL: `http://127.0.0.1:${STUB_PORT}/token`,
};
for (const k of ["SIGNL_MAIL_STUB", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN", "NOTIFY_EMAIL_PROVIDER", "TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "SIGNL_SMTP_USER", "SIGNL_SMTP_PASS", "SIGNL_SMTP_HOST", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"]) delete baseEnv[k];

try {
  // ---------- 1. taxonomy module ----------
  part("taxonomy module");
  const bare = { id: "x1", email: "someone@example.com" };
  check("defaults: a bare record reads every category ON", Object.values(pushPrefsLib.prefsOf(bare)).every((v) => v === true));
  check("six switchable categories incl. messages", JSON.stringify(pushPrefsLib.SWITCHABLE_CATEGORIES) === JSON.stringify(["booking", "opportunities", "messages", "news", "tips", "community"]));
  check("one category off leaves the others on", pushPrefsLib.categoryAllowed({ pushPrefs: { messages: false } }, "messages") === false && pushPrefsLib.categoryAllowed({ pushPrefs: { messages: false } }, "booking") === true);
  check("account bucket always allowed, even with everything off", pushPrefsLib.categoryAllowed({ pushPrefs: { booking: false, opportunities: false, messages: false, news: false, tips: false, community: false } }, "account") === true);
  check("unmapped kind sends (the -451 rule for unmapped categories)", pushPrefsLib.kindAllowed({ pushPrefs: { booking: false } }, "some_future_kind") === true);
  check("kind map: message_received is messages, offer_received is opportunities, booking_confirmed is booking, blue_check_earned is community, getting_started_step is tips, account_paused_strikes is account",
    pushPrefsLib.kindCategory("message_received") === "messages" && pushPrefsLib.kindCategory("offer_received") === "opportunities" && pushPrefsLib.kindCategory("booking_confirmed") === "booking" && pushPrefsLib.kindCategory("blue_check_earned") === "community" && pushPrefsLib.kindCategory("getting_started_step") === "tips" && pushPrefsLib.kindCategory("account_paused_strikes") === "account");
  check("normalize takes only the six switchable keys, booleans only", JSON.stringify(pushPrefsLib.normalizePrefsInput({ messages: false, account: false, news: "no", bogus: true })) === JSON.stringify({ messages: false }));
  check("email and push records are independent reads", emailPrefsLib.categoryAllowed({ emailPrefs: { news: false } }, "news") === false && pushPrefsLib.categoryAllowed({ emailPrefs: { news: false } }, "news") === true && pushPrefsLib.categoryAllowed({ pushPrefs: { news: false } }, "news") === false);

  // ---------- 2. kind coverage ----------
  part("kind coverage");
  const libDir = path.join(root, "netlify/functions/lib");
  const srcAll = fs.readdirSync(libDir).filter((f) => f.endsWith(".js")).map((f) => fs.readFileSync(path.join(libDir, f), "utf8")).join("\n");
  const kindSet = new Set();
  for (const m of srcAll.matchAll(/notify(?:User|Milestone|Bilingual226)\([^,]+,\s*"([a-z0-9_]+)"/g)) kindSet.add(m[1]);
  kindSet.add("wishlist_ready"); kindSet.add("wishlist_claimed");
  const unmapped = [...kindSet].filter((k) => !pushPrefsLib.kindCategory(k));
  check(`every notifyUser note kind in the codebase is categorized (${kindSet.size} kinds)`, unmapped.length === 0, "unmapped: " + unmapped.join(","));
  const mappedCount = Object.keys(pushPrefsLib.KIND_CATEGORY).length;
  check("the map carries no phantom kinds beyond the codebase set", [...Object.keys(pushPrefsLib.KIND_CATEGORY)].every((k) => kindSet.has(k)), `map=${mappedCount} codebase=${kindSet.size}`);

  // ---------- static wiring ----------
  part("static wiring");
  const routerJs = fs.readFileSync(path.join(libDir, "router.js"), "utf8");
  const pushJs = fs.readFileSync(path.join(libDir, "push.js"), "utf8");
  const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
  const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
  check("notifyUser fans out to dispatchPush (the gated funnel)", routerJs.includes("pushLib.dispatchPush(userId, rec)"));
  check("dispatchPush gates by push category before sending", pushJs.includes("pushPrefsLib.kindAllowed(user, note.kind)") && pushJs.includes('"push_not_sent"') && pushJs.includes('reason: "pref_category_off"'));
  check("push-prefs endpoints exist (GET + PATCH)", routerJs.includes('seg[1] === "push-prefs"') && routerJs.includes("pushPrefsLib.normalizePrefsInput"));
  check("both channels write the shared change trail", routerJs.includes('recordPrefChanges(user, "push"') && routerJs.includes('recordPrefChanges(user, "email"'));
  check("settings panel ships with all six switches", appJs.includes("pushPrefsPanelHtml") && ["pp-booking", "pp-opportunities", "pp-messages", "pp-news", "pp-tips", "pp-community"].every((id) => appJs.includes(id)));
  check("panel included in BOTH settings branches", (appJs.match(/\$\{pushPrefsPanelHtml\(u\)\}/g) || []).length === 2);
  check("booking warning copy present", appJs.includes("you will miss booking alerts"));
  check("business label for opportunities present", appJs.includes("New creators in your market"));
  check("OS-denied honesty copy present (phone + browser)", appJs.includes("Notifications are off in your phone settings") && appJs.includes("Notifications are blocked in your browser settings"));
  check("OS-denied switches render ineffective (disabled + dimmed)", appJs.includes('wrap.style.opacity = "0.55"') && appJs.includes("sw.disabled = true"));
  check("stamp is 2026.12.18-453 in index.html (6 spots)", (indexHtml.match(/2026\.12\.18-453/g) || []).length === 6 && !indexHtml.includes("2026.12.18-452"));
  check("no em dashes in the new client copy", !/pp-booking[\s\S]{0,400}—/.test(appJs));

  // ---------- 3. dispatch gate on the real path ----------
  part("dispatch gate");
  const drive = `
    const pushLib = require(${JSON.stringify(path.join(root, "netlify/functions/lib/push.js"))});
    (async () => {
      const note = (kind, text) => ({ id: "note-" + kind + "-" + Math.random().toString(36).slice(2, 8), kind, text, data: {} });
      pushLib.dispatchPush("bookoff", note("booking_confirmed", "Booking confirmed at Eprefs Bistro"));
      pushLib.dispatchPush("bookoff", note("offer_received", "New offer from Eprefs Bistro"));
      pushLib.dispatchPush("pushon", note("booking_confirmed", "Booking confirmed at Eprefs Bistro"));
      pushLib.dispatchPush("msgoff", note("message_received", "You have a new message"));
      pushLib.dispatchPush("msgoff", note("application_received", "A creator applied"));
      pushLib.dispatchPush("alloff", note("account_paused_strikes", "Your account is paused for review"));
      pushLib.dispatchPush("alloff", note("blue_check_earned", "You earned your blue check"));
      await pushLib.flushPush();
      console.log("dispatch drives done");
    })().catch((e) => { console.error(e); process.exit(1); });
  `;
  await execFileP("node", ["-e", drive], { cwd: root, env: baseEnv });
  const sentTo = (token) => fcmSends.filter((m) => m && m.message && m.message.token === token);
  check("control creator: booking push SENT to the FCM stub", sentTo("fcm-token-pushon-0001").length === 1, `sends=${JSON.stringify(fcmSends.map((m) => m && m.message && m.message.token))}`);
  check("booking-off creator: exactly one send reached the stub, the opportunities one", sentTo("fcm-token-bookoff-0002").length === 1 && sentTo("fcm-token-bookoff-0002")[0].message.data.kind === "offer_received", JSON.stringify(sentTo("fcm-token-bookoff-0002").map((m) => m.message.data.kind)));
  check("messages-off business: message alert never reached the stub, booking alert SENT", sentTo("fcm-token-msgoff-0003").length === 1 && fcmSends.some((m) => m && m.message && m.message.token === "fcm-token-msgoff-0003" && m.message.data && m.message.data.kind === "application_received"));
  check("all-off creator: account-bucket push SENT anyway, community push skipped", sentTo("fcm-token-alloff-0004").length === 1 && fcmSends.some((m) => m && m.message && m.message.token === "fcm-token-alloff-0004" && m.message.data && m.message.data.kind === "account_paused_strikes"));
  const db1 = JSON.parse(fs.readFileSync(dbFile, "utf8"));
  const skipEvents = Object.values(db1).filter((v) => v && v.type === "push_not_sent");
  const skipFor = (uid, kind) => skipEvents.find((e) => e.subjectId === uid && e.data && e.data.kind === kind);
  check("skip logged: bookoff / booking_confirmed with reason + category", !!skipFor("bookoff", "booking_confirmed") && skipFor("bookoff", "booking_confirmed").data.reason === "pref_category_off" && skipFor("bookoff", "booking_confirmed").data.category === "booking", JSON.stringify(skipFor("bookoff", "booking_confirmed")));
  check("skip logged: msgoff / message_received (messages)", !!skipFor("msgoff", "message_received") && skipFor("msgoff", "message_received").data.category === "messages");
  check("skip logged: alloff / blue_check_earned (community)", !!skipFor("alloff", "blue_check_earned") && skipFor("alloff", "blue_check_earned").data.category === "community");
  check("no skip logged for sends that went out", !skipFor("pushon", "booking_confirmed") && !skipFor("msgoff", "application_received") && !skipFor("alloff", "account_paused_strikes"));

  // ---------- 4. API ----------
  part("api");
  const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: root, env: baseEnv, stdio: ["ignore", "pipe", "pipe"] });
  server.stderr.on("data", (d) => process.stderr.write("[server] " + d));
  const mkJar = () => new Map();
  const apiWith = (jar) => async (method, p, body) => {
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
  const jar1 = mkJar();
  const api1 = apiWith(jar1);
  const login = await api1("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  check("admin login", login.status === 200, `status=${login.status}`);
  const g1 = await api1("GET", "/api/me/push-prefs");
  check("GET /me/push-prefs: defaults all ON (six categories)", g1.status === 200 && g1.data.pushPrefs && Object.keys(g1.data.pushPrefs).length === 6 && Object.values(g1.data.pushPrefs).every((v) => v === true), JSON.stringify(g1.data));
  const patch = await api1("PATCH", "/api/me/push-prefs", { messages: false, booking: false });
  check("PATCH saves choices", patch.status === 200 && patch.data.pushPrefs.messages === false && patch.data.pushPrefs.booking === false && patch.data.pushPrefs.news === true, JSON.stringify(patch.data));
  const patchEmail = await api1("PATCH", "/api/me/email-prefs", { news: false });
  check("email PATCH still works beside it", patchEmail.status === 200 && patchEmail.data.emailPrefs.news === false, JSON.stringify(patchEmail.data));
  const g2 = await api1("GET", "/api/me/push-prefs");
  check("push choices untouched by the email save (channels independent)", g2.status === 200 && g2.data.pushPrefs.messages === false && g2.data.pushPrefs.news === true, JSON.stringify(g2.data));
  // Persistence across a fresh sign-in (new cookie jar).
  const jar2 = mkJar();
  const api2 = apiWith(jar2);
  const login2 = await api2("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  check("second sign-in", login2.status === 200, `status=${login2.status}`);
  const g3 = await api2("GET", "/api/me/push-prefs");
  check("choices persist across sign-in", g3.status === 200 && g3.data.pushPrefs.messages === false && g3.data.pushPrefs.booking === false && g3.data.pushPrefs.tips === true, JSON.stringify(g3.data));
  const db2 = JSON.parse(fs.readFileSync(dbFile, "utf8"));
  const adminRow = Object.values(db2).find((v) => v && v.email === ADMIN_EMAIL);
  check("record carries pushPrefs and emailPrefs as separate records", !!adminRow && adminRow.pushPrefs && adminRow.pushPrefs.messages === false && adminRow.emailPrefs && adminRow.emailPrefs.news === false && adminRow.pushPrefs.news === undefined, JSON.stringify(adminRow && { pushPrefs: adminRow.pushPrefs, emailPrefs: adminRow.emailPrefs }));
  const trail = (adminRow && adminRow.prefChangeLog) || [];
  const tPush = trail.filter((e) => e.channel === "push");
  const tEmail = trail.filter((e) => e.channel === "email");
  check("change trail: push entries name who/what/when", tPush.length === 2 && tPush.every((e) => e.by === "self" && e.to === false && !!e.at && ["messages", "booking"].includes(e.category)) && tPush.some((e) => e.category === "messages" && e.from === true), JSON.stringify(trail));
  check("change trail: the email save wrote its own channel entry", tEmail.length === 1 && tEmail[0].category === "news" && tEmail[0].from === true && tEmail[0].to === false, JSON.stringify(tEmail));
  const unauth = await fetch(`${BASE}/api/me/push-prefs`);
  check("signed-out GET refused", unauth.status === 401, `status=${unauth.status}`);

  server.kill("SIGTERM");
} catch (e) {
  failed++;
  console.error("SUITE ERROR:", e && e.stack || e);
} finally {
  stub.close();
  console.log(`\nverify-notifprefs: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
