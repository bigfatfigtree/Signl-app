// Build -351 verification: AFFILIATE TOGGLE + NATIONAL BRIEF,
// MATCHES AND BOOK-A-SET.
// Two layers:
//   1. Pure unit checks on lib/national.js: the brief cleaner,
//      the affiliate code/link builders, the brief scorer
//      (ordering + reasons + the no-signal neutral discipline).
//   2. API end-to-end against the dev server, seeded by
//      scripts/qa-build351-seed.mjs: the creator affiliate toggle
//      saves as a single field; a national brand states a brief,
//      publishes, reads ranked matches, books a set in one action;
//      creators accept (pick + affiliate code/link + fulfillment)
//      or pass (declined); the brand enters its own attributed
//      sales and both sides see them; the hand-raise pick path
//      still generates codes; discovery's affiliate facet filters;
//      an affiliate-only brief hard-filters matches and bookings.
// Run: node scripts/verify-build351.mjs
import { spawn, execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const national = require("../netlify/functions/lib/national.js");

const PORT = 8935;
const BASE = `http://localhost:${PORT}`;
const ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PASSWORD = "AdminPass!351x";
const DB = path.join(os.tmpdir(), `signl-verify-build351-${Date.now()}.json`);
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + extra : ""}`); }
}

// ---------------- static pins ----------------
console.log("== static: stamp + wiring ==");
const buildSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const routerSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const natSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/national.js"), "utf8");
check("stamp: -353 in build.js and the shell", buildSrc.includes('2026.12.15-411') && indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-411"'));
check("server: brief cleaner + scorer + code builders wired", natSrc.includes("cleanBrief351") && natSrc.includes("briefScore351") && natSrc.includes("affiliateCodeFor351") && natSrc.includes("book-set") && natSrc.includes("respond"));
check("server: router carries affiliateOpen on the profile lane + projections + rate card", routerSrc.includes("b.affiliateOpen !== undefined") && routerSrc.includes("affiliateOpen: c.affiliateOpen === true") && routerSrc.includes('kind: "affiliate"'));
check("client: lane toggle + brief composer + matches panel + sales entry present", appJs.includes("lane-affiliate") && appJs.includes("natBriefHtml351") && appJs.includes("natOpenMatches") && appJs.includes("natSaveSalesBiz") && appJs.includes("natRespondInvite"));
check("client: no pill buttons in the -351 national additions", !appJs.slice(appJs.indexOf("function natBriefHtml351"), appJs.indexOf("function natBriefBody351")).includes("pill") && !appJs.slice(appJs.indexOf("async function natOpenMatches"), appJs.indexOf("async function natBookSet")).includes("pill"));

// ---------------- unit checks ----------------
console.log("== unit: cleanBrief351 ==");
check("empty brief cleans to null", national.cleanBrief351({}) === null && national.cleanBrief351(null) === null && national.cleanBrief351({ gender: "everyone" }) === null);
const brief1 = national.cleanBrief351({ budget: "5000", selling: "  Liquid vitamins ", commissionPct: 20, ageBands: ["25-34", "bogus", "25-34"], gender: "women", platforms: ["Instagram", "myspace"], sizeMin: 10000, sizeMax: 5000, affiliateOnly: true });
check("brief keeps good values, coerces numbers", brief1 && brief1.budget === 5000 && brief1.selling === "Liquid vitamins" && brief1.commissionPct === 20);
check("brief drops junk bands + platforms, dedupes", JSON.stringify(brief1.ageBands) === JSON.stringify(["25-34"]) && JSON.stringify(brief1.platforms) === JSON.stringify(["instagram"]));
check("brief sizeMax never below sizeMin", brief1.sizeMax === 10000);
check("commission out of range drops to null", national.cleanBrief351({ commissionPct: 0 }) === null && national.cleanBrief351({ commissionPct: 95 }) === null);
check("affiliateOnly alone is a real brief", national.cleanBrief351({ affiliateOnly: true }) !== null);

console.log("== unit: affiliate code + link ==");
const campA = { id: "camp-aaa" };
const campB = { id: "camp-bbb" };
const maya = { name: "Maya Sol", creator: { handle: "mayasol" } };
const codeA = national.affiliateCodeFor351(maya, campA);
check("code is handle + suffix", codeA.startsWith("MAYASOL-") && codeA.length === 12, codeA);
check("code stable per campaign, different across campaigns", national.affiliateCodeFor351(maya, campA) === codeA && national.affiliateCodeFor351(maya, campB) !== codeA);
check("link rides the brand website with ?ref=", national.affiliateLinkFor351({ business: { website: "https://shop.example.com" } }, codeA) === `https://shop.example.com?ref=${codeA}`);
check("link appends with & when the site already has a query", national.affiliateLinkFor351({ business: { website: "https://shop.example.com/?src=x" } }, codeA) === `https://shop.example.com/?src=x&ref=${codeA}`);
check("no website, no link (code still stands)", national.affiliateLinkFor351({ business: {} }, codeA) === null);

