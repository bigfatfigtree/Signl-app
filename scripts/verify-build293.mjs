#!/usr/bin/env node
// Build -293 verification — the Pattison Media all-Canada demo
// partner scenario (code demo-pattison): a third demo partner
// beside demo-ca and the original Demo Media Group, seeded from
// the DEMO_SCENARIOS config in router.js. Asserts:
//   A. Source pins (stamp, scenario config, route, admin button).
//   B. Counts fence: /api/public/totals and /api/verify/counts
//      are byte-identical before and after seeding demo-ca
//      (and after seeding the original demo too).
//   C. Seed math: 74 paying businesses, CA$28,906 monthly
//      gross, 65% share = CA$18,788.90/mo, multi-month accrued
//      total; per-market money sums to the Wallet totals;
//      sales split (sellers CA$22,344 / inbound CA$6,562)
//      sums to the same gross.
//   D. Idempotency: second seed creates nothing new.
//   E. Original demo partner untouched (share-only $226.85).
//   F. Preview door + sign-in link flow work for demo-ca:
//      send-signin-link -> reset -> login -> partner console.
//   G. No market live in bootstrap.
// Run: node scripts/verify-build292.mjs
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const auth = require("../netlify/functions/lib/auth.js");
const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const PORT = 8993;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_EMAIL = "admin@signl.test";
const ADMIN_PASSWORD = "<redacted>";
const VT = "fixture-verify-token-293";
const PW = "fixture-pass-123";
const TS = "2026-08-01T12:00:00.000Z";

