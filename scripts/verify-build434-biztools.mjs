#!/usr/bin/env node
// Build -434 verification, Business Tools + Roster Tools +
// Street Team Tools (server side):
//   A. THE BIZ PIPE, exercised directly in this process against
//      its own local DB: createBizAuditRequest writes the record
//      in the exact old biz intake shape (plus source), writes
//      the email index, sanitizeBizDashData whitelists/clamps,
//      and the biz-audit-api /report write-back with a known
//      token stores sanitized data when `data` is present and
//      leaves data absent when it is not.
//   B. THE DASHBOARD ROUTES, against the dev server on a seeded
//      DB: business-tools GET (with data / no audit + backfill
//      marker / fragment only), POST run gates, ready + brief
//      round-trips, roster-tools GET totals + grouped fixes and
//      POST run skip behavior, street-tools round-trip for a
//      music business and 403 for a plain business, role fences.
//
// Run: node scripts/verify-build434-biztools.mjs
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const PORT = 9248;
const BASE = `http://127.0.0.1:${PORT}`;
const PASS = "fixture-pass-434bt";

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

// ---------- A: the biz pipe + biz-audit-api, in-process ----------
console.log("Shared biz audit pipe + biz-audit-api write-back");
const pipeDbPath = path.join(os.tmpdir(), `signl-verify-434bt-pipe-${process.pid}.json`);
fs.writeFileSync(pipeDbPath, JSON.stringify({}));
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = pipeDbPath;
const require = createRequire(import.meta.url);
const bizPipe = require("../netlify/functions/lib/biz-audit-pipe.js");
const bizApi = require("../netlify/functions/biz-audit-api.js");
const pipeDb = () => JSON.parse(fs.readFileSync(pipeDbPath, "utf8"));

const created = await bizPipe.createBizAuditRequest({
  business: "Pipe Patisserie", category: "Bakery", city: "Raleigh", name: "Pipe Pat",
  email: "PipePat@Example.dev", website: "https://pipe.example.com", source: "site",
});
check("createBizAuditRequest returns an id", !!created.id);
const pdb = pipeDb();
const prec = pdb[`bizauditreq:${created.id}`];
check("record shape matches the old intake shape (building, tokenHash, readyAt/fragment null)",
  !!prec && prec.status === "building" && typeof prec.tokenHash === "string" && prec.tokenHash.length === 64 &&
  prec.readyAt === null && prec.fragment === null && !!prec.createdAt, JSON.stringify(prec).slice(0, 200));
check("record carries the cleaned fields + source \"site\"",
  !!prec && prec.business === "Pipe Patisserie" && prec.category === "Bakery" && prec.city === "Raleigh" &&
  prec.name === "Pipe Pat" && prec.email === "pipepat@example.dev" && prec.website === "https://pipe.example.com" && prec.source === "site");
check("record carries bridgeEmailSent from the second write", !!prec && typeof prec.bridgeEmailSent === "boolean");
const emailIdx = pdb[`bizauditbyemail:${sha256("pipepat@example.dev")}`];
check("email index written with the new id", !!emailIdx && Array.isArray(emailIdx.ids) && emailIdx.ids.includes(created.id) && !!emailIdx.updatedAt, JSON.stringify(emailIdx));

// sanitizeBizDashData: whitelist, caps, status mapping, clamps.
const slim = bizPipe.sanitizeBizDashData({
  named: 2, runsOk: 9, googleFound: -4, googleSearches: 4, junk: "drop me",
  winners: [{ name: " Rival ", count: 3, of: 3, extra: 1 }],
  perQuestion: [{ prompt: "q", namedIn: 1, runs: 3, nope: true }],
  basics: [{ key: "website", label: "Your website", status: "bogus", note: "<p>note</p>" }],
  market: { found: 10, verified: 6, audience: 5000, extra: "x" },
  gap: ["<b>Gap</b> one"],
  fixes: [{ title: "<b>Fix</b> it", body: "Do <i>this</i>", extra: 1 }],
  controlNote: "",
});
check("sanitizeBizDashData drops non-whitelisted fields", !("junk" in slim) && !("extra" in (slim.winners[0] || {})) && !("nope" in (slim.perQuestion[0] || {})) && !("extra" in (slim.market || {})));
check("sanitizeBizDashData clamps negative numbers to 0", slim.googleFound === 0 && slim.named === 2);
check("sanitizeBizDashData trims strings and strips tags from text fields", slim.winners[0].name === "Rival" && slim.basics[0].note === "note" && slim.gap[0] === "Gap one" && slim.fixes[0].title === "Fix it");
check("sanitizeBizDashData maps an unknown basics status to \"unknown\"", slim.basics[0].status === "unknown");
check("sanitizeBizDashData: empty controlNote becomes null, market keeps only its three counts",
  slim.controlNote === null && slim.market && slim.market.found === 10 && slim.market.audience === 5000);
