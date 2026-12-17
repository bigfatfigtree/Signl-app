#!/usr/bin/env node
// Build -434 verification, Creator Tools (server side):
//   A. THE SHARED PIPE, exercised directly in this process
//      against its own local DB (the audit-api function path):
//      createAuditRequest writes the record in the exact old
//      intake shape (plus source), writes BOTH lookup indexes,
//      and the audit-api /report write-back with a known token
//      stores sanitizeDashData output when `data` is present
//      and leaves the record alone in that respect when absent.
//   B. THE DASHBOARD ROUTES, against the dev server on a
//      seeded DB:
//      - a founding creator (pending, above the gate) whose
//        email + handle match TWO audit records: GET returns
//        the latest WITH data, history length 2 with counts
//        only on the data record, localReach falls back to
//        the audit's stored local numbers, brandPage correct.
//      - a creator with NO audits: hasAudit false, canRun
//        true, and the once-per-user backfill writes her empty
//        email index marker so the scan never repeats.
//      - a creator whose only audit has a fragment and NO
//        data: latest.data null, fragment present.
//      - POST /me/creator-tools/run creates a new auditreq
//        with source "dashboard" and appends the indexes; an
//        immediate second POST answers reason "building" or
//        "wait".
//      - a business-role caller gets 403 on both routes.
//
// Run: node scripts/verify-build434-creatortools.mjs
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const PORT = 9247;
const BASE = `http://127.0.0.1:${PORT}`;
const PASS = "fixture-pass-434ct";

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

// ---------- A: the shared pipe + audit-api, in-process ----------
console.log("Shared audit pipe + audit-api write-back");
const pipeDbPath = path.join(os.tmpdir(), `signl-verify-434ct-pipe-${process.pid}.json`);
fs.writeFileSync(pipeDbPath, JSON.stringify({}));
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = pipeDbPath;
const require = createRequire(import.meta.url);
const auditPipe = require("../netlify/functions/lib/audit-pipe.js");
const auditApi = require("../netlify/functions/audit-api.js");
const pipeDb = () => JSON.parse(fs.readFileSync(pipeDbPath, "utf8"));

const created = await auditPipe.createAuditRequest({
  name: "Pipe Pat", handle: "@PipePat", city: "Raleigh", niche: "Travel", email: "PipePat@Example.dev", source: "site",
});
check("createAuditRequest returns an id", !!created.id);
const pdb = pipeDb();
const prec = pdb[`auditreq:${created.id}`];
check("record shape matches the old intake shape (building, tokenHash, readyAt/fragment null)",
  !!prec && prec.status === "building" && typeof prec.tokenHash === "string" && prec.tokenHash.length === 64 &&
  prec.readyAt === null && prec.fragment === null && !!prec.createdAt, JSON.stringify(prec).slice(0, 200));
check("record carries the cleaned fields + source \"site\"",
  !!prec && prec.name === "Pipe Pat" && prec.handle === "@PipePat" && prec.city === "Raleigh" &&
  prec.niche === "Travel" && prec.email === "pipepat@example.dev" && prec.source === "site");
check("record carries bridgeEmailSent from the second write", !!prec && typeof prec.bridgeEmailSent === "boolean");
const emailIdx = pdb[`auditbyemail:${sha256("pipepat@example.dev")}`];
const handleIdx = pdb["auditbyhandle:pipepat"];
check("email index written with the new id", !!emailIdx && Array.isArray(emailIdx.ids) && emailIdx.ids.includes(created.id) && !!emailIdx.updatedAt, JSON.stringify(emailIdx));
check("handle index written (lowercased, no @) with the new id", !!handleIdx && Array.isArray(handleIdx.ids) && handleIdx.ids.includes(created.id), JSON.stringify(handleIdx));

// sanitizeDashData: whitelist, caps, tag stripping.
const slim = auditPipe.sanitizeDashData({
  named: 3, runsOk: 9, junk: "drop me",
  patterns: ["<p>hello</p> world"],
  fixes: [{ title: "<b>Fix</b> it", body: "Do <i>this</i>", extra: 1 }],
  checks: [{ label: "L", status: "bogus", note: "n" }],
  local: { pct: 33, basis: "basis", extra: "x" },
  perQuestion: [{ prompt: "q", namedIn: 1, runs: 3, nope: true }],
});
check("sanitizeDashData drops non-whitelisted fields", !("junk" in slim) && !("extra" in (slim.fixes[0] || {})) && !("nope" in (slim.perQuestion[0] || {})));
check("sanitizeDashData strips HTML tags from patterns and fixes", slim.patterns[0] === "hello world" && slim.fixes[0].title === "Fix it" && slim.fixes[0].body === "Do this", JSON.stringify(slim.patterns));
check("sanitizeDashData maps an unknown check status to \"unknown\"", slim.checks[0].status === "unknown");
check("sanitizeDashData keeps a numeric local pct and drops local extras", slim.local && slim.local.pct === 33 && !("extra" in slim.local));