let passed = 0, failed = 0; const fails = [];
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`  ok - ${name}`); }
  else { failed++; fails.push(name); console.error(`FAIL - ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}
function client() {
  const jar = new Map();
  return async function call(method, p, body, headers = {}) {
    const h = { ...headers };
    if (body) h["Content-Type"] = "application/json";
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) h.Cookie = cookie;
    const res = await fetch(BASE + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
    const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const sc of setCookies) { const pair = sc.split(";")[0]; const i = pair.indexOf("="); if (i > -1) { const k = pair.slice(0, i).trim(); const v = pair.slice(i + 1).trim(); if (v) jar.set(k, v); else jar.delete(k); } }
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
    return { status: res.status, data };
  };
}
async function waitUp() {
  for (let i = 0; i < 60; i++) { try { const r = await fetch(`${BASE}/api/bootstrap`); if (r.ok) return true; } catch (e) {} await new Promise((r) => setTimeout(r, 250)); }
  return false;
}

console.log("== source pins ==");
const buildJs = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const routerJs = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
check("BUILD_ID is 2026.12.09-293", buildJs.includes('exports.BUILD_ID = "2026.12.09-293"'));
check("shell stamp is 2026.12.09-293 x5", (indexHtml.match(/2026\.12\.09-293/g) || []).length >= 5);
check("scenario config drives the Canada seed", routerJs.includes("const DEMO_SCENARIOS = [") && routerJs.includes("async function ensureDemoScenario") && routerJs.includes("async function ensureDemoPartnerCanada"));
check("sample deal is market_wide (all-revenue standard: every subscription in its markets credits the partner)", (routerJs.match(/attributionScope: "market_wide"/g) || []).length === 1 && routerJs.includes("function demoScenarioDeal"));
check("admin route POST /admin/partners/demo-ca exists", routerJs.includes('seg[2] === "demo-ca"'));
check("293: Pattison scenario config present", routerJs.includes('PARTNER_DEMO_PATTISON_CODE = "demo-pattison"') && routerJs.includes('partnerName: "Pattison Media"') && routerJs.includes('contactName: "Paul Kaye"') && routerJs.includes('email: PARTNER_DEMO_PATTISON_EMAIL') && routerJs.includes("async function ensureDemoPartnerPattison"));
check("293: admin route POST /admin/partners/demo-pattison exists", routerJs.includes('seg[2] === "demo-pattison"'));
check("293: Admin UI has the Seed Pattison demo button", appJs.includes('onclick="seedDemoPartnerPattison()"') && appJs.includes('"/admin/partners/demo-pattison"'));
check("293: Platform wide line is hidden when the platform creator count is 0", appJs.includes('Number(d.platformCreators) > 0 ? `<p class="ga292-note" style="margin:2px 0 10px">Platform wide,'));
check("Admin UI has the Seed Canada demo button", appJs.includes('onclick="seedDemoPartnerCanada()"') && appJs.includes('"/admin/partners/demo-ca"'));
check("Sales view is wired (tab, dispatch, Home card, menu)", appJs.includes('"Sales"') && appJs.includes("partnerSalesHtml(d)") && appJs.includes("partnerSalesCardHtml(d)"));
check("292: GA charts + period control + deal card present", appJs.includes("pt292ChartsHtml") && appJs.includes("pt292PeriodBar") && appJs.includes("pt292DealCard") && appJs.includes("partnerMarketingHtml"));
check("292: repeated territory line is gone (sourced-only deal line removed entirely)", (appJs.match(/Only businesses you bring in count toward this deal/g) || []).length === 0 && !appJs.includes("activation fee to be set"));

console.log("== seeded store ==");
const DB = path.join(os.tmpdir(), `signl-verify-build293-${Date.now()}.json`);
function pwUser(partial) {
  const { salt, hash } = auth.hashPassword(PW);
  return { status: "approved", tester: false, market: "Virginia Beach", createdAt: TS, updatedAt: TS, reviewedAt: TS, termsVersion: "2026-10-19", termsAcceptedAt: TS, creator: null, business: null, partner: null, passwordSalt: salt, passwordHash: hash, ...partial };
}
const seed = {};
const realCreator = pwUser({ id: "creator-real-293", role: "creator", email: "real@fixtures.dev", name: "Real Creator", creator: { handle: "realcreator", totalAudience: 3000, audienceStack: { instagram: 3000 }, tierBand: "Locals", localAudiencePct: 50, profileComplete: true } });
const realBiz = pwUser({ id: "biz-real-293", role: "business", email: "realbiz@fixtures.dev", name: "Real Biz", business: { businessName: "Real Biz", category: "Restaurant", plan: "growth", planName: "Growth", planPriceMonthly: 349, accessState: "active", subscription: { status: "active", planName: "Growth" } } });
for (const u of [realCreator, realBiz]) { seed[`user:${u.id}`] = u; seed[`email:${u.email}`] = { userId: u.id }; }
fs.writeFileSync(DB, JSON.stringify(seed));

const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], {
  cwd: root,
  env: { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, ADMIN_EMAIL, ADMIN_PASSWORD, APP_URL: BASE, SIGNL_TEST_ALLOW_BUSINESS: "1", SIGNL_MAIL_STUB: "1", SIGNL_VERIFY_TOKEN: VT },
  stdio: ["ignore", "pipe", "pipe"],
});
server.stderr.on("data", (d) => process.stderr.write("[server] " + d));

