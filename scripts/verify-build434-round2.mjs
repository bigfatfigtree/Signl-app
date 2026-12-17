#!/usr/bin/env node
// Build -434 round 2 verification (server side):
//   A. winnerPatterns on GET /me/business-tools: a winner named
//      in two data runs becomes a pattern with the right
//      runsNamed / namedTotal; a single data run yields no
//      patterns.
//   B. market roster snapshots: the first GET /me/business-tools
//      for a business creates exactly one snapshot for the
//      current quarter under marketsnap:{market}; a second GET
//      adds none; the payload's marketSnapshot matches.
//   C. rate snapshots: GET /me/creator-tools appends one entry,
//      a repeat appends none, a changed paidRate appends a
//      second (across a server restart, editing the seeded DB
//      file directly), and GET /me/roster-tools captures entries
//      for roster creators.
//   D. manager onboarding checklist: POST saves whitelisted keys
//      only, GET returns them, a non-manager gets the roster
//      role rejection.
//
// Run: node scripts/verify-build434-round2.mjs
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const PORT = 9249;
const BASE = `http://127.0.0.1:${PORT}`;
const PASS = "fixture-pass-434r2";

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
const sha256 = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");
const now = new Date();
const QUARTER = `${now.getUTCFullYear()}-Q${Math.floor(now.getUTCMonth() / 3) + 1}`;

// ---------- seed ----------
const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync(PASS, salt, 64).toString("hex");
const data = {};
const addUser = (u) => { data[`user:${u.id}`] = u; data[`email:${u.email}`] = { userId: u.id }; };
const bizUser = (id, email, name, business) => ({
  id, role: "business", email, name, passwordSalt: salt, passwordHash: hash,
  status: "approved", market: "Raleigh", city: "Raleigh",
  createdAt: "2026-11-01T00:00:00.000Z", updatedAt: "2026-11-01T00:00:00.000Z",
  business,
});
const creatorUser = (id, email, name, extra, creatorExtra) => ({
  id, role: "creator", email, name, passwordSalt: salt, passwordHash: hash,
  status: "approved", market: "Raleigh", city: "Raleigh",
  createdAt: "2026-11-01T00:00:00.000Z", updatedAt: "2026-11-01T00:00:00.000Z",
  ...extra,
  creator: { handle: id, categories: [], ...(creatorExtra || {}) },
});

// Business hero: two data-bearing audits naming Rival Bakery in both.
const heroNew = {
  id: "bizaudit-r2-new", business: "Hero Bakery", category: "Bakery", city: "Raleigh", name: "Hero Hana",
  email: "bizr2@b434.dev", website: "", status: "ready",
  createdAt: "2026-12-10T00:00:00.000Z", readyAt: "2026-12-10T01:00:00.000Z", fragment: "<p>new</p>",
  data: { named: 2, runsOk: 9, winners: [{ name: "Rival Bakery", count: 3, of: 9 }, { name: "Solo Star", count: 1, of: 9 }] },
  source: "site",
};
const heroOld = {
  id: "bizaudit-r2-old", business: "Hero Bakery", category: "Bakery", city: "Raleigh", name: "Hero Hana",
  email: "bizr2@b434.dev", website: "", status: "ready",
  createdAt: "2026-12-05T00:00:00.000Z", readyAt: "2026-12-05T01:00:00.000Z", fragment: "<p>old</p>",
  data: { named: 1, runsOk: 9, winners: [{ name: "rival bakery", count: 2, of: 9 }, { name: "Other Place", count: 5, of: 9 }] },
  source: "site",
};
data[`bizauditreq:${heroNew.id}`] = heroNew;
data[`bizauditreq:${heroOld.id}`] = heroOld;
data[`bizauditbyemail:${sha256("bizr2@b434.dev")}`] = { ids: [heroOld.id, heroNew.id], updatedAt: "2026-12-10T01:00:00.000Z" };
addUser(bizUser("bt-r2hero", "bizr2@b434.dev", "Hero Hana", { businessName: "Hero Bakery", category: "Bakery", city: "Raleigh", website: "" }));

