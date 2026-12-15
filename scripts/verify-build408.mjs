#!/usr/bin/env node
// verify-build408.mjs — Build -408: dual-role bizapp conversion
// (Jeff's ruling for Elisa DeFoe, 2026-12-15: "she should have
// access to both"). The -402 converter links a business
// application to an existing account and stops; for a CREATOR
// primary that meant no business account could ever be created
// from the application. -408 adds a scoped { dualRole: true }
// flag on POST /api/admin/bizapps/convert: a creator-side
// primary gains the Build -180 linked business sibling (shared
// password copied from the creator record, mutual
// linkedAccountId, email index stays on the creator side, the
// creator record gains ONLY the two link fields), and every
// application for that email converges on the one sibling.
// Without the flag, behavior is the standing link-only shape.
//
// Proven here:
//   A. Source pins — stamp 2026.12.15-410, the dualRole plumbing
//      in the converter + runner + route, the LOADER RULE
//      point-get count unchanged at 619 (the dual path's extra
//      reads ride store.getMany).
//   B. Behavioral, fixture store — a creator with TWO bizapp
//      records (the Elisa shape): flag-absent run links only
//      (no sibling, creator untouched); dualRole DRY run previews
//      both records as wouldDualRole and writes nothing at all;
//      dualRole real run creates exactly ONE pending business
//      sibling, both bizapps stamped with its id, mutual link,
//      shared password (the creator's password verifies on the
//      sibling), email index still on the creator, the creator
//      record otherwise byte-identical except linkedAccountId +
//      linkedAt, sibling prefilled from the application and NOT
//      invite-pending; idempotency: a second dualRole run and a
//      fresh third application both converge, creating nothing
//      new; a business-side primary under dualRole still links
//      only (no third record).
// Run: node scripts/verify-build408.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build408-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.SIGNL_TEST_ALLOW_BUSINESS = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!408";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
process.env.SIGNL_SWEEP_TOKEN = "verify408-sweep-token";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const router = require("../netlify/functions/lib/router.js");
const auth = require("../netlify/functions/lib/auth.js");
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