check("sanitizeBizDashData: a non-object market becomes null", bizPipe.sanitizeBizDashData({ market: "nope" }).market === null);

// The biz-audit-api /report write-back, with and without data.
const store = require("../netlify/functions/lib/store.js");
async function reportPost(id, token, withData) {
  const body = { id, token, fragment: "<p>report</p>" };
  if (withData) body.data = { named: 1, runsOk: 9, hacker: "x", basics: [{ key: "website", label: "Your website", status: "pass", note: "" }] };
  return bizApi.handler({
    httpMethod: "POST", path: "/.netlify/functions/biz-audit-api/report",
    headers: {}, queryStringParameters: {}, isBase64Encoded: false,
    body: JSON.stringify(body),
  });
}
const wbToken = "wb-token-434bt";
for (const [id, withData] of [["wb-434bt-data", true], ["wb-434bt-plain", false]]) {
  await store.set(`bizauditreq:${id}`, {
    id, business: "WB Bakery", category: "Bakery", city: "Raleigh", name: "WB",
    email: "wb@example.dev", website: "", status: "building", tokenHash: sha256(wbToken),
    createdAt: "2026-12-01T00:00:00.000Z", readyAt: null, fragment: null, source: "site",
  });
  const res = await reportPost(id, wbToken, withData);
  const rec = await store.get(`bizauditreq:${id}`);
  check(`biz-audit-api /report (${withData ? "with" : "without"} data): 200 ready`, res.statusCode === 200 && JSON.parse(res.body || "{}").status === "ready", res.statusCode);
  if (withData) {
    check("report stores the sanitized data (junk dropped)", !!rec && rec.data && rec.data.named === 1 && !("hacker" in rec.data) && rec.data.basics[0].status === "pass", JSON.stringify(rec && rec.data));
  } else {
    check("report without data leaves data absent", !!rec && !("data" in rec), JSON.stringify(rec && Object.keys(rec)));
  }
  check(`biz-audit-api /report (${withData ? "with" : "without"} data) still consumes the token`, !!rec && !("tokenHash" in rec));
}

// ---------- B: the dashboard routes, via the dev server ----------
console.log("Business Tools + Roster Tools + Street Team Tools routes");
const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync(PASS, salt, 64).toString("hex");
const data = {};
const addUser = (u) => { data[`user:${u.id}`] = u; data[`email:${u.email}`] = { userId: u.id }; };
const bizUser = (id, email, name, business, extra) => ({
  id, role: "business", email, name, passwordSalt: salt, passwordHash: hash,
  status: "approved", market: "Raleigh", city: "Raleigh",
  createdAt: "2026-11-01T00:00:00.000Z", updatedAt: "2026-11-01T00:00:00.000Z",
  business, ...extra,
});

