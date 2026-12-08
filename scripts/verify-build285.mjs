#!/usr/bin/env node
// Build -285 verification — partner admin polish fixes for the
// Pattison demo (Jeff's decisions, 2026-12-08):
//   A. ONE platform-wide creator figure for partners
//      (summary.platformCreators == GET /api/public/totals
//      creators, from platformTotals126 over the list the
//      summary already loads); no per-market creator counts
//      in any partner-rendered string.
//   B. Performance's top block falls back to the summary
//      (Wallet) figures when /me/stats reports no entered
//      deal — no more $0 / "No deal on file yet" next to a
//      Wallet that shows real accrued money.
//   C. Partner Messages empty state is partner copy, never
//      the creator/business "Apply to an offer" line.
//   D. Demo partner seed: the Sample Cafe carries the
//      subscription record the earnings engine counts, and
//      re-seeding backfills share + subscription without
//      duplicating anything; samples stay tester-fenced.
//   E. Plain words on partner surfaces: no "bench", Maggie
//      not Sig, Performance not Reports, Home not Overview,
//      explained Wallet segments, tier legend, "Still
//      counting" milestones, honest one-pager line.
//   F. SHARE STANDARD 65: new-partner defaults (Admin form,
//      create route, createPartnerUser, demo seed) are 65;
//      existing records' shares are never rewritten.
//   G. An empty partner's Home gates to the platform
//      Creators card + a fills-in panel, not a zero grid.
//   FU. Follow-up (2026-12-08): a partner who ASKS Maggie for
//      the total creator count gets that same figure, plainly;
//      per-market and attributed count asks stay refused, and
//      creator/business controls are refused exactly as before.
//
// Run: node scripts/verify-build285.mjs

import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const auth = require("../netlify/functions/lib/auth.js");
const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const PORT = 8995;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_EMAIL = "admin@signl.test";
const ADMIN_PASSWORD = "build285-admin-pass";
const PW = "fixture-pass-123";
const TS = "2026-12-01T12:00:00.000Z";

