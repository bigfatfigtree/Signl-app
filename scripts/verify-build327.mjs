#!/usr/bin/env node
// verify-build327.mjs — Build -327: signup source attribution.
// Every new signup is stamped once, at registration, with the
// source that led to it (claim link, invite, audit funnel,
// partner link, the tracked website visit joined by cookie,
// the record's first-touch channel, or Direct / app), and a
// daily ledger on the metrics-sync seam keeps running
// per-source counts that survive the records changing. Admin
// Site Traffic gains a Signups by source section. Signups
// from before the build carry no stamp and are never counted.
//
// Proven here:
//   A. Source pins: the lib, the register stamp, the vid
//      pointer, the rollup seam, the admin read, the client
//      marker + payloads + section, the build stamp.
//   B. Behavioral (fixture store, real handler):
//      (i)   a claim-link registration stamps "Email claim link"
//      (ii)  an invite registration stamps "Invite link" + @handle
//      (iii) a cookie-joined registration stamps the visit source
//      (iv)  a bare registration stamps "Direct / app"
//      (v)   the stamp never overwrites (apply + resolve guards)
//      (vi)  the admin section serves the counts from the ledger
//            with 7 / 30 day windows honored
//      (vii) the rollup folds each signup exactly once across
//            replays, resolves a pending stamp from a legacy
//            visit, skips testers, and never backfills a
//            pre-build record
// Run: node scripts/verify-build327.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build327-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!327";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const { handler } = require("../netlify/functions/api.js");
const ss327 = require("../netlify/functions/lib/signup-source.js");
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
const routerSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const libSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/signup-source.js"), "utf8");
check("lib: derivation, set-once apply, rollup, admin read exported",
  typeof ss327.deriveSignupLane327 === "function" && typeof ss327.applySignupLane327 === "function"
  && typeof ss327.runSignupSourceRollup327 === "function" && typeof ss327.signupSourceAdmin327 === "function");
check("router: lib required + stamp helper defined",
  routerSrc.includes('require("./signup-source")') && routerSrc.includes("async function stampSignupSource327(event, b, role, user)"));
check("router: stamp lands before the register create write",
  routerSrc.indexOf("stampSignupSource327(event, b, role, user)") > -1
  && routerSrc.indexOf("stampSignupSource327(event, b, role, user)") < routerSrc.indexOf("await store.set(`user:${id}`, user);"));
check("router: vid pointer written at visit creation",
  routerSrc.includes("await store.set(`sitevid:${rec.vid}`") && routerSrc.includes("rec.test !== true && rec.automated !== true"));
check("router: stamp joins through one point read of the pointer",
  routerSrc.includes("await store.get(`sitevid:${vid}`)"));
check("router: rollup rides the metrics sync seam, failure-isolated",
  routerSrc.includes("signupSources = await signupSource327.runSignupSourceRollup327({ store, isTester })")
  && routerSrc.includes("signupSources = await signupSource327.signupSourceAdmin327({ store })"));
check("router: admin site-traffic carries signupSources",
  routerSrc.includes("Object.assign({ asOf: nowIso(), signupSources }"));
check("client: claim marker persisted + read back",
  appJs.includes('localStorage.setItem("signl_claim", "1")') && appJs.includes("function storedClaim()"));
check("client: all four register payloads carry claimLink",
  (appJs.match(/claimLink: storedClaim\(\) \? true : undefined/g) || []).length === 4);
check("client: Signups by source section renders from signupSources",
  appJs.includes("Signups by source") && appJs.includes("d.signupSources") && appJs.includes("New signups since"));
check("client: admin record rows prefer the lane label",
  (appJs.match(/u\.signupLaneLabel \|\| u\.signupSource/g) || []).length === 2);
check("build stamp is 2026.12.11-327 in both homes",
  fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8").includes('BUILD_ID = "2026.12.11-327"')
  && fs.readFileSync(path.join(root, "public/index.html"), "utf8").includes("__SIGNL_BUILD__ = \"2026.12.11-327\""));
