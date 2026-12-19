// SIGNL verify: the Support tab (Build -459, Jeff, 2026-12-19).
//
// The promise: every role (creator, business local + national,
// partner, manager) carries an obvious Support item in the left
// nav, the Everything panel and the phone menu; the Support
// view is one short form; POST /support emails the submission
// to hello@magpielocal.com through the app's own mail route
// with the sender's identity attached, and answers success
// ONLY when the transport confirms the send.
//
// Also proven here (Jeff, 2026-12-19, added scope): ALL
// platform connects read "Coming soon" for ordinary creators
// (Instagram, TikTok, YouTube gated exactly like Facebook):
// publicStates maps every unconnected platform to coming_soon
// whether its credentials are set or not, the start routes
// bounce ordinary creators to the coming-soon notice, Jeff's
// test paths stay open, and a completed connection keeps its
// connected state and count. Facebook's unconfigured state can
// never flip its label to "In review with Meta" again.
//
// Method: source-composition checks (the navparity idiom) for
// the nav/render wiring, plus live API checks against the real
// handler on a throwaway DB (stub mailer for the success path,
// no transport at all for the honest-failure path).
// Production is never touched.

import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const app = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const router = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");

let passed = 0;
const failures = [];
function check(label, cond, detail = "") {
  if (cond) { passed++; console.log(`PASS  ${label}`); }
  else { failures.push(label); console.log(`FAIL  ${label} ${detail}`); }
}

