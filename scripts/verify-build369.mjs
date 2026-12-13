// verify-build369.mjs: Build -369, welcome follow-up timing
// (Jeff, 2026-12-13).
//
// Jeff's ruling: the welcome follow-up emails must NOT fire
// while an application is waiting (pending). They fire once
// AFTER approval: creators after approval AND a finished
// profile, businesses on approval alone. Approvals before the
// regime date (2026-12-13T00:00:00Z) get nothing, so there is
// no backfill blast to people approved weeks ago.
//
// This suite seeds user records straight into a fresh local
// store and drives the exported runWelcomeFollowupSweep with an
// explicit opts.now on every run, observing the returned
// summary, the welcomeFollowupSentAt stamps, and the
// welcome_followup_sent events in the store:
//   1. Pending creator (complete profile) -> ZERO.
//   2. Approved creator, reviewedAt after the regime date,
//      profile incomplete -> ZERO.
//   3. That creator completes her profile mid-suite -> exactly
//      ONE send, stamp set, exactly one event.
//   4. Re-sweeps + a later profile edit -> ZERO more, ever.
//   5. Approved + complete, reviewedAt BEFORE the regime date
//      -> ZERO (no backfill).
//   6. Approved + complete, already stamped -> ZERO.
//   7. Businesses: pending -> ZERO; approved (after regime)
//      -> exactly ONE; national approved -> ZERO.
//   8. Rejected creator -> ZERO.
//   9. Tester (approved + complete + after regime) -> ZERO.
// Plus source pins: the -369 stamp in both homes, the approved
// gate + profileCompleteOf + regime constant in the sweep
// source, the pending gate / age window / stale sentences gone,
// both builders carrying the new sentences, the catalogue
// carrying the new trigger text and recipients, and the stamp
// assignment still landing BEFORE the deliverEmail call.
// Run: node scripts/verify-build369.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build369-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
process.env.ADMIN_PASSWORD = ["verify", "admin", "pass"].join("-");
process.env.APP_URL = "https://app.magpielocal.com";
process.env.SIGNL_TEST_ALLOW_BUSINESS = "1";

const NOW = new Date("2026-12-13T18:00:00Z");
const AFTER = "2026-12-13T12:00:00Z";
const BEFORE = "2026-12-10T00:00:00Z";

function creatorSeed(id, over = {}) {
  const u = {
    id, role: "creator", status: "approved", email: `${id}@fixtures.dev`,
    name: id, market: "Virginia Beach", city: "Virginia Beach",
    createdAt: "2026-12-10T00:00:00Z", reviewedAt: AFTER, tester: false,
    creator: { handle: id, categories: ["Food & Drink"], audienceStack: { instagram: 7000 }, totalAudience: 7000, localAudiencePct: 50 },
  };
  return Object.assign(u, over);
}
function businessSeed(id, over = {}) {
  const u = {
    id, role: "business", status: "approved", email: `${id}@fixtures.dev`,
    name: id, market: "Virginia Beach", city: "Virginia Beach",
    createdAt: "2026-12-10T00:00:00Z", reviewedAt: AFTER, tester: false,
    business: { businessName: `Biz ${id}`, category: "Restaurant" },
  };
  return Object.assign(u, over);
}

const seeds = [
  creatorSeed("pend369", { status: "pending", reviewedAt: null }),
  creatorSeed("inc369", { creator: { handle: "inc369", categories: [], audienceStack: { instagram: 7000 }, totalAudience: 7000, localAudiencePct: 50 } }),
  creatorSeed("pre369", { reviewedAt: BEFORE }),
  creatorSeed("stamped369", { welcomeFollowupSentAt: "2026-12-12T00:00:00Z" }),
  creatorSeed("rej369", { status: "rejected" }),
  creatorSeed("tester369", { tester: true }),
  businessSeed("bizpend369", { status: "pending", reviewedAt: null }),
  businessSeed("biz369"),
  businessSeed("biznat369", { business: { businessName: "Biz biznat369", category: "Retail", scope: "national" } }),
];
{
  const db = {};
  for (const u of seeds) { db[`user:${u.id}`] = u; db[`email:${u.email}`] = { userId: u.id }; }
  fs.writeFileSync(DB_PATH, JSON.stringify(db));
}

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const { runWelcomeFollowupSweep, profileCompleteOf } = require("../netlify/functions/lib/router.js");
const root = process.cwd();

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}
const count = (src, needle) => src.split(needle).length - 1;

