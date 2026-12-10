#!/usr/bin/env node
// verify-build310.mjs — Build -310: the Admin Review queue fix
// (Jeff, 2026-12-10, "Go for it").
//
//   1. TESTER FILTER — GET /admin/applications' pending list
//      excludes tester-flagged records (the partner-demo sample
//      creators/businesses seeded by ensureDemoScenario with
//      deliberately backdated createdAt, and QA test accounts).
//      They stay in the decided list and in Find a user.
//   2. NEWEST-FIRST TOGGLE — the Creator queue sorts newest
//      first by default, oldest first one tap away (client).
//   3. COUNT ALIGNMENT — Creators, Review and Stats print the
//      SAME pending number, one definition everywhere: role
//      creator, status pending, tester records excluded (the
//      pendingReviewCount288 predicate). The morning's split was
//      Creators 111 / Review 144 / Stats 146.
//
// Proven here:
//   A. Source pins — the stamp, the server filter, the Stats
//      queue pin, the Sig grounding fence, the client toggle,
//      the sort, and the Creators waiting count.
//   B. Behavioral — against a fixture store seeded with real
//      December pending creators, backdated tester pending
//      creators (@sample.signl.demo), a tester pending
//      business, a real pending business and a decided tester:
//      the payload's pending list holds exactly the real
//      records; the one-definition count computed independently
//      from the store equals the Review pending count, the
//      Stats creators.pending, the Stats queue depth and the
//      Home pendingReviewCount; Find a user still finds the
//      testers; and no record's status moved.
// Run: node scripts/verify-build310.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build310-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
process.env.ADMIN_PASSWORD = "<redacted>";
process.env.APP_URL = "https://app.magpielocal.com";
process.env.SIGNL_TEST_ALLOW_BUSINESS = "1";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const { handler } = require("../netlify/functions/api.js");
const { runAdminStatsSummary244 } = require("../netlify/functions/lib/router.js");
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
const appSrc = fs.readFileSync(path.join(root, "public/app.js"), "utf8");

check("BUILD_ID is 2026.12.10-310", buildJs.includes('exports.BUILD_ID = "2026.12.10-310"'));
check("shell stamp matches, no stale -309 in shell/build",
  indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.10-310"')
  && (indexHtml.match(/2026\.12\.10-310/g) || []).length >= 5
  && !indexHtml.includes("2026.12.10-309") && !buildJs.includes("2026.12.10-309"));
check("queue: pending filter excludes testers",
  routerSrc.includes('const pending = users.filter((u) => u.status === "pending" && !isTester(u))'));
check("queue: decided list untouched (no tester fence added there)",
  routerSrc.includes('const decided = users.filter((u) => u.status !== "pending")'));
check("stats: queue depth pinned to the one definition",
  routerSrc.includes("queue.applications = pending;"));
check("sig grounding: pending creator + business counts tester-fenced",
  routerSrc.includes('u.role === "creator" && u.status === "pending" && !isTester(u)')
  && routerSrc.includes('u.role === "business" && u.status === "pending" && !isTester(u)'));
check("client: sort state defaults to newest first",
  appSrc.includes('let adminAppSort310 = "new";') && appSrc.includes("function adminAppSetSort310(v)"));