// The audit-api /report write-back with data, exercised through
// the real handler with a seeded record and a known token.
const wbId = "wb-434ct";
const wbToken = "wb-token-434ct";
const wbSeed = pipeDb();
wbSeed[`auditreq:${wbId}`] = {
  id: wbId, name: "WB", handle: "wb434", city: "Raleigh", niche: "Travel",
  email: "wb@example.dev", status: "building", tokenHash: sha256(wbToken),
  createdAt: "2026-12-01T00:00:00.000Z", readyAt: null, fragment: null, source: "site",
};
fs.writeFileSync(pipeDbPath, JSON.stringify(wbSeed));
// The in-process store caches the file; write through it instead.
const store = require("../netlify/functions/lib/store.js");
await store.set(`auditreq:${wbId}`, wbSeed[`auditreq:${wbId}`]);
const wbRes = await auditApi.handler({
  httpMethod: "POST", path: "/.netlify/functions/audit-api/report",
  headers: {}, queryStringParameters: {}, isBase64Encoded: false,
  body: JSON.stringify({ id: wbId, token: wbToken, fragment: "<p>report</p>", data: { named: 2, runsOk: 9, hacker: "x", checks: [{ label: "A", status: "pass", note: "" }] } }),
});
const wbBody = JSON.parse(wbRes.body || "{}");
const wbRec = await store.get(`auditreq:${wbId}`);
check("audit-api /report with data: 200 ready", wbRes.statusCode === 200 && wbBody.status === "ready", wbRes.statusCode);
check("audit-api /report stores the sanitized data (junk dropped)", !!wbRec && wbRec.data && wbRec.data.named === 2 && !("hacker" in wbRec.data) && wbRec.data.checks[0].status === "pass", JSON.stringify(wbRec && wbRec.data));
check("audit-api /report still consumes the token", !!wbRec && !("tokenHash" in wbRec));

// ---------- B: the dashboard routes, via the dev server ----------
console.log("Creator Tools routes");
const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync(PASS, salt, 64).toString("hex");
const data = {};
const addUser = (u) => { data[`user:${u.id}`] = u; data[`email:${u.email}`] = { userId: u.id }; };
const creatorUser = (id, email, name, handle, extra) => ({
  id, role: "creator", email, name, passwordSalt: salt, passwordHash: hash,
  status: "pending", market: "Raleigh", city: "Raleigh",
  createdAt: "2026-11-01T00:00:00.000Z", updatedAt: "2026-11-01T00:00:00.000Z",
  creator: { handle, categories: ["Travel"], localAudiencePct: null },
  ...extra,
});

// Hero: two audits. The newer one is ready WITH data (named 0
// of 9 runs, 2 of 7 checks passing, a winners list), the older
// one ready without data.
const heroData = {
  named: 0, runsOk: 9, googlePageOne: 0, googleSearches: 3,
  perQuestion: [{ prompt: "Best travel creators in Raleigh", namedIn: 0, runs: 3 }],
  googleQueries: [{ q: "Raleigh travel creator", appears: false }],
  winners: [{ handle: "@raleighwanderlust", name: "Raleigh Wanderlust", count: 7, of: 9 }],
  patterns: ["Winners post local guides every week."],
  fixes: [{ title: "Add your city to your bio", body: "Say Raleigh in the first line." }],
  checks: [
    { label: "City named in your bio", status: "todo", note: "" },
    { label: "City named in your profile name", status: "todo", note: "" },
    { label: "Posts name local places", status: "pass", note: "" },
    { label: "Hashtags name your city", status: "todo", note: "" },
    { label: "Google business profile set up", status: "unknown", note: "" },
    { label: "Website names your city", status: "todo", note: "" },
    { label: "Regular local posting", status: "pass", note: "" },
  ],
  local: { pct: 42, basis: "Counted from your audit searches." },
  controlNote: "",
};
const auditNew = {
  id: "audit-hero-new", name: "Hero Hana", handle: "hero434", city: "Raleigh", niche: "Travel",
  email: "hero434@b434.dev", status: "ready", createdAt: "2026-12-10T00:00:00.000Z",
  readyAt: "2026-12-10T01:00:00.000Z", fragment: "<p>hero report</p>", data: heroData, source: "site",
};
const auditOld = {
  id: "audit-hero-old", name: "Hero Hana", handle: "hero434", city: "Raleigh", niche: "Travel",
  email: "hero434@b434.dev", status: "ready", createdAt: "2026-12-05T00:00:00.000Z",
  readyAt: "2026-12-05T01:00:00.000Z", fragment: "<p>old report</p>", source: "site",
};
data[`auditreq:${auditNew.id}`] = auditNew;
data[`auditreq:${auditOld.id}`] = auditOld;
const heroIds = [auditOld.id, auditNew.id]; // most recent last
data[`auditbyemail:${sha256("hero434@b434.dev")}`] = { ids: heroIds, updatedAt: "2026-12-10T01:00:00.000Z" };
data["auditbyhandle:hero434"] = { ids: heroIds, updatedAt: "2026-12-10T01:00:00.000Z" };
addUser(creatorUser("ct-hero", "hero434@b434.dev", "Hero Hana", "hero434", {
  creator: { handle: "hero434", categories: ["Travel"], localAudiencePct: null, publicPage: true },
}));