const heroBizData = {
  named: 2, runsOk: 9, googleFound: 1, googleSearches: 4,
  winners: [{ name: "Rival Bakery", count: 3, of: 3 }],
  perQuestion: [{ prompt: "Best bakery in Raleigh", namedIn: 1, runs: 3 }],
  basics: [{ key: "website", label: "Your website", status: "pass", note: "Your site shows up." }],
  market: { found: 14, verified: 9, audience: 123456 },
  gap: ["You are named less often than the leaders."],
  fixes: [{ title: "Ask for reviews", body: "Put the link at the register." }],
  controlNote: "Your own name finds you.",
};
const bizNew = {
  id: "bizaudit-hero-new", business: "Hero Bakery", category: "Bakery", city: "Raleigh", name: "Hero Hana",
  email: "bizhero@b434.dev", website: "https://herobakery.example.com", status: "ready",
  createdAt: "2026-12-10T00:00:00.000Z", readyAt: "2026-12-10T01:00:00.000Z",
  fragment: "<p>hero report</p>", data: heroBizData, source: "site",
};
const bizOld = {
  id: "bizaudit-hero-old", business: "Hero Bakery", category: "Bakery", city: "Raleigh", name: "Hero Hana",
  email: "bizhero@b434.dev", website: "https://herobakery.example.com", status: "ready",
  createdAt: "2026-12-05T00:00:00.000Z", readyAt: "2026-12-05T01:00:00.000Z",
  fragment: "<p>old report</p>",
  data: { named: 0, runsOk: 9, googleFound: 0, googleSearches: 4, winners: [], perQuestion: [], basics: [], market: null, gap: [], fixes: [], controlNote: null },
  source: "site",
};
data[`bizauditreq:${bizNew.id}`] = bizNew;
data[`bizauditreq:${bizOld.id}`] = bizOld;
data[`bizauditbyemail:${sha256("bizhero@b434.dev")}`] = { ids: [bizOld.id, bizNew.id], updatedAt: "2026-12-10T01:00:00.000Z" };
addUser(bizUser("bt-hero", "bizhero@b434.dev", "Hero Hana", { businessName: "Hero Bakery", category: "Bakery", city: "Raleigh", website: "https://herobakery.example.com" }));

// Hero's last campaign: a completed booking with a licensed post.
data["booking:bk-1"] = {
  id: "bk-1", businessId: "bt-hero", creatorId: "rc-1", creatorName: "Roster Foodie",
  title: "Bakery visit", status: "completed", createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-03T00:00:00.000Z",
};
data["post:post-1"] = {
  id: "post-1", bookingId: "bk-1", creatorId: "rc-1", businessId: "bt-hero",
  url: "https://www.instagram.com/p/TEST434/", submittedAt: "2026-12-03T00:00:00.000Z",
  license: { status: "granted", windowEndsAt: "2027-03-03T00:00:00.000Z" },
};

addUser(bizUser("bt-none", "biznone@b434.dev", "Noaudit Nora", { businessName: "Nora Nails", category: "Salon", city: "Raleigh", website: "" }));

const fragBizAudit = {
  id: "bizaudit-frag-only", business: "Frag Flowers", category: "Florist", city: "Raleigh", name: "Frag Fran",
  email: "bizfrag@b434.dev", website: "", status: "ready", createdAt: "2026-12-08T00:00:00.000Z",
  readyAt: "2026-12-08T01:00:00.000Z", fragment: "<p>frag report</p>", source: "site",
};
data[`bizauditreq:${fragBizAudit.id}`] = fragBizAudit;
data[`bizauditbyemail:${sha256("bizfrag@b434.dev")}`] = { ids: [fragBizAudit.id], updatedAt: "2026-12-08T01:00:00.000Z" };
addUser(bizUser("bt-frag", "bizfrag@b434.dev", "Frag Fran", { businessName: "Frag Flowers", category: "Florist", city: "Raleigh", website: "" }));

// Manager + roster.
addUser({
  id: "mgr-1", role: "manager", email: "mgr@b434.dev", name: "Mgr Mary",
  passwordSalt: salt, passwordHash: hash, status: "approved", market: "Raleigh", city: "Raleigh",
  createdAt: "2026-11-01T00:00:00.000Z", updatedAt: "2026-11-01T00:00:00.000Z",
  manager: { agencyName: "Mary Agency" },
});
const rosterCreator = (id, email, name, handle, extra) => ({
  id, role: "creator", email, name, passwordSalt: salt, passwordHash: hash,
  status: "approved", market: "Raleigh", city: "Raleigh",
  createdAt: "2026-11-01T00:00:00.000Z", updatedAt: "2026-11-01T00:00:00.000Z",
  creator: { handle, managerId: "mgr-1", ...extra },
});
addUser(rosterCreator("rc-1", "roster1@b434.dev", "Roster Foodie", "rosterfoodie", {
  categories: ["Food"], followerCount: 10000, localAudiencePct: 40,
  paidRate: 150, licensingFee: 75, publicPage: true,
  formatRates: { "instagram:post": { rate: 200, comp: "both" } },
}));
addUser(rosterCreator("rc-2", "roster2@b434.dev", "Roster Newbie", "rosternew", { categories: ["Travel"] }));
addUser(rosterCreator("rc-3", "roster3@b434.dev", "Roster Busy", "rosterbusy", { categories: ["Fitness"] }));

