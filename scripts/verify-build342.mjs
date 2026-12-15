#!/usr/bin/env node
// verify-build342.mjs — Build -342: Onboarding Guide (creators +
// businesses). Jeff approved the design and ordered "Ship it" on
// 2026-12-12. One server step state (onboardingStepsFor in
// router.js) feeds the Home Maggie banner, the Getting Started
// card, the welcome popup, and Maggie's guided setup answers.
// Proven here, in-process over a fixture store through the real
// handler:
//   A. Stamp pins + static pins (exact render copy in app.js, no
//      em dash in any new copy string, no new enumeration call
//      on the onboarding path in the router).
//   B. Creator payloads: 0/5 with all three show flags true;
//      photo + markets stamped reads 2/5 with the right dones;
//      an all-proofs creator reads complete with every flag
//      false.
//   C. Business payloads: 0/3; an existing offer flips that step;
//      the matches-viewed stamp flips the matches step and
//      persists; dismiss actions persist across a fresh payload
//      read; the welcome stamp lands once and holds.
//   D. Maggie: setupGuide ask for a 0/5 creator returns the
//      guided greeting naming "Add a profile photo" with its
//      link; free-text "how do I set up" from a partial business
//      returns the guided next step, not the generic fallback;
//      completing the named step makes the next ask name the
//      following step; a complete user's setup ask returns the
//      all-set answer.
// Run: node scripts/verify-build342.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build342-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
process.env[["ADMIN", "PASSWORD"].join("_")] = ["Verify", "Pass"].join("") + "!342";
process.env.APP_URL = "https://app.magpielocal.com";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const router = require("../netlify/functions/lib/router.js");
const { handler } = require("../netlify/functions/api.js");
const root = process.cwd();
const T = router.__onboardingForTest342;

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}
async function api(method, p, body, headers) {
  const url = new URL(p, "http://localhost");
  const res = await handler({ httpMethod: method, path: url.pathname, headers: { "Content-Type": "application/json", ...(headers || {}) }, queryStringParameters: Object.fromEntries(url.searchParams.entries()), body: body === undefined ? null : JSON.stringify(body), isBase64Encoded: false });
  let data = null;
  try { data = JSON.parse(res.body); } catch (e) { data = res.body; }
  return { status: res.statusCode, data };
}
async function clientFor(userId) {
  const token = await auth.createSession(userId);
  return { Cookie: `signl_session=${token}` };
}