console.log("== unit: briefScore351 ==");
const depsStub = { audienceTotalOf: (c) => c.totalAudience || 0 };
const nowMs = Date.now();
const freshDemo = { source: "screenshot", platform: "instagram", capturedAt: new Date(nowMs - 86400000).toISOString(), confirmedAt: new Date(nowMs - 86400000).toISOString(), ageBands: { "25-34": 45, "18-24": 20 }, gender: { women: 68, men: 32 }, peakWindows: [] };
const creatorA = { id: "a", market: "Nashville", creator: { handle: "mayasol", categories: ["Health & Wellness"], totalAudience: 80000, affiliateOpen: true, audienceStack: { instagram: 60000 }, audienceDemographics: freshDemo, audienceMarkets: [{ market: "Nashville", pct: 40, active: true }] } };
const creatorB = { id: "b", market: "Nashville", creator: { handle: "bencole", categories: ["Tech"], totalAudience: 8000, affiliateOpen: false, audienceStack: { instagram: 8000 }, audienceMarkets: [{ market: "Nashville", pct: 30, active: true }] } };
const campBrief = { categories: ["Health & Wellness"], focusMarkets: ["Nashville"], brief: national.cleanBrief351({ commissionPct: 20, ageBands: ["25-34"], gender: "women", platforms: ["instagram"], sizeMin: 10000 }) };
const sA = national.briefScore351(creatorA, campBrief, depsStub);
const sB = national.briefScore351(creatorB, campBrief, depsStub);
check("the brief's creator outranks the off-brief creator", sA.score > sB.score, `${sA.score} vs ${sB.score}`);
check("reasons carry the real signals in plain words", sA.reasons.some((r) => /age bands|women/.test(r)) && sA.reasons.some((r) => /Health & Wellness/.test(r)), JSON.stringify(sA.reasons));
check("no-brief campaign scores a stated neutral, no invented reasons", (() => { const s = national.briefScore351(creatorB, { categories: [], focusMarkets: [] }, depsStub); return s.score >= 55 && s.score <= 80 && s.reasons.length === 0; })());
check("stale demographics score the neutral, never a penalty", (() => { const stale = { ...creatorA, creator: { ...creatorA.creator, audienceDemographics: { ...freshDemo, confirmedAt: new Date(nowMs - 90 * 86400000).toISOString() } } }; const s = national.briefScore351(stale, campBrief, depsStub); return s.parts.demographics === 14; })());