const rosterAuditData = {
  named: 3, runsOk: 9, googlePageOne: 1, googleSearches: 3,
  perQuestion: [], googleQueries: [], winners: [], patterns: [], fixes: [],
  checks: [
    { label: "City named in your bio", status: "todo", note: "" },
    { label: "Posts name local places", status: "pass", note: "" },
    { label: "Website names your city", status: "unknown", note: "" },
  ],
  local: null, controlNote: "",
};
const rosterAudit = {
  id: "audit-roster-1", name: "Roster Foodie", handle: "rosterfoodie", city: "Raleigh", niche: "Food",
  email: "roster1@b434.dev", status: "ready", createdAt: "2026-12-05T00:00:00.000Z",
  readyAt: "2026-12-05T01:00:00.000Z", fragment: "<p>roster report</p>", data: rosterAuditData, source: "site",
};
data[`auditreq:${rosterAudit.id}`] = rosterAudit;
data[`auditbyemail:${sha256("roster1@b434.dev")}`] = { ids: [rosterAudit.id], updatedAt: "2026-12-05T01:00:00.000Z" };
data["auditbyhandle:rosterfoodie"] = { ids: [rosterAudit.id], updatedAt: "2026-12-05T01:00:00.000Z" };
const busyAudit = {
  id: "audit-roster-busy", name: "Roster Busy", handle: "rosterbusy", city: "Raleigh", niche: "Fitness",
  email: "roster3@b434.dev", status: "building", createdAt: new Date().toISOString(),
  readyAt: null, fragment: null, source: "dashboard",
};
data[`auditreq:${busyAudit.id}`] = busyAudit;
data[`auditbyemail:${sha256("roster3@b434.dev")}`] = { ids: [busyAudit.id], updatedAt: busyAudit.createdAt };

// Music business + a plain business fence target (bt-hero above).
addUser(bizUser("st-1", "music@b434.dev", "Indigo Owner", { businessName: "Indigo Records", category: "Music label", musicSetting: true, musicKind: "label" }, { market: "Nashville", city: "Nashville" }));
data["offer:stcamp1"] = {
  id: "stcamp1", businessId: "st-1", title: "New single push", status: "open",
  createdAt: "2026-12-09T00:00:00.000Z",
  musicCampaign: { use: "release", artistName: "The Testers", tracking: "click-only", links: {} },
};

const dbPath = path.join(os.tmpdir(), `signl-verify-434bt-${process.pid}.json`);
fs.writeFileSync(dbPath, JSON.stringify(data));
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: dbPath, SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL: "admin@b434.dev", ADMIN_PASSWORD: PASS };
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
server.stderr.on("data", (d) => process.stderr.write("[server] " + d));
process.on("exit", () => { try { server.kill("SIGKILL"); } catch (e) { /* gone */ } });
for (let i = 0; i < 60; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); if (r.ok) break; } catch (e) { /* not up */ } await new Promise((r) => setTimeout(r, 250)); }
const db = () => JSON.parse(fs.readFileSync(dbPath, "utf8"));
async function loginAs(email) {
  const c = new Client(BASE);
  const r = await c.req("POST", "/api/auth/login", { email, password: PASS });
  if (r.status !== 200) throw new Error(`login ${email}: ${r.status} ${JSON.stringify(r.data).slice(0, 200)}`);
  return c;
}

// --- business-tools GET: hero with data ---
const hero = await loginAs("bizhero@b434.dev");
const g = await hero.req("GET", "/api/me/business-tools");
const bt = g.data || {};
check("GET business-tools 200 for a business", g.status === 200 && !!bt.business, g.status);
check("business block comes from user.business", !!bt.business && bt.business.name === "Hero Bakery" && bt.business.category === "Bakery" && bt.business.city === "Raleigh" && bt.business.website === "https://herobakery.example.com", JSON.stringify(bt.business));
check("hasAudit true, latest is the newer audit WITH data", bt.hasAudit === true && !!bt.latest && bt.latest.id === "bizaudit-hero-new" && !!bt.latest.data && bt.latest.data.named === 2 && bt.latest.data.runsOk === 9, JSON.stringify(bt.latest).slice(0, 200));
check("latest fragment is present alongside data", !!bt.latest && bt.latest.fragment === "<p>hero report</p>");
check("history length 2 (data records only), newest first, with counts",
  Array.isArray(bt.history) && bt.history.length === 2 && bt.history[0].id === "bizaudit-hero-new" && bt.history[0].named === 2 && bt.history[0].googleFound === 1 && bt.history[0].googleSearches === 4 && bt.history[1].named === 0,
  JSON.stringify(bt.history));
