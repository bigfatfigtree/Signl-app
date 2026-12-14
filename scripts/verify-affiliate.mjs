// LOCAL AFFILIATE LANE verification (Feature Build 2,
// originally built as "build383" on the -382 base; shipped on
// production -386, whose own verify-build383 (notifications)
// already owns that suite name, so this suite ships under the
// descriptive name verify-affiliate — precedent: verify-selfmatch).
// Three layers:
//   1. Static pins: stamp untouched (production -386), lib +
//      routes + client surfaces wired, router store.get( count
//      607 -> 608 (607 at -386 after the self-match ship's own
//      sanctioned get; +1 here is this lane's one sanctioned
//      bounded get: the business record behind an accept, for
//      the tracked link + notification).
//   2. Pure unit checks on lib/affiliate-local.js: perk and
//      commission presets enforced (free-form perk and
//      free-entry percent refused), the stacked line, the
//      zero-cut record shape.
//   3. API end-to-end against the dev server, seeded by
//      scripts/qa-affiliate-seed.mjs: offer create (presets),
//      creator accept (code + tracked link on the -351 rails),
//      Counter redemption with a ticket total (owner + staff
//      PIN session), the shared report (identical totals on
//      the business and creator sides), the ZERO-CUT assertion
//      (commission owed == the full preset % of the entered
//      ticket totals, magpieCut 0 on the stored records),
//      own-code redemption refused, one code per ticket.
//   4. SELF-MATCH ADDENDUM (SELF-MATCH-REVIEW S6): dual-pair
//      cases, linked AND unlinked same-email — self-accept
//      refused with NO affiliate code minted, own offers
//      absent from the creator board, and an unrelated
//      creator's accept + board flow still working.
// Run: node scripts/verify-affiliate.mjs
import { spawn, execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const require = createRequire(import.meta.url);
const aff = require("../netlify/functions/lib/affiliate-local.js");

const PORT = 8936;
const BASE = `http://localhost:${PORT}`;
const ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PASSWORD = "AdminPass!383x";
const DB = path.join(os.tmpdir(), `signl-verify-affiliate-${Date.now()}.json`);
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + extra : ""}`); }
}
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// ---------------- static pins ----------------
console.log("== static: stamp + wiring ==");
const buildSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const routerSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const libSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/affiliate-local.js"), "utf8");
check("stamp: production -386 untouched in build.js and the shell (this lane bumps no stamp; base moved -382 -> -386 while the build waited to ship)", buildSrc.includes('2026.12.13-386') && indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.13-386"'));
check("router store.get( count is 608 (607 at production -386 + 1 sanctioned bounded get: the business record behind an accept)", (routerSrc.match(/store\.get\(/g) || []).length === 608, String((routerSrc.match(/store\.get\(/g) || []).length));
check("server: lib required + all affiliate routes wired", routerSrc.includes('require("./affiliate-local")') && routerSrc.includes('seg[1] === "offers"') && routerSrc.includes('seg[1] === "redeem"') && routerSrc.includes('seg[1] === "mine"') && routerSrc.includes('"affiliate-redeem"'));
check("server: codes ride the -351 builders", libSrc.includes("national.affiliateCodeFor351") && libSrc.includes("national.affiliateLinkFor351"));
check("client: setup + briefing card + counter + staff + creator card present", appJs.includes("affiliateBizHtml383") && appJs.includes("When someone says a creator's name, tap it in.") && appJs.includes("affiliateCounterRedeem383") && appJs.includes("staffAffiliateRedeem383") && appJs.includes("affiliateCreatorHtml383") && appJs.includes("loadAffiliateCreator383"));
check("client + server copy: Magpie takes no cut", appJs.includes("Magpie takes no cut of it") && appJs.includes("Magpie takes no cut of affiliate earnings") && libSrc.includes("Magpie takes no cut"));
check("no skim field or platform percentage anywhere in the lane", !/platformPct|magpieCut:\s*[1-9]|skimPct|platformCommission/.test(libSrc) && !/platformPct|skimPct|platformCommission/.test(routerSrc.slice(routerSrc.indexOf("local affiliate lane (Build -383)"), routerSrc.indexOf("local affiliate lane (Build -383)") + 12000)));
check("addendum wiring: accept guard is the family/pair check (not the dead same-id check) and the board filters by family", routerSrc.includes("selfPairSame(user, biz383)") && routerSrc.includes("selfFamAff383") && !routerSrc.includes("A business cannot accept its own offer."));

// ---------------- unit checks ----------------
console.log("== unit: presets ==");
check("perk presets: percent off leads, ids resolve", aff.AFFILIATE_PERK_PRESETS_383[0].kind === "percent_off" && aff.cleanPerk383("pct10").label === "10% off" && aff.cleanPerk383({ perkId: "dollars5" }).amount === 5 && aff.cleanPerk383("free_addon").kind === "free_addon");
check("free-form perk refused (typed percent, typed text, unknown id)", aff.cleanPerk383({ kind: "percent_off", pct: 33 }) === null && aff.cleanPerk383("half off Tuesdays") === null && aff.cleanPerk383({ perkId: "bogus" }) === null && aff.cleanPerk383(null) === null);
check("a preset id wearing different numbers is refused", aff.cleanPerk383({ perkId: "pct10", pct: 12 }) === null && aff.cleanPerk383({ id: "dollars5", amount: 50 }) === null);
check("commission presets are exactly 5/10/15 with 10 standard", JSON.stringify(aff.AFFILIATE_COMMISSION_PRESETS_383) === JSON.stringify([5, 10, 15]) && aff.AFFILIATE_COMMISSION_STANDARD_383 === 10);
check("free-entry commission refused (7, 12, 1, 20, 0)", aff.cleanCommission383(7) === null && aff.cleanCommission383(12) === null && aff.cleanCommission383(1) === null && aff.cleanCommission383(20) === null && aff.cleanCommission383(0) === null && aff.cleanCommission383(10) === 10 && aff.cleanCommission383("15") === 15);
check("the staff briefing line is the design's one-liner", aff.AFFILIATE_STAFF_BRIEFING_383 === "When someone says a creator's name, tap it in.");
const bizStub = { id: "biz-u", name: "Unit Burger", market: "Virginia Beach", business: { businessName: "Unit Burger", website: "https://unit.example.com" } };
check("buildOffer validates and stamps the briefing card", (() => { const r = aff.buildOffer383(bizStub, { perkId: "pct10", commissionPct: 10 }); return !r.error && r.offer.status === "open" && r.offer.staffBriefing === aff.AFFILIATE_STAFF_BRIEFING_383 && r.offer.kind === "affiliate_local"; })());
check("buildOffer refuses a free-entry percent and a free-form perk", aff.buildOffer383(bizStub, { perkId: "pct10", commissionPct: 7 }).error !== undefined && aff.buildOffer383(bizStub, { perk: { kind: "percent_off", pct: 33 }, commissionPct: 10 }).error !== undefined);
check("the stacked line names perk + commission + no cut", /10% off for the customer/.test(aff.stackedLine383(aff.cleanPerk383("pct10"), 10)) && /Magpie takes no cut/.test(aff.stackedLine383(aff.cleanPerk383("pct10"), 10)));

// ---------------- lib-level: own-code + stored zero-cut record ----------------
console.log("== lib: own-code refusal + the stored record ==");
const libScript = path.join(os.tmpdir(), `aff383-lib-${Date.now()}.mjs`);
fs.writeFileSync(libScript, `
import { createRequire } from "node:module";
import fs from "node:fs";
const DBP = ${JSON.stringify(DB + ".lib")};
process.env.SIGNL_LOCAL = "1"; process.env.SIGNL_LOCAL_DB = DBP; process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DBP, "{}");
const require = createRequire(import.meta.url);
const store = require(${JSON.stringify(path.join(ROOT, "netlify/functions/lib/store.js"))});
const aff = require(${JSON.stringify(path.join(ROOT, "netlify/functions/lib/affiliate-local.js"))});
const biz = { id: "biz-lib", name: "Lib Burger", market: "Virginia Beach", business: { businessName: "Lib Burger", website: "https://lib.example.com" } };
const creator = { id: "creator-lib", name: "Lib Maya", creator: { handle: "libmaya" } };
const built = aff.buildOffer383(biz, { perkId: "pct10", commissionPct: 15 });
await aff.saveOffer383(store, built.offer);
const acc = await aff.acceptOffer383(store, built.offer, creator, biz);
const own = await aff.redeemAffiliate383(store, { businessId: "biz-lib", actorId: "creator-lib", code: acc.acceptance.code, ticketTotal: 50 });
const good = await aff.redeemAffiliate383(store, { businessId: "biz-lib", actorId: "biz-lib", code: acc.acceptance.code, ticketTotal: 50 });
const rows = await store.list("affredeem:" + built.offer.id + ":");
console.log(JSON.stringify({ code: acc.acceptance.code, link: acc.acceptance.link, ownStatus: own.status, ownOk: own.ok, goodOk: good.ok, stored: rows.map((r) => r.value) }));
`);
try {
  const out = JSON.parse(execFileSync("node", [libScript], { cwd: ROOT, stdio: "pipe" }).toString().trim().split("\n").pop());
  check("lib: code + tracked link minted on the -351 rails", /^LIBMAYA-/.test(out.code) && out.link === `https://lib.example.com?ref=${out.code}`, JSON.stringify(out).slice(0, 200));
  check("lib: a creator redeeming her OWN code is refused and writes nothing", out.ownOk === false && out.ownStatus === 403, JSON.stringify(out).slice(0, 200));
  check("lib: the one good redemption is the only stored record", out.goodOk === true && out.stored.length === 1);
  const rec = out.stored[0] || {};
  check("ZERO-CUT (stored record): magpieCut is 0 and creatorEarns is the FULL 15% of the ticket", rec.magpieCut === 0 && rec.commissionOwed === 7.5 && rec.creatorEarns === 7.5 && rec.ticketTotal === 50, JSON.stringify(rec));
} catch (e) {
  check("lib-level section ran", false, String(e).slice(0, 300));
}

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