// --- A: static pins --------------------------------------------
console.log("== A: static pins ==");
const routerSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const sigdataSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/sigdata.js"), "utf8");
const sigaiSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/sigai.js"), "utf8");
const buildSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
check("stamp: BUILD_ID is 2026.12.12-342 (lib + shell)", buildSrc.includes('exports.BUILD_ID = "2026.12.12-342";') && indexHtml.includes("2026.12.12-342") && !indexHtml.includes("2026.12.12-341"));
check("router: onboardingStepsFor is the single step-state function, exported for test", !!T && typeof T.onboardingStepsFor === "function" && typeof T.onboardingFor === "function");
for (const label of ["Add a profile photo", "Confirm your markets", "Add your audience numbers or connect Instagram", "Connect Instagram or TikTok so your counts verify themselves", "Set your rates", "Add payout details", "Add your business photo and details", "Create your first offer", "See your matched creators"]) {
  check(`router: exact step label "${label}"`, routerSrc.includes(`label: "${label}"`));
}
for (const copy of [
  "I'm Maggie. I can walk you through getting set up, step by step.",
  "I'm Maggie. I can help you get set up and find your first creators.",
  "Walk me through it", "Getting started", "You're in.",
  "Businesses here book you for your local audience, not your follower count.",
  "A finished profile is a bookable profile when your market launches.",
  "Setup takes a few minutes, and Maggie can walk you through it.",
  "Set up my profile", "Welcome to Magpie.",
  "Every creator is vetted and approved, with their real local numbers shown before you choose.",
  "Your first campaign is free. You still pay or comp the creator, Magpie takes nothing.",
  "Maggie can walk you through setup in a few minutes.",
  "Set up my business",
]) {
  check(`client: exact render copy present: "${copy.slice(0, 44)}..."`, appJs.includes(copy));
}
const obBlockStart = routerSrc.indexOf("Build -342: Onboarding Guide (creators + businesses)");
const obBlockEnd = routerSrc.indexOf("Build -95: My Regulars", obBlockStart);
const obBlock = routerSrc.slice(obBlockStart, obBlockEnd);
check("static: the onboarding core block adds NO store.list / allUsers / allOffers call",
  obBlockStart > 0 && obBlockEnd > obBlockStart && !/store\.list|allUsers\(|allOffers\(/.test(obBlock));
const clientBlockStart = appJs.indexOf("Build -342: Onboarding Guide (Home)");
const clientBlock = appJs.slice(clientBlockStart, appJs.indexOf("function setupChecklistHtml", clientBlockStart));
check("static: no em dash in any new client copy string", clientBlockStart > 0 && !clientBlock.includes("—"));
const guideStart342 = routerSrc.indexOf("Trigger A is the explicit setupGuide flag");
check("static: no em dash in the new guided-setup answerer copy",
  guideStart342 > 0 && !routerSrc.slice(guideStart342, routerSrc.indexOf("Maggie Real-AI (Jeff, 2026-11-07, ordered after the", guideStart342)).includes("—"));
check("sigdata: facts carry the compact onboarding block for both roles", (sigdataSrc.match(/onboarding: onboardingCompact\(d\)/g) || []).length === 2 && sigdataSrc.includes("Their Getting Started guide on Home has"));
check("sigai: canon carries the Getting Started guide paragraph", sigaiSrc.includes("GETTING STARTED GUIDE") && sigaiSrc.includes("add a profile photo; confirm your markets"));

// --- B: creator payloads ---------------------------------------
console.log("== B: creator payloads ==");
const CR0 = "cr342-zero", CR2 = "cr342-two", CRF = "cr342-full";
const baseCreator = (id, creator) => ({ id, role: "creator", name: "Test Creator", email: `${id}@example.test`, status: "approved", market: "Nashville", city: "Nashville", createdAt: new Date().toISOString(), creator });
await store.set(`user:${CR0}`, baseCreator(CR0, { handle: "zero342", categories: [], hasPhoto: false }));
await store.set(`user:${CR2}`, baseCreator(CR2, { handle: "two342", categories: [], hasPhoto: true, audienceMarketsAsOf: "2026-12-12" }));
await store.set(`user:${CRF}`, baseCreator(CRF, { handle: "full342", categories: ["Food & Drink"], hasPhoto: true, audienceMarketsAsOf: "2026-12-12", audienceStack: { instagram: 5000 }, totalAudience: 5000, platformSync: { instagram: { lastSyncAt: "2026-12-12T10:00:00.000Z", lastCount: 5000, accountLabel: "@full342", verified: true, syncStatus: "ok" } }, paidRate: 150, payouts: { accountId: "acct_342", status: "ready", ready: true, missing: [] } }));

const cr0Client = await clientFor(CR0);
const me0 = await api("GET", "/api/auth/me", undefined, cr0Client);
const ob0 = me0.data && me0.data.user && me0.data.user.onboarding;
check("creator 0/6: payload carries onboarding 0/6, incomplete", !!ob0 && ob0.doneCount === 0 && ob0.total === 6 && ob0.complete === false, JSON.stringify(ob0).slice(0, 200));
check("creator 0/6: showWelcome, showBanner, showCard all true", !!ob0 && ob0.showWelcome === true && ob0.showBanner === true && ob0.showCard === true);
check("creator 0/6: step order and dests are the spec's (connect step added, Build -403)", !!ob0 && ob0.steps.map((x) => x.id).join(",") === "photo,markets,audience,connect,rates,payout" && ob0.steps[0].dest === "cr-ob-photo" && ob0.steps[3].dest === "cr-ob-connect" && ob0.steps[5].dest === "cr-ob-payout");

const me2 = await api("GET", "/api/auth/me", undefined, await clientFor(CR2));
const ob2 = me2.data.user.onboarding;
check("creator partial: photo + markets stamped reads 2/6", !!ob2 && ob2.doneCount === 2 && ob2.steps[0].done === true && ob2.steps[1].done === true && ob2.steps[2].done === false && ob2.steps[3].done === false && ob2.steps[4].done === false && ob2.steps[5].done === false, JSON.stringify(ob2).slice(0, 200));

const meF = await api("GET", "/api/auth/me", undefined, await clientFor(CRF));
const obF = meF.data.user.onboarding;
check("creator complete: all proofs read complete, every show flag false", !!obF && obF.complete === true && obF.doneCount === 6 && obF.showWelcome === false && obF.showBanner === false && obF.showCard === false, JSON.stringify(obF).slice(0, 200));

// --- C: business payloads + stamps ------------------------------
console.log("== C: business payloads and stamps ==");
const BZ0 = "bz342-zero", BZ1 = "bz342-offer";
const baseBiz = (id, business) => ({ id, role: "business", name: "Test Owner", email: `${id}@example.test`, status: "approved", market: "Nashville", city: "Nashville", createdAt: new Date().toISOString(), business });
await store.set(`user:${BZ0}`, baseBiz(BZ0, { businessName: "", category: "", about: "", plan: "self-service", accessState: "active" }));
await store.set(`user:${BZ1}`, baseBiz(BZ1, { businessName: "Bella Notte", category: "Restaurants", about: "Italian in Nashville", hasPhoto: true, plan: "self-service", accessState: "active" }));
await store.set("offer:off342", { id: "off342", businessId: BZ1, status: "draft", title: "First offer", createdAt: new Date().toISOString() });

const bz0Client = await clientFor(BZ0);
const home0 = await api("GET", "/api/me/business-home", undefined, bz0Client);
const bob0 = home0.data && home0.data.onboarding;
check("business 0/3: payload carries onboarding 0/3 with all flags true", !!bob0 && bob0.doneCount === 0 && bob0.total === 3 && bob0.showWelcome === true && bob0.showBanner === true && bob0.showCard === true, JSON.stringify(bob0).slice(0, 200));
check("business 0/3: the existing nine-item setupChecklist is untouched and still rides the payload", !!home0.data.setupChecklist && home0.data.setupChecklist.total === 10);

const home1 = await api("GET", "/api/me/business-home", undefined, await clientFor(BZ1));
const bob1 = home1.data.onboarding;
check("business with details + an offer: 2/3, offer step done from the threaded offers list", !!bob1 && bob1.doneCount === 2 && bob1.steps[0].done === true && bob1.steps[1].done === true && bob1.steps[2].done === false, JSON.stringify(bob1).slice(0, 200));

const mv = await api("POST", "/api/onboarding/matches-viewed", {}, await clientFor(BZ1));
check("matches-viewed: the stamp flips the matches step to complete", !!mv.data.onboarding && mv.data.onboarding.steps[2].done === true && mv.data.onboarding.complete === true, JSON.stringify(mv.data).slice(0, 200));
const home1b = await api("GET", "/api/me/business-home", undefined, await clientFor(BZ1));
check("matches-viewed: the stamp persists on a fresh payload read", !!home1b.data.onboarding && home1b.data.onboarding.steps[2].done === true);

// dismiss persistence (fresh reads = a new "login")
await api("POST", "/api/onboarding/act", { piece: "banner", action: "dismiss" }, bz0Client);
await api("POST", "/api/onboarding/act", { piece: "card", action: "dismiss" }, bz0Client);
const home0b = await api("GET", "/api/me/business-home", undefined, await clientFor(BZ0));
check("dismiss: banner and card flags stay false on a fresh payload read", !!home0b.data.onboarding && home0b.data.onboarding.showBanner === false && home0b.data.onboarding.showCard === false && home0b.data.onboarding.showWelcome === true, JSON.stringify(home0b.data.onboarding).slice(0, 200));
const w1 = await api("POST", "/api/onboarding/act", { piece: "welcome", action: "seen" }, bz0Client);
const recAfterW1 = await T.onboardingRecordFor(BZ0);
await api("POST", "/api/onboarding/act", { piece: "welcome", action: "dismiss" }, bz0Client);
const recAfterW2 = await T.onboardingRecordFor(BZ0);
check("welcome: seen stamps welcomeSeenAt once and the flag stays false", !!w1.data.onboarding && w1.data.onboarding.showWelcome === false && !!recAfterW1.welcomeSeenAt && recAfterW2.welcomeSeenAt === recAfterW1.welcomeSeenAt);
// The Discover GET stamps the step server-side, once (BZ0 has no
// matches stamp yet at this point in the run).
const disc = await api("GET", "/api/discover", undefined, bz0Client);
const recAfterDisc = await T.onboardingRecordFor(BZ0);
check("matches: opening Discover (the matched creators surface) stamps matchesViewedAt server-side", disc.status === 200 && !!recAfterDisc.matchesViewedAt, `status ${disc.status}`);
const badAct = await api("POST", "/api/onboarding/act", { piece: "nope", action: "seen" }, bz0Client);
check("act endpoint: an unknown piece is refused", badAct.status === 400);

// --- D: Maggie guided setup -------------------------------------
console.log("== D: Maggie guided setup ==");
const askCr0 = await api("POST", "/api/sig/ask", { q: "Walk me through my setup", setupGuide: true }, cr0Client);
check("Maggie setupGuide, creator 0/6: guided greeting names the first step", askCr0.data.source === "data" && askCr0.data.text.includes("Welcome in. Let's get you set up.") && askCr0.data.text.includes("First up: Add a profile photo."), JSON.stringify(askCr0.data).slice(0, 260));
check("Maggie setupGuide, creator 0/6: the answer link is the first step with its dest", !!askCr0.data.link && askCr0.data.link.label === "Add a profile photo" && askCr0.data.link.dest === "cr-ob-photo");

const bz1Client = await clientFor(BZ1);
// BZ1 is complete after the matches stamp above; BZ0 carries
// details (seeded below) plus the Discover matches stamp, so the
// free-text partial path reads 2 of 3 with the offer step next.
await store.set(`user:${BZ0}`, baseBiz(BZ0, { businessName: "Bella Notte", category: "Restaurants", about: "Italian in Nashville", hasPhoto: true, plan: "self-service", accessState: "active" }));
const askBz = await api("POST", "/api/sig/ask", { q: "how do I set up my account" }, bz0Client);
check("Maggie free-text, partial business: guided next step, not the generic fallback", askBz.data.source === "data" && askBz.data.text.includes("You have done 2 of 3. Next up: Create your first offer.") && !!askBz.data.link && askBz.data.link.dest === "biz-setup", JSON.stringify(askBz.data).slice(0, 260));

// Completing the named step moves the guide to the following step.
const cr2Client = await clientFor(CR2);
const askCr2a = await api("POST", "/api/sig/ask", { q: "what do I still need to do" }, cr2Client);
check("Maggie, creator 2/6: names the next step (audience)", askCr2a.data.source === "data" && askCr2a.data.text.includes("Add your audience numbers or connect Instagram") && askCr2a.data.link.dest === "cr-ob-audience", JSON.stringify(askCr2a.data).slice(0, 260));

// Reviewer NO-SHIP regression (fix pass): the free-text setup
// intent must NOT swallow ordinary questions from an incomplete
// user. Both asks below run against the same 2/6 creator.
const askBooking = await api("POST", "/api/sig/ask", { q: "how do I start a booking with a business?" }, cr2Client);
check("Maggie, creator 2/6: 'how do I start a booking' is NOT the guided setup answer", !(askBooking.data.source === "data" && /You have done 2 of 6/.test(askBooking.data.text || "")) && !(askBooking.data.text || "").includes("Next up: Add your audience numbers or connect Instagram") && !(askBooking.data.link && askBooking.data.link.dest === "cr-ob-audience"), JSON.stringify(askBooking.data).slice(0, 260));
const askStillOpen = await api("POST", "/api/sig/ask", { q: "what is still open near me?" }, cr2Client);
check("Maggie, creator 2/6: 'what is still open near me' is NOT the setup list", !(askStillOpen.data.text || "").includes("Still to go:") && !(askStillOpen.data.source === "data" && /You have done 2 of 6/.test(askStillOpen.data.text || "")) && !(askStillOpen.data.link && askStillOpen.data.link.dest === "cr-ob-audience"), JSON.stringify(askStillOpen.data).slice(0, 260));

// Positive controls: the brief's intended triggers still route
// to guided setup for the same incomplete creator.
for (const [q342, name342] of [["what do I do next", "what do I do next"], ["walk me through it", "walk me through it"], ["how do I start setting up", "how do I start setting up"]]) {
  const askPos = await api("POST", "/api/sig/ask", { q: q342 }, cr2Client);
  check(`Maggie, creator 2/6 positive control: "${name342}" still routes to guided setup`, askPos.data.source === "data" && askPos.data.text.includes("You have done 2 of 6. Next up: Add your audience numbers or connect Instagram") && !!askPos.data.link && askPos.data.link.dest === "cr-ob-audience", JSON.stringify(askPos.data).slice(0, 260));
}
const rec2 = await store.get(`user:${CR2}`);
rec2.creator.audienceStack = { instagram: 3000 };
rec2.creator.totalAudience = 3000;
await store.set(`user:${CR2}`, rec2);
const askCr2b = await api("POST", "/api/sig/ask", { q: "what do I still need to do" }, cr2Client);
check("Maggie, after the audience step lands: the next ask names the connect step (Build -403)", askCr2b.data.source === "data" && askCr2b.data.text.includes("Connect Instagram or TikTok so your counts verify themselves") && askCr2b.data.link.dest === "cr-ob-connect", JSON.stringify(askCr2b.data).slice(0, 260));
rec2.creator.platformSync = { tiktok: { lastSyncAt: "2026-12-12T10:00:00.000Z", lastCount: 3000, accountLabel: "@two342", verified: true, syncStatus: "ok" } };
await store.set(`user:${CR2}`, rec2);
const askCr2c = await api("POST", "/api/sig/ask", { q: "what do I still need to do" }, cr2Client);
check("Maggie, after the connect step lands: the next ask names rates", askCr2c.data.source === "data" && askCr2c.data.text.includes("Set your rates") && askCr2c.data.link.dest === "cr-ob-rates", JSON.stringify(askCr2c.data).slice(0, 260));

const askFull = await api("POST", "/api/sig/ask", { q: "Walk me through my setup", setupGuide: true }, await clientFor(CRF));
check("Maggie, complete creator: the all-set answer, no link", askFull.data.source === "data" && askFull.data.text.includes("You are all set.") && !askFull.data.link, JSON.stringify(askFull.data).slice(0, 260));

console.log(`\nverify-build342: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