addUser(creatorUser("ct-none", "none434@b434.dev", "Noaudit Nora", "none434", {}));

const fragAudit = {
  id: "audit-frag-only", name: "Frag Fran", handle: "frag434", city: "Raleigh", niche: "Food",
  email: "frag434@b434.dev", status: "ready", createdAt: "2026-12-08T00:00:00.000Z",
  readyAt: "2026-12-08T01:00:00.000Z", fragment: "<p>frag report</p>", source: "site",
};
data[`auditreq:${fragAudit.id}`] = fragAudit;
data[`auditbyemail:${sha256("frag434@b434.dev")}`] = { ids: [fragAudit.id], updatedAt: "2026-12-08T01:00:00.000Z" };
addUser(creatorUser("ct-frag", "frag434@b434.dev", "Frag Fran", "frag434", {}));

addUser({
  id: "ct-biz", role: "business", email: "biz434@b434.dev", name: "Biz Bob",
  passwordSalt: salt, passwordHash: hash, status: "approved", market: "Raleigh", city: "Raleigh",
  createdAt: "2026-11-01T00:00:00.000Z", updatedAt: "2026-11-01T00:00:00.000Z",
  business: { businessName: "Biz Bob Bakery", category: "Bakery" },
});

const dbPath = path.join(os.tmpdir(), `signl-verify-434ct-${process.pid}.json`);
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

const hero = await loginAs("hero434@b434.dev");
const g = await hero.req("GET", "/api/me/creator-tools");
const tools = (g.data && g.data.tools) || {};
check("GET creator-tools 200 for a pending creator (above the gate)", g.status === 200 && !!g.data.tools, g.status);
check("hasAudit true, building false", tools.hasAudit === true && tools.building === false, JSON.stringify(tools).slice(0, 200));
check("latest is the newer audit WITH its data", !!tools.latest && tools.latest.id === "audit-hero-new" && !!tools.latest.data && tools.latest.data.named === 0 && tools.latest.data.runsOk === 9, JSON.stringify(tools.latest).slice(0, 200));
check("latest fragment is null when data is present", !!tools.latest && tools.latest.fragment === null);
check("winners ride in the data (@raleighwanderlust 7 of 9)", !!tools.latest && !!tools.latest.data && tools.latest.data.winners[0].handle === "@raleighwanderlust" && tools.latest.data.winners[0].count === 7 && tools.latest.data.winners[0].of === 9);
check("history length 2, newest first", Array.isArray(tools.history) && tools.history.length === 2 && tools.history[0].id === "audit-hero-new" && tools.history[1].id === "audit-hero-old", JSON.stringify(tools.history));
check("history counts only on the data record (named 0, runsOk 9, checks 2 of 7; older all null)",
  !!tools.history && tools.history[0].named === 0 && tools.history[0].runsOk === 9 && tools.history[0].checksPassed === 2 && tools.history[0].checksTotal === 7 &&
  tools.history[1].named === null && tools.history[1].runsOk === null && tools.history[1].checksPassed === null && tools.history[1].checksTotal === null,
  JSON.stringify(tools.history));