// The source of one top-level function, cut at the next
// top-level function declaration (the navparity idiom).
function fnWindow(src, name) {
  const a = src.indexOf(`function ${name}(`);
  if (a < 0) return "";
  const rest = src.slice(a + 10);
  const m = rest.search(/\n(?:async )?function [A-Za-z0-9_]+\(/);
  return m > 0 ? src.slice(a, a + 10 + m) : src.slice(a);
}
function roleBlock(src, role, roles) {
  const marker = `u.role === "${role}"`;
  const a = src.indexOf(marker);
  if (a < 0) return "";
  let b = src.length;
  for (const r of roles) {
    if (r === role) continue;
    const j = src.indexOf(`u.role === "${r}"`, a + marker.length);
    if (j > a && j < b) b = j;
  }
  return src.slice(a, b);
}
const ROLES = ["admin", "creator", "business", "partner", "recruiter", "pilot_partner", "manager"];

// ---------------- nav wiring (source composition) ----------------
const raw432 = fnWindow(app, "tabItemsForRaw432");
check("creator rail order carries Support (extraIn137 list)", roleBlock(raw432, "creator", ROLES).includes('"Settings", "Help", "Support"'));
check("business local rail order carries Support (extraIn137 list)", roleBlock(raw432, "business", ROLES).includes('"Settings", "Help", "Support", "BusinessTools"'));
check("business national rail carries an explicit Support row after Settings", /"Settings" \},\s*\{ icon: "bubble", label: "Support", tab: "Support"/.test(roleBlock(raw432, "business", ROLES)));
check("partner rail picks Support after Account (named300 + pick300)", raw432.includes('"Account", "Support", "Help"') && raw432.includes('pick300("Support")'));
check("manager rail carries an explicit Support row after Help", /\{ icon: "help", label: "Help", tab: "Help", on: t === "Help" \},\s*\{ icon: "bubble", label: "Support", tab: "Support"/.test(roleBlock(raw432, "manager", ROLES)));

const moreRows = fnWindow(app, "moreRowsFor");
for (const role of ["creator", "business"]) {
  check(`moreRowsFor ${role} carries the Support row (bubble icon, Support tab)`,
    roleBlock(moreRows, role, ROLES).includes('{ icon: "bubble", label: "Support"'));
}
// The partner block sits below the pilot-scope partner check at
// the top of moreRowsFor, so anchor on its own first row (Sales
// Kit) instead of the role marker.
const partnerRowsAt = moreRows.indexOf('"Sales Kit"');
check("moreRowsFor partner carries the Support row (bubble icon, Support tab)",
  partnerRowsAt > -1 && moreRows.slice(partnerRowsAt, partnerRowsAt + 2400).includes('{ icon: "bubble", label: "Support"'));

const evGroups = fnWindow(app, "everythingGroups125");
for (const role of ["creator", "business", "partner", "manager"]) {
  check(`Everything panel ${role} carries a Support row`,
    roleBlock(evGroups, role, ROLES).includes('R("bubble", "Support", "Message the Magpie team", "Support")'));
}
const hamGroups = fnWindow(app, "hamburgerGroups137");
for (const role of ["creator", "business", "partner", "manager"]) {
  check(`phone menu ${role} carries a Support row`,
    roleBlock(hamGroups, role, ROLES).includes('R("bubble", "Support", "Message the Magpie team", "Support")'));
}
check("business national phone menu carries a Support row too",
  (hamGroups.match(/R\("bubble", "Support", "Message the Magpie team", "Support"\)/g) || []).length >= 5);

check("NAV_LABEL_125 names Support", /NAV_LABEL_125 = \{[^}]*Support: "Support"/.test(app));
const railGroups = fnWindow(app, "railGroup189");
check("rail groups: creator Support under You", railGroups.includes('Help: "You", Support: "You"'));
check("rail groups: business Support under Account", railGroups.includes('Help: "Account", Support: "Account"'));
check("rail groups: partner Support under Account", (railGroups.match(/Support: "Account"/g) || []).length >= 2);
check("rail groups: manager Support under Account", railGroups.includes('manager: { Support: "Account" }'));

for (const list of ["LIVE_CREATOR_TABS", "FOUNDING_TABS", "BUSINESS_TABS", "PARTNER_TABS", "MANAGER_TABS"]) {
  const m = app.match(new RegExp(`const ${list} = \\[([^\\]]+)\\]`));
  check(`${list} allows the Support tab`, !!m && m[1].includes('"Support"'));
}
check("national shell gate allows Support", app.includes('[...NAT_TABS, "Settings", "Help", "Support", "Messages", "Notifications"]'));

for (const fn of ["renderCreatorDash", "renderFoundingHome", "renderBusinessDash", "renderPartnerTab"]) {
  check(`${fn} dispatches the Support tab to renderSupportTab`, fnWindow(app, fn).includes('if (tab === "Support") renderSupportTab();'));
}
check("manager renderer dispatches the Support tab", app.includes('if (tab === "Help") el.innerHTML = mgrHelpHtml309();\n  if (tab === "Support") renderSupportTab();'));
check("national renderer dispatches the Support tab", app.includes('if (tab === "Support") return renderSupportTab();'));

// ---------------- the Support view + route ----------------
const supportView = fnWindow(app, "renderSupportTab");
check("renderSupportTab exists and renders into #tab-body", supportView.includes('getElementById("tab-body")'));
check("Support view has a topic select, a subject input and a message box",
  supportView.includes('<select id="support-topic">') && supportView.includes('<input id="support-subject"') && supportView.includes('<textarea id="support-message"'));
check("Support view carries the one honest hello@ line", supportView.includes("We read everything at hello@magpielocal.com and reply from there."));
check("Support view makes no response-time promise", !/within|hours|business days|48/.test(supportView));
check("submit handler posts to /support and only then shows Sent",
  fnWindow(app, "submitSupport459").includes('api("POST", "/support"') && fnWindow(app, "submitSupport459").includes("Sent"));
check("submit handler keeps the form and says so when the send fails",
  fnWindow(app, "submitSupport459").includes("That did not send. Try again, or email us at hello@magpielocal.com."));

const routeAt = router.indexOf('seg[0] === "support"');
check("router carries POST /support", routeAt > -1 && router.slice(routeAt - 60, routeAt).includes('method === "POST"'));
const routeSrc = router.slice(routeAt, routeAt + 2600);
check("route sends to hello@magpielocal.com through sendEmail", routeSrc.includes('sendEmail({ to: "hello@magpielocal.com"'));
check("route attaches sender identity (name, email, role, handle/business, market, topic)",
  ["record.name", "record.email", "record.role", "creator.handle", "businessName", "record.market", "Topic:"].every((s) => routeSrc.includes(s)));
check("route sets Reply-To to the sender", routeSrc.includes("replyTo: record.email"));
check("route answers success only when the send confirms", routeSrc.includes("if (!result || !result.sent) return err(502,"));

// ---------------- uniform Coming soon gate (Build -459) ----------------
// Jeff, 2026-12-19 15:01 ET: ALL platform connects grey out as
// "Coming soon" for ordinary creators until each is fixed and
// verified, Facebook's pattern extended to Instagram, TikTok
// and YouTube. The gate lives server-side (publicStates +
// start-route bounces); Jeff's test paths stay open; completed
// connections keep their state. (This supersedes the earlier
// Instagram-only "briefly paused" grey-out: that line and its
// disabled-button machinery are gone.)
const platSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/platform-connect.js"), "utf8");
check("the superseded Instagram pause machinery is gone",
  !app.includes("IG_CONNECT_PAUSED_459") && !app.includes("briefly paused on Meta's side") && !app.includes("igConnectBtn459"));
for (const [plat, fn] of [["youtube", "youtubeConnectOpenFor"], ["instagram", "instagramConnectOpenFor"], ["tiktok", "tiktokConnectOpenFor"]]) {
  const line = (platSrc.match(new RegExp(`else if \\(d\\.platform === "${plat}"\\) state = [^\\n]+`)) || [""])[0];
  check(`publicStates gates ${plat} to coming_soon for ordinary creators`, line.includes(`${fn}(gateCtx.user, gateCtx.viewAs) ? "available" : "coming_soon"`), line);
  check(`${fn} exists and is exported (Jeff's test path pattern)`, platSrc.includes(`function ${fn}(user, viewAs)`) && platSrc.includes(`${fn},`));
}
for (const [plat, fn, param] of [["instagram", "instagramConnectOpenFor", "ig"], ["tiktok", "tiktokConnectOpenFor", "tt"], ["youtube", "youtubeConnectOpenFor", "yt"]]) {
  const at = router.indexOf(`seg[2] === "${plat}" && seg[3] === "start"`);
  const routeSrc2 = at > -1 ? router.slice(at, at + 1600) : "";
  check(`${plat} start route bounces ordinary creators to ?${param}=comingsoon`,
    routeSrc2.includes(`${fn}(user,`) && routeSrc2.includes(`?${param}=comingsoon`), routeSrc2.slice(0, 200));
}
check("all three renderers carry a platform-generic coming_soon arm (name swapped in, no button)",
  app.includes('if (p.state === "coming_soon") return { html: `<p class="small muted pf-note-line">Self-reported. ${esc(p.label || p.platform)} connect is coming soon;')
  && fnWindow(app, "caRowHtml").includes('Coming soon: ${esc(nm)} connect is not open to everyone yet, so there is no button to tap.')
  && fnWindow(app, "aud431RowHtml").includes('Coming soon: ${label} connect is not open to everyone yet, so there is no button to tap.'));
check("the Coming soon badge arm is platform-generic in the audience section",
  fnWindow(app, "aud431RowHtml").includes('else if (p.state === "coming_soon") badge = `<span class="badge info">Coming soon</span>`'));
check("bounce notices exist for ig/tt/yt comingsoon in the FB family wording",
  app.includes('<strong>Instagram connect is coming soon.</strong> It is not open to everyone yet, so there is no button to tap.')
  && app.includes('<strong>TikTok connect is coming soon.</strong> It is not open to everyone yet, so there is no button to tap.')
  && app.includes('<strong>YouTube connect is coming soon.</strong> It is not open to everyone yet, so there is no button to tap.'));
check("connected rows keep sync/disconnect for every platform",
  ["igSyncNow()", "ttSyncNow()", "ytSyncNow()", "fbSyncNow()"].every((s) => app.includes(`onclick="return ${s}"`)));

// ---------------- Facebook label (Jeff's standing rule) ----------------
// Facebook's public label must ALWAYS read "Coming soon", with
// the Meta credentials present or absent. publicStates used to
// map the unconfigured state to "in_review" (rendered "In
// review with Meta"), so removing FACEBOOK_APP_ID/SECRET would
// have flipped the label silently. Build -459 maps unconfigured
// to coming_soon too. Jeff's own test path
// (facebookConnectOpenFor) is untouched.
const platconn = fs.readFileSync(path.join(root, "netlify/functions/lib/platform-connect.js"), "utf8");
const fbLine = (platconn.match(/else if \(d\.platform === "facebook"\) state = [^\n]+/) || [""])[0];
check("publicStates maps Facebook unconfigured to coming_soon, never in_review",
  fbLine.includes('!facebookConfigured() ? "coming_soon"') && !fbLine.includes('"in_review"'), fbLine);
check("renderers label coming_soon as Coming soon (audience note + audience badge)",
  app.includes('if (p.state === "coming_soon") return { html: `<p class="small muted pf-note-line">Self-reported. ${esc(p.label || p.platform)} connect is coming soon;')
  && app.includes('else if (p.state === "coming_soon") badge = `<span class="badge info">Coming soon</span>`'));

// ---------------- live API checks ----------------
const PORT = 8951;
const BASE = `http://127.0.0.1:${PORT}`;
const PW = "qa-pass-1234";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "signl-support-"));
const dbFile = path.join(tmp, "db.json");