// Business single: exactly one data-bearing audit.
const singleAudit = {
  id: "bizaudit-r2-single", business: "Single Salon", category: "Salon", city: "Raleigh", name: "Single Sue",
  email: "bizr2single@b434.dev", website: "", status: "ready",
  createdAt: "2026-12-09T00:00:00.000Z", readyAt: "2026-12-09T01:00:00.000Z", fragment: "<p>one</p>",
  data: { named: 1, runsOk: 9, winners: [{ name: "Only Once", count: 4, of: 9 }] },
  source: "site",
};
data[`bizauditreq:${singleAudit.id}`] = singleAudit;
data[`bizauditbyemail:${sha256("bizr2single@b434.dev")}`] = { ids: [singleAudit.id], updatedAt: "2026-12-09T01:00:00.000Z" };
addUser(bizUser("bt-r2single", "bizr2single@b434.dev", "Single Sue", { businessName: "Single Salon", category: "Salon", city: "Raleigh", website: "" }));

// Manager + roster creators (also part of the Raleigh snapshot population).
addUser({
  id: "mgr-r2", role: "manager", email: "mgrr2@b434.dev", name: "Mgr Mary",
  passwordSalt: salt, passwordHash: hash, status: "approved", market: "Raleigh", city: "Raleigh",
  createdAt: "2026-11-01T00:00:00.000Z", updatedAt: "2026-11-01T00:00:00.000Z",
  manager: { agencyName: "Mary Agency" },
});
addUser(creatorUser("rc-a", "rca@b434.dev", "Roster A", {}, {
  handle: "rostera", managerId: "mgr-r2", categories: ["Food", "Travel"], primaryPlatform: "tiktok",
  followerCount: 2000, paidRate: 100, licensingFee: 20, formatRates: { "instagram:post": 120 },
}));
addUser(creatorUser("rc-b", "rcb@b434.dev", "Roster B", { status: "pending" }, {
  handle: "rosterb", managerId: "mgr-r2", categories: ["Food"], platforms: ["youtube"],
  audienceStack: { youtube: 10000 }, paidRate: 80, licensingFee: 10, formatRates: {},
}));
addUser(creatorUser("rc-c", "rcc@b434.dev", "Creator C", {}, {
  handle: "creatorc", categories: ["Fitness"], platform: "instagram", audienceStack: { instagram: 60000 },
}));
addUser(creatorUser("rc-f", "rcf@b434.dev", "Creator F", { status: "pending" }, {
  handle: "creatorf", categories: [],
}));
// Excluded from the snapshot: rejected, tester, and another market.
addUser(creatorUser("rc-d", "rcd@b434.dev", "Creator D", { status: "rejected" }, {
  handle: "creatord", categories: ["Food"], followerCount: 99999,
}));
addUser(creatorUser("rc-t", "rct@b434.dev", "Creator T", { tester: true }, {
  handle: "creatort", categories: ["Food"], followerCount: 99999,
}));
addUser(creatorUser("rc-e", "rce@b434.dev", "Creator E", { market: "Charlotte", city: "Charlotte" }, {
  handle: "creatore", categories: ["Food"], followerCount: 3000,
}));

// The creator-tools creator (Charlotte, so she never touches the Raleigh snapshot).
addUser(creatorUser("ct-r2", "ctr2@b434.dev", "Tools Tina", { status: "pending", market: "Charlotte", city: "Charlotte" }, {
  handle: "toolstina", categories: ["Travel"], paidRate: 200, licensingFee: 50,
  formatRates: { "instagram:post": { rate: 300, comp: "both" }, "tiktok:video": 150 },
}));

const dbPath = path.join(os.tmpdir(), `signl-verify-434r2-${process.pid}.json`);
fs.writeFileSync(dbPath, JSON.stringify(data));
const db = () => JSON.parse(fs.readFileSync(dbPath, "utf8"));

let server = null;
async function startServer() {
  const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: dbPath, SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL: "admin@b434.dev", ADMIN_PASSWORD: PASS };
  server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
  server.stderr.on("data", (d) => process.stderr.write("[server] " + d));
  for (let i = 0; i < 60; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); if (r.ok) break; } catch (e) { /* not up */ } await new Promise((r) => setTimeout(r, 250)); }
}
function stopServer() { try { server.kill("SIGKILL"); } catch (e) { /* gone */ } server = null; }
process.on("exit", stopServer);
async function loginAs(email) {
  const c = new Client(BASE);
  const r = await c.req("POST", "/api/auth/login", { email, password: PASS });
  if (r.status !== 200) throw new Error(`login ${email}: ${r.status} ${JSON.stringify(r.data).slice(0, 200)}`);
  return c;
}