// ---------------- API end-to-end ----------------
function client() {
  const jar = new Map();
  async function call(method, p, body) {
    const headers = {};
    if (body) headers["Content-Type"] = "application/json";
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(BASE + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
    for (const sc of res.headers.getSetCookie ? res.headers.getSetCookie() : []) {
      const pair = sc.split(";")[0];
      const i = pair.indexOf("=");
      if (i > -1) { const k = pair.slice(0, i).trim(); const v = pair.slice(i + 1).trim(); if (v) jar.set(k, v); else jar.delete(k); }
    }
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
    return { status: res.status, data };
  }
  return call;
}
let server = null;
function startServer() {
  server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], {
    cwd: ROOT,
    env: { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, ADMIN_EMAIL, ADMIN_PASSWORD, APP_URL: BASE, SIGNL_MAIL_STUB: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stderr.on("data", (d) => process.stderr.write("[server] " + d));
}
async function stopServer() { if (server) { server.kill("SIGTERM"); await new Promise((r) => setTimeout(r, 400)); server = null; } }
async function waitUp() {
  for (let i = 0; i < 60; i++) {
    try { const res = await fetch(BASE + "/api/bootstrap"); if (res.ok) return true; } catch (e) { /* retry */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

try {
  execFileSync("node", ["scripts/qa-build351-seed.mjs", DB], { cwd: ROOT, stdio: "pipe" });
  startServer();
  check("dev server boots", await waitUp());
  const bootRes = await fetch(BASE + "/api/bootstrap");
  check("bootstrap carries the -353 stamp", bootRes.headers.get("x-signl-build") === "2026.12.15-411", String(bootRes.headers.get("x-signl-build")));

  const brand = client();
  const mayaC = client();
  const benC = client();
  const cleoC = client();
  check("brand signs in", (await brand("POST", "/api/auth/login", { email: "brand351@fixtures.dev", password: "BrandPass!351" })).status === 200);
  check("creators sign in", (await mayaC("POST", "/api/auth/login", { email: "maya351@fixtures.dev", password: "CreatorPass!351" })).status === 200
    && (await benC("POST", "/api/auth/login", { email: "ben351@fixtures.dev", password: "CreatorPass!351" })).status === 200
    && (await cleoC("POST", "/api/auth/login", { email: "cleo351@fixtures.dev", password: "CreatorPass!351" })).status === 200);

  console.log("== api: the affiliate toggle ==");
  const off = await mayaC("PATCH", "/api/me/profile", { affiliateOpen: false });
  check("toggle saves off", off.status === 200 && off.data.user.creator.affiliateOpen === false, JSON.stringify(off.data).slice(0, 200));
  check("the affiliate save touches nothing else on the record", off.data.user.creator.compOpen === true && off.data.user.creator.paidRate === 300);
  const on = await mayaC("PATCH", "/api/me/profile", { affiliateOpen: true });
  check("toggle saves back on", on.status === 200 && on.data.user.creator.affiliateOpen === true);
  const benMe = await benC("GET", "/api/auth/me");
  check("a creator who never opted in reads affiliateOpen falsy", !(benMe.data.user && benMe.data.user.creator && benMe.data.user.creator.affiliateOpen === true));

  console.log("== api: brief -> publish -> matches ==");
  const create = await brand("POST", "/api/national/campaigns", {
    title: "Try our liquid vitamins, free", whatYouGet: "3 products of your choice, free", whatWeAsk: "Post 1 video and 1 story about your honest experience, and tag the brand",
    picksCount: 3, raiseByAt: "2999-01-01T00:00:00.000Z", details: "Ships within a week of your pick.",
    categories: ["Health & Wellness"], focusMarkets: ["Nashville"],
    brief: { selling: "Liquid vitamins, sold from our own online store", budget: 5000, commissionPct: 20, ageBands: ["25-34"], gender: "women", platforms: ["instagram"], sizeMin: 10000, affiliateOnly: false },
  });
  check("campaign created with its brief", create.status === 201 && create.data.campaign.brief && create.data.campaign.brief.commissionPct === 20 && create.data.campaign.brief.selling.includes("Liquid vitamins"), JSON.stringify(create.data).slice(0, 300));
  const campId = create.data.campaign.id;
  const pub = await brand("POST", `/api/national/campaigns/${campId}/publish`, {});
  check("campaign publishes straight to open (gate stored off)", pub.status === 200 && pub.data.campaign.status === "open", JSON.stringify(pub.data).slice(0, 200));
  const matches = await brand("GET", `/api/national/campaigns/${campId}/matches`);
  const mA = (matches.data.matches || []).find((m) => m.creatorId === "creator-a351");
  const mB = (matches.data.matches || []).find((m) => m.creatorId === "creator-b351");
  check("matches return the population, best first", matches.status === 200 && matches.data.matches[0].creatorId === "creator-a351" && !!mB, JSON.stringify(matches.data).slice(0, 300));
  check("match reasons name the brief signals", !!mA && mA.reasons.some((r) => /age bands|women/.test(r)) && mA.affiliateOpen === true, mA && JSON.stringify(mA.reasons));
  check("match totals are real sums", matches.data.totals.combinedAudience >= 80000 && matches.data.totals.matched >= 3, JSON.stringify(matches.data.totals));

  console.log("== api: book a set, accept + pass ==");
  const book = await brand("POST", `/api/national/campaigns/${campId}/book-set`, { creatorIds: ["creator-a351", "creator-b351"] });
  check("book-set invites both in one action", book.status === 200 && book.data.invited === 2, JSON.stringify(book.data).slice(0, 300));
  check("the campaign counts invitations separately from hands", book.data.campaign.invitedCount === 2 && book.data.campaign.handCount === 0);
  const mayaView = await mayaC("GET", `/api/national/campaigns/${campId}`);
  check("the invited creator sees the invitation state", mayaView.data.campaign.myHand.status === "invited" && /inviting you directly/.test(mayaView.data.campaign.myHand.line || ""), JSON.stringify(mayaView.data.campaign.myHand));
  check("the campaign card carries the affiliate line", /earn 20%/.test(mayaView.data.campaign.affiliateLine || ""), mayaView.data.campaign.affiliateLine);
  const accept = await mayaC("POST", `/api/national/campaigns/${campId}/respond`, { accept: true });
  check("accept flips the hand to picked", accept.status === 200 && accept.data.hand.status === "picked");
  const mayaAfter = await mayaC("GET", `/api/national/campaigns/${campId}`);
  const fA = mayaAfter.data.fulfillment;
  check("accept creates the fulfillment WITH code + link", !!fA && typeof fA.affiliateCode === "string" && fA.affiliateCode.startsWith("MAYASOL-") && fA.affiliateLink === `https://tropicfixture.example.com?ref=${fA.affiliateCode}`, JSON.stringify(fA));
  const pass = await benC("POST", `/api/national/campaigns/${campId}/respond`, { accept: false });
  check("pass flips the hand to declined", pass.status === 200 && pass.data.hand.status === "declined");
  const respondAgain = await benC("POST", `/api/national/campaigns/${campId}/respond`, { accept: true });
  check("a decided invitation cannot be answered twice", respondAgain.status === 409);

  console.log("== api: the brand enters its own sales ==");
  const sales = await brand("PATCH", `/api/national/campaigns/${campId}/fulfillment/creator-a351`, { ordersAttributed: 12, revenueAttributed: 340.5 });
  check("brand sales save lands on the fulfillment", sales.status === 200 && sales.data.fulfillment.ordersAttributed === 12 && sales.data.fulfillment.revenueAttributed === 340.5, JSON.stringify(sales.data).slice(0, 200));
  const raisers = await brand("GET", `/api/national/campaigns/${campId}/raisers`);
  const rowA = (raisers.data.raisers || []).find((r) => r.creatorId === "creator-a351");
  check("raisers view shows code + sales beside the pick", !!rowA && rowA.fulfillment.affiliateCode === fA.affiliateCode && rowA.fulfillment.ordersAttributed === 12);
  const mayaSales = await mayaC("GET", `/api/national/campaigns/${campId}`);
  check("the creator sees their own numbers", mayaSales.data.fulfillment.ordersAttributed === 12 && mayaSales.data.fulfillment.revenueAttributed === 340.5);
  const reports = await brand("GET", "/api/national/reports");
  const repCamp = (reports.data.campaigns || []).find((c) => c.id === campId);
  check("reports roll the sales up and count only real hands", !!repCamp && repCamp.attributed.orders === 12 && repCamp.hands === 1 && repCamp.picks === 1, JSON.stringify(repCamp));
  check("reports label tells the truth about who enters sales now", /entered by the brand or the Magpie team/.test(reports.data.resultsLabel) && /not live-synced/.test(reports.data.resultsLabel));

  console.log("== api: the hand-raise pick path still works, with codes ==");
  const raise = await cleoC("POST", `/api/national/campaigns/${campId}/raise`, {});
  check("a creator can still raise a hand", raise.status === 200 && raise.data.hand.status === "raised", JSON.stringify(raise.data).slice(0, 200));
  const pick = await brand("POST", `/api/national/campaigns/${campId}/pick`, { creatorId: "creator-c351" });
  check("the brand picks the raiser", pick.status === 200 && pick.data.hand.status === "picked", JSON.stringify(pick.data).slice(0, 200));
  const cleoView = await cleoC("GET", `/api/national/campaigns/${campId}`);
  check("a hand-raise pick generates a code too", !!cleoView.data.fulfillment && typeof cleoView.data.fulfillment.affiliateCode === "string" && cleoView.data.fulfillment.affiliateCode.startsWith("CLEORAY-"), JSON.stringify(cleoView.data.fulfillment));

  console.log("== api: discovery facet + affiliate-only brief ==");
  const discAll = await brand("GET", "/api/national/discover");
  const discAff = await brand("GET", "/api/national/discover?affiliate=1");
  const affIds = (discAff.data.creators || []).map((c) => c.creatorId);
  check("discovery without the facet lists everyone", (discAll.data.creators || []).length >= 3);
  check("the affiliate facet keeps only opted-in creators", affIds.includes("creator-a351") && affIds.includes("creator-c351") && !affIds.includes("creator-b351"), JSON.stringify(affIds));
  check("discovery cards carry the affiliate flag", (discAll.data.creators || []).find((c) => c.creatorId === "creator-a351").affiliateOpen === true && (discAll.data.creators || []).find((c) => c.creatorId === "creator-b351").affiliateOpen === false);
  const create2 = await brand("POST", "/api/national/campaigns", {
    title: "Affiliate only: our new greens drink", whatYouGet: "A case of our greens drink, free", whatWeAsk: "Post 1 video with your code, and tag the brand",
    picksCount: 2, raiseByAt: "2999-01-01T00:00:00.000Z", categories: ["Health & Wellness"], focusMarkets: [],
    brief: { commissionPct: 15, affiliateOnly: true },
  });
  const camp2Id = create2.data.campaign.id;
  await brand("POST", `/api/national/campaigns/${camp2Id}/publish`, {});
  const matches2 = await brand("GET", `/api/national/campaigns/${camp2Id}/matches`);
  check("an affiliate-only brief's matches exclude closed creators entirely", !(matches2.data.matches || []).some((m) => m.creatorId === "creator-b351") && (matches2.data.matches || []).some((m) => m.creatorId === "creator-a351"));
  const book2 = await brand("POST", `/api/national/campaigns/${camp2Id}/book-set`, { creatorIds: ["creator-b351"] });
  const resB = (book2.data.results || []).find((r) => r.creatorId === "creator-b351");
  check("booking a closed creator into an affiliate-only campaign is refused by name", book2.status === 200 && book2.data.invited === 0 && !!resB && resB.result === "not_affiliate_open", JSON.stringify(book2.data).slice(0, 300));
  const bookDup = await brand("POST", `/api/national/campaigns/${campId}/book-set`, { creatorIds: ["creator-a351"] });
  check("booking someone already picked reports it instead of double-booking", bookDup.status === 200 && bookDup.data.invited === 0 && (bookDup.data.results || [])[0].result === "picked");

  console.log("== api: the no-cut ruling, in the copy itself ==");
  const mayaView2 = await mayaC("GET", `/api/national/campaigns/${campId}`);
  check("the creator's campaign page says the brand pays and Magpie takes no cut", /Magpie takes no cut/.test((mayaView2.data.campaign || {}).affiliateLine || ""), JSON.stringify(mayaView2.data).slice(0, 300));
  check("static: no-cut lines ride the lane copy and the brief composer", appJs.includes("Magpie takes no cut of it") && appJs.includes("Magpie takes no cut of affiliate earnings") && natSrc.includes("Magpie takes no cut of it"));
  check("static: no skim field or platform percentage anywhere in the affiliate flow", !/platformPct|magpieCut|skimPct|platformCommission/.test(natSrc) && !/platformPct|magpieCut|skimPct|platformCommission/.test(appJs));

  console.log("== api: a fresh national signup walks the whole pilot path with no payment gate ==");
  const admin = client();
  const adminPw = ADMIN_PASSWORD;
  check("admin signs in", (await admin("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: adminPw })).status === 200);
  const pilot = client();
  const su = await pilot("POST", "/api/auth/register", { role: "business", scope: "national", email: "pilot351@fixtures.dev", password: "PilotPass!351", name: "Pilot Owner", businessName: "Pilot Oasis LLC", brandName: "Pilot Oasis", website: "https://pilotoasis.example.com", about: "Liquid vitamins, shipped nationwide.", agreedTerms: true, category: "Health & Wellness" });
  check("self-serve national signup succeeds with no plan and no payment step", su.status === 200 || su.status === 201, JSON.stringify(su.data).slice(0, 300));
  const pilotId = su.data.user && su.data.user.id;
  check("the new account is national, plan null, not verified yet", !!pilotId && su.data.user.business.scope === "national" && su.data.user.business.plan == null && !su.data.user.business.verifiedAt, JSON.stringify((su.data.user || {}).business || {}).slice(0, 200));
  // Brenda's flips, in order: approve, activate, verify.
  const ap = await admin("POST", "/api/admin/review", { userId: pilotId, decision: "approve" });
  check("flip 1: the existing review pipeline approves it", ap.status === 200 && ap.data.user.status === "approved", JSON.stringify(ap.data).slice(0, 200));
  const ac = await admin("POST", "/api/admin/businesses/activate", { userId: pilotId });
  check("flip 2: the existing activation opens it", ac.status === 200 && ac.data.user.business.accessState === "active", JSON.stringify(ac.data).slice(0, 200));
  const vf = await admin("POST", `/api/admin/national/accounts/${pilotId}/verify`, { checklist: { websiteResolves: true, nameMatches: true, storeExists: true } });
  check("flip 3: brand verification stamps verifiedAt", vf.status === 200 && !!vf.data.account.verified, JSON.stringify(vf.data).slice(0, 200));
  await pilot("POST", "/api/auth/login", { email: "pilot351@fixtures.dev", password: "PilotPass!351" });
  const pilotMe = await pilot("GET", "/api/national/me");
  check("pilot /me: active, verified, no plan assigned and no checkout anywhere in the path", pilotMe.status === 200 && pilotMe.data.account.accessState === "active" && pilotMe.data.account.verified === true && pilotMe.data.account.plan === null, JSON.stringify(pilotMe.data.account || {}).slice(0, 200));
  const pCreate = await pilot("POST", "/api/national/campaigns", { title: "Pilot: free bottles, 20% affiliate", whatYouGet: "Two free bottles of our daily vitamins", whatWeAsk: "Post 1 honest video with your code in the first week", picksCount: 2, raiseByAt: "2999-01-01T00:00:00.000Z", categories: ["Health & Wellness"], focusMarkets: ["Nashville"], brief: { selling: "Liquid vitamins", commissionPct: 20, affiliateOnly: false } });
  check("pilot states the brief, Tropical shape: free product is the comp, 20% affiliate on top", pCreate.status === 201 && pCreate.data.campaign.brief.commissionPct === 20, JSON.stringify(pCreate.data).slice(0, 300));
  const pCampId = pCreate.data.campaign.id;
  const pLogo = await pilot("PATCH", "/api/me/profile", { logoUrl: "https://pilotoasis.example.com/logo.png" });
  check("the pilot finishes its brand profile (logo) through the normal editor save", pLogo.status === 200, JSON.stringify(pLogo.data).slice(0, 200));
  // Flip 4 (only while the pre-launch hold stands): release.
  await admin("POST", "/api/admin/national/publish-gate", { hold: true });
  const pPub = await pilot("POST", `/api/national/campaigns/${pCampId}/publish`, {});
  check("with the pre-launch hold on, the pilot's publish waits for release, not for payment", pPub.status === 200 && pPub.data.campaign.status === "awaiting_release", JSON.stringify(pPub.data).slice(0, 300));
  const rel = await admin("POST", `/api/admin/national/campaigns/${pCampId}/release`, {});
  check("flip 4: the admin release opens it", rel.status === 200, JSON.stringify(rel.data).slice(0, 200));
  await admin("POST", "/api/admin/national/publish-gate", { hold: false });
  const pMatches = await pilot("GET", `/api/national/campaigns/${pCampId}/matches`);
  const pMaya = (pMatches.data.matches || []).find((m) => m.creatorId === "creator-a351");
  check("pilot matches return the measured set, category match first, Maya carrying her affiliate badge", pMatches.status === 200 && (pMatches.data.matches || []).length === 3 && (pMatches.data.matches || [])[0].creatorId === "creator-b351" && !!pMaya && pMaya.affiliateOpen === true, JSON.stringify((pMatches.data.matches || []).map((m) => m.creatorId + ":" + m.score)));
  const pBook = await pilot("POST", `/api/national/campaigns/${pCampId}/book-set`, { creatorIds: ["creator-a351"] });
  check("pilot books its set in one action", pBook.status === 200 && pBook.data.invited === 1, JSON.stringify(pBook.data).slice(0, 200));
  const pAccept = await mayaC("POST", `/api/national/campaigns/${pCampId}/respond`, { accept: true });
  const pMayaView = await mayaC("GET", `/api/national/campaigns/${pCampId}`);
  check("the pilot's pick accepts and gets her code + link", pAccept.status === 200 && pAccept.data.hand.status === "picked" && pMayaView.data.fulfillment && /^MAYASOL-/.test(pMayaView.data.fulfillment.affiliateCode || "") && /pilotoasis\.example\.com\/?\?ref=MAYASOL-/.test(pMayaView.data.fulfillment.affiliateLink || ""), JSON.stringify(pMayaView.data).slice(0, 300));
  const pReports = await pilot("GET", "/api/national/reports");
  check("pilot reports carry the campaign with its pick, still no plan anywhere", pReports.status === 200 && (pReports.data.campaigns || []).some((c) => c.id === pCampId && c.picks === 1), JSON.stringify(pReports.data).slice(0, 300));

  console.log("== api: team seats ==");
  const inv = await brand("POST", "/api/national/seats", { email: "member351@fixtures.dev" });
  check("the owner invites a seat by email", inv.status === 201 && inv.data.seat.status === "invited", JSON.stringify(inv.data).slice(0, 200));
  const invDupe = await brand("POST", "/api/national/seats", { email: "member351@fixtures.dev" });
  check("a duplicate invite is refused in plain words", invDupe.status === 409, String(invDupe.status));
  const member = client();
  const msu = await member("POST", "/api/auth/register", { role: "business", scope: "national", email: "member351@fixtures.dev", password: "MemberPass!351", name: "Team Member", businessName: "Member Shell LLC", agreedTerms: true });
  check("the invitee signs up as their own (pending, unverified) account", msu.status === 200 || msu.status === 201, JSON.stringify(msu.data).slice(0, 200));
  await member("POST", "/api/auth/login", { email: "member351@fixtures.dev", password: "MemberPass!351" });
  const mInv = await member("GET", "/api/national/seats/invites");
  check("the invitation is waiting for the invitee's email, naming the brand", mInv.status === 200 && (mInv.data.invites || []).length === 1 && /Tropic Fixture/.test(mInv.data.invites[0].brand || ""), JSON.stringify(mInv.data).slice(0, 200));
  const mAcc = await member("POST", "/api/national/seats/accept", { businessId: mInv.data.invites[0].businessId });
  check("the invitee accepts and joins the team", mAcc.status === 200 && mAcc.data.ok === true, JSON.stringify(mAcc.data).slice(0, 200));
  const mMe = await member("GET", "/api/national/me");
  check("the member's /me is the OWNER's account: brand, active state, campaigns", mMe.status === 200 && mMe.data.account.seatMember === true && /Tropic Fixture/.test(mMe.data.account.brandName) && mMe.data.account.accessState === "active" && (mMe.data.campaigns || []).some((c) => c.id === campId), JSON.stringify(mMe.data.account || {}).slice(0, 300));
  const mAuth = await member("GET", "/api/auth/me");
  check("the member's own record mirrors the owner's verified mark (their header tells the truth)", !!(mAuth.data.user.business || {}).verifiedAt && (mAuth.data.user.business || {}).brandName === "Tropic Fixture", JSON.stringify((mAuth.data.user || {}).business || {}).slice(0, 200));
  const mCreate = await member("POST", "/api/national/campaigns", { title: "Member-made draft", whatYouGet: "A free trial kit", whatWeAsk: "Post 1 story", picksCount: 1, categories: ["Health & Wellness"] });
  check("the member can work: a draft they create lands on the owner's account", mCreate.status === 201, JSON.stringify(mCreate.data).slice(0, 200));
  const ownerList = await brand("GET", "/api/national/campaigns");
  check("the owner sees the member's draft in the shared list", (ownerList.data.campaigns || []).some((c) => c.id === (mCreate.data.campaign || {}).id && c.title === "Member-made draft"), JSON.stringify((ownerList.data.campaigns || []).map((c) => c.title)));
  const mInvite = await member("POST", "/api/national/seats", { email: "third@fixtures.dev" });
  check("a member cannot manage seats (owner only)", mInvite.status === 403, String(mInvite.status));
  const seatsList = await brand("GET", "/api/national/seats");
  check("the owner's seat list shows the accepted member", (seatsList.data.seats || []).some((s) => s.email === "member351@fixtures.dev" && s.status === "accepted"), JSON.stringify(seatsList.data).slice(0, 200));
  const rm = await brand("DELETE", "/api/national/seats", { email: "member351@fixtures.dev" });
  check("the owner removes the seat", rm.status === 200 && rm.data.ok === true, JSON.stringify(rm.data).slice(0, 200));
  const mMe2 = await member("GET", "/api/national/me");
  check("after removal the member is back on their own shell: no shared campaigns", mMe2.status === 200 && mMe2.data.account.seatMember === false && !(mMe2.data.campaigns || []).some((c) => c.id === campId), JSON.stringify(mMe2.data.account || {}).slice(0, 200));
  const mGone = await member("GET", `/api/national/campaigns/${campId}`);
  check("after removal the shared campaign itself is out of reach", mGone.status === 404, String(mGone.status));

  console.log("== api: fences ==");
  const mayaBook = await mayaC("POST", `/api/national/campaigns/${campId}/book-set`, { creatorIds: ["creator-b351"] });
  check("a creator cannot book a set", mayaBook.status === 403 || mayaBook.status === 404, String(mayaBook.status));
  const benMatches = await benC("GET", `/api/national/campaigns/${campId}/matches`);
  check("a creator cannot read a brand's matches", benMatches.status === 403 || benMatches.status === 404, String(benMatches.status));
} finally {
  await stopServer();
}

console.log(`\nverify-build351: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