const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync(PW, salt, 64).toString("hex");
const now = new Date().toISOString();
const data = {};
const putUser = (u) => { data[`user:${u.id}`] = u; data[`email:${u.email}`] = { userId: u.id }; };
putUser({ id: "sup-creator", role: "creator", email: "creator@supportqa.dev", name: "Casey Creator", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Charleston", city: "Charleston", createdAt: now, updatedAt: now, creator: { handle: "caseycreates", categories: ["Food & Drink"] } });
putUser({ id: "sup-biz", role: "business", email: "owner@supportqa.dev", name: "Sam Rivera", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Charleston", city: "Charleston", createdAt: now, updatedAt: now, business: { businessName: "Harbor Table", category: "Restaurant", scope: "local" } });
putUser({ id: "sup-nat", role: "business", email: "nat@supportqa.dev", name: "Nadia National", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Charleston", city: "Charleston", createdAt: now, updatedAt: now, business: { businessName: "National Brand Co", category: "Retail", scope: "national" } });
putUser({ id: "sup-partner", role: "partner", email: "partner@supportqa.dev", name: "Pat Partner", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Charleston", createdAt: now, updatedAt: now, partner: { name: "Charleston Media", code: "chs-media", markets: ["Charleston"], sharePct: 65, status: "active" } });
putUser({ id: "sup-manager", role: "manager", email: "manager@supportqa.dev", name: "Manny Manager", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Charleston", createdAt: now, updatedAt: now, manager: { agencyName: "Manny Talent", contactName: "Manny Manager" } });
// A creator with a COMPLETED Instagram connection: the gate
// must not erase it. publicStates reads the platconn record
// first, so this account's Instagram stays "connected".
putUser({ id: "sup-conn", role: "creator", email: "conn@supportqa.dev", name: "Connie Connected", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Charleston", city: "Charleston", createdAt: now, updatedAt: now, creator: { handle: "connieconnected", categories: ["Food & Drink"] } });
data["platconn:sup-conn:instagram"] = { userId: "sup-conn", platform: "instagram", accountId: "17841400008460056", accountLabel: "connieconnected", lastCount: 4321, lastSyncAt: now, lastSyncStatus: "verified", createdAt: now, updatedAt: now };
fs.writeFileSync(dbFile, JSON.stringify(data));

function makeClient() {
  const jar = new Map();
  return async (method, p, body) => {
    const headers = { "Content-Type": "application/json" };
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(BASE + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) for (const part of setCookie.split(/,(?=[^;]+=)/)) {
      const m = part.trim().match(/^([^=]+)=([^;]*)/);
      if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); }
    }
    const text = await res.text();
    let parsed = null;
    try { parsed = JSON.parse(text); } catch { parsed = { raw: text }; }
    return { status: res.status, data: parsed };
  };
}
// Raw GET that does not follow redirects (start-route bounces).
function makeRaw() {
  const jar = new Map();
  const call = async (method, p, body) => {
    const headers = { "Content-Type": "application/json" };
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(BASE + p, { method, headers, redirect: "manual", body: body === undefined ? undefined : JSON.stringify(body) });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) for (const part of setCookie.split(/,(?=[^;]+=)/)) {
      const m = part.trim().match(/^([^=]+)=([^;]*)/);
      if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); }
    }
    await res.text();
    return { status: res.status, location: res.headers.get("location") || "" };
  };
  return call;
}
async function waitUp() {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`${BASE}/api/bootstrap`); if (r.ok) return; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("server did not come up");
}
let server = null;
function startServer(extraEnv) {
  server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], {
    cwd: root,
    env: { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: dbFile, SIGNL_TEST_ALLOW_BUSINESS: "1", APP_URL: BASE, ADMIN_EMAIL: "admin@signl.test", ADMIN_PASSWORD: "test-admin-password-123", ...(extraEnv || {}) },
    stdio: ["ignore", "pipe", "pipe"],
  });
}
async function stopServer() {
  if (server) { server.kill("SIGTERM"); await new Promise((r) => setTimeout(r, 400)); server = null; }
}

// Boot 1: stub mailer on. Every role's submission must succeed.
startServer({ SIGNL_MAIL_STUB: "1" });
try {
  await waitUp();
  for (const [label, email] of [["creator", "creator@supportqa.dev"], ["business local", "owner@supportqa.dev"], ["business national", "nat@supportqa.dev"], ["partner", "partner@supportqa.dev"], ["manager", "manager@supportqa.dev"]]) {
    const api = makeClient();
    const login = await api("POST", "/api/auth/login", { email, password: PW });
    check(`login ${label}`, login.status === 200, JSON.stringify(login.data).slice(0, 200));
    const sent = await api("POST", "/api/support", { topic: "My account", subject: `Verify support ${label}`, message: "Testing the support form end to end." });
    check(`POST /support succeeds for ${label}`, sent.status === 200 && sent.data && sent.data.ok === true, JSON.stringify(sent).slice(0, 200));
  }
  const api = makeClient();
  await api("POST", "/api/auth/login", { email: "creator@supportqa.dev", password: PW });
  const missing = await api("POST", "/api/support", { topic: "My account", subject: "", message: "" });
  check("POST /support rejects an empty submission (400)", missing.status === 400, JSON.stringify(missing).slice(0, 200));
  const anon = makeClient();
  const unauth = await anon("POST", "/api/support", { topic: "My account", subject: "Hi", message: "Hello" });
  check("POST /support requires sign-in (401)", unauth.status === 401, JSON.stringify(unauth).slice(0, 200));
} finally {
  await stopServer();
}

// Boot 2: no stub, no SMTP transport. The route must fail
// honestly (502), never report a send that did not happen.
const cleanEnv = { ...process.env };
for (const k of Object.keys(cleanEnv)) if (/^SIGNL_SMTP|^SIGNL_MAIL_FROM|^FACEBOOK_APP/.test(k)) delete cleanEnv[k];
server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], {
  cwd: root,
  env: { ...cleanEnv, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: dbFile, SIGNL_TEST_ALLOW_BUSINESS: "1", APP_URL: BASE, ADMIN_EMAIL: "admin@signl.test", ADMIN_PASSWORD: "test-admin-password-123" },
  stdio: ["ignore", "pipe", "pipe"],
});
try {
  await waitUp();
  const api = makeClient();
  await api("POST", "/api/auth/login", { email: "creator@supportqa.dev", password: PW });
  const sent = await api("POST", "/api/support", { topic: "My account", subject: "No transport", message: "This must not be reported as sent." });
  check("POST /support with no mail transport answers 502, never a fake success", sent.status === 502, JSON.stringify(sent).slice(0, 200));
  // This boot carries no platform credentials at all
  // (FACEBOOK_APP_* stripped below, the rest never set): all
  // four platforms must still read coming_soon, never a
  // legacy state like in_review, enabling or planned.
  const plats = await api("GET", "/api/me/platforms");
  const byPlat0 = {};
  for (const p of (plats.data && plats.data.platforms) || []) byPlat0[p.platform] = p.state;
  check("Facebook state is coming_soon with credentials ABSENT", byPlat0.facebook === "coming_soon", JSON.stringify(byPlat0));
  check("all four platforms read coming_soon with credentials ABSENT too",
    ["instagram", "tiktok", "youtube", "facebook"].every((k) => byPlat0[k] === "coming_soon"), JSON.stringify(byPlat0));
} finally {
  await stopServer();
}

// Boot 3: EVERY platform's credentials present (dummy values).
// An ordinary creator is outside Jeff's test path, so all four
// gates stay closed: every platform reads coming_soon and
// every start route bounces to its coming-soon notice. The
// connected fixture keeps its connected state throughout.
startServer({
  FACEBOOK_APP_ID: "fb-verify-dummy", FACEBOOK_APP_SECRET: "fb-verify-dummy-secret",
  META_APP_ID: "ig-verify-dummy", META_APP_SECRET: "ig-verify-dummy-secret",
  GOOGLE_OAUTH_CLIENT_ID: "yt-verify-dummy", GOOGLE_OAUTH_CLIENT_SECRET: "yt-verify-dummy-secret",
  TIKTOK_CLIENT_KEY: "tt-verify-dummy", TIKTOK_CLIENT_SECRET: "tt-verify-dummy-secret",
});
try {
  await waitUp();
  const api = makeClient();
  await api("POST", "/api/auth/login", { email: "creator@supportqa.dev", password: PW });
  const plats = await api("GET", "/api/me/platforms");
  const byPlat = {};
  for (const p of (plats.data && plats.data.platforms) || []) byPlat[p.platform] = p.state;
  check("all four platforms read coming_soon for an ordinary creator (credentials present, gates closed)",
    ["instagram", "tiktok", "youtube", "facebook"].every((k) => byPlat[k] === "coming_soon"), JSON.stringify(byPlat));
  check("Facebook state is coming_soon with credentials PRESENT (ordinary creator, gate closed)", byPlat.facebook === "coming_soon", JSON.stringify(byPlat));
  const raw = makeRaw();
  await raw("POST", "/api/auth/login", { email: "creator@supportqa.dev", password: PW });
  for (const [plat, param] of [["instagram", "ig"], ["tiktok", "tt"], ["youtube", "yt"], ["facebook", "fb"]]) {
    const r = await raw("GET", `/api/me/platforms/${plat}/start`);
    check(`${plat} start route bounces an ordinary creator to ?${param}=comingsoon`, r.status === 302 && r.location.includes(`?${param}=comingsoon`), JSON.stringify(r));
  }
  const api2 = makeClient();
  await api2("POST", "/api/auth/login", { email: "conn@supportqa.dev", password: PW });
  const plats2 = await api2("GET", "/api/me/platforms");
  const ig2 = plats2.data && Array.isArray(plats2.data.platforms) ? plats2.data.platforms.find((p) => p.platform === "instagram") : null;
  check("a completed Instagram connection keeps its connected state and count under the gate",
    !!ig2 && ig2.state === "connected" && ig2.connected === true && ig2.lastCount === 4321, JSON.stringify(ig2));
} finally {
  await stopServer();
}

console.log(`\nverify-support: ${passed} passed, ${failures.length} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