check("client: toggle buttons exist once, on the creator section only",
  (appSrc.match(/adminAppSetSort310\('new'\)">Newest first<\/button>/g) || []).length === 1
  && (appSrc.match(/adminAppSetSort310\('old'\)">Oldest first<\/button>/g) || []).length === 1
  && appSrc.includes('${role === "creator" ? `<span class="admin-apps-toggle"'));
check("client: pending arrays sorted once in loadApplications",
  appSrc.includes('pend.sort((a, b) => adminAppSort310 === "old"'));
check("client: Creators waiting count is the direct pending count",
  appSrc.includes('const waiting310 = rows.filter((u) => u.status === "pending").length;')
  && appSrc.includes("${waiting310} waiting on review")
  && !appSrc.includes("${rows.length - approved} waiting on review"));
check("client: no em dashes in the new toggle copy",
  !appSrc.slice(appSrc.indexOf("adminAppSetSort310('new')\">Newest first") - 200, appSrc.indexOf("adminAppSetSort310('old')\">Oldest first") + 60).includes("—"));

// --- B: behavioral ---------------------------------------------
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

const admin = makeClient();
const login = await admin("POST", "/api/auth/login", { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
check("admin signs in", login.status === 200, `${login.status}`);

async function claimCreator(handle, followers) {
  const c = makeClient();
  const reg = await c("POST", "/api/auth/register", { role: "creator", quickClaim: true, handle, market: "Nashville", email: `${handle}@fixtures.dev`, password: [handle, "pass", "123"].join("-"), agreedTerms: true, agreedPostCompliance: true, agreedFtcDisclosure: true, agreedHonestPosts: true, followerCount: followers, localAudiencePct: 40 });
  return { reg, id: reg.data && reg.data.user && reg.data.user.id };
}
async function registerBusiness(email, businessName) {
  const c = makeClient();
  const reg = await c("POST", "/api/auth/register", { role: "business", name: "Owner", email, password: "biz-pass-123", businessName, category: "Food & Drink", market: "Nashville", city: "Nashville", agreedTerms: true });
  return { reg, id: reg.data && reg.data.user && reg.data.user.id };
}
async function mutate(id, fn) {
  const u = await store.get(`user:${id}`);
  fn(u);
  await store.set(`user:${id}`, u);
  return u;
}

// Three real pending creators, staggered December dates.
const realIds = [];
for (const [i, h] of ["q310realone", "q310realtwo", "q310realthree"].entries()) {
  const f = await claimCreator(h, 1200);
  check(`fixture real creator ${h} claims (pending)`, f.reg.status === 201 && !!f.id && f.reg.data.user.status === "pending", `${f.reg.status}`);
  await mutate(f.id, (u) => { u.createdAt = `2026-12-0${8 + i}T15:00:00.000Z`; });
  realIds.push(f.id);
}
// Two backdated tester pending creators, demo-style.
const testerIds = [];
for (const [name, handle, email, date] of [
  ["Isla Tremblay", "islatremblaytoro", "isla@sample.signl.demo", "2026-08-02T12:00:00.000Z"],
  ["Caleb Tremblay", "calebtremblaytoro", "caleb@sample.signl.demo", "2026-10-09T12:00:00.000Z"],
]) {
  const f = await claimCreator(handle, 1200);
  check(`fixture tester creator ${handle} claims`, f.reg.status === 201 && !!f.id, `${f.reg.status}`);
  await mutate(f.id, (u) => { u.tester = true; u.name = name; u.email = email; u.createdAt = date; if (u.creator) u.creator.handle = handle; });
  testerIds.push(f.id);
}
// A decided (approved) tester creator: belongs in decided, not pending.
const decidedTester = await claimCreator("freyatremblaytoro", 1200);
await mutate(decidedTester.id, (u) => { u.tester = true; u.name = "Freya Tremblay"; u.email = "freya@sample.signl.demo"; u.createdAt = "2026-08-16T12:00:00.000Z"; u.status = "approved"; u.reviewedAt = "2026-12-01T12:00:00.000Z"; if (u.creator) u.creator.handle = "freyatremblaytoro"; });
// One real pending business and one tester pending business.
// (A fresh business registration is born approved onto the
// founding list; a business record can still sit pending, as
// the production QA bistros did, so the fixture files both
// businesses as pending applications directly.)
const realBiz = await registerBusiness("realbiz310@fixtures.dev", "Real Deal Deli");
check("fixture real business registers", realBiz.reg.status === 201 && !!realBiz.id, `${realBiz.reg.status}`);
await mutate(realBiz.id, (u) => { u.status = "pending"; });
const testerBiz = await registerBusiness("testerbiz310@fixtures.dev", "Placeholder");
check("fixture tester business registers", testerBiz.reg.status === 201 && !!testerBiz.id, `${testerBiz.reg.status}`);
await mutate(testerBiz.id, (u) => { u.tester = true; u.status = "pending"; if (u.business) u.business.businessName = "E2E QA Test Bistro"; });

// The one definition, computed independently from the store.
const allRows = (await store.list("user:")).map((r) => r.value).filter(Boolean);
const oneDefinition = allRows.filter((u) => u.role === "creator" && u.status === "pending" && !u.tester).length;
check("fixture: the one-definition pending creator count is 3", oneDefinition === 3, `got ${oneDefinition}`);

const apps = await admin("GET", "/api/admin/applications");
check("GET /admin/applications answers 200", apps.status === 200, `${apps.status}`);
const pend = apps.data.pending || [];
const pendCreators = pend.filter((u) => u.role === "creator");
const pendBusinesses = pend.filter((u) => u.role === "business");
check("review: pending creator count equals the one definition", pendCreators.length === oneDefinition, `${pendCreators.length} vs ${oneDefinition}`);
check("review: all three real creators are in pending", realIds.every((id) => pend.some((u) => u.id === id)));
check("review: no tester record in pending (ids)", !pend.some((u) => testerIds.includes(u.id) || u.id === testerBiz.id));
check("review: no tester flag and no sample email anywhere in pending",
  pend.every((u) => !u.tester) && pend.every((u) => !String(u.email || "").endsWith("@sample.signl.demo")));
check("review: the real pending business still shows", pendBusinesses.some((u) => u.id === realBiz.id) && pendBusinesses.length === 1, `${pendBusinesses.length}`);
check("review: summary strip pending agrees (already-fenced helper)", apps.data.summary && apps.data.summary.all.pending === oneDefinition, `${apps.data.summary && apps.data.summary.all.pending}`);
check("review: decided still carries the approved tester", (apps.data.decided || []).some((u) => u.id === decidedTester.id));

const search = await admin("GET", "/api/admin/users/search?q=Tremblay");
check("find a user: testers still findable", search.status === 200 && (search.data.users || []).some((u) => testerIds.includes(u.id)), `${search.status} total=${search.data && search.data.total}`);

await runAdminStatsSummary244();
const statsRec = await store.get("config:adminStatsSummary");
check("stats record: creators.pending equals the one definition", !!statsRec && statsRec.creators.pending === oneDefinition, `${statsRec && statsRec.creators.pending}`);
check("stats record: queue depth equals the one definition", !!statsRec && statsRec.growth.queue.applications === oneDefinition, `${statsRec && statsRec.growth.queue.applications}`);
const statsApi = await admin("GET", "/api/admin/stats-overview");
check("stats endpoint serves the same two numbers", statsApi.status === 200 && statsApi.data.creators.pending === oneDefinition && statsApi.data.growth.queue.applications === oneDefinition, `${statsApi.status}`);

const home = await admin("GET", "/api/admin/home-summary");
check("home: pendingReviewCount equals the one definition", home.status === 200 && home.data.pendingReviewCount === oneDefinition, `${home.status} ${home.data && home.data.pendingReviewCount}`);

// Nothing decided anything: every seeded status is as seeded.
let statusesOk = true;
for (const id of realIds) { const u = await store.get(`user:${id}`); if (!u || u.status !== "pending") statusesOk = false; }
for (const id of testerIds) { const u = await store.get(`user:${id}`); if (!u || u.status !== "pending" || !u.tester) statusesOk = false; }
{ const u = await store.get(`user:${decidedTester.id}`); if (!u || u.status !== "approved") statusesOk = false; }
{ const u = await store.get(`user:${realBiz.id}`); if (!u || u.status !== "pending") statusesOk = false; }
{ const u = await store.get(`user:${testerBiz.id}`); if (!u || u.status !== "pending" || !u.tester) statusesOk = false; }
check("no record's status or tester flag changed across all reads", statusesOk);

console.log(`\nBuild -310 verification: ${passed} passed, ${failed} failed`);
if (failures.length) console.log("Failures:", failures.join(" | "));
process.exit(failed ? 1 : 0);
