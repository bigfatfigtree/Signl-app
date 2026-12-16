#!/usr/bin/env node
// verify-build420.mjs — Build -420: auto-exclude test signups.
// Jeff (2026-12-15/16): a signup matching the shared test
// classifier (disposable/test domains, subdomain-aware, plus
// fixture / qa<digit> / probe / test<digit> naming patterns over
// email, handle, name, business name) is born tester-flagged
// (tester + testExcluded + testExcludedReason + testExcludedAt)
// at creation, in handleRegister (all signup doors) and in the
// bizapp conversion for applications past the -402 gate. The
// signup still completes; it simply never counts, because every
// count already skips isTester records. Zero new store reads
// (LOADER RULE: router store.get( count stays 619), zero
// counting-code changes, no existing record is reclassified.
// Run: node scripts/verify-build420.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build420-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.SIGNL_TEST_ALLOW_BUSINESS = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = "VerifyPass!420";
process.env.ADMIN_PASSWORD = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
process.env.SIGNL_FORM_TOKEN = "verify-420-form-token";
process.env.SIGNL_SWEEP_TOKEN = "verify-420-sweep-token";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const router = require("../netlify/functions/lib/router.js");
const { handler } = require("../netlify/functions/api.js");
const root = process.cwd();

let passed = 0, failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

// --- A: source pins ---
console.log("== A: source pins ==");
const buildJs = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const routerSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
check("BUILD_ID is 2026.12.16-420", buildJs.includes('exports.BUILD_ID = "2026.12.16-420"'));
check("shell stamp is 2026.12.16-420 x6", (indexHtml.match(/2026\.12\.16-420/g) || []).length === 6, String((indexHtml.match(/2026\.12\.16-420/g) || []).length));
check("LOADER RULE: router store.get( count still 619", (routerSrc.match(/store\.get\(/g) || []).length === 619, String((routerSrc.match(/store\.get\(/g) || []).length));
check("classifier + stamper exist beside the -402 logic", routerSrc.includes("function classifyTestSignup420(fields)") && routerSrc.includes("function stampTestExcluded420(user, reason, ts)") && routerSrc.includes("TEST_SIGNUP_DOMAINS_420"));
check("handleRegister stamps at creation before the first user write", routerSrc.includes("const testReason420 = classifyTestSignup420({") && routerSrc.indexOf("stampTestExcluded420(user, testReason420, ts)") > routerSrc.indexOf("stampSignupSource327(event, b, role, user)") && routerSrc.indexOf("stampTestExcluded420(user, testReason420, ts)") < routerSrc.indexOf("await store.set(`user:${id}`, user);", routerSrc.indexOf("stampTestExcluded420(user, testReason420, ts)")));
check("bizapp conversion stamps past the -402 gate", routerSrc.includes("const bizTestReason420 = classifyTestSignup420({") && routerSrc.includes("tester: !!bizTestReason420"));
check("-402 gate unchanged", routerSrc.includes("return /health[- ]?probe|test[- ]?probe|probe[- ]?delete|@example\\.com|@joinsignl\\.com|@magpielocal\\.com/.test(hay);"));
check("admin app.js renders Tester badge + auto-excluded reason", appJs.includes("Auto-excluded: ${esc(u.testExcludedReason)}") && appJs.includes("Tester${u.testExcluded && u.testExcludedReason"));

// --- B: classifier unit ---
console.log("== B: classifier unit ==");
const C = router.__test420.classifyTestSignup420;
check("mailinator domain", C({ email: "a@mailinator.com" }) === "test_domain:mailinator.com");
check("subdomain of mailinator", C({ email: "a@x.mailinator.com" }) === "test_domain:mailinator.com");
check("fixtures.dev", C({ email: "a@fixtures.dev" }) === "test_domain:fixtures.dev");
check("example.net subdomain", C({ email: "a@sub.example.net" }) === "test_domain:example.net");
check("joinsignl.com", C({ email: "a@joinsignl.com" }) === "test_domain:joinsignl.com");
check("magpielocal.com", C({ email: "a@magpielocal.com" }) === "test_domain:magpielocal.com");
check("guerrillamail kin", C({ email: "a@guerrillamail.com" }) === "test_domain:guerrillamail.com");
check("lookalike domain does NOT match (notexample.com)", C({ email: "a@notexample.com", name: "Real Person" }) === null);
check("suffix-attack domain does NOT match (example.com.evil.test is not in list; plain name)", C({ email: "a@example.com.evil.org", name: "Real Person" }) === null);
check("fixture pattern in name", C({ email: "a@gmail.com", name: "Fixture Fred" }) === "test_pattern:fixture:name");
check("qa<digit> pattern in email", C({ email: "qa7@gmail.com" }) === "test_pattern:qa_digit:email");
check("probe pattern in handle", C({ email: "a@gmail.com", handle: "probeaccount" }) === "test_pattern:probe:handle");
check("test<digit> pattern in businessName", C({ email: "a@gmail.com", businessName: "Test9 Diner" }) === "test_pattern:test_digit:businessName");
check("plain 'test' without digit does NOT match", C({ email: "a@gmail.com", name: "Test Kitchen Fan" }) === null);
check("plain 'qa' without digit does NOT match", C({ email: "a@gmail.com", handle: "qatarfoodie" }) === null);
check("ordinary real signup does NOT match", C({ email: "sarah.jones@gmail.com", name: "Sarah Jones", handle: "sarahj757" }) === null);

// --- C: behavioral ---
console.log("== C: behavioral (fixture store) ==");
function makeClient() {
  const jar = new Map();
  return async function api(method, p, body) {
    const headers = { "Content-Type": "application/json" };
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const url = new URL(p, "http://localhost");
    const res = await handler({ httpMethod: method, path: url.pathname, headers, queryStringParameters: Object.fromEntries(url.searchParams.entries()), body: body === undefined ? null : JSON.stringify(body), isBase64Encoded: false });
    const sc = res.headers && (res.headers["Set-Cookie"] || res.headers["set-cookie"]);
    if (sc) for (const piece of String(sc).split(/,(?=[^;]+=)/)) { const m = piece.trim().match(/^([^=]+)=([^;]*)/); if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); } }
    let data = null; try { data = JSON.parse(res.body); } catch (e) { data = res.body; }
    return { status: res.statusCode, data };
  };
}
const AGREE = { agreedTerms: true, agreedHonestPosts: true, agreedFtcDisclosure: true, agreedPostCompliance: true };
const pub = makeClient();

