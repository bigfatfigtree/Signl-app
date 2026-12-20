#!/usr/bin/env node
// Build -461 verification (Jeff, 2026-12-20): the audience-
// cities step. An OPTIONAL Getting Started unlock for every
// creator — "Get booked in more cities" — that settles two
// ways: name at least one other city where her audience
// lives (creator.audienceMarkets, the existing data model),
// or choose "Only book me in my home city"
// (creator.audienceHomeOnlyAt). It gates nothing: the home
// listing never reads either field.
//   1. Step presence + both completion paths + reopen on
//      unset, over HTTP against the real router.
//   2. Pending creators carry it locked, like every step.
//   3. The profile save writes/clears audienceHomeOnlyAt.
//   4. Static pins: the editor section, the opportunity
//      copy, the Insights pointer, the screenshot door, the
//      connected-suggestion add, and the listing library's
//      independence from the settle field.
//
// Build -463 note (2026-12-20): the section, popup and
// checklist step were rebuilt to the approved Direction B3
// design (presentation only — every data/logic check below
// is unchanged). Four static pins that named -461 layout
// copy were updated to the B wording, and five B3 pins were
// added; each change is listed in the -463 run report.
//
// Run: node scripts/verify-audiencecities461.mjs
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const PORT = 9261;
const BASE = `http://127.0.0.1:${PORT}`;
const PASS = "fixture-pass-461";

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
const baseCreator = { handle: "c461", categories: ["Food & Drink"], localAudiencePct: 50, audienceStack: { instagram: 900 }, totalAudience: 900, followerCount: 900, hasPhoto: true };
// Open: no other cities, no settle choice — the step waits.
addUser({ id: "cr-open461", role: "creator", email: "open@b461.dev", name: "Open", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1, creator: { ...baseCreator, handle: "open461" } });
// Done by cities: one audienceMarkets entry.
addUser({ id: "cr-cities461", role: "creator", email: "cities@b461.dev", name: "Cities", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1, creator: { ...baseCreator, handle: "cities461", audienceMarkets: [{ market: "Atlanta", pct: 12 }] } });
// Done by settle: home-city only, chosen.
addUser({ id: "cr-home461", role: "creator", email: "home@b461.dev", name: "Home", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1, creator: { ...baseCreator, handle: "home461", audienceHomeOnlyAt: "2026-12-01" } });
// Pending: carries the step locked, like every other step.
addUser({ id: "cr-pend461", role: "creator", email: "pend@b461.dev", name: "Pend", passwordSalt: salt, passwordHash: hash, status: "pending", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1, creator: { handle: "pend461", audienceStack: { tiktok: 5000 } } });
// Settle: will flip the choice live over HTTP.
addUser({ id: "cr-settle461", role: "creator", email: "settle@b461.dev", name: "Settle", passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", city: "Nashville", createdAt: D1, updatedAt: D1, creator: { ...baseCreator, handle: "settle461" } });

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "signl-build461-"));
const dbPath = path.join(tmp, "db.json");
fs.writeFileSync(dbPath, JSON.stringify(data));
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: dbPath, SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL: "admin@b461.dev", ADMIN_PASSWORD: PASS };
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
const stepOf = (gs) => gs && (gs.steps || []).find((s) => s.key === "audiencecities");

// ---------- 1: step presence + completion states ----------
console.log("Audience-cities step states");
const open = await loginAs("open@b461.dev");
const gsOpen = (await open.req("GET", "/api/me/getting-started")).data.gettingStarted;
check("open creator: 9 steps, audiencecities present and open", gsOpen && gsOpen.total === 9 && !!stepOf(gsOpen) && stepOf(gsOpen).done === false && stepOf(gsOpen).dest === "cr-ob-audience-cities", JSON.stringify(gsOpen && gsOpen.steps && gsOpen.steps.map((s) => [s.key, s.done])));
check("step label is the unlock, not a chore", stepOf(gsOpen) && stepOf(gsOpen).label === "Get booked in more cities", stepOf(gsOpen) && stepOf(gsOpen).label);
const cities = await loginAs("cities@b461.dev");
const gsCities = (await cities.req("GET", "/api/me/getting-started")).data.gettingStarted;
check("cities creator: step done via audienceMarkets", !!stepOf(gsCities) && stepOf(gsCities).done === true);
const home = await loginAs("home@b461.dev");
const gsHome = (await home.req("GET", "/api/me/getting-started")).data.gettingStarted;
check("home-only creator: step done via audienceHomeOnlyAt", !!stepOf(gsHome) && stepOf(gsHome).done === true);
const pend = await loginAs("pend@b461.dev");
const gsPend = (await pend.req("GET", "/api/me/getting-started")).data.gettingStarted;
check("pending creator: step present, locked, no dest", !!stepOf(gsPend) && stepOf(gsPend).done === false && stepOf(gsPend).locked === true && stepOf(gsPend).dest === null, JSON.stringify(stepOf(gsPend)));