check("BUILD_ID is 2026.12.15-410", buildJs.includes('exports.BUILD_ID = "2026.12.15-410"'));
check("shell stamp matches", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-410"') && (indexHtml.match(/2026\.12\.15-410/g) || []).length >= 5);
check("converter takes the dualRole opt and resolves the primary + sibling via getMany point reads",
  routerSrc.includes("async function convertBizappToBusinessAccount402(rec, opts)")
  && routerSrc.includes("const prow = await store.getMany([`user:${idx.userId}`]);")
  && routerSrc.includes("const srow = await store.getMany([`user:${primary.linkedAccountId}`]);"));
check("dual sibling shares the primary password; plain conversion keeps the temp password",
  routerSrc.includes("const pw = linkPrimary408 ? { salt: linkPrimary408.passwordSalt, hash: linkPrimary408.passwordHash } : auth.hashPassword(tempPassword);"));
check("sibling is born linked and not invite-pending; the creator gains ONLY linkedAccountId + linkedAt; the email index write is skipped on the dual path",
  routerSrc.includes("user.invitePending = false;")
  && routerSrc.includes("user.linkedAccountId = linkPrimary408.id;")
  && routerSrc.includes("await store.set(`user:${linkPrimary408.id}`, { ...linkPrimary408, linkedAccountId: user.id, linkedAt: ts });")
  && routerSrc.includes("conversionNote: \"dual_role_business\"")
  && routerSrc.includes("conversionNote: \"dual_role_existing_business\""));
check("runner parses dualRole, carries the three dual buckets, and calls the converter per record on the dual path",
  routerSrc.includes("const dualRole = !!(opts && opts.dualRole);")
  && routerSrc.includes("wouldDualRole: [], dualRoleCreated: [], dualRoleLinked: []")
  && routerSrc.includes("await convertBizappToBusinessAccount402(rec, { dualRole: true })"));
check("route passes dualRole through beside the -407 scope flags",
  routerSrc.includes("skipCatchUp: !!(b && b.skipCatchUp), dualRole: !!(b && b.dualRole)"));
check("LOADER RULE: router point-get count unchanged at 619 (dual reads ride getMany; zero new point gets, zero new prefix scans on any request path)",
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
const clone = (v) => JSON.parse(JSON.stringify(v));

// Plant the Elisa shape: an APPROVED creator with a real
// password and profile, plus TWO bizapp records for her business
// (one site-fallback, one netlify-form), plus a business-side
// primary with its own application (the flag must not invent a
// third record for her either).
const CREATOR_PW = "CreatorChosen!408";
const cpw = auth.hashPassword(CREATOR_PW);
const creatorRec = {
  id: "creator-408", role: "creator", email: "elisa@fixtures.dev", name: "Elisa Fixture",
  passwordSalt: cpw.salt, passwordHash: cpw.hash, status: "approved", tester: false,
  market: "Denver", city: "Denver", state: "CO", country: "United States",
  createdAt: "2026-10-20T00:00:00.000Z", updatedAt: "2026-10-20T00:00:00.000Z",
  reviewedAt: "2026-10-21T00:00:00.000Z", reviewedBy: "admin",
  termsVersion: "2026-10-01", termsAcceptedAt: "2026-10-20T00:00:00.000Z",
  marketingEmailConsent: true, marketingConsentAt: "2026-10-20T00:00:00.000Z",
  creator: { handle: "elisafixture", primaryPlatform: "instagram", followerCount: 5200, categories: ["Wellness"], localAudiencePct: 61 },
  business: null,
};
await store.set("user:creator-408", clone(creatorRec));
await store.set("email:elisa@fixtures.dev", { userId: "creator-408" });
const plantBizapp = async (id, source, createdAt) => store.set(`bizapp:${id}`, { id, businessName: "GleekOps Fixture", category: "Other", type: "Agency", contactName: "Elisa Fixture", email: "elisa@fixtures.dev", phone: "", city: "Denver, CO", tierInterest: "", source, createdAt });
await plantBizapp("gleek-a", "site-fallback", "2026-10-28T16:13:54.000Z");
await plantBizapp("gleek-b", "netlify-form", "2026-10-28T16:05:45.000Z");
const bpw = auth.hashPassword("BizChosen!408");
await store.set("user:bizprimary-408", { id: "bizprimary-408", role: "business", email: "owner@fixtures.dev", name: "Olga Owner", passwordSalt: bpw.salt, passwordHash: bpw.hash, status: "approved", tester: false, market: "Denver", city: "Denver", createdAt: "2026-11-01T00:00:00.000Z", business: { businessName: "Owner Fixture Biz" } });
await store.set("email:owner@fixtures.dev", { userId: "bizprimary-408" });
await store.set("bizapp:owner-a", { id: "owner-a", businessName: "Owner Fixture Biz", category: "Other", type: "", contactName: "Olga Owner", email: "owner@fixtures.dev", phone: "", city: "Denver, CO", tierInterest: "", source: "netlify-form", createdAt: "2026-11-02T00:00:00.000Z" });

const signin = await admin("POST", "/api/auth/login", { email: "jeff@joinsignl.com", password: ADMIN_PW });
check("admin signs in", signin.status === 200, JSON.stringify(signin.data).slice(0, 160));
const baseUsers = await userCount();

// B1: flag ABSENT — link-only behavior unchanged.
const linkRun = await admin("POST", "/api/admin/bizapps/convert", { dryRun: true, emails: ["elisa@fixtures.dev"] });
const lc = linkRun.data && linkRun.data.conversion;
// Baseline for every creator-untouched comparison below: the
// record AFTER the HTTP handler's standing profile backfill has
// settled on it (any /api/* request runs that backfill; it is
// pre-existing app behavior, not the converter's doing). The
// converter's own footprint is measured against this snapshot.
const creatorBefore = clone(await store.get("user:creator-408"));
check("flag absent: dry run reports alreadyAccount for both records, no dual buckets filled, dualRole flag reads false",
  !!lc && lc.dualRole === false && lc.alreadyAccount.length === 2 && lc.wouldDualRole.length === 0 && lc.wouldConvert.length === 0,
  JSON.stringify(lc).slice(0, 300));
const linkReal = await router.__bizappForTest402.runBizappConversion402({ dryRun: false, emails: ["elisa@fixtures.dev"], bizappIds: [], skipCatchUp: true });
const gleekAAfterLink = await store.get("bizapp:gleek-a");
check("flag absent: real run links only — bizapp stamped to the creator, NO sibling created, creator record untouched",
  linkReal.alreadyAccount.length >= 1 && (await userCount()) === baseUsers
  && !!gleekAAfterLink && gleekAAfterLink.convertedUserId === "creator-408" && gleekAAfterLink.conversionNote === "existing_account"
  && JSON.stringify(await store.get("user:creator-408")) === JSON.stringify(creatorBefore),
  JSON.stringify(linkReal).slice(0, 240));
// Undo the link stamp so the dual runs below start from the true
// production shape (unstamped applications, no sibling).
for (const id of ["gleek-a", "gleek-b"]) { const r = await store.get(`bizapp:${id}`); const { convertedUserId, convertedAt, conversionNote, ...rest } = r; await store.set(`bizapp:${id}`, rest); }

// B2: dualRole DRY run — preview shows the dual outcome, writes nothing.
const dryDual = await admin("POST", "/api/admin/bizapps/convert", { dryRun: true, dualRole: true, emails: ["elisa@fixtures.dev"] });
const dd = dryDual.data && dryDual.data.conversion;
check("dualRole dry run: dualRole flag set, scoped, BOTH records preview as wouldDualRole against the creator, nothing in alreadyAccount/wouldConvert",
  !!dd && dd.dualRole === true && dd.scoped === true && dd.total === 2
  && dd.wouldDualRole.length === 2 && dd.wouldDualRole.every((x) => x.userId === "creator-408")
  && dd.alreadyAccount.length === 0 && dd.wouldConvert.length === 0,
  JSON.stringify(dd).slice(0, 300));
check("dualRole dry run wrote nothing: no new user, creator byte-identical, bizapps unstamped, email index unmoved",
  (await userCount()) === baseUsers
  && JSON.stringify(await store.get("user:creator-408")) === JSON.stringify(creatorBefore)
  && !(await store.get("bizapp:gleek-a")).convertedUserId && !(await store.get("bizapp:gleek-b")).convertedUserId
  && (await store.get("email:elisa@fixtures.dev")).userId === "creator-408");

// B3: dualRole REAL run — exactly one sibling, both records converge.
const realDual = await admin("POST", "/api/admin/bizapps/convert", { dualRole: true, emails: ["elisa@fixtures.dev"] });
const rd = realDual.data && realDual.data.conversion;
const sibId = rd && rd.dualRoleCreated.length === 1 ? rd.dualRoleCreated[0].userId : null;
check("dualRole real run: ONE sibling created, the second record converged onto it (dualRoleLinked), total still the two records",
  !!rd && rd.dualRoleCreated.length === 1 && rd.dualRoleLinked.length === 1 && rd.dualRoleLinked[0].userId === sibId && rd.total === 2,
  JSON.stringify(rd).slice(0, 300));
check("exactly one new user exists", (await userCount()) === baseUsers + 1, String(await userCount()));
const sib = sibId ? await store.get(`user:${sibId}`) : null;
const creatorAfter = await store.get("user:creator-408");
check("sibling is a PENDING business prefilled from the application (GleekOps Fixture, Denver, fromBizappId stamped), not invite-pending",
  !!sib && sib.role === "business" && sib.status === "pending" && sib.tester === false
  && !!sib.business && sib.business.businessName === "GleekOps Fixture" && sib.market === "Denver"
  && !!sib.business.fromBizappId && sib.business.accessState === "founding" && sib.invitePending === false,
  JSON.stringify(sib).slice(0, 300));
check("link is mutual: sibling -> creator and creator -> sibling, with linkedAt on both",
  !!sib && sib.linkedAccountId === "creator-408" && !!sib.linkedAt
  && !!creatorAfter && creatorAfter.linkedAccountId === sibId && !!creatorAfter.linkedAt);
check("shared password: the sibling carries the creator's exact salt+hash and the creator's password verifies against it",
  !!sib && sib.passwordSalt === creatorRec.passwordSalt && sib.passwordHash === creatorRec.passwordHash
  && auth.verifyPassword(CREATOR_PW, sib.passwordSalt, sib.passwordHash));
check("creator record changed ONLY by the two link fields (role, status, password, profile, every other field byte-identical)",
  !!creatorAfter && JSON.stringify({ ...creatorAfter, linkedAccountId: undefined, linkedAt: undefined }) === JSON.stringify({ ...creatorBefore, linkedAccountId: undefined, linkedAt: undefined })
  && creatorAfter.role === "creator" && creatorAfter.status === "approved"
  && creatorAfter.passwordHash === creatorBefore.passwordHash && creatorAfter.passwordSalt === creatorBefore.passwordSalt,
  JSON.stringify(creatorAfter).slice(0, 300));
check("email index still points at the creator side",
  (await store.get("email:elisa@fixtures.dev")).userId === "creator-408");
const gleekA = await store.get("bizapp:gleek-a");
const gleekB = await store.get("bizapp:gleek-b");
check("both bizapp records converged: both stamped with the sibling id (first as dual_role_business, second as dual_role_existing_business)",
  !!gleekA && gleekA.convertedUserId === sibId && !!gleekB && gleekB.convertedUserId === sibId
  && gleekA.conversionNote === "dual_role_business" && gleekB.conversionNote === "dual_role_existing_business",
  JSON.stringify({ a: gleekA && gleekA.conversionNote, b: gleekB && gleekB.conversionNote }));

// B4: idempotency — a second dualRole run creates nothing new.
const beforeUsers4 = await userCount();
const againDual = await admin("POST", "/api/admin/bizapps/convert", { dualRole: true, emails: ["elisa@fixtures.dev"] });
const ad = againDual.data && againDual.data.conversion;
check("second dualRole run is a no-op: both records alreadyConverted, zero created/linked, user count unchanged",
  !!ad && ad.alreadyConverted.length === 2 && ad.dualRoleCreated.length === 0 && ad.dualRoleLinked.length === 0
  && (await userCount()) === beforeUsers4,
  JSON.stringify(ad).slice(0, 300));
// A FRESH third application for the same email also converges.
await plantBizapp("gleek-c", "netlify-form", "2026-10-29T10:00:00.000Z");
const third = await router.__bizappForTest402.convertBizappToBusinessAccount402(await store.get("bizapp:gleek-c"), { dualRole: true });
const gleekC = await store.get("bizapp:gleek-c");
check("a fresh third application converges on the same sibling, creating nothing",
  !!third && third.already === true && third.dualRole === true && third.userId === sibId
  && !!gleekC && gleekC.convertedUserId === sibId && (await userCount()) === beforeUsers4,
  JSON.stringify(third).slice(0, 200));

// B5: dualRole against a BUSINESS-side primary still links only.
const bizDual = await admin("POST", "/api/admin/bizapps/convert", { dualRole: true, emails: ["owner@fixtures.dev"] });
const bd = bizDual.data && bizDual.data.conversion;
const ownerA = await store.get("bizapp:owner-a");
check("business-side primary under dualRole: alreadyAccount link only, no new user, no link fields invented",
  !!bd && bd.alreadyAccount.length === 1 && bd.dualRoleCreated.length === 0 && bd.wouldDualRole.length === 0
  && !!ownerA && ownerA.convertedUserId === "bizprimary-408" && ownerA.conversionNote === "existing_account"
  && (await userCount()) === beforeUsers4
  && !(await store.get("user:bizprimary-408")).linkedAccountId,
  JSON.stringify(bd).slice(0, 300));

// B6: the sibling surfaces as a pending business in the admin queue.
const queue = await admin("GET", "/api/admin/applications");
check("admin queue shows the new pending business sibling",
  queue.status === 200 && JSON.stringify(queue.data || {}).includes("GleekOps Fixture"),
  JSON.stringify(queue.data || {}).slice(0, 200));

console.log(`\nverify-build408: ${passed} passed, ${failed} failed`);
if (failures.length) console.log("FAILURES:\n - " + failures.join("\n - "));
try { fs.unlinkSync(DB_PATH); } catch (e) { /* fixture cleanup is best-effort */ }
process.exit(failed ? 1 : 0);
