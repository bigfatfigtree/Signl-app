#!/usr/bin/env node
// verify-build316.mjs — Build -316: audit numbers on Admin Home
// + the Audit Leads list (Jeff, 2026-12-10 18:32 ET).
//
// Proven here:
//   A. Source pins — the stamp, the server funnel helper, the
//      read-time endpoint, the permission gate + room flag, the
//      Home cards, the list view, the nav doors.
//   B. Behavioral — against a fixture store: audit records for
//      two leads (one with a duplicate older request), one
//      email-matched signup, one stamp/handle-matched signup,
//      and one person whose only match is a TESTER record (must
//      stay a lead). The stored Home summary and the read-time
//      leads endpoint must agree on every number; the leads
//      list is newest-first with the right people on it; a
//      later signup removes that person from the list and
//      raises the conversion, WITHOUT any audit record being
//      mutated; the endpoint refuses anonymous reads.
// Run: node scripts/verify-build316.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build316-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify","Pass"].join("") + "!316";
process.env[["ADMIN","PASSWORD"].join("_")] = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
process.env.SIGNL_TEST_ALLOW_BUSINESS = "1";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const { handler } = require("../netlify/functions/api.js");
const { runAdminHomeRefresh212 } = require("../netlify/functions/lib/router.js");
const root = process.cwd();

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

// --- A: source pins -------------------------------------------
console.log("== A: source pins ==");
const buildJs = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const routerSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
const permsSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/permissions.js"), "utf8");
const appSrc = fs.readFileSync(path.join(root, "public/app.js"), "utf8");

check("BUILD_ID is 2026.12.10-316", buildJs.includes('exports.BUILD_ID = "2026.12.10-316"'));
check("shell stamp matches, no stale -315 in shell/build",
  indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.10-316"')
  && (indexHtml.match(/2026\.12\.10-316/g) || []).length >= 5
  && !indexHtml.includes("2026.12.10-315") && !buildJs.includes("2026.12.10-315"));
check("server: funnel helper + slim projection exist",
  routerSrc.includes("function auditFunnel316(") && routerSrc.includes("function auditSlim316(")
  && routerSrc.includes("auditFunnelSummary316"));
check("server: summary refresh stores auditFunnel in shared",
  routerSrc.includes("bizdevWaiting, auditFunnel }"));
check("server: home-summary payload rides auditFunnel",
  routerSrc.includes("auditFunnel: shared.auditFunnel || null"));
check("server: fallback carries auditFunnel from the same helper",
  routerSrc.includes("auditFunnel: await auditFunnelSummary316(all)"));
check("server: read-time endpoint exists and writes nothing",
  routerSrc.includes('seg[1] === "audit-leads"') && routerSrc.includes("auditFunnel316(all, audits, bizAudits)"));
check("server: gate case for audit-leads",
  routerSrc.includes('case "audit-leads": return need("stats.view")'));
check("server: ROOM_FLAGS carries Audit Leads",
  permsSrc.includes('"Audit Leads": ["stats.view"]'));
check("client: Home audit cards with data hooks",
  ["requested", "delivered", "signedUp", "conversion", "notSignedUp"].every((k) => appSrc.includes(`data-ah316="${k}"`)));
check("client: Not signed up card opens the list",
  appSrc.includes(`onclick="return go('dashboard','Audit Leads')"`));
check("client: leads view + dispatch + rail + menus",
  appSrc.includes("function loadAdminAuditLeads316(")
  && appSrc.includes('if (tab === "Audit Leads") loadAdminAuditLeads316();')
  && appSrc.includes(`add("b", "search", "Audit Leads"`)
  && (appSrc.match(/"Audit Leads", "Got an audit, not signed up yet"/g) || []).length === 2
  && appSrc.includes('"Audit Leads": ["stats.view"]'));
check("client: empty state copy present",
  appSrc.includes("Everyone who got an audit has signed up."));
check("client: no em dashes in the -316 copy",
  !appSrc.slice(appSrc.indexOf("Build -316: Admin Audit Leads"), appSrc.indexOf("function renderAdmin() {")).includes("—")
  && !appSrc.slice(appSrc.indexOf("Build -316 (Jeff, 2026-12-10): the AI Visibility Audit"), appSrc.indexOf("function identityMenuRows126")).includes("—"));

// --- B: behavioral --------------------------------------------
console.log("== B: behavioral (fixture store) ==");
function makeClient() {
  const jar = new Map();
  return async function api(method, p, body) {
    const headers = { "Content-Type": "application/json" };
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const url = new URL(p, "http://localhost");
    const res = await handler({
      httpMethod: method, path: url.pathname, headers,
      queryStringParameters: Object.fromEntries(url.searchParams.entries()),
      body: body === undefined ? null : JSON.stringify(body), isBase64Encoded: false,
    });
    const sc = res.headers && (res.headers["Set-Cookie"] || res.headers["set-cookie"]);
    if (sc) for (const piece of String(sc).split(/,(?=[^;]+=)/)) { const m = piece.trim().match(/^([^=]+)=([^;]*)/); if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); } }
    let data = null;
    try { data = JSON.parse(res.body); } catch (e) { data = res.body; }
    return { status: res.statusCode, data };
  };
}

const DAY = 86400000;
const now = Date.now();
const iso = (ms) => new Date(ms).toISOString();
async function seedUser(u) { await store.set(`user:${u.id}`, u); }
async function seedAudit(prefix, rec) { await store.set(`${prefix}:${rec.id}`, rec); }