const userRec = (id) => store.get(`user:${id}`);
const stampOf = async (id) => { const u = await userRec(id); return u && u.welcomeFollowupSentAt; };
async function followupEventsFor(id) {
  const rows = await store.list("event:");
  return rows.map((r) => r.value).filter((e) => e && e.type === "welcome_followup_sent" && e.subjectId === id);
}

// --- Source pins ------------------------------------------------
console.log("== source pins ==");
const buildSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
check("BUILD_ID is 2026.12.13-376 in build.js and index.html agrees",
  buildSrc.includes('exports.BUILD_ID = "2026.12.13-376";') && indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.13-376"'), "");
const routerSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
const sweepStart = routerSrc.indexOf("async function runWelcomeFollowupSweep");
const sweepSlice = routerSrc.slice(routerSrc.lastIndexOf("const WELCOME_FOLLOWUP_REGIME_AT369", sweepStart), routerSrc.indexOf("const WELCOME_FOLLOWUP_SWEEP_THROTTLE_MS", sweepStart));
check("the sweep source carries the approved gate",
  sweepSlice.includes('u.status !== "approved"'), "");
check("the sweep source carries the creator profileCompleteOf gate",
  sweepSlice.includes("profileCompleteOf(u)"), "");
check("the sweep source carries the regime constant with the 2026-12-13 date",
  sweepSlice.includes('const WELCOME_FOLLOWUP_REGIME_AT369 = Date.parse("2026-12-13T00:00:00Z");'), "");
check("the sweep source no longer gates on pending",
  !sweepSlice.includes('u.status !== "pending"'), "");
check("router.js no longer contains WELCOME_FOLLOWUP_WINDOW_DAYS302 anywhere",
  !routerSrc.includes("WELCOME_FOLLOWUP_WINDOW_DAYS302"), "");
check("router.js no longer contains the stale waiting-room sentences",
  !routerSrc.includes("is with a reviewer now") && !routerSrc.includes("in the founding review queue"), "");
check("the creator builder carries the new approved sentence",
  routerSrc.includes("is approved and live now, and I wanted to check in personally."), "");
check("the business builder carries the new approved sentence",
  routerSrc.includes("is approved as a founding business for ${place}, and I wanted to say thanks again myself."), "");
check("stamp-before-send preserved: the stamp assignment appears BEFORE the deliverEmail call in the sweep",
  sweepSlice.indexOf("u.welcomeFollowupSentAt =") !== -1
  && sweepSlice.indexOf("await deliverEmail(") !== -1
  && sweepSlice.indexOf("u.welcomeFollowupSentAt =") < sweepSlice.indexOf("await deliverEmail("), "");
const catalogSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/automations-catalog.js"), "utf8");
check("the catalogue carries the new creator trigger string",
  catalogSrc.includes("Once the creator is approved and has finished their profile (approvals from December 13, 2026 on; never while an application is waiting)"), "");
check("the catalogue carries the new business trigger string",
  catalogSrc.includes("Once the business is approved (approvals from December 13, 2026 on; never while an application is waiting)"), "");
check("the catalogue carries both new recipients",
  catalogSrc.includes('recipient: "The approved creator"') && catalogSrc.includes('recipient: "The approved business"'), "");
check("the catalogue no longer carries the old trigger strings",
  !catalogSrc.includes("while the creator application is still in review") && !catalogSrc.includes("while the business application is still in review"), "");
check("catalogue counts: exactly one welcome_followup_creator and one welcome_followup_business entry",
  count(catalogSrc, 'id: "welcome_followup_creator"') === 1 && count(catalogSrc, 'id: "welcome_followup_business"') === 1, "");

// --- Seed sanity --------------------------------------------------
console.log("== seed sanity ==");
check("profileCompleteOf: the complete creator seed reads complete",
  profileCompleteOf(await userRec("pend369")) === true, "");
check("profileCompleteOf: the incomplete creator seed reads incomplete",
  profileCompleteOf(await userRec("inc369")) === false, "");

// --- Sweep 1: the whole seeded field ------------------------------
console.log("== sweep 1 ==");
const s1 = await runWelcomeFollowupSweep({ now: NOW });
check("sweep 1 sends exactly ONE follow-up in total (the approved local business)",
  s1.sent === 1, JSON.stringify(s1));
check("1. pending creator (complete profile): no stamp, no event",
  !(await stampOf("pend369")) && (await followupEventsFor("pend369")).length === 0, "");
check("2. approved creator with an incomplete profile: no stamp, no event",
  !(await stampOf("inc369")) && (await followupEventsFor("inc369")).length === 0, "");
check("5. approved + complete creator reviewed BEFORE the regime date: no stamp, no event",
  !(await stampOf("pre369")) && (await followupEventsFor("pre369")).length === 0, "");
check("6. already-stamped creator: stamp untouched, no event",
  (await stampOf("stamped369")) === "2026-12-12T00:00:00Z" && (await followupEventsFor("stamped369")).length === 0, "");
check("7a. pending business: no stamp, no event",
  !(await stampOf("bizpend369")) && (await followupEventsFor("bizpend369")).length === 0, "");
check("7b. approved business: stamp set and exactly one welcome_followup_sent event",
  !!(await stampOf("biz369")) && (await followupEventsFor("biz369")).length === 1, "");
check("7c. the business event carries the business role",
  (await followupEventsFor("biz369")).every((e) => e.data && e.data.role === "business"), "");
check("7d. national approved business: no stamp, no event",
  !(await stampOf("biznat369")) && (await followupEventsFor("biznat369")).length === 0, "");
check("8. rejected creator: no stamp, no event",
  !(await stampOf("rej369")) && (await followupEventsFor("rej369")).length === 0, "");
check("9. tester (approved + complete + after regime): no stamp, no event",
  !(await stampOf("tester369")) && (await followupEventsFor("tester369")).length === 0, "");

// --- Battery 3: she finishes her profile --------------------------
console.log("== sweep 2: profile completed ==");
{
  const u = await userRec("inc369");
  u.creator = { ...u.creator, categories: ["Food & Drink"] };
  await store.set("user:inc369", u);
}
check("after the edit, profileCompleteOf reads her complete",
  profileCompleteOf(await userRec("inc369")) === true, "");
const s2 = await runWelcomeFollowupSweep({ now: NOW });
check("3. sweep 2 sends exactly ONE follow-up (hers)",
  s2.sent === 1, JSON.stringify(s2));
check("3. her stamp is now set",
  !!(await stampOf("inc369")), "");
check("3. exactly one welcome_followup_sent event exists for her, role creator",
  (await followupEventsFor("inc369")).length === 1
  && (await followupEventsFor("inc369")).every((e) => e.data && e.data.role === "creator"), "");

// --- Battery 4: never twice ---------------------------------------
console.log("== sweeps 3 and 4: no re-fire ==");
const s3 = await runWelcomeFollowupSweep({ now: NOW });
check("4. a plain re-sweep sends ZERO more",
  s3.sent === 0, JSON.stringify(s3));
{
  const u = await userRec("inc369");
  u.creator = { ...u.creator, neighborhood: "Oceanfront" };
  await store.set("user:inc369", u);
}
const s4 = await runWelcomeFollowupSweep({ now: NOW });
check("4. a later profile edit + re-sweep still sends ZERO more",
  s4.sent === 0, JSON.stringify(s4));
check("4. she still has exactly one welcome_followup_sent event across every sweep",
  (await followupEventsFor("inc369")).length === 1, "");
check("4. the business still has exactly one welcome_followup_sent event across every sweep",
  (await followupEventsFor("biz369")).length === 1, "");

console.log(`\nverify-build369: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