check("history date prefers readyAt", !!tools.history && tools.history[0].date === "2026-12-10T01:00:00.000Z");
check("localReach falls back to the audit data local (pct 42, count null, not extrapolated, its basis)",
  !!tools.localReach && tools.localReach.pct === 42 && tools.localReach.count === null && tools.localReach.extrapolated === false && tools.localReach.basis === "Counted from your audit searches.",
  JSON.stringify(tools.localReach));
check("canRun true (newest audit is over 24h old), runWaitUntil null", tools.canRun === true && tools.runWaitUntil === null, JSON.stringify(tools).slice(0, 200));
check("brandPage: url from handle, publicOn true, handle as stored",
  !!tools.brandPage && tools.brandPage.url === "https://app.magpielocal.com/c/hero434" && tools.brandPage.publicOn === true && tools.brandPage.handle === "hero434",
  JSON.stringify(tools.brandPage));

const none = await loginAs("none434@b434.dev");
const gn = await none.req("GET", "/api/me/creator-tools");
const nt = (gn.data && gn.data.tools) || {};
check("no-audit creator: hasAudit false, latest null, history empty", gn.status === 200 && nt.hasAudit === false && nt.latest === null && Array.isArray(nt.history) && nt.history.length === 0, JSON.stringify(gn.data).slice(0, 200));
check("no-audit creator: canRun true", nt.canRun === true && nt.runWaitUntil === null);
const marker = db()[`auditbyemail:${sha256("none434@b434.dev")}`];
check("backfill wrote her empty email index marker (scan never repeats)", !!marker && Array.isArray(marker.ids) && marker.ids.length === 0 && !!marker.backfilledAt, JSON.stringify(marker));

const frag = await loginAs("frag434@b434.dev");
const gf = await frag.req("GET", "/api/me/creator-tools");
const ft = (gf.data && gf.data.tools) || {};
check("fragment-only creator: latest.data null and fragment present", gf.status === 200 && !!ft.latest && ft.latest.data === null && ft.latest.fragment === "<p>frag report</p>", JSON.stringify(ft.latest).slice(0, 200));
check("fragment-only creator: history counts null", !!ft.history && ft.history.length === 1 && ft.history[0].named === null && ft.history[0].checksTotal === null);

const run1 = await hero.req("POST", "/api/me/creator-tools/run", {});
check("POST run: ok true, status building, new id", run1.status === 200 && !!run1.data && run1.data.ok === true && run1.data.status === "building" && !!run1.data.id, JSON.stringify(run1.data));
const after = db();
const newRec = run1.data && after[`auditreq:${run1.data.id}`];
check("POST run created the auditreq with source \"dashboard\"", !!newRec && newRec.source === "dashboard" && newRec.status === "building" && newRec.email === "hero434@b434.dev" && newRec.handle === "hero434" && newRec.city === "Raleigh" && newRec.niche === "Travel", JSON.stringify(newRec).slice(0, 240));
const idxAfter = after[`auditbyemail:${sha256("hero434@b434.dev")}`];
check("POST run appended the email index (new id last)", !!idxAfter && idxAfter.ids[idxAfter.ids.length - 1] === run1.data.id && idxAfter.ids.length === 3, JSON.stringify(idxAfter));
const run2 = await hero.req("POST", "/api/me/creator-tools/run", {});
check("immediate second POST run: ok false, reason \"building\" or \"wait\"", run2.status === 200 && !!run2.data && run2.data.ok === false && (run2.data.reason === "building" || run2.data.reason === "wait"), JSON.stringify(run2.data));
const gAfter = await hero.req("GET", "/api/me/creator-tools");
check("after the run, GET shows building true and canRun false", !!gAfter.data && gAfter.data.tools.building === true && gAfter.data.tools.canRun === false, JSON.stringify(gAfter.data).slice(0, 200));

const biz = await loginAs("biz434@b434.dev");
const gb = await biz.req("GET", "/api/me/creator-tools");
check("business caller: GET creator-tools is 403", gb.status === 403, gb.status);
const pb = await biz.req("POST", "/api/me/creator-tools/run", {});
check("business caller: POST creator-tools/run is 403", pb.status === 403, pb.status);

console.log(`\n${passed} passed, ${failed} failed`);
if (fails.length) console.log("FAILED:", fails.join("; "));
try { server.kill("SIGKILL"); } catch (e) { /* gone */ }
try { fs.unlinkSync(dbPath); } catch (e) { /* gone */ }
try { fs.unlinkSync(pipeDbPath); } catch (e) { /* gone */ }
process.exit(failed ? 1 : 0);