check("canRun true and runGate ok (newest audit is over 24h old)", bt.canRun === true && !!bt.runGate && bt.runGate.state === "ok" && bt.runGate.retryAfterHours === null, JSON.stringify(bt.runGate));
check("ready defaults to the empty shape and brief is null", !!bt.ready && bt.ready.offer === "" && bt.ready.filming === "" && bt.ready.licenseAck === false && bt.ready.dayAck === false && bt.brief === null, JSON.stringify(bt.ready));
check("lastCampaign is the licensed booking (title, creator, post url, license end, completed at)",
  !!bt.lastCampaign && bt.lastCampaign.offerTitle === "Bakery visit" && bt.lastCampaign.creatorName === "Roster Foodie" &&
  bt.lastCampaign.postUrl === "https://www.instagram.com/p/TEST434/" && bt.lastCampaign.licenseEndsAt === "2027-03-03T00:00:00.000Z" &&
  bt.lastCampaign.completedAt === "2026-12-03T00:00:00.000Z", JSON.stringify(bt.lastCampaign));

// --- ready + brief round-trips ---
const rp = await hero.req("POST", "/api/me/business-tools/ready", { offer: "paid", filming: "Weekday mornings", licenseAck: true, dayAck: false });
check("POST ready: ok with the saved readiness", rp.status === 200 && !!rp.data && rp.data.ok === true && rp.data.ready.offer === "paid" && rp.data.ready.licenseAck === true, JSON.stringify(rp.data));
const bp = await hero.req("POST", "/api/me/business-tools/brief", { goal: "More weekend brunch bookings", offer: "Free entree", visit: "Two people, Saturday", filming: "At the counter", timing: "January", notes: "No peanuts on camera" });
check("POST brief: ok with the saved brief", bp.status === 200 && !!bp.data && bp.data.ok === true && bp.data.brief.goal === "More weekend brunch bookings", JSON.stringify(bp.data));
const g2 = await hero.req("GET", "/api/me/business-tools");
check("GET after saves: ready and brief both round-trip (each preserved the other)",
  !!g2.data && g2.data.ready.offer === "paid" && g2.data.ready.filming === "Weekday mornings" && !!g2.data.brief && g2.data.brief.offer === "Free entree" && g2.data.brief.notes === "No peanuts on camera",
  JSON.stringify(g2.data).slice(0, 300));
const storedTools = db()["biztools:bt-hero"];
check("biztools record stored under its own key with ready + brief", !!storedTools && storedTools.ready.offer === "paid" && storedTools.brief.goal === "More weekend brunch bookings", JSON.stringify(storedTools).slice(0, 200));

// --- business-tools GET: no audit, backfill marker ---
const none = await loginAs("biznone@b434.dev");
const gn = await none.req("GET", "/api/me/business-tools");
check("no-audit business: hasAudit false, latest null, history empty, canRun true",
  gn.status === 200 && !!gn.data && gn.data.hasAudit === false && gn.data.latest === null && Array.isArray(gn.data.history) && gn.data.history.length === 0 && gn.data.canRun === true,
  JSON.stringify(gn.data).slice(0, 200));
const marker = db()[`bizauditbyemail:${sha256("biznone@b434.dev")}`];
check("backfill wrote her empty email index marker (scan never repeats)", !!marker && Array.isArray(marker.ids) && marker.ids.length === 0 && !!marker.backfilledAt, JSON.stringify(marker));

