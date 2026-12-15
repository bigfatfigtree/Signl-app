#!/usr/bin/env node
// verify-build402.mjs — Build -402: business applications become
// accounts (Jeff, 2026-12-15). A site-form applicant (Netlify
// webhook or the fallback capture) gets a pending business
// account at application time, prefilled from the application
// and stamped with its source bizapp id; a batch pass converts
// the historical applicants the same way, idempotently. Jeff
// approves in Admin like a creator, and the approval fan-out
// sends the business approval email — for a converted account
// (which never picked a password) carrying a set-password link
// from the existing reset machinery that lands on the profile
// editor.
//
// Proven here:
//   A. Source pins — stamp, converter + test gate + batch
//      runner + admin route, both intake hooks, the fan-out's
//      set-password branch, the builder's link wording, the
//      LOADER RULE count (619: 613 + the converter's 3 keyed
//      point gets).
//   B. Behavioral, fixture store, mail stub on — the fallback
//      application converts at intake (listed market + unlisted
//      city), the Netlify webhook application converts at
//      intake, a repeat application never duplicates the
//      account, the batch pass converts a planted historical
//      applicant exactly once, test/probe records are excluded,
//      an applicant who already has an account is linked never
//      duplicated, admin sees the pending business in the
//      queue, approve queues the fan-out, the drain sends the
//      approval email and issues the reset token for the
//      converted business only, and the reset machinery takes
//      the converted owner from token to signed-in profile.
// Run: node scripts/verify-build402.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build402-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.SIGNL_TEST_ALLOW_BUSINESS = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!402";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
process.env.SIGNL_FORM_TOKEN = "verify402-form-token";
process.env.SIGNL_SWEEP_TOKEN = "verify402-sweep-token";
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

// --- A: source pins -------------------------------------------
console.log("== A: source pins ==");
const buildJs = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const routerSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");

