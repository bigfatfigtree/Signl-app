#!/usr/bin/env node
// Build -292 verification — the Canada demo partner scenario
// (Demo Media Group — Canada, code demo-ca): a second demo
// partner beside the original Demo Media Group, seeded from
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
const PORT = 8991;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_EMAIL = "admin@signl.test";
const ADMIN_PASSWORD = "<redacted>";
const VT = "fixture-verify-token-292";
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
check("BUILD_ID is 2026.12.09-292", buildJs.includes('exports.BUILD_ID = "2026.12.09-292"'));
check("shell stamp is 2026.12.09-292 x5", (indexHtml.match(/2026\.12\.09-292/g) || []).length >= 5);
check("scenario config drives the Canada seed", routerJs.includes("const DEMO_SCENARIOS = [") && routerJs.includes("async function ensureDemoScenario") && routerJs.includes("async function ensureDemoPartnerCanada"));
check("sample deal is market_wide (all-revenue standard: every subscription in its markets credits the partner)", (routerJs.match(/attributionScope: "market_wide"/g) || []).length === 1 && routerJs.includes("function demoScenarioDeal"));
check("admin route POST /admin/partners/demo-ca exists", routerJs.includes('seg[2] === "demo-ca"'));
check("Admin UI has the Seed Canada demo button", appJs.includes('onclick="seedDemoPartnerCanada()"') && appJs.includes('"/admin/partners/demo-ca"'));
check("Sales view is wired (tab, dispatch, Home card, menu)", appJs.includes('"Sales"') && appJs.includes("partnerSalesHtml(d)") && appJs.includes("partnerSalesCardHtml(d)"));
check("292: GA charts + period control + deal card present", appJs.includes("pt292ChartsHtml") && appJs.includes("pt292PeriodBar") && appJs.includes("pt292DealCard") && appJs.includes("partnerMarketingHtml"));
check("292: repeated territory line is gone (sourced-only deal line removed entirely)", (appJs.match(/Only businesses you bring in count toward this deal/g) || []).length === 0 && !appJs.includes("activation fee to be set"));