let offerId = null;
let mayaCode = null;
try {
  execFileSync("node", ["scripts/qa-affiliate-seed.mjs", DB], { cwd: ROOT, stdio: "pipe" });
  startServer();
  check("dev server boots", await waitUp());
  const bootRes = await fetch(BASE + "/api/bootstrap");
  check("bootstrap carries the -386 stamp (unchanged by this lane)", bootRes.headers.get("x-signl-build") === "2026.12.13-386", String(bootRes.headers.get("x-signl-build")));

  const biz = client();
  const biz2 = client();
  const maya = client();
  const ben = client();
  check("businesses + creators sign in", (await biz("POST", "/api/auth/login", { email: "burger383@fixtures.dev", password: "BizPass!383" })).status === 200
    && (await biz2("POST", "/api/auth/login", { email: "salad383@fixtures.dev", password: "BizPass!383" })).status === 200
    && (await maya("POST", "/api/auth/login", { email: "maya383@fixtures.dev", password: "CreatorPass!383" })).status === 200
    && (await ben("POST", "/api/auth/login", { email: "ben383@fixtures.dev", password: "CreatorPass!383" })).status === 200);

  console.log("== api: offer create, presets enforced ==");
  const badComm = await biz("POST", "/api/affiliate/offers", { perkId: "pct10", commissionPct: 7 });
  check("free-entry commission (7%) refused at create", badComm.status === 400, JSON.stringify(badComm.data).slice(0, 200));
  const badPerk = await biz("POST", "/api/affiliate/offers", { perk: { kind: "percent_off", pct: 33 }, commissionPct: 10 });
  check("free-form perk refused at create", badPerk.status === 400, JSON.stringify(badPerk.data).slice(0, 200));
  const badPerk2 = await biz("POST", "/api/affiliate/offers", { perkId: "bogus", commissionPct: 10 });
  check("unknown perk preset refused at create", badPerk2.status === 400);
  const creatorCreate = await maya("POST", "/api/affiliate/offers", { perkId: "pct10", commissionPct: 10 });
  check("a creator cannot create an offer", creatorCreate.status === 403, String(creatorCreate.status));
  const created = await biz("POST", "/api/affiliate/offers", { perkId: "pct10", commissionPct: 10 });
  offerId = created.data.offer && created.data.offer.id;
  check("offer created open with preset perk + standard commission", created.status === 201 && !!offerId && created.data.offer.perk.id === "pct10" && created.data.offer.commissionPct === 10 && created.data.offer.status === "open", JSON.stringify(created.data).slice(0, 300));
  check("offer carries the staff briefing card line", created.data.offer.staffBriefing === "When someone says a creator's name, tap it in.");
  check("offer create returns the preset lists with 10 standard", created.data.presets && created.data.presets.standardCommission === 10 && created.data.presets.perks[0].kind === "percent_off");
  const created2 = await biz2("POST", "/api/affiliate/offers", { perkId: "dollars5", commissionPct: 5 });
  check("second business creates its own (dollars-off, 5%)", created2.status === 201 && created2.data.offer.perk.id === "dollars5" && created2.data.offer.commissionPct === 5);

  console.log("== api: creator accept, code issued on the -351 rails ==");
  const mineBefore = await maya("GET", "/api/affiliate/mine");
  const listed = (mineBefore.data.offers || []).find((o) => o.offer.id === offerId);
  check("the open offer reaches the creator in her market, unaccepted", mineBefore.status === 200 && !!listed && listed.accepted === false, JSON.stringify(mineBefore.data).slice(0, 300));
  const bizAccept = await biz("POST", `/api/affiliate/offers/${offerId}/accept`, {});
  check("a business cannot accept an offer", bizAccept.status === 403, String(bizAccept.status));
  const accept = await maya("POST", `/api/affiliate/offers/${offerId}/accept`, {});
  mayaCode = accept.data.acceptance && accept.data.acceptance.code;
  check("accept issues Maya's code (handle + suffix)", accept.status === 200 && /^MAYA383-/.test(mayaCode || ""), JSON.stringify(accept.data).slice(0, 300));
  check("accept issues the tracked link on the business website", accept.data.acceptance.link === `https://burgerbarn383.example.com?ref=${mayaCode}`, accept.data.acceptance && accept.data.acceptance.link);
  const acceptAgain = await maya("POST", `/api/affiliate/offers/${offerId}/accept`, {});
  check("a second accept returns the SAME code (idempotent)", acceptAgain.status === 200 && acceptAgain.data.acceptance.code === mayaCode);
  const benAccept = await ben("POST", `/api/affiliate/offers/${offerId}/accept`, {});
  const benCode = benAccept.data.acceptance && benAccept.data.acceptance.code;
  check("Ben accepts and gets his own different code", benAccept.status === 200 && /^BEN383-/.test(benCode || "") && benCode !== mayaCode);

  console.log("== api: counter redemption with a ticket total ==");
  const wrongBiz = await biz2("POST", "/api/affiliate/redeem", { code: mayaCode, ticketTotal: 13.50 });
  check("another business cannot redeem this business's code", wrongBiz.status === 403, String(wrongBiz.status));
  const twoCodes = await biz("POST", "/api/affiliate/redeem", { codes: [mayaCode, benCode], ticketTotal: 13.50 });
  check("ONE CODE PER TICKET: a two-code redemption is refused", twoCodes.status === 400 && /One code per ticket/.test(twoCodes.data.error || ""), JSON.stringify(twoCodes.data).slice(0, 200));
  const noTotal = await biz("POST", "/api/affiliate/redeem", { code: mayaCode });
  check("a redemption with no ticket total is refused", noTotal.status === 400);
  const badCode = await biz("POST", "/api/affiliate/redeem", { code: "NOPE383-XXXX", ticketTotal: 10 });
  check("an unknown code is refused plainly", badCode.status === 404);
  const creatorRedeem = await maya("POST", "/api/affiliate/redeem", { code: mayaCode, ticketTotal: 13.50 });
  check("a creator cannot run the counter redemption at all", creatorRedeem.status === 403, String(creatorRedeem.status));
  const r1 = await biz("POST", "/api/affiliate/redeem", { code: mayaCode, ticketTotal: 13.50 });
  check("first ticket counts: 1 visit, $13.50 sales, $1.35 earned", r1.status === 200 && r1.data.deduped === false && r1.data.totals.visits === 1 && r1.data.totals.sales === 13.50 && r1.data.totals.commissionOwed === 1.35, JSON.stringify(r1.data).slice(0, 300));
  const rDupe = await biz("POST", "/api/affiliate/redeem", { code: mayaCode, ticketTotal: 13.50 });
  check("the same code + same total re-tapped is the same ticket (deduped, counts once)", rDupe.status === 200 && rDupe.data.deduped === true && rDupe.data.totals.visits === 1);
  const r2 = await biz("POST", "/api/affiliate/redeem", { code: mayaCode.toLowerCase().replace("-", ""), ticketTotal: 20 });
  check("second ticket counts (code typed without the dash, lowercase)", r2.status === 200 && r2.data.totals.visits === 2 && r2.data.totals.sales === 33.50 && r2.data.totals.commissionOwed === 3.35, JSON.stringify(r2.data).slice(0, 300));

  console.log("== api: staff PIN session redemption ==");
  const staff = client();
  const enter = await staff("POST", "/api/staff/enter", { businessCode: "BRG383", pin: "2468" });
  check("staff enter with the register code + PIN", enter.status === 200, JSON.stringify(enter.data).slice(0, 200));
  const rStaff = await staff("POST", "/api/staff/affiliate-redeem", { code: benCode, ticketTotal: 40 });
  check("staff tap counts Ben's ticket: 1 visit, $40 sales, $4.00 earned", rStaff.status === 200 && rStaff.data.totals.visits === 1 && rStaff.data.totals.sales === 40 && rStaff.data.totals.commissionOwed === 4, JSON.stringify(rStaff.data).slice(0, 300));

  console.log("== api: the shared report, identical on both sides ==");
  const bizList = await biz("GET", "/api/affiliate/offers");
  const bizRep = (bizList.data.offers || []).find((o) => o.offer.id === offerId);
  check("business list carries the offer report", !!bizRep && bizRep.totals.visits === 3 && bizRep.totals.sales === 73.50 && bizRep.totals.commissionOwed === 7.35, JSON.stringify(bizRep && bizRep.totals));
  const bizReport = await biz("GET", `/api/affiliate/offers/${offerId}/report`);
  const bizMayaRow = (bizReport.data.creators || []).find((c) => c.creatorId === "creator-maya383");
  const bizBenRow = (bizReport.data.creators || []).find((c) => c.creatorId === "creator-ben383");
  check("business report rows: Maya 2/$33.50/$3.35, Ben 1/$40/$4.00", !!bizMayaRow && bizMayaRow.visits === 2 && bizMayaRow.sales === 33.50 && bizMayaRow.commissionOwed === 3.35 && !!bizBenRow && bizBenRow.visits === 1 && bizBenRow.commissionOwed === 4, JSON.stringify(bizReport.data.creators).slice(0, 300));
  const mayaReport = await maya("GET", `/api/affiliate/offers/${offerId}/report`);
  check("creator report totals IDENTICAL to the business's row for her", mayaReport.status === 200 && mayaReport.data.totals.visits === bizMayaRow.visits && mayaReport.data.totals.sales === bizMayaRow.sales && mayaReport.data.totals.commissionOwed === bizMayaRow.commissionOwed, JSON.stringify(mayaReport.data.totals));
  const mayaMine = await maya("GET", "/api/affiliate/mine");
  const mayaLine = (mayaMine.data.mine || []).find((m) => m.offer.id === offerId);
  check("creator dashboard line (visits, sales, earned) matches the report exactly", !!mayaLine && mayaLine.code === mayaCode && mayaLine.visits === 2 && mayaLine.sales === 33.50 && mayaLine.earned === 3.35, JSON.stringify(mayaLine).slice(0, 300));
  const outsider = await biz2("GET", `/api/affiliate/offers/${offerId}/report`);
  check("a business with no stake in the offer cannot read its report", outsider.status === 404, String(outsider.status));

  console.log("== api: ZERO-CUT assertion ==");
  check("ZERO-CUT: Maya's commission owed is the FULL 10% of her entered ticket totals, nothing deducted", bizMayaRow.commissionOwed === round2(0.10 * (13.50 + 20)) && bizMayaRow.commissionOwed === round2(0.10 * bizMayaRow.sales), `${bizMayaRow.commissionOwed} vs ${round2(0.10 * bizMayaRow.sales)}`);
  check("ZERO-CUT: Ben's commission owed is the FULL 10% of his entered ticket total", bizBenRow.commissionOwed === round2(0.10 * bizBenRow.sales));
  check("the report states the settle rule and the no-cut line", /business pays each creator monthly/.test(bizReport.data.settleLine || "") && /Magpie takes no cut/.test(bizReport.data.offer.noCutLine || ""));

  console.log("== api: offer off/on + preset discipline on update ==");
  const badPatch = await biz("PATCH", `/api/affiliate/offers/${offerId}`, { commissionPct: 12 });
  check("a free-entry commission on update is refused", badPatch.status === 400);
  const off = await biz("PATCH", `/api/affiliate/offers/${offerId}`, { status: "off" });
  check("the owner turns the offer off", off.status === 200 && off.data.offer.status === "off");
  const rOff = await biz("POST", "/api/affiliate/redeem", { code: mayaCode, ticketTotal: 9 });
  check("a code on an OFF offer cannot be redeemed", rOff.status === 409, String(rOff.status));
  const on = await biz("PATCH", `/api/affiliate/offers/${offerId}`, { status: "open" });
  check("the owner turns it back on", on.status === 200 && on.data.offer.status === "open");
  const foreignPatch = await biz2("PATCH", `/api/affiliate/offers/${offerId}`, { status: "off" });
  check("another business cannot touch the offer", foreignPatch.status === 404, String(foreignPatch.status));

  console.log("== api: SELF-MATCH ADDENDUM — dual pairs (linked + unlinked) ==");
  const dbKeys = () => Object.keys(JSON.parse(fs.readFileSync(DB, "utf8")));
  const noSelfAcceptance = (oid, cid) => !dbKeys().some((k) => k === `affaccept:${oid}:${cid}` || k === `affacceptbycreator:${cid}:${oid}`);

  // LINKED pair: biz-dual383 <-> cr-dual383 (mutual link, same email).
  const dualBizC = client();
  const dualCrC = client();
  check("linked pair: business side signs in", (await dualBizC("POST", "/api/auth/login", { email: "dual383@fixtures.dev", password: "BizPass!383" })).status === 200);
  await dualCrC("POST", "/api/auth/login", { email: "dual383@fixtures.dev", password: "BizPass!383" });
  const meDual0 = await dualCrC("GET", "/api/auth/me");
  if (meDual0.data.user && meDual0.data.user.role !== "creator") await dualCrC("POST", "/api/auth/switch-side", {});
  const meDual = await dualCrC("GET", "/api/auth/me");
  check("linked pair: second sign-in switches to the creator side", meDual.data.user && meDual.data.user.role === "creator" && meDual.data.user.id === "cr-dual383", JSON.stringify(meDual.data).slice(0, 200));
  const dualCreated = await dualBizC("POST", "/api/affiliate/offers", { perkId: "pct10", commissionPct: 10 });
  const dualOfferId = dualCreated.data.offer && dualCreated.data.offer.id;
  check("linked pair: the business side creates its affiliate offer", dualCreated.status === 201 && !!dualOfferId, JSON.stringify(dualCreated.data).slice(0, 200));
  const dualBoard = await dualCrC("GET", "/api/affiliate/mine");
  check("linked pair: own business's offer is ABSENT from the creator board", dualBoard.status === 200 && !((dualBoard.data.offers || []).some((o) => o.offer.id === dualOfferId)), JSON.stringify((dualBoard.data.offers || []).map((o) => o.offer.id)));
  check("linked pair: an unrelated business's offer IS on her board (board still works)", (dualBoard.data.offers || []).some((o) => o.offer.id === offerId));
  const dualAccept = await dualCrC("POST", `/api/affiliate/offers/${dualOfferId}/accept`, {});
  check("linked pair: self-accept refused 403", dualAccept.status === 403, `${dualAccept.status} ${JSON.stringify(dualAccept.data).slice(0, 160)}`);
  check("linked pair: NO affiliate code minted for the self-accept (no acceptance records in the store)", noSelfAcceptance(dualOfferId, "cr-dual383"));
  const dualReport = await dualBizC("GET", `/api/affiliate/offers/${dualOfferId}/report`);
  check("linked pair: the business report shows no creator row for its own creator side", dualReport.status === 200 && !((dualReport.data.creators || []).some((c) => c.creatorId === "cr-dual383")), JSON.stringify(dualReport.data.creators || []).slice(0, 200));
  const mayaDual = await maya("POST", `/api/affiliate/offers/${dualOfferId}/accept`, {});
  check("linked pair control: an unrelated creator CAN accept the dual business's offer", mayaDual.status === 200 && /^MAYA383-/.test((mayaDual.data.acceptance || {}).code || ""), JSON.stringify(mayaDual.data).slice(0, 200));
  const mayaBoard2 = await maya("GET", "/api/affiliate/mine");
  check("linked pair control: the dual offer is on the unrelated creator's board as accepted", (mayaBoard2.data.offers || []).some((o) => o.offer.id === dualOfferId && o.accepted === true));

  // UNLINKED pair: biz-dualu383 + cr-dualu383 (same email, NO link —
  // the damaged-link case; sessions seeded directly by the seed).
  const sessTokens = JSON.parse(fs.readFileSync(DB + ".sessions.json", "utf8"));
  async function sessCall(token, method, p, body) {
    const res = await fetch(BASE + p, { method, headers: { "Content-Type": "application/json", Cookie: `signl_session=${token}` }, body: body ? JSON.stringify(body) : undefined });
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
    return { status: res.status, data };
  }
  const unlBiz = (m, p, b) => sessCall(sessTokens["biz-dualu383"], m, p, b);
  const unlCr = (m, p, b) => sessCall(sessTokens["cr-dualu383"], m, p, b);
  const unlCreated = await unlBiz("POST", "/api/affiliate/offers", { perkId: "pct10", commissionPct: 10 });
  const unlOfferId = unlCreated.data.offer && unlCreated.data.offer.id;
  check("unlinked pair: the business side creates its affiliate offer (seeded session)", unlCreated.status === 201 && !!unlOfferId, JSON.stringify(unlCreated.data).slice(0, 200));
  const unlBoard = await unlCr("GET", "/api/affiliate/mine");
  check("unlinked pair: own business's offer is ABSENT from the creator board", unlBoard.status === 200 && !((unlBoard.data.offers || []).some((o) => o.offer.id === unlOfferId)), JSON.stringify((unlBoard.data.offers || []).map((o) => o.offer.id)));
  check("unlinked pair: an unrelated business's offer IS on her board", (unlBoard.data.offers || []).some((o) => o.offer.id === offerId));
  const unlAccept = await unlCr("POST", `/api/affiliate/offers/${unlOfferId}/accept`, {});
  check("unlinked pair: self-accept refused 403 (pair check catches what the family set cannot)", unlAccept.status === 403, `${unlAccept.status} ${JSON.stringify(unlAccept.data).slice(0, 160)}`);
  check("unlinked pair: NO affiliate code minted for the self-accept", noSelfAcceptance(unlOfferId, "cr-dualu383"));
  const benUnl = await ben("POST", `/api/affiliate/offers/${unlOfferId}/accept`, {});
  check("unlinked pair control: an unrelated creator CAN accept the unlinked business's offer", benUnl.status === 200 && /^BEN383-/.test((benUnl.data.acceptance || {}).code || ""), JSON.stringify(benUnl.data).slice(0, 200));
} finally {
  await stopServer();
}

console.log(`\nverify-affiliate: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
