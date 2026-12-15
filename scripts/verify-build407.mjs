#!/usr/bin/env node
// verify-build407.mjs — Build -407: the bizapp conversion pass
// learns a scoped mode so it can run in production (Jeff,
// 2026-12-15). The -402 unscoped pass timed out live (HTTP 504
// at ~30s) because its catch-up phase scans the entire event:
// log once per approved business inside one request. -407 adds
// { emails } / { bizappIds } scoping and { skipCatchUp: true }:
// a scoped run reconciles ONLY the named bizapp records, rides
// the email index with batched getMany point reads (no
// allUsers() register scan), and NEVER calls
// listEventsForSubject. Unscoped behavior is unchanged unless
// skipCatchUp is set, in which case only the catch-up loop is
// skipped.
//
// Proven here:
//   A. Source pins — stamp 2026.12.15-411, the scoped/skip
//      plumbing in the runner + route, the catch-up guard, the
//      LOADER RULE store.get( count unchanged at 619 (scoped
//      reads ride getMany, zero new point gets).
//   B. Behavioral, fixture store — with an event-scan counter
//      wrapped around store.listKeys("event:"):
//      scoped dry run by email names ONLY the scoped records
//      as wouldConvert and performs ZERO event scans; scoped
//      real run by bizappIds converts only the named record,
//      zero event scans; a named test/probe record is still
//      excluded; an idempotent scoped re-run converts nothing
//      twice; skipCatchUp on an unscoped run skips the event
//      scans and returns an empty catch-up list; an unscoped
//      run WITHOUT the flag is unchanged (event scans happen,
//      the planted approved business appears on the catch-up
//      list, every remaining real applicant converts).
// Run: node scripts/verify-build407.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build407-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.SIGNL_TEST_ALLOW_BUSINESS = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!407";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
process.env.SIGNL_SWEEP_TOKEN = "verify407-sweep-token";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const router = require("../netlify/functions/lib/router.js");
const { handler } = require("../netlify/functions/api.js");
const root = process.cwd();

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

// Event-scan instrumentation: listEventsForSubject opens with
// store.listKeys("event:"). Count those calls live, attributed
// by stack: scans whose stack passes through
// approvalEmailAlreadySent239 are the catch-up's scans (the
// production timeout's cause). The HTTP handler preamble makes
// its own unrelated event reads on every request, so the
// scoped-mode proof is specifically that ZERO scans are
// attributable to the catch-up/conversion path.
let eventScans = 0;
const origListKeys = store.listKeys;
store.listKeys = async (prefix) => {
  if (String(prefix).startsWith("event:")) {
    const stack = String(new Error().stack || "");
    if (stack.includes("approvalEmailAlreadySent239") || stack.includes("runBizappConversion402")) eventScans += 1;
  }
  return origListKeys(prefix);
};

// --- A: source pins -------------------------------------------
console.log("== A: source pins ==");
const buildJs = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const routerSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");