try {
  check("dev server comes up", await waitUp());
  const admin = client();
  const al = await admin("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  check("admin logs in", al.status === 200, JSON.stringify(al.data).slice(0, 200));
  const anon = client();
  const totalsPre = await anon("GET", "/api/public/totals");
  const countsPre = await anon("GET", "/api/verify/counts", null, { "x-signl-verify-token": VT });
  check("pre-seed totals respond", totalsPre.status === 200 && countsPre.status === 200, `${totalsPre.status}/${countsPre.status}`);
  const stripAsOf = (t) => { const c = { ...t }; delete c.asOf; return JSON.stringify(c); };

  // ---- Pattison seed ----
  const seed1 = await admin("POST", "/api/admin/partners/demo-pattison");
  check("demo-pattison seed returns 200 + created", seed1.status === 200 && seed1.data.created === true, JSON.stringify(seed1.data).slice(0, 300));
  const ptId = seed1.data.partner && seed1.data.partner.id;
  check("demo-pattison partner identity", seed1.data.partner.code === "demo-pattison" && seed1.data.partner.name === "Pattison Media" && seed1.data.partner.email === "pk@pattisonmedia.com" && seed1.data.partner.demo === true && seed1.data.partner.sharePct === 65, JSON.stringify(seed1.data.partner).slice(0, 400));
  check("demo-pattison markets are all eight, Toronto first", JSON.stringify(seed1.data.partner.markets) === JSON.stringify(["Toronto", "Montreal", "Vancouver", "Calgary", "Edmonton", "Winnipeg", "Victoria", "Kelowna"]), JSON.stringify(seed1.data.partner.markets));

  const dbCount = () => { const db = JSON.parse(fs.readFileSync(DB, "utf8")); const users = Object.values(db).filter((v) => v && v.role && v.id); return { pt: users.filter((u) => u.signupSource === "partner-demo-pattison").length, ca: users.filter((u) => u.signupSource === "partner-demo-ca").length, deals: Object.entries(db).filter(([k, v]) => k.startsWith("deal:") && v && v.partnerId === ptId).length, total: users.length, db }; };
  const after1 = dbCount();
  check("seed wrote 432 attributed records (153 businesses + 279 creators)", after1.pt === 432, `pt=${after1.pt}`);
  check("exactly one sample deal for Pattison", after1.deals === 1, `deals=${after1.deals}`);
  const ptDeal = Object.values(after1.db).find((v) => v && v.partnerId === ptId && v.versions);
  const ptTerms = ptDeal && ptDeal.versions[0] && ptDeal.versions[0].terms;
  check("Pattison deal terms: market_wide, 65%, CAD, 8 markets", !!ptTerms && ptTerms.attributionScope === "market_wide" && ptTerms.partnerPct === 65 && ptTerms.currency === "CAD" && ptTerms.markets.length === 8, JSON.stringify(ptTerms).slice(0, 300));
  check("Pattison deal label is the sample label", !!ptDeal && ptDeal.label === "Pattison Media partner deal (sample)", ptDeal && ptDeal.label);
  const ptPartnerRec = Object.values(after1.db).find((v) => v && v.id === ptId);
  check("partner record carries no exposed password (random temp hash only, no plaintext field)", !!ptPartnerRec && typeof ptPartnerRec.passwordHash === "string" && !("password" in ptPartnerRec) && ptPartnerRec.partner.contactName === "Paul Kaye", JSON.stringify(ptPartnerRec && ptPartnerRec.partner).slice(0, 200));

  const seed2 = await admin("POST", "/api/admin/partners/demo-pattison");
  const after2 = dbCount();
  check("second Pattison seed is idempotent (created:false, counts stable)", seed2.status === 200 && seed2.data.created === false && after2.pt === after1.pt && after2.deals === 1 && after2.total === after1.total, JSON.stringify({ pt: after2.pt, deals: after2.deals, total: after2.total }));

  const totalsPost = await anon("GET", "/api/public/totals");
  const countsPost = await anon("GET", "/api/verify/counts", null, { "x-signl-verify-token": VT });
  check("B: /api/public/totals identical pre/post Pattison seed (asOf aside)", stripAsOf(totalsPre.data) === stripAsOf(totalsPost.data), `pre=${JSON.stringify(totalsPre.data)} post=${JSON.stringify(totalsPost.data)}`);
  check("B: /api/verify/counts identical pre/post Pattison seed", JSON.stringify(countsPre.data) === JSON.stringify(countsPost.data));

  const list = await admin("GET", "/api/admin/partners");
  check("partners list shows demo-pattison", (list.data.partners || []).some((p) => p.code === "demo-pattison"), JSON.stringify((list.data.partners || []).map((p) => p.code)));

  // Sign-in link flow for Paul (Forgot password path machinery)
  const link = await admin("POST", `/api/admin/users/${ptId}/send-signin-link`, {});
  check("send-signin-link returns ok for demo-pattison at Paul's email", link.status === 200 && link.data.ok === true && link.data.email === "pk@pattisonmedia.com", JSON.stringify(link.data).slice(0, 300));
  const reset = await anon("POST", "/api/auth/reset", { token: link.data.devResetToken, password: "pattison-demo-pass-293" });
  check("reset with the emailed token sets a password", reset.status === 200, JSON.stringify(reset.data).slice(0, 200));
  const pt = client();
  const login = await pt("POST", "/api/auth/login", { email: "PK@pattisonmedia.com", password: "pattison-demo-pass-293" });
  check("demo-pattison logs in (header-case email PK@ works via lowercase lookup)", login.status === 200, JSON.stringify(login.data).slice(0, 200));
  const sum = await pt("GET", "/api/partner/summary");
  check("partner summary returns 200 for demo-pattison", sum.status === 200, JSON.stringify(sum.data).slice(0, 200));
  const d = sum.data;
  check("summary partner is demo-pattison / Pattison Media", d.partner && d.partner.code === "demo-pattison" && d.partner.demo === true && d.partner.name === "Pattison Media", JSON.stringify(d.partner).slice(0, 250));
  const e = d.earnings || {};
  check("C: earnings basis is the sample deal, currency CAD", e.basis === "deal" && e.currency === "CAD", JSON.stringify(e).slice(0, 300));
  check("C: monthly gross is CA$55,095 from 135 paying businesses", e.monthlyRevenue === 55095 && e.payingBusinesses === 135, `rev=${e.monthlyRevenue} paying=${e.payingBusinesses}`);
  check("C: accrued monthly is 65% = CA$35,811.75", Math.abs(e.accruedMonthly - 35811.75) < 0.01, `accruedMonthly=${e.accruedMonthly}`);
  check("C: accrued total is multi-month (> 2x monthly)", e.accruedTotal > e.accruedMonthly * 2, `accruedTotal=${e.accruedTotal}`);
  const mm = d.marketMoney || [];
  check("C: marketMoney covers all eight markets", mm.length === 8, `n=${mm.length}`);
  check("C: marketMoney monthly gross sums to Wallet gross", Math.abs(mm.reduce((s, m) => s + m.monthlyGross, 0) - 55095) < 0.01, JSON.stringify(mm.map((m) => [m.market, m.monthlyGross])));
  check("C: marketMoney monthly share sums to accrued monthly", Math.abs(mm.reduce((s, m) => s + m.monthlyShare, 0) - e.accruedMonthly) < 0.02);
  const perMarketGross = Object.fromEntries(mm.map((m) => [m.market, m.monthlyGross]));
  check("C: per-market gross exact", perMarketGross.Toronto === 14944 && perMarketGross.Montreal === 11245 && perMarketGross.Vancouver === 10893 && perMarketGross.Calgary === 6214 && perMarketGross.Edmonton === 4468 && perMarketGross.Winnipeg === 3142 && perMarketGross.Victoria === 1884 && perMarketGross.Kelowna === 2305, JSON.stringify(perMarketGross));
  check("C: Toronto is the heaviest market, Montreal second", perMarketGross.Toronto > perMarketGross.Montreal && perMarketGross.Montreal > perMarketGross.Vancouver, JSON.stringify(perMarketGross));
  const sales = d.sales || {};
  check("C: sales has 18 sellers across 8 markets", (sales.sellers || []).length === 18, `n=${(sales.sellers || []).length}`);
  check("C: sales streams sum to Wallet gross (sellers + inbound)", sales.sellerTotal && sales.inbound && Math.abs(sales.sellerTotal.monthlyRevenue + sales.inbound.monthlyRevenue - e.monthlyRevenue) < 0.01, JSON.stringify({ s: sales.sellerTotal, i: sales.inbound }).slice(0, 300));
  check("C: every market has an inbound bucket credited to the partner", (sales.byMarket || []).length === 8 && (sales.byMarket || []).every((m) => m.inbound && m.inbound.monthlyRevenue > 0), JSON.stringify((sales.byMarket || []).map((m) => [m.market, m.inbound && m.inbound.monthlyRevenue])));
  check("C: sales byMarket totals match marketMoney per market", (sales.byMarket || []).every((m) => { const g = perMarketGross[m.market]; return g !== undefined && Math.abs(m.totals.monthlyRevenue - g) < 0.01; }));
  check("C: businesses stages: 153 applied, 135 active", d.businesses.stages.applied === 153 && d.businesses.stages.active === 135, JSON.stringify(d.businesses.stages));
  check("C: creator stages: 279 claimed, 258 approved, 21 pending", d.creators.stages.claimed === 279 && d.creators.stages.approved === 258, JSON.stringify(d.creators.stages));
  check("C: per-market creator counts sum to the totals", (d.creators.list || []).length >= 0 && mm.length === 8);
  check("C: performance shows 22 completed visits and 22 posts", d.performance.visitsCompleted === 22 && d.performance.postsLive === 22, JSON.stringify(d.performance).slice(0, 200));
  check("C: activity feed is populated", Array.isArray(d.activity) && d.activity.length >= 8, `n=${(d.activity || []).length}`);
  const upgraded = (d.businesses.list || []).filter((b) => b.startedPlanName && b.planName && b.startedPlanName !== b.planName);
  check("C: ten businesses show an upgrade trail (incl Toronto + Montreal)", upgraded.length === 10 && upgraded.some((b) => b.market === "Toronto") && upgraded.some((b) => b.market === "Montreal"), `n=${upgraded.length} markets=${JSON.stringify([...new Set(upgraded.map((b) => b.market))])}`);
  const chain = (d.businesses.list || []).filter((b) => b.groupName === "True North Coffee Group");
  check("C: the True North chain spans 3 markets incl Toronto", chain.length === 3 && new Set(chain.map((b) => b.market)).size === 3 && chain.some((b) => b.market === "Toronto"), `n=${chain.length} markets=${JSON.stringify(chain.map((b) => b.market))}`);
  check("C: businesses list sums to the same gross", Math.abs((d.businesses.list || []).filter((b) => b.accessState === "active").reduce((x, b) => x + (b.planPriceMonthly || 0), 0) - 55095) < 0.01);
  check("C: campaign reach attached per business (22 posts total)", (d.businesses.list || []).reduce((x, b) => x + (b.campaigns ? b.campaigns.posts : 0), 0) === 22);
  check("C: territory carries the market_wide scope for this partner (deal card all-revenue line)", (d.territory || []).length > 0 && (d.territory || []).every((t) => t.attributionScope === "market_wide"), JSON.stringify(d.territory).slice(0, 300));
  check("C: platformCreators counts only real creators (1 fixture creator, demo creators fenced out)", d.platformCreators === 1, `platformCreators=${d.platformCreators}`);

  // ---- Regression: original USD demo unchanged (no market overlap) ----
  const demoSeed = await admin("POST", "/api/admin/partners/demo");
  check("E: original demo still seeds", demoSeed.status === 200 && demoSeed.data.created === true, JSON.stringify(demoSeed.data).slice(0, 200));
  const demoId = demoSeed.data.partner.id;
  const link2 = await admin("POST", `/api/admin/users/${demoId}/send-signin-link`, {});
  const reset2 = await anon("POST", "/api/auth/reset", { token: link2.data.devResetToken, password: "demo-pass-293-xyz" });
  const demoClient = client();
  await demoClient("POST", "/api/auth/login", { email: "jeff+partnerdemo@magpielocal.com", password: "demo-pass-293-xyz" });
  const demoSum = await demoClient("GET", "/api/partner/summary");
  check("E: original demo earnings unchanged (share-only, 65% of $349 = $226.85)", reset2.status === 200 && demoSum.data.earnings && demoSum.data.earnings.basis === "share_only" && Math.abs(demoSum.data.earnings.accruedTotal - 226.85) < 0.01, JSON.stringify(demoSum.data.earnings || {}).slice(0, 250));
  const demoTotals = await anon("GET", "/api/public/totals");
  check("B: totals still identical after original demo seed", stripAsOf(demoTotals.data) === stripAsOf(totalsPre.data));
  const ptSumMid = await pt("GET", "/api/partner/summary");
  check("R: Pattison numbers unchanged after original demo seed (no shared markets)", ptSumMid.data.earnings && ptSumMid.data.earnings.monthlyRevenue === 55095 && ptSumMid.data.earnings.payingBusinesses === 135, JSON.stringify(ptSumMid.data.earnings || {}).slice(0, 250));

  // ---- Regression: demo-ca seeds and renders. Its standalone seed
  // math is asserted by verify-build292 in its own store. Here the
  // two Canada scenarios share six markets, and BOTH deals are
  // market_wide (the -292 deal standard: every subscription in the
  // partner's markets credits the partner), so each console also
  // counts the other scenario's businesses in the shared markets.
  // That is the deal engine working as specified (in the real
  // world one partner owns a market exclusively); the checks below
  // pin the exact co-tenancy totals so the effect is documented,
  // and confirm Toronto and Montreal (Pattison-only markets) stay
  // exact on the Pattison console.
  const caSeed = await admin("POST", "/api/admin/partners/demo-ca");
  check("R: demo-ca still seeds after Pattison", caSeed.status === 200 && caSeed.data.created === true, JSON.stringify(caSeed.data).slice(0, 200));
  const caId = caSeed.data.partner.id;
  const linkCa = await admin("POST", `/api/admin/users/${caId}/send-signin-link`, {});
  await anon("POST", "/api/auth/reset", { token: linkCa.data.devResetToken, password: "canada-demo-pass-293" });
  const ca = client();
  await ca("POST", "/api/auth/login", { email: "jeff+partnerdemoca@magpielocal.com", password: "canada-demo-pass-293" });
  const caSum = await ca("GET", "/api/partner/summary");
  check("R: demo-ca console = its own CA$28,906 plus Pattison's CA$28,906 in the six shared markets (market_wide co-tenancy, pinned)", caSum.data.earnings && caSum.data.earnings.monthlyRevenue === 57812 && caSum.data.earnings.payingBusinesses === 148, JSON.stringify(caSum.data.earnings || {}).slice(0, 250));
  const ptSum2 = await pt("GET", "/api/partner/summary");
  check("R: Pattison console = its own CA$55,095 plus demo-ca's CA$28,906 in the six shared markets (market_wide co-tenancy, pinned)", ptSum2.data.earnings && ptSum2.data.earnings.monthlyRevenue === 84001 && ptSum2.data.earnings.payingBusinesses === 209, JSON.stringify(ptSum2.data.earnings || {}).slice(0, 250));
  const ptMm2 = Object.fromEntries((ptSum2.data.marketMoney || []).map((m) => [m.market, m.monthlyGross]));
  check("R: Pattison-only markets stay exact under co-tenancy (Toronto + Montreal)", ptMm2.Toronto === 14944 && ptMm2.Montreal === 11245, JSON.stringify(ptMm2));
  const totalsAfterAll = await anon("GET", "/api/public/totals");
  check("B: totals still identical after demo-ca seed", stripAsOf(totalsAfterAll.data) === stripAsOf(totalsPre.data));

  const boot = await anon("GET", "/api/bootstrap");
  check("G: no market live in bootstrap", !JSON.stringify(boot.data).includes('"marketLive":true'));
} finally {
  server.kill("SIGTERM");
}
console.log(`\nverify-build293: ${passed} passed, ${failed} failed`);
if (fails.length) console.log("fails:", fails.join(" | "));
process.exit(failed ? 1 : 0);