await startServer();

// ---------- A + B: business-tools ----------
console.log("Winner patterns + market snapshots");
const hero = await loginAs("bizr2@b434.dev");
const g1 = await hero.req("GET", "/api/me/business-tools");
const wp = (g1.data || {}).winnerPatterns || {};
check("winnerPatterns: runs is 2 for two data-bearing audits", g1.status === 200 && wp.runs === 2, JSON.stringify(wp));
check("winnerPatterns: Rival Bakery is the only pattern, most recent casing, runsNamed 2, namedTotal 5",
  Array.isArray(wp.patterns) && wp.patterns.length === 1 && wp.patterns[0].name === "Rival Bakery" && wp.patterns[0].runsNamed === 2 && wp.patterns[0].namedTotal === 5,
  JSON.stringify(wp.patterns));
const ms = (g1.data || {}).marketSnapshot || {};
check("marketSnapshot: current matches the current quarter and isFirst is true, previous null",
  !!ms.current && ms.current.quarter === QUARTER && ms.isFirst === true && ms.previous === null, JSON.stringify(ms).slice(0, 300));
check("marketSnapshot: total 4 (approved + pending, rejected / tester / other market excluded)",
  !!ms.current && ms.current.total === 4, JSON.stringify(ms.current));
const foodCat = ms.current && (ms.current.categories || []).find((c) => c.name === "Food");
check("marketSnapshot: categories counted (Food 2)", !!foodCat && foodCat.count === 2, JSON.stringify(ms.current && ms.current.categories));
check("marketSnapshot: bands are 1 / 1 / 1 across the three bands",
  !!ms.current && Array.isArray(ms.current.bands) && ms.current.bands[0].label === "500 to 5K" && ms.current.bands[0].count === 1 &&
  ms.current.bands[1].label === "5K to 50K" && ms.current.bands[1].count === 1 && ms.current.bands[2].label === "50K plus" && ms.current.bands[2].count === 1,
  JSON.stringify(ms.current && ms.current.bands));
check("marketSnapshot: platforms counted (tiktok 1, youtube 1, platform counts sum to the total)",
  !!ms.current && (ms.current.platforms || []).find((p) => p.name === "tiktok")?.count === 1 &&
  (ms.current.platforms || []).find((p) => p.name === "youtube")?.count === 1 &&
  (ms.current.platforms || []).reduce((s, p) => s + p.count, 0) === 4, JSON.stringify(ms.current && ms.current.platforms));
const snapRec1 = db()["marketsnap:Raleigh"];
check("store: exactly one snapshot stored for the current quarter after the first GET",
  !!snapRec1 && snapRec1.market === "Raleigh" && Array.isArray(snapRec1.snapshots) && snapRec1.snapshots.length === 1 && snapRec1.snapshots[0].quarter === QUARTER,
  JSON.stringify(snapRec1).slice(0, 200));
const g2 = await hero.req("GET", "/api/me/business-tools");
const snapRec2 = db()["marketsnap:Raleigh"];
check("second GET adds no snapshot and still reports isFirst true",
  !!snapRec2 && snapRec2.snapshots.length === 1 && !!g2.data && !!g2.data.marketSnapshot && g2.data.marketSnapshot.isFirst === true);

const single = await loginAs("bizr2single@b434.dev");
const gs = await single.req("GET", "/api/me/business-tools");
const wpSingle = (gs.data || {}).winnerPatterns || {};
check("winnerPatterns: one data run gives runs 1 and empty patterns",
  gs.status === 200 && wpSingle.runs === 1 && Array.isArray(wpSingle.patterns) && wpSingle.patterns.length === 0, JSON.stringify(wpSingle));