check("no em dashes in the -327 lib or the new client section",
  !libSrc.includes("—") && !appJs.slice(appJs.indexOf("Build -327: signups by source"), appJs.indexOf("Build -327: signups by source") + 2600).includes("—"));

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
const realFetch = globalThis.fetch;
globalThis.fetch = async (url) => {
  const u = String(url);
  if (u.includes("ip-api.com")) {
    return { json: async () => ({ status: "success", city: "Virginia Beach", region: "VA", country: "United States", org: "Verizon Business", isp: "Verizon Business" }) };
  }
  return realFetch(url);
};
const RES = { Origin: "https://magpielocal.com", "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15", "x-nf-client-connection-ip": "5.6.7.8" };
const pub = makeClient();
const AGREE = { agreedHonestPosts: true, agreedFtcDisclosure: true, agreedPostCompliance: true, agreedTerms: true };
const PW = "<MASKED_SECRET_002>";
async function userByEmail(email) {
  const idx = await store.get(`email:${email}`);
  return idx ? store.get(`user:${idx.userId}`) : null;
}
async function regCreator(email, extra, headers) {
  const r = await pub("POST", "/api/auth/register", Object.assign({
    role: "creator", quickClaim: true, followerCount: 1200, localAudiencePct: 45,
    email, password: PW, market: "Nashville", handle: email.split("@")[0].replace(/[^a-z0-9._]/g, ""), ...AGREE,
  }, extra || {}), headers || { "User-Agent": "Mozilla/5.0" });
  return r;
}