check("BUILD_ID is 2026.12.15-411", buildJs.includes('exports.BUILD_ID = "2026.12.15-411"'));
check("shell stamp matches", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-411"') && (indexHtml.match(/2026\.12\.15-411/g) || []).length >= 5);
check("runner parses the scope + skip flag and scoped implies skip",
  routerSrc.includes("const scopedEmails = new Set((Array.isArray(opts && opts.emails)")
  && routerSrc.includes("const scopedIds = new Set((Array.isArray(opts && opts.bizappIds)")
  && routerSrc.includes("const skipCatchUp = !!(opts && opts.skipCatchUp) || scoped;"));
check("catch-up loop is guarded by skipCatchUp",
  routerSrc.includes("if (!skipCatchUp) {")
  && routerSrc.includes("const sent = await approvalEmailAlreadySent239(u.id);"));
check("scoped bizapp fetch rides ONE getMany by key; account check rides the email index via getMany",
  routerSrc.includes("const fetched = await store.getMany([...scopedIds].map((id) => `bizapp:${id}`));")
  && routerSrc.includes("const idxRows = await store.getMany(wantEmails.map((e) => `email:${e}`));")
  && routerSrc.includes("const userRows = await store.getMany(userIds.map((id) => `user:${id}`));"));
check("route passes emails/bizappIds/skipCatchUp through, capped and cleaned",
  routerSrc.includes("emails: cleanList407(b && b.emails), bizappIds: cleanList407(b && b.bizappIds), skipCatchUp: !!(b && b.skipCatchUp)"));
check("LOADER RULE: router store.get( count unchanged at 619 (scoped reads ride getMany; zero new point gets, zero new prefix scans on any request path)",
  (routerSrc.match(/store\.get\(/g) || []).length === 619,
  String((routerSrc.match(/store\.get\(/g) || []).length));

// --- B: behavioral --------------------------------------------
console.log("== B: behavioral (fixture store) ==");
function makeClient() {
  const jar = new Map();
  return async function api(method, p, body, extraHeaders) {
    const headers = Object.assign({ "Content-Type": "application/json" }, extraHeaders || {});
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const url = new URL(p, "http://localhost");
    const res = await handler({
      httpMethod: method, path: url.pathname, headers,
      queryStringParameters: Object.fromEntries(url.searchParams.entries()),
      body: body === undefined ? null : (typeof body === "string" ? body : JSON.stringify(body)), isBase64Encoded: false,
    });
    const sc = res.headers && (res.headers["Set-Cookie"] || res.headers["set-cookie"]);
    if (sc) for (const piece of String(sc).split(/,(?=[^;]+=)/)) { const m = piece.trim().match(/^([^=]+)=([^;]*)/); if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); } }
    let data = null;
    try { data = JSON.parse(res.body); } catch (e) { data = res.body; }
    return { status: res.statusCode, data, headers: res.headers || {} };
  };
}
const admin = makeClient();
const userCount = async () => (await store.listKeys("user:")).length;

// Plant: three real applicants, one probe, one approved business
// (the catch-up candidate an unscoped run must surface).
const plant = async (id, businessName, contactName, email, city) => store.set(`bizapp:${id}`, { id, businessName, category: "Other", type: "", contactName, email, phone: "", city, tierInterest: "", source: "netlify-form", createdAt: "2026-11-19T15:00:00.000Z" });
await plant("sc-a", "Scoped Alpha Eats", "Ann Alpha", "alpha@fixtures.dev", "Denver, CO");
await plant("sc-b", "Scoped Beta Tours", "Bob Beta", "beta@fixtures.dev", "Melbourne");
await plant("sc-c", "Unscoped Gamma Goods", "Gail Gamma", "gamma@fixtures.dev", "Denver, CO");
await plant("sc-probe", "HEALTH PROBE - DELETE", "Health Probe", "health-probe@example.com", "");
await store.set("user:appr-407", { id: "appr-407", role: "business", email: "appr@fixtures.dev", name: "Amy Approved", status: "approved", tester: false, market: "Denver", city: "Denver", createdAt: "2026-12-01T00:00:00.000Z", business: { businessName: "Approved Fixture 407" } });
await store.set("email:appr@fixtures.dev", { userId: "appr-407" });

const signin = await admin("POST", "/api/auth/login", { email: "jeff@joinsignl.com", password: ADMIN_PW });
check("admin signs in", signin.status === 200, JSON.stringify(signin.data).slice(0, 160));

// B1: scoped dry run by email — only the named record, no event scan, no writes.
eventScans = 0;
const dryScoped = await admin("POST", "/api/admin/bizapps/convert", { dryRun: true, emails: ["alpha@fixtures.dev"] });
const dsc = dryScoped.data && dryScoped.data.conversion;
check("scoped dry run: scoped flag set, catch-up marked skipped, total is the scoped set only",
  !!dsc && dsc.scoped === true && dsc.catchUpSkipped === true && dsc.total === 1, JSON.stringify(dsc).slice(0, 240));
check("scoped dry run would convert ONLY the named applicant",
  !!dsc && dsc.wouldConvert.length === 1 && dsc.wouldConvert[0].bizappId === "sc-a"
  && dsc.approvedBusinessesWithoutApprovalEmail.length === 0,
  JSON.stringify(dsc).slice(0, 240));
check("scoped dry run performed ZERO event-log scans (listEventsForSubject never invoked)", eventScans === 0, String(eventScans));
check("scoped dry run wrote nothing", !(await store.get("email:alpha@fixtures.dev")));

// B2: scoped real run by bizappIds — converts only the named record, no event scan.
eventScans = 0;
const realScoped = await admin("POST", "/api/admin/bizapps/convert", { bizappIds: ["sc-b"] });
const rsc = realScoped.data && realScoped.data.conversion;
const betaIdx = await store.get("email:beta@fixtures.dev");
const uBeta = betaIdx ? await store.get(`user:${betaIdx.userId}`) : null;
check("scoped real run by id converts ONLY the named applicant (pending, typed city kept)",
  !!rsc && rsc.converted.length === 1 && rsc.converted[0].bizappId === "sc-b"
  && !!uBeta && uBeta.status === "pending" && uBeta.city === "Melbourne",
  JSON.stringify(rsc && rsc.converted).slice(0, 200));
check("scoped real run performed ZERO event-log scans", eventScans === 0, String(eventScans));
check("the un-named applicants were NOT converted by the scoped run",
  !(await store.get("email:alpha@fixtures.dev")) && !(await store.get("email:gamma@fixtures.dev")));

// B3: a named probe is still excluded; scoped re-run is idempotent.
eventScans = 0;
const probeRun = await admin("POST", "/api/admin/bizapps/convert", { emails: ["health-probe@example.com", "beta@fixtures.dev"] });
const prc = probeRun.data && probeRun.data.conversion;
const beforeUsers = await userCount();
check("scoped run still excludes the test/probe record even when named, and re-run converts nothing twice",
  !!prc && prc.testExcluded.some((x) => x.bizappId === "sc-probe")
  && prc.alreadyConverted.some((x) => x.bizappId === "sc-b")
  && prc.converted.length === 0 && (await userCount()) === beforeUsers && eventScans === 0,
  JSON.stringify(prc).slice(0, 240));
check("probe never got an account", !(await store.get("email:health-probe@example.com")));

// B4: skipCatchUp on an unscoped run — converts the rest, zero event scans, empty catch-up list.
eventScans = 0;
const skipRun = await admin("POST", "/api/admin/bizapps/convert", { dryRun: true, skipCatchUp: true });
const skc = skipRun.data && skipRun.data.conversion;
check("unscoped skipCatchUp dry run: not scoped, catch-up skipped, zero event scans, would convert the remaining real applicants",
  !!skc && skc.scoped === false && skc.catchUpSkipped === true && eventScans === 0
  && skc.approvedBusinessesWithoutApprovalEmail.length === 0
  && skc.wouldConvert.some((x) => x.bizappId === "sc-a") && skc.wouldConvert.some((x) => x.bizappId === "sc-c"),
  JSON.stringify(skc).slice(0, 240) + " scans=" + eventScans);

// B5: unscoped run WITHOUT the flag is unchanged — catch-up scans run and surface the approved business.
eventScans = 0;
const fullRun = await admin("POST", "/api/admin/bizapps/convert", { dryRun: true });
const fuc = fullRun.data && fullRun.data.conversion;
check("unscoped run without the flag still scans events and names the approved business on the catch-up list",
  !!fuc && fuc.scoped === false && fuc.catchUpSkipped === false && eventScans > 0
  && fuc.approvedBusinessesWithoutApprovalEmail.some((x) => x.userId === "appr-407"),
  JSON.stringify(fuc && fuc.approvedBusinessesWithoutApprovalEmail).slice(0, 200) + " scans=" + eventScans);

// B6: direct runner call honors the same contract (the test exports).
eventScans = 0;
const direct = await router.__bizappForTest402.runBizappConversion402({ dryRun: true, emails: ["gamma@fixtures.dev"] });
check("direct scoped runner call: only the named record, zero event scans",
  !!direct && direct.scoped === true && direct.total === 1 && direct.wouldConvert.length === 1
  && direct.wouldConvert[0].bizappId === "sc-c" && eventScans === 0,
  JSON.stringify(direct).slice(0, 200) + " scans=" + eventScans);

console.log(`\nverify-build407: ${passed} passed, ${failed} failed`);
if (failures.length) console.log("FAILURES:\n - " + failures.join("\n - "));
try { fs.unlinkSync(DB_PATH); } catch (e) { /* fixture cleanup is best-effort */ }
process.exit(failed ? 1 : 0);
