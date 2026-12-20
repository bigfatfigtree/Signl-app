#!/usr/bin/env node
// Build -432 verification (Jeff, 2026-12-16): the manager
// dashboard fix bundle.
//   1. The checklist's own endpoint: GET /me/getting-started
//      returns each role's steps (manager 3, creator 8,
//      partner 2, business >= 1, admin null).
//   2. Completion notes: the FIRST read only baselines the
//      done-set (no notes for steps done before -432). After
//      that, completing a step writes exactly ONE
//      getting_started_step note, visible in the notifications
//      list, and re-reads never duplicate it. Completing the
//      last step also writes ONE getting_started_complete
//      note.
//   3. The notifications full payload still carries
//      gettingStarted (client state for the nav + Settings),
//      and the client no longer renders checklist content
//      inside the notifications list (static pins).
//   4. Static pins: the nav splice in tabItemsFor, the tab
//      whitelists, the manager empty-state honesty copy, the
//      build stamps.
// Timing proof lives in scripts/time-build432.mjs.
//
// Run: node scripts/verify-build432.mjs
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const PORT = 9243;
const BASE = `http://127.0.0.1:${PORT}`;
const PASS = "fixture-pass-432";

let passed = 0, failed = 0;
const fails = [];
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`  ok - ${name}`); }
  else { failed++; fails.push(name); console.error(`FAIL - ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}
class Client {
  constructor(base) { this.base = base; this.cookies = new Map(); }
  cookieHeader() { return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; "); }
  async req(method, p, body) {
    const headers = { "content-type": "application/json" };
    if (this.cookies.size) headers.cookie = this.cookieHeader();
    const res = await fetch(this.base + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const sc of setCookie) { const [pair] = sc.split(";"); const i = pair.indexOf("="); if (i > 0) this.cookies.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim()); }
    let data = null; try { data = await res.json(); } catch (e) { /* no body */ }
    return { status: res.status, data };
  }
}

// ---------- seeds ----------
const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync(PASS, salt, 64).toString("hex");
const D1 = "2026-11-01T00:00:00.000Z";
const data = {};
const addUser = (u) => { data[`user:${u.id}`] = u; data[`email:${u.email}`] = { userId: u.id }; };
// Manager A: agency name set (profile step done at baseline),
// no invites yet, empty roster.
addUser({ id: "mgr-a432", role: "manager", email: "mgra@b432.dev", name: "Manager A", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1, manager: { agencyName: "Agency A", contactName: "Manager A", createdAt: D1, demo: false } });
// Manager B: everything done, done-set pre-baselined to
// profile+invite, so the roster step's completion (and the
// all-done note) must fire on the first -432 read.
addUser({ id: "mgr-b432", role: "manager", email: "mgrb@b432.dev", name: "Manager B", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1, manager: { agencyName: "Agency B", contactName: "Manager B", createdAt: D1, demo: false }, gettingStartedDone: ["profile", "invite"] });
data["mgrinvite:mi-b432"] = { id: "mi-b432", managerId: "mgr-b432", entries: [{ name: "Invited B", handle: "invitedb432" }], status: "submitted", createdAt: D1 };
addUser({ id: "cr-b432", role: "creator", email: "crb@b432.dev", name: "Roster B", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1, creator: { handle: "rosterb432", managerId: "mgr-b432", categories: ["Food & Drink"], localAudiencePct: 50, audienceStack: { instagram: 800 }, totalAudience: 800, followerCount: 800, hasPhoto: true } });
// Creator: sparse profile (several steps open), no done-set.
addUser({ id: "cr-a432", role: "creator", email: "cra@b432.dev", name: "Creator A", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1, creator: { handle: "creatora432", categories: [], localAudiencePct: 40, audienceStack: { instagram: 600 }, totalAudience: 600, followerCount: 600 } });
// Business + partner shape fixtures.
addUser({ id: "biz-a432", role: "business", email: "biza@b432.dev", name: "Business A", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1, business: { name: "Business A", category: "Restaurant" } });
addUser({ id: "pt-a432", role: "partner", email: "pta@b432.dev", name: "Partner A", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1, partner: { name: "Partner Org A", type: "media", signupSource: "ptsrc432" } });

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "signl-build432-"));
const dbPath = path.join(tmp, "db.json");
fs.writeFileSync(dbPath, JSON.stringify(data));
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: dbPath, SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL: "admin@b432.dev", ADMIN_PASSWORD: PASS };
for (const k of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN", "SQUARE_APP_ID", "SQUARE_APP_SECRET", "GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET", "META_APP_ID", "META_APP_SECRET", "FACEBOOK_APP_ID", "FACEBOOK_APP_SECRET"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
server.stderr.on("data", (d) => process.stderr.write("[server] " + d));
process.on("exit", () => { try { server.kill("SIGKILL"); } catch (e) { /* gone */ } });
for (let i = 0; i < 60; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); if (r.ok) break; } catch (e) { /* not up */ } await new Promise((r) => setTimeout(r, 250)); }
const db = () => JSON.parse(fs.readFileSync(dbPath, "utf8"));
async function loginAs(email) {
  const c = new Client(BASE);
  const r = await c.req("POST", "/api/auth/login", { email, password: PASS });
  if (r.status !== 200) throw new Error(`login ${email}: ${r.status}`);
  return c;
}
const notesOf = (uid) => Object.entries(db()).filter(([k]) => k.startsWith(`note:${uid}:`)).map(([, v]) => v);
const stepNotes = (uid) => notesOf(uid).filter((n) => n.kind === "getting_started_step");
const completeNotes = (uid) => notesOf(uid).filter((n) => n.kind === "getting_started_complete");

// ---------- 1: endpoint shapes per role ----------
console.log("Getting-started endpoint shapes");
const mgrA = await loginAs("mgra@b432.dev");
const gsA1 = await mgrA.req("GET", "/api/me/getting-started");
check("manager A: 3 steps, profile done, 2 remaining", gsA1.status === 200 && gsA1.data.gettingStarted && gsA1.data.gettingStarted.total === 3 && gsA1.data.gettingStarted.remaining === 2, JSON.stringify(gsA1.data).slice(0, 200));
check("manager A: first read baselines the done-set and writes NO notes", Array.isArray((db()["user:mgr-a432"] || {}).gettingStartedDone) && stepNotes("mgr-a432").length === 0 && completeNotes("mgr-a432").length === 0, JSON.stringify((db()["user:mgr-a432"] || {}).gettingStartedDone));
const crA = await loginAs("cra@b432.dev");
const gsC1 = await crA.req("GET", "/api/me/getting-started");
check("creator: 9 steps (Build -461 added the audience-cities step)", gsC1.status === 200 && gsC1.data.gettingStarted && gsC1.data.gettingStarted.total === 9, JSON.stringify(gsC1.data).slice(0, 200));
const ptA = await loginAs("pta@b432.dev");
const gsP1 = await ptA.req("GET", "/api/me/getting-started");
check("partner: 2 steps", gsP1.status === 200 && gsP1.data.gettingStarted && gsP1.data.gettingStarted.total === 2, JSON.stringify(gsP1.data).slice(0, 200));
const bizA = await loginAs("biza@b432.dev");
const gsB1 = await bizA.req("GET", "/api/me/getting-started");
check("business: steps present", gsB1.status === 200 && gsB1.data.gettingStarted && gsB1.data.gettingStarted.total >= 1, JSON.stringify(gsB1.data).slice(0, 200));

// ---------- 2: a step completion writes exactly one note ----------
console.log("Completion notes");
const inv = await mgrA.req("POST", "/api/manager/invites", { entries: [{ name: "New Creator", handle: "newcreator432", platform: "instagram", market: "Nashville" }] });
check("manager A invite submits", inv.status === 201, `${inv.status} ${JSON.stringify(inv.data).slice(0, 160)}`);
const gsA2 = await mgrA.req("GET", "/api/me/getting-started");
check("manager A: invite step done, 1 remaining", gsA2.data.gettingStarted && gsA2.data.gettingStarted.remaining === 1, JSON.stringify(gsA2.data.gettingStarted || {}).slice(0, 200));
check("manager A: exactly one step note, naming the invite step", stepNotes("mgr-a432").length === 1 && /Invite your first creator/.test(stepNotes("mgr-a432")[0].text || ""), JSON.stringify(stepNotes("mgr-a432")));
const gsA3 = await mgrA.req("GET", "/api/me/getting-started");
check("manager A: re-read writes no duplicate note", stepNotes("mgr-a432").length === 1 && gsA3.data.gettingStarted.remaining === 1);
const ntfA = await mgrA.req("GET", "/api/notifications?full=1");
check("notifications payload still carries gettingStarted for the client nav state", !!ntfA.data.gettingStarted && ntfA.data.gettingStarted.remaining === 1);
check("the completion note is IN the notifications list", (ntfA.data.notifications || []).some((n) => n.kind === "getting_started_step"), JSON.stringify((ntfA.data.notifications || []).map((n) => n.kind)));

// Creator transition: give Creator A an About (bio) via the profile PATCH.
const before = stepNotes("cr-a432").length;
const patch = await crA.req("PATCH", "/api/me/profile", { bio: "Creator A films Nashville food all over the city." });
const gsC2 = await crA.req("GET", "/api/me/getting-started");
const aboutStep = gsC2.data.gettingStarted && gsC2.data.gettingStarted.steps.find((s) => s.key === "about");
check("creator: profile PATCH accepted", patch.status === 200, `${patch.status} ${JSON.stringify(patch.data).slice(0, 160)}`);
check("creator: about step done after the PATCH, exactly one new step note", !!aboutStep && aboutStep.done === true && stepNotes("cr-a432").length === before + 1, JSON.stringify({ aboutStep, notes: stepNotes("cr-a432").length, before }));

// ---------- 3: final-step completion writes the all-done note, once ----------
console.log("All-done note");
const mgrB = await loginAs("mgrb@b432.dev");
const gsB1r = await mgrB.req("GET", "/api/me/getting-started");
check("manager B: checklist complete on first -432 read", gsB1r.data.gettingStarted && gsB1r.data.gettingStarted.remaining === 0, JSON.stringify(gsB1r.data.gettingStarted || {}).slice(0, 200));
check("manager B: one roster step note + one all-done note", stepNotes("mgr-b432").length === 1 && /creator live on your roster/.test(stepNotes("mgr-b432")[0].text || "") && completeNotes("mgr-b432").length === 1, JSON.stringify({ step: stepNotes("mgr-b432"), complete: completeNotes("mgr-b432") }));
await mgrB.req("GET", "/api/me/getting-started");
check("manager B: re-read adds no notes", stepNotes("mgr-b432").length === 1 && completeNotes("mgr-b432").length === 1);

// ---------- 4: static pins ----------
console.log("Static pins");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const routerJs = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
check("tabItemsFor splices Getting started in below the Home anchor", appJs.includes("tabItemsForRaw432") && appJs.includes('label: "Getting started", tab: "GettingStarted"'));
check("notifications list no longer renders the checklist group", !appJs.includes('ntf-group383">Getting started</div>') && !appJs.includes('class="ntf-steps383"'));
check("MANAGER_TABS carries GettingStarted directly after Home", appJs.includes('const MANAGER_TABS = ["Home", "GettingStarted",'));
check("manager stalls fallback is roster-aware and launch-honest", appJs.includes("No creators on your roster yet. Add your creators and their progress shows here"));
check("Settings relocation renders only when complete", appJs.includes("gsSettingsPanel432") && appJs.includes("gsSettingsCardMgr432") && appJs.includes("gsComplete432()"));
check("server: completion detection wrapper + endpoint exist", routerJs.includes("gettingStartedLive432") && routerJs.includes('seg[1] === "getting-started"'));
check("server: manager offer rows use ONE getMany, no serial business loop", routerJs.includes("store.getMany(rosterBizIds432.map(") && !routerJs.includes("bizPhoto309.has(o.businessId)) continue"));
check("server: message + mgrinvite prefixes ride the -210 memo", routerJs.includes('listMemoized210("message:")') && routerJs.includes('listMemoized210("mgrinvite:")'));
const buildJs = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
check("build stamps at 2026.12.16-432 in build.js + index.html", buildJs.includes('BUILD_ID = "2026.12.16-432"') && indexHtml.includes("2026.12.16-432"));
// Review-fix pins (independent review, 2026-12-16): the rendered
// rail floated Getting started below the primaries, and the
// phone drawer had no row for it at all.
const themeCss = fs.readFileSync(path.join(root, "public/theme-v3.css"), "utf8");
check("review fix: tabItemsFor dedupes the tail GettingStarted (exactly one nav item)", appJs.includes('tabItemsForRaw432().filter((i) => i.tab !== "GettingStarted")'));
check("review fix: the rail button carries tab-gs432 and the desktop rail orders it with the primaries", appJs.includes('" tab-gs432"') && themeCss.includes("#tabbar .tab-item.tab-secondary.tab-gs432 { order: 10; }"));
check("review fix: hamburger + Everything menus carry the Getting started row", (appJs.match(/R\("check", "Getting started"/g) || []).length >= 10);
check("review fix: no menu copy claims the checklist lives in Notifications anymore", !appJs.includes("getting started list"));

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) { console.error("Failing:", fails.join(" | ")); process.exit(1); }
process.exit(0);