let passed = 0;
let failed = 0;
const fails = [];
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`  ok - ${name}`); }
  else { failed++; fails.push(name); console.error(`FAIL - ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

function client() {
  const jar = new Map();
  return async function call(method, p, body) {
    const headers = {};
    if (body) headers["Content-Type"] = "application/json";
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(BASE + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const sc of setCookies) {
      const pair = sc.split(";")[0];
      const i = pair.indexOf("=");
      if (i > -1) { const k = pair.slice(0, i).trim(); const v = pair.slice(i + 1).trim(); if (v) jar.set(k, v); else jar.delete(k); }
    }
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
    return { status: res.status, data, headers: res.headers };
  };
}
async function waitUp() {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`${BASE}/api/bootstrap`); if (r.ok) return true; } catch (e) { /* not up */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

console.log("== source pins ==");
const buildJs = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const routerJs = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
const sigdataJs = fs.readFileSync(path.join(root, "netlify/functions/lib/sigdata.js"), "utf8");
const seg = (src, a, b) => { const i = src.indexOf(a); if (i < 0) return ""; const j = b ? src.indexOf(b, i + a.length) : -1; return src.slice(i, j < 0 ? undefined : j); };

check("BUILD_ID is 2026.12.08-287", buildJs.includes('exports.BUILD_ID = "2026.12.08-287"'));
check("shell stamp is 2026.12.08-287 x5", (indexHtml.match(/2026\.12\.08-287/g) || []).length >= 5);
// A1
check("A1: summary carries platformCreators from platformTotals126 over the loaded list", routerJs.includes("platformCreators: platformTotals126(users).creatorsSignedUp"));
// A2/G
const homeSeg = seg(appJs, "function partnerHomeHtml", "function partnerMarketsHtml");
check("A2: Home highlights carry ONE Creators cell, sub 'Signed up'", homeSeg.includes('{ label: "Creators", sub: "Signed up", value: String(d.platformCreators) }'));
check("A2: Home keeps Businesses joined + Wallet, fourth cell is Your markets", homeSeg.includes('"Businesses joined"') && homeSeg.includes('"Wallet"') && homeSeg.includes('{ label: "Your markets"'));
check("A2/G: no 'Creators claimed'/'Creators complete' highlight anywhere in partner Home", !homeSeg.includes("Creators claimed") && !homeSeg.includes("Creators complete"));
check("G: empty partner gates to the fills-in panel, not the zero grid", homeSeg.includes("isEmpty285") && homeSeg.includes("Your share starts here"));
// A3
const mktSeg = seg(appJs, "function partnerMarketsHtml", "async function loadPartnerRace");
check("A3: Markets tiles carry no per-market creator stats", !mktSeg.includes("Creators claimed") && !mktSeg.includes(">${m.creators.complete}<") && mktSeg.includes("Businesses") && mktSeg.includes("Offers live") && mktSeg.includes("Posts live"));
check("A3: Markets next-step copy never prints creator numbers and drops 'bench'", mktSeg.includes("Creators are still finishing their profiles in") && !mktSeg.includes("are the bench") && !mktSeg.includes("The bench is forming") && !mktSeg.includes("claimed in ${m.market}, ${"));
// A4
check("A4: partnerSigLine presents the platform total plainly", seg(appJs, "function partnerSigLine", "function partnerSigCardHtml").includes("Creators: ${d.platformCreators} signed up."));
check("A4: sigdata partner facts carry platformCreators", sigdataJs.includes("platformCreators: s.platformCreators || 0"));
check("A4: partner Home chip is the platform total, not through-your-links", sigdataJs.includes('platformCreators)} ${plural(f.platformCreators, "creator")} signed up') && !seg(sigdataJs, "// Build -106 partner chips", "pilot_partner").includes("creatorsAttributed"));
check("A4: Maggie's partner money is two-decimal (no $174.5)", sigdataJs.includes('minimumFractionDigits: 2, maximumFractionDigits: 2'));
// Build -285 follow-up pins: the partner total-creators carve-out
// lives in the facts layer (detector + plain answer text), the
// privacy screen exempts ONLY that ask for partners, and the
// partner answerer serves it from the fact sheet.
check("FU: sigdata carries the total-creators detector + plain answer text", sigdataJs.includes("function isPartnerTotalCreatorsAsk") && sigdataJs.includes("function partnerTotalCreatorsText") && sigdataJs.includes("creators on Magpie."));
check("FU: the privacy screen's partner exemption is gated on the fact sheet's platformCreators", sigdataJs.includes('const partnerTotal = role === "partner" && facts && typeof facts.platformCreators === "number" && isPartnerTotalCreatorsAsk(t)'));
check("FU: answerPartner serves the total from the fact sheet", sigdataJs.includes("if (isPartnerTotalCreatorsAsk(t)) return partnerTotalCreatorsText(f);"));
// A team seat's fact sheet is built from the ORG's summary
// (partnerSummary resolves the org), so the same figure rides
// it: screen passes the total ask and the answerer answers it.
const sigdata285 = require("../netlify/functions/lib/sigdata.js");
const seatFacts285 = sigdata285.buildPartnerFacts({ summary: { partner: { name: "Org Media", markets: ["Richmond"] }, platformCreators: 42, totals: {}, earnings: {}, markets: [] }, frozenMonths: [], race: null, team: { isMember: true, orgName: "Org Media" } });
check("FU: a team seat's fact sheet answers the total question with the org figure (42)", sigdata285.sigPrivacyScreen("partner", seatFacts285, "how many creators are there") === null && sigdata285.answerFacts("partner", seatFacts285, "how many creators are there") === "There are 42 creators on Magpie.");
check("FU: the same fact sheet still refuses a per-market ask", sigdata285.sigPrivacyScreen("partner", seatFacts285, "how many creators in Richmond") !== null);
// A5 + B
check("A5: Performance Businesses-signed subtext carries no creator count", !appJs.includes('rsPl(s.creatorsAttributed || 0, "creator")} attributed'));
check("B: loadPartnerStats branches to the summary block on no_deal / no dealCards", seg(appJs, "async function loadPartnerStats", "function ptStatsPeriod").includes('s.basis === "no_deal"') && appJs.includes("function ptStatsSummaryHtml()"));
check("B: the summary block prints Wallet's own figures (share, revenue, accrued, paid)", seg(appJs, "function ptStatsSummaryHtml", "function ptStatsPeriod").includes("Subscription revenue / mo") && seg(appJs, "function ptStatsSummaryHtml", "function ptStatsHtml").includes("Accrued to you") && seg(appJs, "function ptStatsSummaryHtml", "function ptStatsHtml").includes("Paid to date"));
// C
check("C: partner Messages empty state is the partner copy", appJs.includes("No conversations yet. When a business or creator in your markets messages you, or the Magpie team writes, it lands here."));
check("C: creator/business empty states unchanged", appJs.includes("Conversations attach to a visit or an offer. Apply to an offer, or accept an invite, and the conversation lives here."));
// D + F (server)
check("D: fresh demo seed puts the counted subscription on the Sample Cafe", routerJs.includes('subscription: { status: "active", planName: "Growth" }'));
check("D: re-seed backfills share + subscription on an existing demo partner", seg(routerJs, "async function ensureDemoPartner", "// ---------- Build -67").includes("existing.partner.sharePct !== 65") && seg(routerJs, "async function ensureDemoPartner", "// ---------- Build -67").includes("cafe.business.subscription = { status: \"active\""));
check("F: demo seed share is 65", seg(routerJs, "async function ensureDemoPartner", "// ---------- Build -67").includes("sharePct: 65"));
check("F: createPartnerUser default share is 65", routerJs.includes("sharePct <= 100 ? sharePct : 65"));
check("F: admin create route default share is 65", routerJs.includes("b.sharePct === undefined ? 65 : Number(b.sharePct)"));
check("F: Admin New partner form defaults to 65", appJs.includes('id="pt-new-share" min="1" max="100" value="65"'));
// E
check("E: partner greeting says 'your creators', not 'your bench'", homeSeg.includes("Your markets, your creators, your share"));
check("E: Creators tab sub + legend in plain words with the real tier bands", seg(appJs, "function partnerCreatorsHtml", "function partnerBusinessesHtml").includes("The creators your links brought in") && seg(appJs, "function partnerCreatorsHtml", "function partnerBusinessesHtml").includes("Neighbors 500 to 2,000, Locals 2,000 to 15,000, Headliners 15,000 and up"));
check("E: partner Help button says Open Maggie", seg(appJs, "function partnerHelpHtml", "// Shared in-app notifications").includes("Open Maggie"));
check("E: Performance head reads Performance, nav label maps Performance -> Performance", seg(appJs, "function partnerPerformanceHtml", "function partnerEarningsHtml").includes('wsHead("Performance"') && appJs.includes('Performance: "Performance"'));
check("E: partner rail first stop is Home, not Overview", seg(appJs, 'if (u.role === "partner" && !state.pilotScopeId) {\n    return [\n      { icon: "home"', '{ icon: "pin", label: "Markets"').includes('label: "Home", tab: "Home"'));
check("E: Wallet segments are Accruing / Paid & packs with a plain explanation each", appJs.includes('{ label: "Accruing"') && appJs.includes('{ label: "Paid & packs"') && appJs.includes("your share building up from the subscriptions on file"));
check("E: null milestone prints 'Still counting'; post label is proper case/plural", seg(appJs, "function partnerPerformanceHtml", "function partnerEarningsHtml").includes('"Still counting"') && seg(appJs, "function partnerPerformanceHtml", "function partnerEarningsHtml").includes('post${m.posts === 1 ? "" : "s"}'));
check("E: Links one-pager line is the honest standing line only", appJs.includes("Want the partner one-pager for your team? Ask the Magpie team for the current copy any time: hello@magpielocal.com.") && !appJs.includes("The partner one-pager lives here as soon as it is published."));

console.log("== seeded store ==");
const DB = path.join(os.tmpdir(), `signl-verify-build285-${Date.now()}.json`);
function pwUser(partial) {
  const { salt, hash } = auth.hashPassword(PW);
  return { status: "approved", tester: false, market: "Virginia Beach", createdAt: TS, updatedAt: TS, reviewedAt: TS, termsVersion: "2026-10-19", termsAcceptedAt: TS, creator: null, business: null, partner: null, passwordSalt: salt, passwordHash: hash, ...partial };
}
const seed = {};
const partnerA = pwUser({ id: "partner-a-285", role: "partner", email: "partnera285@fixtures.dev", name: "Ann Acme", partner: { name: "Acme Media", type: "media", contactName: "Ann Acme", code: "acme-media", markets: ["Virginia Beach", "Richmond"], sharePct: 50, status: "active", agreementStatus: "unsigned", demo: false, createdAt: TS } });
const partnerB = pwUser({ id: "partner-b-285", role: "partner", email: "partnerb285@fixtures.dev", name: "Ben Beta", partner: { name: "Beta Profile", type: "profile", contactName: "Ben Beta", code: "beta-profile", markets: ["Virginia Beach"], sharePct: 60, status: "active", agreementStatus: "unsigned", demo: false, createdAt: TS } });
// Pre-existing demo partner in the OLD seed shape (share 60, no
// subscription on its Sample Cafe) — the re-seed must backfill.
const demoPartner = pwUser({ id: "partner-demo-285", role: "partner", email: "jeff+partnerdemo@magpielocal.com", name: "Demo Partner", partner: { name: "Demo Media Group", type: "media", contactName: "Demo Partner", code: "demo", markets: ["Virginia Beach"], sharePct: 60, status: "active", agreementStatus: "unsigned", demo: true, createdAt: TS } });
const demoCafe = pwUser({ id: "biz-demo-cafe-285", role: "business", email: "samplecafe@sample.signl.demo", name: "Sample Cafe Owner", tester: true, signupSource: "partner-demo", business: { businessName: "Sample Cafe", category: "Coffee & Bakery", plan: "growth", planName: "Growth", planPriceMonthly: 349, accessState: "active", subscription: null } });
const creator1 = pwUser({ id: "creator-1-285", role: "creator", email: "acmeclaimed@fixtures.dev", name: "Acme Claimed", signupSource: "partner-acme-media", creator: { handle: "acmeclaimed", totalAudience: 3000, audienceStack: { instagram: 3000 }, tierBand: "Locals", localAudiencePct: 45, profileComplete: false } });
const creator2 = pwUser({ id: "creator-2-285", role: "creator", email: "plain@fixtures.dev", name: "Plain Creator", status: "pending", creator: { handle: "plaincreator", totalAudience: 900, audienceStack: { instagram: 900 }, tierBand: "Neighbors", localAudiencePct: 50, profileComplete: false } });
const creatorTester = pwUser({ id: "creator-t-285", role: "creator", email: "tester@fixtures.dev", name: "Tester Creator", tester: true, creator: { handle: "testercreator", totalAudience: 5000, audienceStack: { instagram: 5000 }, tierBand: "Locals", localAudiencePct: 50, profileComplete: true } });
const bizA = pwUser({ id: "biz-a-285", role: "business", email: "acmebiz@fixtures.dev", name: "Acme Biz Owner", signupSource: "partner-acme-media", business: { businessName: "Acme Attributed Cafe", category: "Coffee & Bakery", plan: "growth", planName: "Growth", planPriceMonthly: 349, accessState: "active", subscription: { status: "active", planName: "Growth" } } });
for (const u of [partnerA, partnerB, demoPartner, demoCafe, creator1, creator2, creatorTester, bizA]) {
  seed[`user:${u.id}`] = u;
  seed[`email:${u.email}`] = { userId: u.id };
}
fs.writeFileSync(DB, JSON.stringify(seed));

const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], {
  cwd: root,
  env: { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, ADMIN_EMAIL, ADMIN_PASSWORD, APP_URL: BASE, SIGNL_TEST_ALLOW_BUSINESS: "1", SIGNL_MAIL_STUB: "1" },
  stdio: ["ignore", "pipe", "pipe"],
});
server.stderr.on("data", (d) => process.stderr.write("[server] " + d));

try {
  check("dev server comes up", await waitUp());
  const admin = client();
  const al = await admin("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  check("admin logs in", al.status === 200, JSON.stringify(al.data).slice(0, 200));

  const a = client();
  await a("POST", "/api/auth/login", { email: "partnera285@fixtures.dev", password: PW });
  const sum = await a("GET", "/api/partner/summary");
  check("partner A summary returns 200", sum.status === 200, JSON.stringify(sum.data).slice(0, 200));
  const totals = await a("GET", "/api/public/totals");
  check("A1: summary.platformCreators equals GET /api/public/totals creators", sum.data.platformCreators === totals.data.creators, `summary=${sum.data.platformCreators} public=${totals.data.creators}`);
  check("A1: the figure counts approved+pending non-tester creators only (2)", sum.data.platformCreators === 2, String(sum.data.platformCreators));
  check("A1/B: A earnings are the share-only Wallet figures (50% of $349)", sum.data.earnings && sum.data.earnings.basis === "share_only" && sum.data.earnings.monthlyRevenue === 349 && sum.data.earnings.accruedTotal === 174.5, JSON.stringify(sum.data.earnings));
  check("A3: Markets payload still carries what the tiles need (businesses/offers/posts per market)", Array.isArray(sum.data.markets) && sum.data.markets.length === 2 && sum.data.markets[0].businesses.applied === 1 && typeof sum.data.markets[0].offersLive === "number" && typeof sum.data.markets[0].postsLive === "number", JSON.stringify(sum.data.markets));
  const stats = await a("GET", "/api/me/stats?period=all");
  check("B: /me/stats for A reports no entered deal (the client fallback condition)", stats.data.stats && stats.data.stats.basis === "no_deal" && !(stats.data.stats.dealCards || []).length, JSON.stringify(stats.data.stats && stats.data.stats.basis));
  check("B: so Performance renders the summary block — its money equals the Wallet's ($174.50 accrued, not $0)", sum.data.earnings.accruedTotal === 174.5 && sum.data.earnings.paidTotal === 0);
  const qr = await a("GET", "/api/partner/qr?kind=creator&market=Richmond");
  check("E/QR: partner QR returns an SVG on this deployment (deps present)", qr.status === 200 && String(qr.headers.get("content-type") || "").includes("image/svg+xml"), String(qr.status));

  // Build -285 follow-up (Jeff, 2026-12-08): Maggie answers a
  // partner's TOTAL creator question with the same figure the
  // Home shows; every scoped count ask stays refused, and no
  // other role's screen moves.
  const STEM = "I only see your own";
  const totAsk = await a("POST", "/api/sig/ask", { q: "how many creators are there in total" });
  check("FU1: partner asks the total -> the exact platformCreators figure, plainly", totAsk.status === 200 && totAsk.data.text === `There are ${sum.data.platformCreators} creators on Magpie.`, JSON.stringify(totAsk.data).slice(0, 220));
  check("FU1: that figure equals GET /api/public/totals creators", sum.data.platformCreators === totals.data.creators && (totAsk.data.text || "").includes(String(totals.data.creators)), `text=${totAsk.data.text} totals=${totals.data.creators}`);
  const totAsk2 = await a("POST", "/api/sig/ask", { q: "how many creators on Magpie" });
  check("FU1: the 'on Magpie' phrasing answers the same plain total", totAsk2.status === 200 && totAsk2.data.text === totAsk.data.text, JSON.stringify(totAsk2.data).slice(0, 220));
  const mktAsk = await a("POST", "/api/sig/ask", { q: "how many creators in Richmond" });
  check("FU2: partner asks a per-market creator count -> still refused, no per-market number", mktAsk.status === 200 && (mktAsk.data.text || "").includes(STEM) && !(mktAsk.data.text || "").includes("There are"), JSON.stringify(mktAsk.data).slice(0, 220));
  const attrAsk = await a("POST", "/api/sig/ask", { q: "how many creators did I bring" });
  check("FU3: partner asks an attributed creator count -> still refused", attrAsk.status === 200 && (attrAsk.data.text || "").includes(STEM), JSON.stringify(attrAsk.data).slice(0, 220));
  const crCtl = client();
  await crCtl("POST", "/api/auth/login", { email: "acmeclaimed@fixtures.dev", password: PW });
  const crAsk = await crCtl("POST", "/api/sig/ask", { q: "how many creators are there in total" });
  check("FU4: creator-role control — the same total question is still refused, as before", crAsk.status === 200 && (crAsk.data.text || "").includes(STEM) && !(crAsk.data.text || "").includes("There are"), JSON.stringify(crAsk.data).slice(0, 220));
  const bizCtl = client();
  await bizCtl("POST", "/api/auth/login", { email: "acmebiz@fixtures.dev", password: PW });
  const bizAsk = await bizCtl("POST", "/api/sig/ask", { q: "how many creators are there in total" });
  check("FU4: business-role control — the same total question is still refused, as before", bizAsk.status === 200 && (bizAsk.data.text || "").includes(STEM) && !(bizAsk.data.text || "").includes("There are"), JSON.stringify(bizAsk.data).slice(0, 220));

  // F: create defaults — omitted share becomes 65; an explicit
  // share is honored untouched.
  const madeDefault = await admin("POST", "/api/admin/partners", { name: "Gamma Media Group", type: "media", contactName: "Gail Gamma", email: "gamma285@fixtures.dev", markets: ["Nashville"] });
  check("F: admin create with no sharePct defaults to 65", madeDefault.status === 201 && madeDefault.data.partner && madeDefault.data.partner.sharePct === 65, JSON.stringify(madeDefault.data).slice(0, 250));
  const made45 = await admin("POST", "/api/admin/partners", { name: "Delta Media Group", type: "media", contactName: "Dan Delta", email: "delta285@fixtures.dev", markets: ["Nashville"], sharePct: 45 });
  check("F: an explicitly entered share is kept as entered (45, not rewritten)", made45.status === 201 && made45.data.partner && made45.data.partner.sharePct === 45, JSON.stringify(made45.data).slice(0, 250));
  const bSum = await (async () => { const b = client(); await b("POST", "/api/auth/login", { email: "partnerb285@fixtures.dev", password: PW }); return b("GET", "/api/partner/summary"); })();
  check("F: the pre-existing partner B record keeps its own 60% share", bSum.data.earnings && bSum.data.earnings.sharePct === 60, JSON.stringify(bSum.data.earnings));

  // D: re-seed backfills the old-shape demo partner.
  const demo1 = await admin("POST", "/api/admin/partners/demo");
  check("D: re-seed of the existing demo partner succeeds, creates nothing new", demo1.status === 200 && demo1.data.created === false && demo1.data.partner && demo1.data.partner.demo === true, JSON.stringify(demo1.data).slice(0, 250));
  check("D/F: backfill moved the demo share to 65", demo1.data.partner && demo1.data.partner.sharePct === 65, JSON.stringify(demo1.data.partner && demo1.data.partner.sharePct));
  let dbNow = JSON.parse(fs.readFileSync(DB, "utf8"));
  const cafes1 = Object.values(dbNow).filter((u) => u && u.role === "business" && u.business && u.business.businessName === "Sample Cafe");
  check("D: exactly one Sample Cafe exists after re-seed", cafes1.length === 1, String(cafes1.length));
  check("D: the Sample Cafe now carries the counted subscription", cafes1.length === 1 && cafes1[0].business.subscription && cafes1[0].business.subscription.status === "active", JSON.stringify(cafes1[0] && cafes1[0].business.subscription));
  const demo2 = await admin("POST", "/api/admin/partners/demo");
  dbNow = JSON.parse(fs.readFileSync(DB, "utf8"));
  const cafes2 = Object.values(dbNow).filter((u) => u && u.role === "business" && u.business && u.business.businessName === "Sample Cafe");
  const demos2 = Object.values(dbNow).filter((u) => u && u.role === "partner" && u.partner && u.partner.demo);
  check("D: a second re-seed still duplicates nothing (1 cafe, 1 demo partner)", demo2.data.created === false && cafes2.length === 1 && demos2.length === 1, `cafes=${cafes2.length} demos=${demos2.length}`);

  // D: the demo partner's own summary shows the earnings story.
  const demoClient = client();
  await demoClient("POST", "/api/auth/login", { email: "jeff+partnerdemo@magpielocal.com", password: PW });
  const demoSum = await demoClient("GET", "/api/partner/summary");
  check("D: demo Wallet accrues — 65% of the Sample Cafe's $349 = $226.85", demoSum.data.earnings && demoSum.data.earnings.monthlyRevenue === 349 && demoSum.data.earnings.accruedTotal === 226.85, JSON.stringify(demoSum.data.earnings));
  check("D: demo samples stay fenced — platform total still 2 after seeding", demoSum.data.platformCreators === 2, String(demoSum.data.platformCreators));
  const sumAfter = await a("GET", "/api/partner/summary");
  const aHandles = (sumAfter.data.creators && sumAfter.data.creators.roster || []).map((r) => r.handle);
  check("D: demo samples never enter a real partner's roster", !aHandles.some((h) => String(h).startsWith("sample")), JSON.stringify(aHandles));
} catch (e) {
  failed += 1;
  fails.push("suite crashed: " + (e && e.message));
  console.error(e);
} finally {
  try { server.kill(); } catch (e) { /* already down */ }
  try { fs.unlinkSync(DB); } catch (e) { /* temp */ }
}

console.log(`\nverify-build285: ${passed} passed, ${failed} failed`);
if (fails.length) console.log("Failures:", fails.join(" | "));
process.exit(failed ? 1 : 0);