console.log("== seeded store ==");
const DB = path.join(os.tmpdir(), `signl-verify-build292-${Date.now()}.json`);
function pwUser(partial) {
  const { salt, hash } = auth.hashPassword(PW);
  return { status: "approved", tester: false, market: "Virginia Beach", createdAt: TS, updatedAt: TS, reviewedAt: TS, termsVersion: "2026-10-19", termsAcceptedAt: TS, creator: null, business: null, partner: null, passwordSalt: salt, passwordHash: hash, ...partial };
}
const seed = {};
const realCreator = pwUser({ id: "creator-real-292", role: "creator", email: "real@fixtures.dev", name: "Real Creator", creator: { handle: "realcreator", totalAudience: 3000, audienceStack: { instagram: 3000 }, tierBand: "Locals", localAudiencePct: 50, profileComplete: true } });
const realBiz = pwUser({ id: "biz-real-292", role: "business", email: "realbiz@fixtures.dev", name: "Real Biz", business: { businessName: "Real Biz", category: "Restaurant", plan: "growth", planName: "Growth", planPriceMonthly: 349, accessState: "active", subscription: { status: "active", planName: "Growth" } } });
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

  const seed1 = await admin("POST", "/api/admin/partners/demo-ca");
  check("demo-ca seed returns 200 + created", seed1.status === 200 && seed1.data.created === true, JSON.stringify(seed1.data).slice(0, 300));
  const caId = seed1.data.partner && seed1.data.partner.id;
  check("demo-ca partner identity", seed1.data.partner.code === "demo-ca" && seed1.data.partner.email === "jeff+partnerdemoca@magpielocal.com" && seed1.data.partner.demo === true && seed1.data.partner.sharePct === 65, JSON.stringify(seed1.data.partner).slice(0, 300));
  check("demo-ca markets are the six", JSON.stringify(seed1.data.partner.markets) === JSON.stringify(["Vancouver", "Calgary", "Edmonton", "Winnipeg", "Victoria", "Kelowna"]), JSON.stringify(seed1.data.partner.markets));

  const dbCount = () => { const db = JSON.parse(fs.readFileSync(DB, "utf8")); const users = Object.values(db).filter((v) => v && v.role && v.id); return { ca: users.filter((u) => u.signupSource === "partner-demo-ca").length, deals: Object.entries(db).filter(([k, v]) => k.startsWith("deal:") && v && v.partnerId === caId).length, total: users.length }; };
  const after1 = dbCount();
  check("seed wrote 228 attributed records (85 businesses + 143 creators)", after1.ca === 228, `ca=${after1.ca}`);
  check("exactly one sample deal", after1.deals === 1, `deals=${after1.deals}`);

  const seed2 = await admin("POST", "/api/admin/partners/demo-ca");
  const after2 = dbCount();
  check("second seed is idempotent (created:false, counts stable)", seed2.status === 200 && seed2.data.created === false && after2.ca === after1.ca && after2.deals === 1 && after2.total === after1.total, JSON.stringify(after2));

  const totalsPost = await anon("GET", "/api/public/totals");
  const countsPost = await anon("GET", "/api/verify/counts", null, { "x-signl-verify-token": VT });
  const stripAsOf = (t) => { const c = { ...t }; delete c.asOf; return JSON.stringify(c); };
  check("B: /api/public/totals identical pre/post demo-ca seed (asOf aside)", stripAsOf(totalsPre.data) === stripAsOf(totalsPost.data), `pre=${JSON.stringify(totalsPre.data)} post=${JSON.stringify(totalsPost.data)}`);
  check("B: /api/verify/counts identical pre/post demo-ca seed", JSON.stringify(countsPre.data) === JSON.stringify(countsPost.data));

  const list = await admin("GET", "/api/admin/partners");
  const caRow = (list.data.partners || []).find((p) => p.code === "demo-ca");
  check("partners list shows demo-ca", !!caRow, JSON.stringify((list.data.partners || []).map((p) => p.code)));

  // Preview door -> partner summary as demo-ca (view session)
  const viewer = client();
  await viewer("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  const view = await viewer("POST", `/api/admin/partners/${caId}/view`);
  check("preview door opens demo-ca", view.status === 200, JSON.stringify(view.data).slice(0, 200));
  const viewSum = await viewer("GET", "/api/partner/summary");
  check("preview-door session reads the demo-ca summary", viewSum.status === 200 && viewSum.data.partner && viewSum.data.partner.code === "demo-ca", `status=${viewSum.status}`);

  // Sign-in link flow (Build -67 machinery)
  const link = await admin("POST", `/api/admin/users/${caId}/send-signin-link`, {});
  check("send-signin-link returns ok for demo-ca", link.status === 200 && link.data.ok === true && link.data.email === "jeff+partnerdemoca@magpielocal.com", JSON.stringify(link.data).slice(0, 300));
  check("TEST_MODE exposes the reset token for the loop proof", typeof link.data.devResetToken === "string" && link.data.devResetToken.length > 10);
  const reset = await anon("POST", "/api/auth/reset", { token: link.data.devResetToken, password: "canada-demo-pass-292" });
  check("reset with the emailed token sets a password", reset.status === 200, JSON.stringify(reset.data).slice(0, 200));
  const ca = client();
  const login = await ca("POST", "/api/auth/login", { email: "jeff+partnerdemoca@magpielocal.com", password: "canada-demo-pass-292" });
  check("demo-ca logs in with the new password", login.status === 200, JSON.stringify(login.data).slice(0, 200));
  const sum = await ca("GET", "/api/partner/summary");
  check("partner summary returns 200 for demo-ca", sum.status === 200, JSON.stringify(sum.data).slice(0, 200));
  const d = sum.data;
  check("summary partner is demo-ca", d.partner && d.partner.code === "demo-ca" && d.partner.demo === true);
  const e = d.earnings || {};
  check("C: earnings basis is the sample deal, currency CAD", e.basis === "deal" && e.currency === "CAD", JSON.stringify(e).slice(0, 300));
  check("C: monthly gross is CA$28,906 from 74 paying businesses", e.monthlyRevenue === 28906 && e.payingBusinesses === 74, `rev=${e.monthlyRevenue} paying=${e.payingBusinesses}`);
  check("C: accrued monthly is 65% = CA$18,788.90", Math.abs(e.accruedMonthly - 18788.90) < 0.01, `accruedMonthly=${e.accruedMonthly}`);
  check("C: accrued total is multi-month (> 2x monthly)", e.accruedTotal > e.accruedMonthly * 2, `accruedTotal=${e.accruedTotal}`);
  const mm = d.marketMoney || [];
  check("C: marketMoney covers all six markets", mm.length === 6, `n=${mm.length}`);
  check("C: marketMoney monthly gross sums to Wallet gross", Math.abs(mm.reduce((s, m) => s + m.monthlyGross, 0) - 28906) < 0.01, JSON.stringify(mm.map((m) => [m.market, m.monthlyGross])));
  check("C: marketMoney monthly share sums to accrued monthly", Math.abs(mm.reduce((s, m) => s + m.monthlyShare, 0) - e.accruedMonthly) < 0.02);
  const perMarketGross = Object.fromEntries(mm.map((m) => [m.market, m.monthlyGross]));
  check("C: per-market gross exact", perMarketGross.Vancouver === 10893 && perMarketGross.Calgary === 6214 && perMarketGross.Edmonton === 4468 && perMarketGross.Winnipeg === 3142 && perMarketGross.Victoria === 1884 && perMarketGross.Kelowna === 2305, JSON.stringify(perMarketGross));
  const sales = d.sales || {};
  check("C: sales has 11 sellers", (sales.sellers || []).length === 11, `n=${(sales.sellers || []).length}`);
  check("C: seller stream is CA$22,344/mo, inbound CA$6,562/mo", sales.sellerTotal && sales.sellerTotal.monthlyRevenue === 22344 && sales.inbound && sales.inbound.monthlyRevenue === 6562, JSON.stringify({ s: sales.sellerTotal, i: sales.inbound }).slice(0, 300));
  check("C: sales streams sum to Wallet gross", sales.sellerTotal && Math.abs(sales.sellerTotal.monthlyRevenue + sales.inbound.monthlyRevenue - e.monthlyRevenue) < 0.01);
  check("C: sales byMarket totals match marketMoney per market", (sales.byMarket || []).every((m) => { const g = perMarketGross[m.market]; return g !== undefined && Math.abs(m.totals.monthlyRevenue - g) < 0.01; }));
  check("C: businesses stages: 85 applied, 74 active", d.businesses.stages.applied === 85 && d.businesses.stages.active === 74, JSON.stringify(d.businesses.stages));
  check("C: creator stages: 143 claimed, 131 approved", d.creators.stages.claimed === 143 && d.creators.stages.approved === 131, JSON.stringify(d.creators.stages));
  check("C: performance shows 12 completed visits and 12 posts", d.performance.visitsCompleted === 12 && d.performance.postsLive === 12, JSON.stringify(d.performance).slice(0, 200));
  check("C: activity feed is populated", Array.isArray(d.activity) && d.activity.length >= 8, `n=${(d.activity || []).length}`);
  const upgraded = (d.businesses.list || []).filter((b) => b.startedPlanName && b.planName && b.startedPlanName !== b.planName);
  check("C: six businesses show an upgrade trail", upgraded.length === 6, `n=${upgraded.length}`);
  const chain = (d.businesses.list || []).filter((b) => b.groupName === "Northlight Coffee Group");
  check("C: the regional chain spans 3 markets", chain.length === 3 && new Set(chain.map((b) => b.market)).size === 3, `n=${chain.length}`);
  check("292: businesses carry additive detail fields summing to the same gross", Math.abs((d.businesses.list || []).filter((b) => b.accessState === "active").reduce((x, b) => x + (b.planPriceMonthly || 0), 0) - 28906) < 0.01 && (d.businesses.list || []).every((b) => b.id && b.subscriptionStartedAt !== undefined && b.campaigns && typeof b.campaigns.reach === "number"));
  check("292: campaign reach is attached per business (12 posts total)", (d.businesses.list || []).reduce((x, b) => x + (b.campaigns ? b.campaigns.posts : 0), 0) === 12);

  // Original demo partner: still intact
  const demoSeed = await admin("POST", "/api/admin/partners/demo");
  check("E: original demo still seeds", demoSeed.status === 200 && demoSeed.data.created === true, JSON.stringify(demoSeed.data).slice(0, 200));
  const demoTotals = await anon("GET", "/api/public/totals");
  check("B: totals still identical after original demo seed", stripAsOf(demoTotals.data) === stripAsOf(totalsPre.data));
  const demoId = demoSeed.data.partner.id;
  const link2 = await admin("POST", `/api/admin/users/${demoId}/send-signin-link`, {});
  const reset2 = await anon("POST", "/api/auth/reset", { token: link2.data.devResetToken, password: "demo-pass-292-xyz" });
  const demoClient = client();
  await demoClient("POST", "/api/auth/login", { email: "jeff+partnerdemo@magpielocal.com", password: "demo-pass-292-xyz" });
  const demoSum = await demoClient("GET", "/api/partner/summary");
  check("E: original demo earnings unchanged (share-only, 65% of $349 = $226.85)", reset2.status === 200 && demoSum.data.earnings && demoSum.data.earnings.basis === "share_only" && Math.abs(demoSum.data.earnings.accruedTotal - 226.85) < 0.01, JSON.stringify(demoSum.data.earnings || {}).slice(0, 250));
  check("E: original demo has no sales payload (its records carry no seller stamps)", !demoSum.data.sales);

  const boot = await anon("GET", "/api/bootstrap");
  check("G: no market live in bootstrap", !JSON.stringify(boot.data).includes('"marketLive":true'));
} finally {
  server.kill("SIGTERM");
}
console.log(`\nverify-build292: ${passed} passed, ${failed} failed`);
if (fails.length) console.log("fails:", fails.join(" | "));
process.exit(failed ? 1 : 0);