// (iii) setup: a tracked visit writes the vid pointer.
const VID1 = "11111111-2222-4333-8444-555555555555";
const v1 = await pub("POST", "/api/site-visit", { sid: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", vid: VID1, page: "/creators", referrer: "https://www.instagram.com/", utm: {} }, RES);
const ptr = await store.get(`sitevid:${VID1}`);
check("(iii) visit ingest writes the vid pointer with its source", v1.status === 200 && !!ptr && ptr.source === "Instagram", JSON.stringify(ptr));

// (iii) a registration carrying that cookie joins the visit.
// (A fresh client: the shared client's jar would present its
// session cookie instead of the visitor cookie this call sets
// by hand; a real browser sends both in one header.)
const pubVisit = makeClient();
const rVisit = await pubVisit("POST", "/api/auth/register", {
  role: "creator", quickClaim: true, followerCount: 1200, localAudiencePct: 45,
  email: "visitlane@fixtures.dev", password: PW, market: "Nashville", handle: "visitlane", ...AGREE,
}, { Cookie: `mp_vid=${VID1}`, "User-Agent": "Mozilla/5.0" });
const uVisit = await userByEmail("visitlane@fixtures.dev");
check("(iii) cookie-joined registration stamps the visit source",
  rVisit.status === 201 && !!uVisit && uVisit.signupLane === "visit" && uVisit.signupLaneLabel === "Instagram",
  JSON.stringify(uVisit && [uVisit.signupLane, uVisit.signupLaneLabel]));

// (i) claim link.
const rClaim = await regCreator("claimlane@fixtures.dev", { claimLink: true });
const uClaim = await userByEmail("claimlane@fixtures.dev");
check("(i) claim-link registration stamps Email claim link + the market detail",
  rClaim.status === 201 && !!uClaim && uClaim.signupLane === "claim_link" && uClaim.signupLaneLabel === "Email claim link" && uClaim.signupLaneDetail === "Nashville",
  JSON.stringify(uClaim && [uClaim.signupLane, uClaim.signupLaneLabel, uClaim.signupLaneDetail]));
check("(i) the stamp rides the register response",
  !!(rClaim.data && rClaim.data.user && rClaim.data.user.signupLaneLabel === "Email claim link"));

// (ii) invite link.
const rInv = await regCreator("invitelane@fixtures.dev", { referredBy: "mayabites757" });
const uInv = await userByEmail("invitelane@fixtures.dev");
check("(ii) invite registration stamps Invite link + the referrer handle",
  rInv.status === 201 && !!uInv && uInv.signupLane === "invite" && uInv.signupLaneLabel === "Invite link" && uInv.signupLaneDetail === "@mayabites757",
  JSON.stringify(uInv && [uInv.signupLane, uInv.signupLaneLabel, uInv.signupLaneDetail]));

// Audit lanes, both roles.
const rAudC = await regCreator("auditcreator@fixtures.dev", { signupSource: "audit" });
const uAudC = await userByEmail("auditcreator@fixtures.dev");
check("creator audit handoff stamps Creator audit", rAudC.status === 201 && !!uAudC && uAudC.signupLaneLabel === "Creator audit", JSON.stringify(uAudC && uAudC.signupLaneLabel));
const rAudB = await pub("POST", "/api/auth/register", {
  role: "business", email: "auditbiz@fixtures.dev", password: PW, name: "Fixture Owner", market: "Nashville",
  businessName: "Fixture Cafe", agreedTerms: true, signupSource: "audit",
}, { "User-Agent": "Mozilla/5.0" });
const uAudB = await userByEmail("auditbiz@fixtures.dev");
check("business audit handoff stamps Business audit", rAudB.status === 201 && !!uAudB && uAudB.signupLaneLabel === "Business audit", JSON.stringify(rAudB.data).slice(0, 200) + " / " + JSON.stringify(uAudB && uAudB.signupLaneLabel));

// Partner lane.
const rPar = await regCreator("partnerlane@fixtures.dev", { signupSource: "partner-testcode" });
const uPar = await userByEmail("partnerlane@fixtures.dev");
check("partner link stamps Partner link + the code", rPar.status === 201 && !!uPar && uPar.signupLaneLabel === "Partner link" && uPar.signupLaneDetail === "testcode", JSON.stringify(uPar && [uPar.signupLaneLabel, uPar.signupLaneDetail]));

// First-touch lane (no cookie, utm on the record).
const rTouch = await regCreator("touchlane@fixtures.dev", { utmSource: "tiktok" });
const uTouch = await userByEmail("touchlane@fixtures.dev");
check("first-touch utm stamps the channel, display-shaped", rTouch.status === 201 && !!uTouch && uTouch.signupLane === "visit" && uTouch.signupLaneLabel === "TikTok", JSON.stringify(uTouch && uTouch.signupLaneLabel));

// (iv) bare registration.
const rBare = await regCreator("barelane@fixtures.dev", {});
const uBare = await userByEmail("barelane@fixtures.dev");
check("(iv) bare registration stamps Direct / app", rBare.status === 201 && !!uBare && uBare.signupLane === "direct_app" && uBare.signupLaneLabel === "Direct / app", JSON.stringify(uBare && uBare.signupLaneLabel));

// Pending: a legacy visit (record seeded directly, no pointer)
// plus a registration carrying its cookie.
const VID2 = "22222222-3333-4444-8555-666666666666";
await store.set("sitevisit:legacyvisit327", { sid: "legacyvisit327", vid: VID2, startedAt: new Date().toISOString(), lastSeenAt: new Date().toISOString(), landingPage: "/", referrer: "https://www.google.com/", utm: { source: "", medium: "", campaign: "" }, source: "Google", pages: ["/"], pageViews: 1 });
check("legacy visit has no pointer (the pre-327 shape)", (await store.get(`sitevid:${VID2}`)) == null);
const pubPend = makeClient();
const rPend = await pubPend("POST", "/api/auth/register", {
  role: "creator", quickClaim: true, followerCount: 1200, localAudiencePct: 45,
  email: "pendinglane@fixtures.dev", password: PW, market: "Nashville", handle: "pendinglane", ...AGREE,
}, { Cookie: `mp_vid=${VID2}`, "User-Agent": "Mozilla/5.0" });
const uPend = await userByEmail("pendinglane@fixtures.dev");
check("unresolvable cookie join stays pending, never guessed",
  rPend.status === 201 && !!uPend && uPend.signupLanePending === true && !uPend.signupLaneLabel && uPend.signupVid === VID2,
  JSON.stringify(uPend && [uPend.signupLanePending, uPend.signupLaneLabel, uPend.signupVid]));

// Review fix 1: a visit flagged test AFTER creation (a later
// page view in the same session carried the pvtest tag) loses
// its pointer, so it can never become a signup's source.
const VID3 = "33333333-4444-4555-8666-777777777777";
const SID3 = "cccccccc-dddd-4eee-8fff-000000000000";
await pub("POST", "/api/site-visit", { sid: SID3, vid: VID3, page: "/", referrer: "https://www.instagram.com/", utm: {} }, RES);
check("pointer exists for the fresh human visit", !!(await store.get(`sitevid:${VID3}`)));
await pub("POST", "/api/site-visit", { sid: SID3, vid: VID3, page: "/creators", referrer: "", utm: {}, t: 1 }, RES);
check("flagging the visit test afterwards revokes its pointer", (await store.get(`sitevid:${VID3}`)) == null);
const pubT = makeClient();
const rT = await pubT("POST", "/api/auth/register", {
  role: "creator", quickClaim: true, followerCount: 1200, localAudiencePct: 45,
  email: "testflaglane@fixtures.dev", password: PW, market: "Nashville", handle: "testflaglane", ...AGREE,
}, { Cookie: `mp_vid=${VID3}`, "User-Agent": "Mozilla/5.0" });
const uT = await userByEmail("testflaglane@fixtures.dev");
check("a test-flagged visit never becomes a source (stamp stays pending)",
  rT.status === 201 && !!uT && uT.signupLanePending === true && !uT.signupLaneLabel,
  JSON.stringify(uT && [uT.signupLanePending, uT.signupLaneLabel]));

// Review fix 2: a pending stamp resolving through an Internal
// visit lands on Direct with NO visit detail attached.
const VID4 = "44444444-5555-4666-8777-888888888888";
await store.set("sitevisit:internalvisit327", { sid: "internalvisit327", vid: VID4, startedAt: new Date().toISOString(), lastSeenAt: new Date().toISOString(), landingPage: "/", referrer: "https://magpielocal.com/", utm: { source: "", medium: "", campaign: "springpush" }, source: "Internal", pages: ["/"], pageViews: 1 });
const pubI = makeClient();
const rI = await pubI("POST", "/api/auth/register", {
  role: "creator", quickClaim: true, followerCount: 1200, localAudiencePct: 45,
  email: "internallane@fixtures.dev", password: PW, market: "Nashville", handle: "internallane", ...AGREE,
}, { Cookie: `mp_vid=${VID4}`, "User-Agent": "Mozilla/5.0" });
const uI = await userByEmail("internallane@fixtures.dev");
check("an Internal visit leaves the stamp pending, never Internal",
  rI.status === 201 && !!uI && uI.signupLanePending === true && !uI.signupLaneLabel,
  JSON.stringify(uI && [uI.signupLanePending, uI.signupLaneLabel]));

// (v) set-once guards, at the unit level.
const fakeUser = { signupLane: "claim_link", signupLaneLabel: "Email claim link" };
check("(v) apply refuses to overwrite an existing stamp",
  ss327.applySignupLane327(fakeUser, { lane: "invite", label: "Invite link", detail: "@x" }, "", new Date().toISOString()) === false
  && fakeUser.signupLaneLabel === "Email claim link");
check("(v) resolve refuses a record that is not pending",
  ss327.resolvePendingLane327(fakeUser, "Google", "", new Date().toISOString()) === false && fakeUser.signupLaneLabel === "Email claim link");
check("(v) derivation order: claim beats invite, invite beats audit",
  ss327.deriveSignupLane327({ role: "creator", claimLink: true, referredBy: "someone", signupSourceRaw: "audit" }).label === "Email claim link"
  && ss327.deriveSignupLane327({ role: "creator", claimLink: false, referredBy: "someone", signupSourceRaw: "audit" }).label === "Invite link"
  && ss327.deriveSignupLane327({ role: "business", claimLink: true, referredBy: "", signupSourceRaw: "" }).label === "Direct / app");

// Exclusions: a stamped tester and a pre-build record.
const rTester = await regCreator("testerlane@fixtures.dev", {});
const uTester = await userByEmail("testerlane@fixtures.dev");
if (uTester) { uTester.tester = true; await store.set(`user:${uTester.id}`, uTester); }
await store.set("user:prebuild327", { id: "prebuild327", role: "creator", email: "old@fixtures.dev", createdAt: "2026-11-01T12:00:00.000Z", signupLane: "invite", signupLaneLabel: "Invite link" });

// A ledger entry from 20 days ago (the window-math fixture):
// the ledger is the rollup's own source of truth, so seeding
// one entry is seeding history, not a user.
const day20 = ss327.etDateStr327(Date.now() - 20 * 86400000);
await store.set("signuplog:oldfixture327", { userId: "oldfixture327", role: "creator", lane: "claim_link", label: "Email claim link", detail: "", day: day20, countedAt: new Date(Date.now() - 20 * 86400000).toISOString() });

// (vii) the rollup: fold once, resolve the pending, replay-safe.
const isTesterFn = (u) => !!(u && u.tester);
const run1 = await ss327.runSignupSourceRollup327({ store, isTester: isTesterFn });
const uPendAfter = await userByEmail("pendinglane@fixtures.dev");
const uTAfter = await userByEmail("testflaglane@fixtures.dev");
const uIAfter = await userByEmail("internallane@fixtures.dev");
check("(vii) rollup resolves the pending stamp from the legacy visit",
  run1.resolved === 3 && !!uPendAfter && uPendAfter.signupLaneLabel === "Google" && !uPendAfter.signupLanePending,
  JSON.stringify([run1, uPendAfter && uPendAfter.signupLaneLabel]));
check("(vii) the test-flagged visit resolves to Direct, never its platform",
  !!uTAfter && uTAfter.signupLaneLabel === "Direct" && !uTAfter.signupLanePending, JSON.stringify(uTAfter && uTAfter.signupLaneLabel));
check("(vii) the Internal visit resolves to Direct with no campaign detail",
  !!uIAfter && uIAfter.signupLaneLabel === "Direct" && !uIAfter.signupLaneDetail, JSON.stringify(uIAfter && [uIAfter.signupLaneLabel, uIAfter.signupLaneDetail]));
const totals1 = await store.get("signupsrc:totals");
const logCount1 = (await store.list("signuplog:")).length;
check("(vii) rollup folds each stamped signup exactly once (8 lanes + 3 resolved pendings; tester and pre-build excluded; the seeded old entry rides the ledger)",
  run1.counted === 11 && logCount1 === 12 && !!totals1 && totals1.total === 12,
  JSON.stringify({ run1, logCount1, totals1: totals1 && totals1.total }));
check("(vii) tester was skipped and never folded",
  run1.skippedTesters >= 1 && (await store.get(`signuplog:${uTester.id}`)) == null && (await store.get("signuplog:prebuild327")) == null);
const run2 = await ss327.runSignupSourceRollup327({ store, isTester: isTesterFn });
const run3 = await ss327.runSignupSourceRollup327({ store, isTester: isTesterFn });
const totals3 = await store.get("signupsrc:totals");
check("(vii) replays count nothing twice and totals are stable",
  run2.counted === 0 && run3.counted === 0 && totals3.total === 12 && JSON.stringify(totals3.byLane) === JSON.stringify(totals1.byLane),
  JSON.stringify({ run2, run3, totals3: totals3 && totals3.total }));

// (vi) the admin read.
const anon = await makeClient()("GET", "/api/admin/site-traffic");
check("(vi) anonymous site-traffic read is refused", anon.status === 401 || anon.status === 403, String(anon.status));
const admin = makeClient();
check("(vi) admin signs in", (await admin("POST", "/api/auth/login", { email: process.env.ADMIN_EMAIL, password: ADMIN_PW })).status === 200);
const res = await admin("GET", "/api/admin/site-traffic");
const d = res.data || {};
const rows = (d.signupSources && d.signupSources.rows) || [];
const claimRow = rows.find((r) => r.label === "Email claim link");
const igRow = rows.find((r) => r.label === "Instagram");
const googleRow = rows.find((r) => r.label === "Google");
check("(vi) admin section answers with the ledger counts",
  res.status === 200 && d.signupSources && d.signupSources.total === 12 && rows.length === 10,
  JSON.stringify(d.signupSources).slice(0, 300));
check("(vi) windows honor the ledger days (20-day-old entry: all time + 30d, not 7d)",
  !!claimRow && claimRow.allTime === 2 && claimRow.last30 === 2 && claimRow.last7 === 1,
  JSON.stringify(claimRow));
check("(vi) per-source rows carry the role split",
  !!igRow && igRow.allTime === 1 && igRow.creators === 1 && !!googleRow && googleRow.allTime === 1,
  JSON.stringify([igRow, googleRow]));
globalThis.fetch = realFetch;

console.log(`\n${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