check("BUILD_ID is 2026.12.15-408", buildJs.includes('exports.BUILD_ID = "2026.12.15-408"'));
check("shell stamp matches", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-408"') && (indexHtml.match(/2026\.12\.15-408/g) || []).length >= 5 && !indexHtml.includes("2026.12.15-401"));
check("converter + test gate + batch runner exist",
  routerSrc.includes("async function convertBizappToBusinessAccount402(rec, opts)")
  && routerSrc.includes("function bizappLooksTest402(rec)")
  && routerSrc.includes("async function runBizappConversion402(opts)"));
check("converter is idempotent by stamp + email index",
  routerSrc.includes("if (fresh.convertedUserId)")
  && routerSrc.includes("const idx = await store.get(`email:${email}`);")
  && routerSrc.includes('conversionNote: "existing_account"'));
check("converted record shape: pending business, invite pattern, no terms stamp",
  routerSrc.includes('status: "pending"')
  && routerSrc.includes("invitePending: true")
  && routerSrc.includes('signupSource: "bizapp"')
  && routerSrc.includes("termsVersion: null")
  && routerSrc.includes("fromBizappId: rec.id"));
check("both intakes convert at application time",
  routerSrc.includes("convertBizappToBusinessAccount402(rec402)")
  && routerSrc.includes("await convertBizappToBusinessAccount402(rec); } catch (e) { console.error(\"Magpie bizapp conversion (fallback intake) failed:\""));
check("batch route exists behind sweep token or admin session",
  routerSrc.includes('seg[1] === "bizapps" && seg[2] === "convert"')
  && routerSrc.includes("runBizappConversion402({ dryRun: !!(b && b.dryRun), emails: cleanList407(b && b.emails), bizappIds: cleanList407(b && b.bizappIds), skipCatchUp: !!(b && b.skipCatchUp), dualRole: !!(b && b.dualRole) })"));
check("approval fan-out issues the set-password link for converted businesses only",
  routerSrc.includes("target.business.fromBizappId && target.invitePending")
  && routerSrc.includes("mailOpts = { setPasswordUrl: `${appBase}/?open=profile&reset=${token}` }"));
check("builder carries the set-password wording + the fill-in list",
  routerSrc.includes("you never picked a password")
  && routerSrc.includes("add your photos, your story, what a visit includes, and your location and hours")
  && routerSrc.includes("Set my password and finish my profile"));
check("no em dashes in the -402 copy",
  !routerSrc.slice(routerSrc.indexOf("Build -402: business applications become accounts"), routerSrc.indexOf("async function runBizappConversion402")).includes("—")
  && !routerSrc.slice(routerSrc.indexOf("const setPw = opts"), routerSrc.indexOf("function businessRejectionEmail")).includes("—"));
check("LOADER RULE: router store.get( count is 619 (613 through -401 + 3 sanctioned from Build -402: the bizapp converter's point gets of the bizapp record, the prior converted user, and the email index; keyed reads in the intake/admin conversion path only, no prefix scans); + 3 sanctioned from Build -404: the Facebook lane's point gets (the sync pass's user-record read and the sync/page routes' fresh user-record re-reads; single-record reads by primary key, no prefix scans)",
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
const pub = makeClient();
const userCount = async () => (await store.listKeys("user:")).length;
const eventsFor = async (userId, type) => {
  const keys = await store.listKeys("event:");
  const rows = await store.getMany(keys);
  return rows.map((r) => r.value).filter((e) => e && e.type === type && e.subjectId === userId);
};

// B1: the fallback application converts at intake (listed market).
const r1 = await pub("POST", "/api/founding-application", {
  business_name: "Fixture Yard Cafe", "business-category": "Restaurants & Dining", "business-type": "Cafe",
  contact_name: "Dana Fixture", email: "dana@fixtures.dev", phone: "(212) 555-0140",
  city: "New York, NY", tier_interest: "Not sure yet, help me decide", "bot-field": "",
});
check("fallback application answers 200 with the bizapp id", r1.status === 200 && r1.data && r1.data.ok === true && !!r1.data.id, JSON.stringify(r1.data).slice(0, 200));
const bizapp1 = r1.data && r1.data.id ? await store.get(`bizapp:${r1.data.id}`) : null;
check("bizapp is stamped with its converted account", !!bizapp1 && !!bizapp1.convertedUserId, JSON.stringify(bizapp1).slice(0, 200));
const u1 = bizapp1 && bizapp1.convertedUserId ? await store.get(`user:${bizapp1.convertedUserId}`) : null;
check("account is a pending business prefilled from the application",
  !!u1 && u1.role === "business" && u1.status === "pending" && u1.name === "Dana Fixture"
  && u1.business && u1.business.businessName === "Fixture Yard Cafe" && u1.business.phone === "(212) 555-0140",
  JSON.stringify(u1).slice(0, 300));
check("typed city resolved to the New York City market", !!u1 && u1.market === "New York City" && u1.city === "New York City", u1 && `${u1.market} / ${u1.city}`);
check("account rides the invite pattern: invitePending, source stamp, founding state, no plan",
  !!u1 && u1.invitePending === true && u1.signupSource === "bizapp" && u1.termsVersion === null
  && u1.business.fromBizappId === bizapp1.id && u1.business.accessState === "founding" && u1.business.plan === null
  && u1.business.freeFirstCampaign.state === "available");
const idx1 = await store.get("email:dana@fixtures.dev");
check("email index points at the converted account", !!idx1 && idx1.userId === u1.id);

// B2: the Netlify webhook application converts at intake (unlisted city).
const r2 = await pub("POST", "/api/forms/netlify?token=verify402-form-token", {
  form_name: "business-application", created_at: "2026-12-10T02:00:00Z",
  data: { business_name: "Harbour Lantern Tours", "business-category": "Other", "business-type": "Walking tour", contact_name: "Moss Fixture", email: "moss@fixtures.dev", phone: "", city: "Melbourne", tier_interest: "Not sure yet, help me decide" },
});
check("webhook application answers 200 with a bizapp id", r2.status === 200 && r2.data && r2.data.ok === true && !!r2.data.id, JSON.stringify(r2.data).slice(0, 200));
const bizapp2 = r2.data && r2.data.id ? await store.get(`bizapp:${r2.data.id}`) : null;
const u2 = bizapp2 && bizapp2.convertedUserId ? await store.get(`user:${bizapp2.convertedUserId}`) : null;
check("webhook applicant converted too, filed in the Melbourne market",
  !!u2 && u2.status === "pending" && u2.market === "Melbourne" && u2.city === "Melbourne",
  JSON.stringify(u2 && { market: u2.market, city: u2.city }).slice(0, 200));
check("application date is the account's place in line", !!u2 && u2.createdAt === "2026-12-10T02:00:00.000Z", u2 && u2.createdAt);

// B3: a repeat application never duplicates the account.
const before3 = await userCount();
const r3 = await pub("POST", "/api/founding-application", {
  business_name: "Fixture Yard Cafe", "business-category": "Restaurants & Dining", "business-type": "Cafe",
  contact_name: "Dana Fixture", email: "dana@fixtures.dev", phone: "(212) 555-0140",
  city: "New York, NY", tier_interest: "", "bot-field": "",
});
const bizapp3 = r3.data && r3.data.id ? await store.get(`bizapp:${r3.data.id}`) : null;
check("repeat application links to the same account, creates none",
  r3.status === 200 && !!bizapp3 && bizapp3.convertedUserId === u1.id && bizapp3.conversionNote === "existing_account" && (await userCount()) === before3);

// B4: the batch pass — dry run, real run, idempotent re-run.
await store.set("bizapp:hist-402", { id: "hist-402", businessName: "Planted Deli 402", category: "Food & Drink", type: "Deli", contactName: "Pat Planted", email: "pat@fixtures.dev", phone: "", city: "Denver, CO", tierInterest: "", source: "netlify-form", createdAt: "2026-11-19T15:00:00.000Z" });
await store.set("bizapp:probe-402", { id: "probe-402", businessName: "HEALTH PROBE - DELETE", category: "", type: "", contactName: "Health Probe", email: "health-probe@example.com", phone: "", city: "", tierInterest: "", source: "netlify-form", createdAt: "2026-11-19T15:00:00.000Z" });
const admin = makeClient();
const signin = await admin("POST", "/api/auth/login", { email: "jeff@joinsignl.com", password: ADMIN_PW });
check("admin signs in", signin.status === 200, JSON.stringify(signin.data).slice(0, 160));
const dry = await admin("POST", "/api/admin/bizapps/convert", { dryRun: true });
const dryConv = dry.data && dry.data.conversion;
check("dry run reports the planted applicant as would-convert and the probe as excluded, writes nothing",
  !!dryConv && dryConv.dryRun === true
  && dryConv.wouldConvert.some((x) => x.bizappId === "hist-402")
  && dryConv.testExcluded.some((x) => x.bizappId === "probe-402")
  && !(await store.get("email:pat@fixtures.dev")),
  JSON.stringify(dryConv).slice(0, 300));
const real = await admin("POST", "/api/admin/bizapps/convert", {});
const realConv = real.data && real.data.conversion;
const patIdx = await store.get("email:pat@fixtures.dev");
const uPat = patIdx ? await store.get(`user:${patIdx.userId}`) : null;
check("real run converts the planted applicant once (Denver market, pending)",
  !!realConv && realConv.converted.some((x) => x.bizappId === "hist-402")
  && !!uPat && uPat.status === "pending" && uPat.market === "Denver",
  JSON.stringify(realConv && realConv.converted).slice(0, 200));
check("probe never got an account", !(await store.get("email:health-probe@example.com")));
const before4 = await userCount();
const again = await admin("POST", "/api/admin/bizapps/convert", {});
check("re-run is a no-op: alreadyConverted, zero new users",
  !!again.data && again.data.conversion.alreadyConverted.some((x) => x.bizappId === "hist-402") && (await userCount()) === before4);
const unauth = await pub("POST", "/api/admin/bizapps/convert", {});
check("the batch route refuses the public", unauth.status === 403 || unauth.status === 401, String(unauth.status));

// B5: admin queue + approve + drain — the approval email with the link.
const queue = await admin("GET", "/api/admin/applications");
const queueText = JSON.stringify(queue.data || {});
check("admin queue shows the converted pending businesses",
  queue.status === 200 && queueText.includes("Fixture Yard Cafe") && queueText.includes("Harbour Lantern Tours"),
  queueText.slice(0, 200));
const appr = await admin("POST", "/api/admin/review", { userId: u1.id, decision: "approve" });
check("approve answers 200 and the record is approved",
  appr.status === 200 && !!appr.data && !!appr.data.user && appr.data.user.status === "approved",
  JSON.stringify(appr.data).slice(0, 200));
const job = await store.get(`approvalfanout:${u1.id}`);
check("approval queued the fan-out job", !!job && (job.state === "pending" || job.state === "sending"), JSON.stringify(job).slice(0, 160));
const drain = await router.runApprovalFanout246();
check("drain reports the send", !!drain && drain.sent >= 1, JSON.stringify(drain).slice(0, 200));
const sentEvents = await eventsFor(u1.id, "approval_email_sent");
check("approval_email_sent event landed for the converted business", sentEvents.length === 1 && sentEvents[0].data && sentEvents[0].data.to === "dana@fixtures.dev",
  JSON.stringify(sentEvents).slice(0, 200));
const pwUser = await store.get(`pwreset-user:${u1.id}`);
check("the drain issued a set-password token for the converted business", !!pwUser && !!pwUser.tokenHash);
// Control: an in-app-shaped business (no fromBizappId) gets the standard email and NO token.
await store.set("user:control-402", { id: "control-402", role: "business", email: "ctrl@fixtures.dev", name: "Cole Control", passwordSalt: "x", passwordHash: "x", status: "pending", tester: false, market: "Denver", city: "Denver", state: "CO", country: "United States", createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z", creator: null, business: { businessName: "Control Kitchen 402", currency: "USD", categories: ["Restaurants & Dining"], category: "Restaurants & Dining", plan: null, accessState: "founding" } });
await store.set("email:ctrl@fixtures.dev", { userId: "control-402" });
const apprC = await admin("POST", "/api/admin/review", { userId: "control-402", decision: "approve" });
await router.runApprovalFanout246();
const sentC = await eventsFor("control-402", "approval_email_sent");
check("control business approved + emailed, with NO reset token issued",
  apprC.status === 200 && sentC.length === 1 && !(await store.get("pwreset-user:control-402")),
  JSON.stringify({ appr: apprC.status, sent: sentC.length }).slice(0, 200));

// B6: builder wording, both shapes.
const builders = router.__buildersForTest239;
const withLink = builders.businessApprovalEmail(u1, { setPasswordUrl: "https://app.magpielocal.com/?open=profile&reset=TESTTOKEN402" });
check("converted wording carries the one link, the password story, and the fill-in list",
  withLink.text.includes("https://app.magpielocal.com/?open=profile&reset=TESTTOKEN402")
  && withLink.text.includes("you never picked a password")
  && withLink.text.includes("photos, your story, what a visit includes, and your location and hours")
  && withLink.html.includes("reset=TESTTOKEN402")
  && withLink.html.includes("Set my password and finish my profile"));
const plain = builders.businessApprovalEmail(u1);
check("standard wording is unchanged without the link",
  plain.text.includes("Two quick steps and you are ready for opening day.")
  && plain.text.includes("Finish your business profile: https://app.magpielocal.com/?open=profile")
  && !plain.text.includes("reset="));

// B7: the token machinery takes the converted owner in.
// (TEST_MODE: the admin send-signin-link returns the raw token,
// the same issuePasswordResetToken the approval email used.)
const link = await admin("POST", `/api/admin/users/${u1.id}/send-signin-link`, {});
const token = link.data && link.data.devResetToken;
check("admin sign-in link issues a token for the converted account", link.status === 200 && !!token, JSON.stringify(link.data).slice(0, 200));
const owner = makeClient();
const reset = await owner("POST", "/api/auth/reset", { token, password: "OwnerChosen!402" });
check("the owner sets their own password with the token", reset.status === 200, JSON.stringify(reset.data).slice(0, 200));
const ownerSignin = await owner("POST", "/api/auth/login", { email: "dana@fixtures.dev", password: "OwnerChosen!402" });
check("the owner signs in with the password they chose", ownerSignin.status === 200, JSON.stringify(ownerSignin.data).slice(0, 160));
const me = await owner("GET", "/api/auth/me");
check("signed-in record is the converted business with its prefilled basics",
  me.status === 200 && JSON.stringify(me.data || {}).includes("Fixture Yard Cafe"),
  JSON.stringify(me.data).slice(0, 240));
const u1After = await store.get(`user:${u1.id}`);
check("invitePending cleared by the password set", !!u1After && !u1After.invitePending && !!u1After.inviteAcceptedAt);

console.log(`\nverify-build402: ${passed} passed, ${failed} failed`);
if (failures.length) console.log("FAILURES:\n - " + failures.join("\n - "));
try { fs.unlinkSync(DB_PATH); } catch (e) { /* fixture cleanup is best-effort */ }
process.exit(failed ? 1 : 0);