// C1: mailinator quick claim completes, classified excluded.
const r1 = await pub("POST", "/api/auth/register", { role: "creator", quickClaim: true, email: "b420proof@mailinator.com", password: "claim-pass-4200", market: "Virginia Beach", handle: "b420proof", audienceStack: { instagram: 2000 }, followerCount: 2000, localAudiencePct: 40, ...AGREE });
check("mailinator quick claim completes end to end (201)", r1.status === 201, JSON.stringify(r1.data).slice(0, 200));
const u1 = r1.data && r1.data.user ? await store.get(`user:${r1.data.user.id}`) : null;
check("mailinator claim born tester + testExcluded with reason + timestamp", !!u1 && u1.tester === true && u1.testExcluded === true && u1.testExcludedReason === "test_domain:mailinator.com" && !!u1.testExcludedAt, JSON.stringify(u1 && { tester: u1.tester, r: u1.testExcludedReason }));
check("mailinator claim keeps its normal pending status (no status change)", !!u1 && u1.status === "pending");

// C2: real-domain full-form creator NOT excluded.
const r2 = await pub("POST", "/api/auth/register", { role: "creator", name: "Sarah Realton", email: "sarah.realton@gmail.com", password: "claim-pass-4200", market: "Virginia Beach", city: "Virginia Beach", handle: "sarahrealton", followerCount: 5200, localAudiencePct: 61, categories: ["Food & Drink"], ...AGREE });
check("real-domain full-form creator completes (201)", r2.status === 201, JSON.stringify(r2.data).slice(0, 200));
const u2 = r2.data && r2.data.user ? await store.get(`user:${r2.data.user.id}`) : null;
check("real creator NOT excluded (tester false, no testExcluded fields)", !!u2 && u2.tester === false && u2.testExcluded === undefined && u2.testExcludedReason === undefined, JSON.stringify(u2 && { tester: u2.tester }));

// C3: pattern-only creator (real domain, qa<digit> handle) excluded.
const r3 = await pub("POST", "/api/auth/register", { role: "creator", quickClaim: true, email: "person.420@gmail.com", password: "claim-pass-4200", market: "Virginia Beach", handle: "qa42creator", audienceStack: { instagram: 1500 }, followerCount: 1500, localAudiencePct: 35, ...AGREE });
const u3 = r3.data && r3.data.user ? await store.get(`user:${r3.data.user.id}`) : null;
check("qa<digit> handle creator excluded by pattern", r3.status === 201 && !!u3 && u3.tester === true && u3.testExcludedReason === "test_pattern:qa_digit:handle", JSON.stringify(u3 && u3.testExcludedReason));