// --- business-tools GET: fragment only, then the run gates ---
const frag = await loginAs("bizfrag@b434.dev");
const gf = await frag.req("GET", "/api/me/business-tools");
check("fragment-only business: latest.data null and fragment present", gf.status === 200 && !!gf.data && !!gf.data.latest && gf.data.latest.data === null && gf.data.latest.fragment === "<p>frag report</p>", JSON.stringify(gf.data && gf.data.latest).slice(0, 200));
const run1 = await frag.req("POST", "/api/me/business-tools/run", {});
check("POST business run: ok true with a new id", run1.status === 200 && !!run1.data && run1.data.ok === true && !!run1.data.id, JSON.stringify(run1.data));
const newRec = run1.data && db()[`bizauditreq:${run1.data.id}`];
check("POST run created the bizauditreq with source \"dashboard\" and her business fields",
  !!newRec && newRec.source === "dashboard" && newRec.status === "building" && newRec.business === "Frag Flowers" && newRec.category === "Florist" && newRec.city === "Raleigh" && newRec.email === "bizfrag@b434.dev",
  JSON.stringify(newRec).slice(0, 240));
const run2 = await frag.req("POST", "/api/me/business-tools/run", {});
check("immediate second POST run: ok false, reason \"building\" or \"wait\" (retryAfterHours present)",
  run2.status === 200 && !!run2.data && run2.data.ok === false && (run2.data.reason === "building" || run2.data.reason === "wait") && "retryAfterHours" in run2.data,
  JSON.stringify(run2.data));

// --- roster-tools ---
const mgr = await loginAs("mgr@b434.dev");
const gr = await mgr.req("GET", "/api/me/roster-tools");
const rt = gr.data || {};
check("GET roster-tools 200 for a manager", gr.status === 200 && Array.isArray(rt.roster), gr.status);
check("roster capped list carries all 3 roster creators", rt.roster && rt.roster.length === 3, JSON.stringify(rt.totals));
const row1 = (rt.roster || []).find((r) => r.handle === "rosterfoodie") || {};
check("roster row: market, niche, local followers and local pct from the manager computation",
  row1.market === "Raleigh" && row1.niche === "Food" && row1.localFollowers === 4000 && row1.localPct === 40, JSON.stringify(row1).slice(0, 240));
check("roster row: latest audit with data (named 3 of 9, checks 1 of 3)",
  !!row1.latest && row1.latest.hasData === true && row1.latest.building === false && row1.latest.named === 3 && row1.latest.runsOk === 9 && row1.latest.checksPassed === 1 && row1.latest.checksTotal === 3 && Array.isArray(row1.latest.checks),
  JSON.stringify(row1.latest).slice(0, 240));
check("roster row: rates and brand page",
  !!row1.rates && row1.rates.paidRate === 150 && row1.rates.licensingFee === 75 && row1.rates.formatRates["instagram:post"] === 200 &&
  !!row1.brandPage && row1.brandPage.url === "/c/rosterfoodie" && row1.brandPage.publicOn === true, JSON.stringify(row1).slice(0, 300));
const busyRow = (rt.roster || []).find((r) => r.handle === "rosterbusy") || {};
check("roster row: building creator shows building true and no data", !!busyRow.latest && busyRow.latest.building === true && busyRow.latest.hasData === false, JSON.stringify(busyRow.latest));
check("totals: 3 creators, 2 with an audit, 1 named, 2 fixes outstanding",
  !!rt.totals && rt.totals.creators === 3 && rt.totals.withAudit === 2 && rt.totals.namedAny === 1 && rt.totals.fixesOutstanding === 2, JSON.stringify(rt.totals));
const fixBio = (rt.fixes || []).find((f) => f.label === "City named in your bio");
const fixWeb = (rt.fixes || []).find((f) => f.label === "Website names your city");
check("grouped fixes: the two non-pass checks, one creator each",
  !!fixBio && fixBio.count === 1 && fixBio.creatorNames.includes("Roster Foodie") && !!fixWeb && fixWeb.count === 1, JSON.stringify(rt.fixes));
check("lastRunAt null before any roster run", rt.lastRunAt === null, JSON.stringify(rt.lastRunAt));

const rr = await mgr.req("POST", "/api/me/roster-tools/run", {});
check("POST roster run: ok, started the two runnable creators, skipped the building one",
  rr.status === 200 && !!rr.data && rr.data.ok === true && Array.isArray(rr.data.started) && rr.data.started.length === 2 &&
  Array.isArray(rr.data.skipped) && rr.data.skipped.length === 1 && rr.data.skipped[0].handle === "rosterbusy" && rr.data.skipped[0].reason === "building",
  JSON.stringify(rr.data).slice(0, 300));