// ---------- 2: the settle switch over HTTP ----------
console.log("Home-only settle via profile save");
const settle = await loginAs("settle@b461.dev");
const gsS0 = (await settle.req("GET", "/api/me/getting-started")).data.gettingStarted;
check("settle creator starts open", !!stepOf(gsS0) && stepOf(gsS0).done === false);
const sv1 = await settle.req("PATCH", "/api/me/profile", { audienceHomeOnly: true });
check("save audienceHomeOnly:true accepted", sv1.status === 200, `${sv1.status} ${JSON.stringify(sv1.data).slice(0, 160)}`);
check("record carries the stamp", !!(db()["user:cr-settle461"].creator || {}).audienceHomeOnlyAt, JSON.stringify((db()["user:cr-settle461"].creator || {}).audienceHomeOnlyAt));
const gsS1 = (await settle.req("GET", "/api/me/getting-started")).data.gettingStarted;
check("step done after settling", !!stepOf(gsS1) && stepOf(gsS1).done === true);
const sv2 = await settle.req("PATCH", "/api/me/profile", { audienceHomeOnly: false });
check("save audienceHomeOnly:false accepted", sv2.status === 200, `${sv2.status}`);
check("stamp cleared on unset", !(db()["user:cr-settle461"].creator || {}).audienceHomeOnlyAt);
const gsS2 = (await settle.req("GET", "/api/me/getting-started")).data.gettingStarted;
check("step reopens after unset", !!stepOf(gsS2) && stepOf(gsS2).done === false);
const sv3 = await settle.req("PATCH", "/api/me/profile", { audienceMarkets: [{ market: "Atlanta", pct: 20, active: true }] });
check("save audienceMarkets accepted", sv3.status === 200, `${sv3.status}`);
const gsS3 = (await settle.req("GET", "/api/me/getting-started")).data.gettingStarted;
check("step done after adding a city", !!stepOf(gsS3) && stepOf(gsS3).done === true);

// ---------- 3: static pins ----------
console.log("Static pins");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const routerJs = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
const amLib = fs.readFileSync(path.join(root, "netlify/functions/lib/audience-markets.js"), "utf8");
check("editor section: Where you can be booked + anchor", appJs.includes('id="pf-audience-cities461"') && appJs.includes("Where you can be booked"));
check("home band: in person, set from your profile, always on", appJs.includes("Businesses here book you to show up in person.") && appJs.includes("Set from your profile · always on"));
check("opportunity copy: home already set, the 5% door, the settle line", appJs.includes("Your home city is already set.") && appJs.includes("at least 5% of your followers live") && appJs.includes("You stay fully bookable at home"));
check("popup carries every platform path + the TikTok plain truth", appJs.includes("How to find your cities") && appJs.includes("function showAudCitiesHelp461()") && appJs.includes("Followers") && appJs.includes("Top cities") && appJs.includes("TikTok cannot give you cities"));
check("screenshot door wired to the -327 lane", appJs.includes("function audCitiesShot461()") && appJs.includes('audDataSeg431Go("report")'));
check("connected suggestions: one-tap add, save-gated", appJs.includes("function amAddSuggested461()") && appJs.includes("Nothing is added until you save."));
check("settle toggle on the form + in the save payload", appJs.includes('id="p-am-homeonly"') && appJs.includes("Only book me in my home city") && appJs.includes("audienceHomeOnly: !!document.getElementById(\"p-am-homeonly\").checked"));
check("self-reported label: short line on surface, basis in popup (Nov 6 canon)", appJs.includes("Self-reported until a platform connect verifies them.") && appJs.includes("based on your Instagram, Facebook and YouTube audiences"));
check("checklist dest lands on the section", appJs.includes('case "cr-ob-audience-cities"'));
check("server: done helper reads both settle paths", routerJs.includes("function audienceCitiesDone461(user)") && routerJs.includes("Get booked in more cities"));
check("listing library never reads the settle field (no penalty)", !amLib.includes("audienceHomeOnlyAt"));
// Build -463 (Direction B3) presentation pins: the model is
// held at every level of the surface, and the reversed -160
// travel copy is gone for good.
check("B3 section: POSTS ONLY zone header + not in person", appJs.includes("ac463-audhead") && appJs.includes("not in person"));
check("B3 home band: IN PERSON badge on the gradient band", appJs.includes("ac463-badge-person") && appJs.includes("ac463-homeband"));
check("B3 add button carries the full posts-only line", appJs.includes("Get booked in cities where you don't live. Posts only — you never show up in person."));
check("B3 checklist hero: stacked rows, home already set", appJs.includes("ac463-herostep") && appJs.includes("you live here · in person") && appJs.includes("Add other cities · posts only · you never show up in person"));
check("row copy is posts-only now (the -160 travel copy is gone)", !appJs.includes("mean going there") && appJs.includes("can book your posts. Posts only"));

console.log(`\nverify-audiencecities461: ${passed} passed, ${failed} failed`);
if (failed) { console.error("Failures:", fails.join(" | ")); process.exit(1); }
process.exit(0);