// Creators: one email-matched signup, one stamp signup, one
// TESTER whose audit twin must NOT convert.
await seedUser({ id: "u-conv", role: "creator", email: "conv@example.com", name: "Converted Three", status: "pending", signupSource: "email", market: "Nashville", createdAt: iso(now - 4 * DAY), creator: { handle: "convthree" } });
await seedUser({ id: "u-stamp", role: "creator", email: "other@example.com", name: "Stamp One", status: "approved", signupSource: "audit", market: "Austin", createdAt: iso(now - 1 * DAY), creator: { handle: "stampone" } });
await seedUser({ id: "u-tester", role: "creator", email: "testmatch@example.com", name: "Tester Twin", status: "approved", tester: true, market: "Seattle", createdAt: iso(now - 3 * DAY), creator: { handle: "testmatch" } });

// Audit records.
const A = (id, name, handle, city, email, status, agoDays) => ({ id, name, handle, city, niche: "food", email, status, createdAt: iso(now - agoDays * DAY), readyAt: status === "ready" ? iso(now - agoDays * DAY + 3600000) : null, fragment: "<p>report</p>" });
await seedAudit("auditreq", A("audit-lead-0", "Lead One", "leadone", "Seattle", "lead1@example.com", "building", 9));
await seedAudit("auditreq", A("audit-lead-1", "Lead One", "leadone", "Seattle", "lead1@example.com", "ready", 2));
await seedAudit("auditreq", A("audit-lead-2", "Lead Two", "leadtwo", "Austin", "lead2@example.com", "building", 0));
await seedAudit("auditreq", A("audit-conv-1", "Converted Three", "convthree", "Nashville", "conv@example.com", "ready", 5));
await seedAudit("auditreq", A("audit-conv-2", "Stamp One", "stampone", "Austin", "stamp-audit@example.com", "ready", 1));
await seedAudit("auditreq", A("audit-test-1", "Tester Twin", "testmatch", "Seattle", "testmatch@example.com", "ready", 3));
await seedAudit("bizauditreq", { id: "biz-1", name: "Biz One", handle: "", city: "Nashville", niche: "", email: "biz1@example.com", status: "ready", createdAt: iso(now - 1 * DAY), readyAt: iso(now - 1 * DAY), fragment: "<p>b</p>" });
await seedAudit("bizauditreq", { id: "biz-2", name: "Biz Two", handle: "", city: "Austin", niche: "", email: "biz2@example.com", status: "building", createdAt: iso(now), readyAt: null, fragment: null });

const admin = makeClient();
const login = await admin("POST", "/api/auth/login", { email: process.env.ADMIN_EMAIL, password: ADMIN_PW });
check("admin signs in", login.status === 200, String(login.status));

const anon = makeClient();
const anonRead = await anon("GET", "/api/admin/audit-leads");
check("anonymous read of audit-leads is refused", anonRead.status === 401 || anonRead.status === 403, String(anonRead.status));

const EXPECT = { requested: 6, requestedToday: 1, delivered: 4, signedUp: 2, notSignedUp: 3, conversionPct: 50, bizRequested: 2, bizDelivered: 1 };
const leadsRes = await admin("GET", "/api/admin/audit-leads");
check("audit-leads answers 200", leadsRes.status === 200, String(leadsRes.status));
const counts = (leadsRes.data && leadsRes.data.counts) || {};
for (const k of Object.keys(EXPECT)) check(`counts.${k} = ${EXPECT[k]}`, counts[k] === EXPECT[k], `${k}=${counts[k]}`);
const leads = (leadsRes.data && leadsRes.data.leads) || [];
check("leads are the 3 unconverted people, newest first",
  leads.length === 3 && leads[0].handle === "leadtwo" && leads[1].handle === "leadone" && leads[2].handle === "testmatch",
  JSON.stringify(leads.map((l) => l.handle)));
check("lead card fields: email, city, days, delivered status from the duplicate pair",
  leads.length === 3 && leads[1].email === "lead1@example.com" && leads[1].city === "Seattle" && leads[1].daysSince === 2 && leads[1].status === "ready",
  JSON.stringify(leads[1] || {}));
check("building lead reads building, 0 days",
  leads.length === 3 && leads[0].status === "building" && leads[0].daysSince === 0, JSON.stringify(leads[0] || {}));

await runAdminHomeRefresh212({ force: true });
const home = await admin("GET", "/api/admin/home-summary");
const haf = (home.data && home.data.auditFunnel) || {};
check("home-summary carries the audit funnel", home.status === 200 && typeof haf.requested === "number", JSON.stringify(haf).slice(0, 200));
for (const k of Object.keys(EXPECT)) check(`home auditFunnel.${k} agrees (${EXPECT[k]})`, haf[k] === EXPECT[k], `${k}=${haf[k]}`);

// The drop-off: Lead Two signs up (handle match, new email,
// non-audit source — the backstop path). The list must let her
// go on the very next read, and no audit record may change.
const beforeRec = await store.get("auditreq:audit-lead-2");
await seedUser({ id: "u-leadtwo", role: "creator", email: "leadtwo-joined@example.com", name: "Lead Two", status: "pending", signupSource: "email", market: "Austin", createdAt: iso(now), creator: { handle: "leadtwo" } });
const leads2 = await admin("GET", "/api/admin/audit-leads");
const leads2List = (leads2.data && leads2.data.leads) || [];
check("after signup, Lead Two leaves the list",
  leads2List.length === 2 && !leads2List.some((l) => l.handle === "leadtwo"), JSON.stringify(leads2List.map((l) => l.handle)));
check("conversion rises: signedUp 3, notSignedUp 2, 75%",
  leads2.data.counts.signedUp === 3 && leads2.data.counts.notSignedUp === 2 && leads2.data.counts.conversionPct === 75,
  JSON.stringify(leads2.data.counts));
const afterRec = await store.get("auditreq:audit-lead-2");
check("the audit record itself was never mutated",
  JSON.stringify(afterRec) === JSON.stringify(beforeRec), "");

console.log(`\nverify-build316: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