const startedRec = rr.data && rr.data.started && db()[`auditreq:${(rr.data.started.find((s) => s.handle === "rosternew") || {}).id}`];
check("roster run created a dashboard audit for the creator with none", !!startedRec && startedRec.source === "dashboard" && startedRec.email === "roster2@b434.dev" && startedRec.handle === "rosternew", JSON.stringify(startedRec).slice(0, 200));
const mgrTools = db()["mgrtools:mgr-1"];
check("mgrtools record stores lastRunAt after the run", !!mgrTools && !!mgrTools.lastRunAt, JSON.stringify(mgrTools));
const gr2 = await mgr.req("GET", "/api/me/roster-tools");
check("GET roster-tools after the run: lastRunAt rides along", !!gr2.data && gr2.data.lastRunAt === (mgrTools && mgrTools.lastRunAt), JSON.stringify(gr2.data && gr2.data.lastRunAt));

// --- street-tools ---
const music = await loginAs("music@b434.dev");
const gs = await music.req("GET", "/api/me/street-tools");
check("GET street-tools 200 for a music business, no release or planner yet",
  gs.status === 200 && !!gs.data && gs.data.release === null && gs.data.planner === null, JSON.stringify(gs.data).slice(0, 200));
check("street campaigns come from her music offers",
  !!gs.data && Array.isArray(gs.data.campaigns) && gs.data.campaigns.length === 1 && gs.data.campaigns[0].id === "stcamp1" &&
  gs.data.campaigns[0].title === "New single push" && gs.data.campaigns[0].use === "release" && gs.data.campaigns[0].artistName === "The Testers",
  JSON.stringify(gs.data && gs.data.campaigns));
const sr = await music.req("POST", "/api/me/street-tools/release", {
  title: "Midnight Single", artist: "The Testers", kind: "release",
  trackLink: "https://example.com/track", postAsk: "Post the chorus clip", ticketsNote: "",
  giveaway: "no", budgetCap: 500, termsAck: true, releaseDate: "2027-01-15", showDate: "",
});
check("POST street release: ok with the saved release", sr.status === 200 && !!sr.data && sr.data.ok === true && sr.data.release.title === "Midnight Single" && sr.data.release.budgetCap === 500 && sr.data.release.termsAck === true, JSON.stringify(sr.data).slice(0, 240));
const gs2 = await music.req("GET", "/api/me/street-tools");
check("GET street-tools after save: release and planner round-trip",
  !!gs2.data && !!gs2.data.release && gs2.data.release.artist === "The Testers" && !!gs2.data.planner && gs2.data.planner.releaseDate === "2027-01-15" && gs2.data.planner.showDate === "",
  JSON.stringify(gs2.data).slice(0, 240));
const plainStreet = await hero.req("GET", "/api/me/street-tools");
check("plain business: GET street-tools is 403", plainStreet.status === 403, plainStreet.status);
const plainStreetPost = await hero.req("POST", "/api/me/street-tools/release", { title: "Nope" });
check("plain business: POST street-tools/release is 403", plainStreetPost.status === 403, plainStreetPost.status);

// --- role fences ---
const creator = await loginAs("roster1@b434.dev");
const cBiz = await creator.req("GET", "/api/me/business-tools");
check("creator caller: GET business-tools is 403", cBiz.status === 403, cBiz.status);
const cRoster = await creator.req("GET", "/api/me/roster-tools");
check("creator caller: GET roster-tools is 403", cRoster.status === 403, cRoster.status);
const bRoster = await hero.req("GET", "/api/me/roster-tools");
check("business caller: GET roster-tools is 403", bRoster.status === 403, bRoster.status);
const bStreet = await mgr.req("GET", "/api/me/street-tools");
check("manager caller: GET street-tools is 403", bStreet.status === 403, bStreet.status);

console.log(`\n${passed} passed, ${failed} failed`);
if (fails.length) console.log("FAILED:", fails.join("; "));
try { server.kill("SIGKILL"); } catch (e) { /* gone */ }
try { fs.unlinkSync(dbPath); } catch (e) { /* gone */ }
try { fs.unlinkSync(pipeDbPath); } catch (e) { /* gone */ }
process.exit(failed ? 1 : 0);