// ---------- C part 1 + D: rate snapshots (creator) + onboarding ----------
console.log("Rate snapshots + manager onboarding");
const tina = await loginAs("ctr2@b434.dev");
const ct1 = await tina.req("GET", "/api/me/creator-tools");
const rs1 = db()["ratesnap:ct-r2"];
check("creator-tools GET appends one rate entry with the normalized listed rates",
  ct1.status === 200 && !!rs1 && rs1.creatorId === "ct-r2" && Array.isArray(rs1.entries) && rs1.entries.length === 1 &&
  rs1.entries[0].paidRate === 200 && rs1.entries[0].licensingFee === 50 &&
  rs1.entries[0].formatRates["instagram:post"] === 300 && rs1.entries[0].formatRates["tiktok:video"] === 150 && !!rs1.entries[0].at,
  JSON.stringify(rs1));
await tina.req("GET", "/api/me/creator-tools");
const rs2 = db()["ratesnap:ct-r2"];
check("repeat creator-tools GET appends no rate entry", !!rs2 && rs2.entries.length === 1, JSON.stringify(rs2 && rs2.entries.length));

const mgr = await loginAs("mgrr2@b434.dev");
const ob0 = await mgr.req("GET", "/api/me/roster-tools");
check("roster-tools GET: onboarding is null before any save", !!ob0.data && ob0.data.onboarding === null, JSON.stringify(ob0.data && ob0.data.onboarding));
const rsa = db()["ratesnap:rc-a"];
const rsb = db()["ratesnap:rc-b"];
check("roster-tools GET captures a rate entry for each roster creator",
  !!rsa && rsa.entries.length === 1 && rsa.entries[0].paidRate === 100 && rsa.entries[0].formatRates["instagram:post"] === 120 &&
  !!rsb && rsb.entries.length === 1 && rsb.entries[0].paidRate === 80, JSON.stringify({ rsa, rsb }).slice(0, 300));
const obPost = await mgr.req("POST", "/api/me/roster-tools/onboarding", { checks: { agreement: true, taxform: 1, payout: false, boguskey: true } });
check("POST onboarding: ok true", obPost.status === 200 && !!obPost.data && obPost.data.ok === true, JSON.stringify(obPost.data));
const mgrStored = db()["mgrtools:mgr-r2"];
check("POST onboarding: stored checks keep whitelisted keys only, values coerced to boolean",
  !!mgrStored && !!mgrStored.onboarding && mgrStored.onboarding.checks.agreement === true && mgrStored.onboarding.checks.taxform === true &&
  mgrStored.onboarding.checks.payout === false && !("boguskey" in mgrStored.onboarding.checks) && !!mgrStored.onboarding.updatedAt,
  JSON.stringify(mgrStored));
const obGet = await mgr.req("GET", "/api/me/roster-tools");
check("roster-tools GET returns the saved onboarding checks",
  !!obGet.data && !!obGet.data.onboarding && obGet.data.onboarding.checks.agreement === true && obGet.data.onboarding.checks.taxform === true && !("boguskey" in obGet.data.onboarding.checks),
  JSON.stringify(obGet.data && obGet.data.onboarding));
const obBiz = await hero.req("POST", "/api/me/roster-tools/onboarding", { checks: { agreement: true } });
check("non-manager POST onboarding gets the roster role rejection (403)",
  obBiz.status === 403 && !!obBiz.data && obBiz.data.error === "Roster tools are for manager accounts.", `${obBiz.status} ${JSON.stringify(obBiz.data)}`);

// ---------- C part 2: changed rate appends (restart on an edited DB) ----------
console.log("Rate snapshots after a rate change");
stopServer();
const edited = db();
edited["user:ct-r2"].creator.paidRate = 250;
fs.writeFileSync(dbPath, JSON.stringify(edited));
await startServer();
const tina2 = await loginAs("ctr2@b434.dev");
await tina2.req("GET", "/api/me/creator-tools");
const rs3 = db()["ratesnap:ct-r2"];
check("after the paidRate change, the next creator-tools GET appends a second entry",
  !!rs3 && rs3.entries.length === 2 && rs3.entries[1].paidRate === 250 && rs3.entries[0].paidRate === 200, JSON.stringify(rs3));
await tina2.req("GET", "/api/me/creator-tools");
const rs4 = db()["ratesnap:ct-r2"];
check("a further repeat GET appends no third entry", !!rs4 && rs4.entries.length === 2);

console.log(`\n${passed} passed, ${failed} failed`);
if (fails.length) console.log("FAILED:", fails.join("; "));
stopServer();
try { fs.unlinkSync(dbPath); } catch (e) { /* gone */ }
process.exit(failed ? 1 : 0);