// C4: business signup on a test domain: completes (auto-approved), excluded.
const r4 = await pub("POST", "/api/auth/register", { role: "business", name: "Biz Owner", businessName: "Harbor Proof Cafe", email: "owner@harborproof.example.com", password: "claim-pass-4200", market: "Virginia Beach", city: "Virginia Beach", category: "Restaurant", agreedTerms: true });
const u4 = r4.data && r4.data.user ? await store.get(`user:${r4.data.user.id}`) : null;
check("example.com business completes and is born excluded", r4.status === 201 && !!u4 && u4.tester === true && u4.testExcludedReason === "test_domain:example.com", JSON.stringify({ s: r4.status, r: u4 && u4.testExcludedReason }));

// C5: real business NOT excluded.
const r5 = await pub("POST", "/api/auth/register", { role: "business", name: "Real Owner", businessName: "Harbor Lantern Cafe", email: "owner@harborlanterncafe.com", password: "claim-pass-4200", market: "Virginia Beach", city: "Virginia Beach", category: "Restaurant", agreedTerms: true });
const u5 = r5.data && r5.data.user ? await store.get(`user:${r5.data.user.id}`) : null;
check("real business NOT excluded", r5.status === 201 && !!u5 && u5.tester === false && u5.testExcluded === undefined);

// C6: bizapp conversion past the -402 gate (mailinator is not in -402's list).
const r6 = await pub("POST", "/api/founding-application", { business_name: "Seaside Proof Bakery", "business-category": "Restaurants & Dining", "business-type": "Bakery", contact_name: "Pat Baker", email: "pat@mailinator.com", phone: "", city: "Virginia Beach, VA", tier_interest: "", "bot-field": "" });
const b6 = r6.data && r6.data.id ? await store.get(`bizapp:${r6.data.id}`) : null;
const u6 = b6 && b6.convertedUserId ? await store.get(`user:${b6.convertedUserId}`) : null;
check("mailinator bizapp still converts (past -402 gate)", r6.status === 200 && !!u6, JSON.stringify(r6.data).slice(0, 160));
check("converted mailinator bizapp account born excluded", !!u6 && u6.tester === true && u6.testExcluded === true && u6.testExcludedReason === "test_domain:mailinator.com", JSON.stringify(u6 && { tester: u6.tester, r: u6.testExcludedReason }));

// C7: bizapp with a real domain/name NOT excluded.
const r7 = await pub("POST", "/api/founding-application", { business_name: "Seaside Lantern Bakery", "business-category": "Restaurants & Dining", "business-type": "Bakery", contact_name: "Pat Baker", email: "pat@seasidelantern.com", phone: "", city: "Virginia Beach, VA", tier_interest: "", "bot-field": "" });
const b7 = r7.data && r7.data.id ? await store.get(`bizapp:${r7.data.id}`) : null;
const u7 = b7 && b7.convertedUserId ? await store.get(`user:${b7.convertedUserId}`) : null;
check("real bizapp converts NOT excluded", r7.status === 200 && !!u7 && u7.tester === false && u7.testExcluded === undefined, JSON.stringify(u7 && { tester: u7.tester }));

// C8: admin surface — pending queue excludes testers, payload carries reason.
const admin = makeClient();
const signin = await admin("POST", "/api/auth/login", { email: "jeff@joinsignl.com", password: ADMIN_PW });
check("admin signs in", signin.status === 200, JSON.stringify(signin.data).slice(0, 120));
const apps = await admin("GET", "/api/admin/applications");
const pendingIds = ((apps.data && apps.data.pending) || []).map((u) => u.id);
check("admin pending queue excludes the excluded pending creators, includes the real one", !!u1 && !pendingIds.includes(u1.id) && !!u3 && !pendingIds.includes(u3.id) && !!u2 && pendingIds.includes(u2.id), JSON.stringify(pendingIds));
const allAdminUsers = [...((apps.data && apps.data.pending) || []), ...((apps.data && apps.data.decided) || [])];
const adminU4 = allAdminUsers.find((u) => u4 && u.id === u4.id);
check("admin payload for an excluded record carries tester + testExcludedReason (badge + reason data)", !!adminU4 && adminU4.tester === true && adminU4.testExcludedReason === "test_domain:example.com", JSON.stringify(adminU4 && { tester: adminU4.tester, r: adminU4.testExcludedReason }));

console.log(`\nverify-build420: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
