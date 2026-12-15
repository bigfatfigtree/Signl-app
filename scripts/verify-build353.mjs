// Build -353 verification: LOCAL BUSINESS TEAM SEATS + ROLES
// ON BOTH LANES.
//   1. Static pins: stamp, the bizseats module + router wiring
//      (seat resolution, fences, swap allowlist), the national
//      role plumbing, the client panels.
//   2. API end-to-end against the dev server, seeded by
//      scripts/qa-build353-seed.mjs: the local walk (invite ->
//      accept -> the member works offers, bookings, messages
//      and reports under the owner), the owner-only fences for
//      member AND admin, admin powers and their limits, the
//      owner's role change taking effect on the next request,
//      removal ending access at once, leave, cross-account
//      isolation, the accept guards, and the national roles
//      (a legacy seat record with NO role field reads as
//      member and keeps working).
// Run: node scripts/verify-build353.mjs
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const PORT = 8937;
const BASE = `http://localhost:${PORT}`;
const ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PASSWORD = "AdminPass!353x";
const DB = path.join(os.tmpdir(), `signl-verify-build353-${Date.now()}.json`);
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
const bizSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/bizseats.js"), "utf8");
check("stamp: -353 in build.js and the shell", buildSrc.includes('2026.12.14-392') && indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.14-392"'));
check("server: bizseats module owns bseat records + the seats handler", bizSrc.includes("bseat:") && bizSrc.includes("handleBizSeatsApi") && bizSrc.includes("seatRoleOf"));
check("server: router dispatches /business/seats to the module with the actor", routerSrc.includes('seg[0] === "business" && seg[1] === "seats"') && routerSrc.includes("bizseats.handleBizSeatsApi"));
check("server: router resolves seat353 with point gets and swaps only the working surfaces", routerSrc.includes("let seat353 = null") && routerSrc.includes("SEAT_WORK_SEGS353") && routerSrc.includes("ME_PERSONAL353") && routerSrc.includes("user = seat353.owner"));
check("server: owner-only fences ride the router (plan, profile, photo, market, square, staff pin)", routerSrc.includes("Plan and billing belong to the account owner") && routerSrc.includes("The business profile belongs to the account owner") && routerSrc.includes("The staff PIN belongs to the account owner") && routerSrc.includes("The register connection belongs to the account owner"));
check("server: /auth/me carries seatOf + seatRole + seatBusinessName", routerSrc.includes("meUser.seatRole") && routerSrc.includes("meUser.seatBusinessName"));
check("server: national seats are role-aware (roleOf, viewerRole, role endpoint, admin limits)", natSrc.includes("function seatRoleOf") && natSrc.includes("viewerRole") && natSrc.includes('seg[2] === "role"') && natSrc.includes("Admins can remove member seats") && natSrc.includes("seatRole,"));
check("client: local team panel + member card + accept/leave wired", appJs.includes("loadBizSeats") && appJs.includes("bizMemberCardHtml") && appJs.includes('api("GET", "/business/seats")') && appJs.includes("bizAcceptSeat") && appJs.includes("bizLeaveSeat") && appJs.includes('api("GET", "/business/seats/invites")'));
check("client: national panel is role-aware (picker for owner, role choice on invite, admin panel)", appJs.includes("natSeatRole") && appJs.includes('id="nat-seat-role"') && appJs.includes('u.seatRole === "admin"'));
check("client: Plan entries hide for seat members", (appJs.match(/u\.business\.seatOf/g) || []).length >= 4);
console.log("== static: fix pass (review B1, B2, M1, M2, minors) ==");
check("fix B1: the router fences the WHOLE billing segment for seat actors", routerSrc.includes('if (seg[0] === "billing") return err(403, `Plan and billing belong to the account owner.'));
check("fix B2+M1: walkin and license-requests ride the seat swap", routerSrc.includes('"walkin", "license-requests"'));
check("fix M2: both lanes stash priorBusiness at accept and restore it on removal/leave", bizSrc.includes("seat.priorBusiness") && bizSrc.includes("restoredLocalBusiness") && bizSrc.includes("restoreLocalMember") && natSrc.includes("seat.priorBusiness") && natSrc.includes("restoredNationalBusiness"));
check("fix minor c: the bizseats header says what the invites read actually does", bizSrc.includes("one full bseat: prefix list for the invitee's") && bizSrc.includes("rows filtered to the caller's email in") && !bizSrc.includes("reads here are point gets or one prefix list"));
check("fix minors a+b: seat-aware profile head line and role-aware team panel line", appJs.includes("The account owner manages this page") && appJs.includes("Only the account owner removes an admin") && (appJs.match(/Only the account owner removes an admin/g) || []).length === 2);
check("client: no pill buttons in the -353 additions", !appJs.slice(appJs.indexOf("function bizMemberCardHtml"), appJs.indexOf("async function bizLeaveSeat")).includes("pill") && !appJs.slice(appJs.indexOf("async function loadBizSeats"), appJs.indexOf("async function bizInviteSeat")).includes("pill"));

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
const TINY_PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";
const fenceHit = (r) => r.status === 403 && /account owner/.test((r.data && r.data.error) || "");

try {
  execFileSync("node", ["scripts/qa-build353-seed.mjs", DB], { cwd: ROOT, stdio: "pipe" });
  startServer();
  check("dev server boots", await waitUp());
  const bootRes = await fetch(BASE + "/api/bootstrap");
  check("bootstrap carries the -353 stamp", bootRes.headers.get("x-signl-build") === "2026.12.14-392", String(bootRes.headers.get("x-signl-build")));

  const owner = client();
  const member = client();
  const admin = client();
  const member2 = client();
  const operator = client();
  const other = client();
  check("local owner + shells sign in", (await owner("POST", "/api/auth/login", { email: "owner353@fixtures.dev", password: "OwnerPass!353" })).status === 200
    && (await member("POST", "/api/auth/login", { email: "member353@fixtures.dev", password: "MemberPass!353" })).status === 200
    && (await admin("POST", "/api/auth/login", { email: "admin353@fixtures.dev", password: "MemberPass!353" })).status === 200
    && (await member2("POST", "/api/auth/login", { email: "member2-353@fixtures.dev", password: "MemberPass!353" })).status === 200
    && (await operator("POST", "/api/auth/login", { email: "operator353@fixtures.dev", password: "MemberPass!353" })).status === 200
    && (await other("POST", "/api/auth/login", { email: "other353@fixtures.dev", password: "OwnerPass!353" })).status === 200);

  console.log("== api: local invite -> accept ==");
  const inv = await owner("POST", "/api/business/seats", { email: "member353@fixtures.dev" });
  check("the owner invites a member seat by email", inv.status === 201 && inv.data.seat.status === "invited" && inv.data.seat.role === "member", JSON.stringify(inv.data).slice(0, 200));
  const invDupe = await owner("POST", "/api/business/seats", { email: "member353@fixtures.dev" });
  check("a duplicate invite is refused in plain words", invDupe.status === 409, String(invDupe.status));
  await owner("POST", "/api/business/seats", { email: "operator353@fixtures.dev" });
  const opAcc = await operator("POST", "/api/business/seats/accept", { businessId: "biz-owner353" });
  check("accept guard: an account running its own local business cannot take a seat", opAcc.status === 409, JSON.stringify(opAcc.data).slice(0, 200));
  const mInv = await member("GET", "/api/business/seats/invites");
  check("the invitation waits for the invitee, naming the business", mInv.status === 200 && (mInv.data.invites || []).length === 1 && /Bella Notte/.test(mInv.data.invites[0].business || "") && mInv.data.invites[0].businessId === "biz-owner353", JSON.stringify(mInv.data).slice(0, 200));
  const mAcc = await member("POST", "/api/business/seats/accept", { businessId: "biz-owner353" });
  check("the invitee accepts and joins the team", mAcc.status === 200 && mAcc.data.ok === true, JSON.stringify(mAcc.data).slice(0, 200));
  const mMe = await member("GET", "/api/auth/me");
  check("/auth/me names the seat: owner id, member role, business name", mMe.data.user.seatOf === "biz-owner353" && mMe.data.user.seatRole === "member" && mMe.data.user.seatBusinessName === "Bella Notte", JSON.stringify(mMe.data.user || {}).slice(0, 300));

  console.log("== api: the member works the owner's business ==");
  const mOffers = await member("GET", "/api/offers");
  const mOfferIds = (mOffers.data.offers || []).map((o) => o.id);
  check("the member sees the owner's offers, and none of business B's", mOfferIds.includes("offer-353") && !mOfferIds.includes("offer-b353"), JSON.stringify(mOfferIds));
  const mCreate = await member("POST", "/api/offers", { title: "Member made offer", whatComped: "Dinner for two", spots: 1, dollarCap: 50, businessId: "biz-other353" });
  check("the member creates an offer on the OWNER's account (a forged businessId in the body is ignored)", mCreate.status === 201 && mCreate.data.offer.businessId === "biz-owner353", JSON.stringify(mCreate.data).slice(0, 250));
  const mEdit = await member("PATCH", `/api/offers/${(mCreate.data.offer || {}).id}`, { title: "Member made offer, edited" });
  check("the member edits the offer", mEdit.status === 200 && /edited/.test((mEdit.data.offer || {}).title || ""), JSON.stringify(mEdit.data).slice(0, 200));
  const oOffers = await owner("GET", "/api/offers");
  check("the owner sees the member's work in the shared list", (oOffers.data.offers || []).some((o) => o.id === (mCreate.data.offer || {}).id));
  const mBookings = await member("GET", "/api/bookings");
  check("the member sees the owner's bookings", (mBookings.data.bookings || []).some((b) => b.id === "booking-353"), JSON.stringify(mBookings.data).slice(0, 200));
  const mMsg = await member("POST", "/api/messages", { toUserId: "creator-353", body: "Hi Maya, confirming your visit on Friday." });
  check("the member sends a message in the owner's thread", mMsg.status === 200 || mMsg.status === 201, JSON.stringify(mMsg.data).slice(0, 200));
  const oThread = await owner("GET", "/api/messages?with=creator-353");
  check("the owner reads the member's message in the same thread", (oThread.data.messages || []).some((m) => /confirming your visit/.test(m.body || "") && m.fromId === "biz-owner353"), JSON.stringify(oThread.data).slice(0, 250));
  const mHome = await member("GET", "/api/me/business-home");
  check("the member reads the owner's business home (reports lane)", mHome.status === 200 && /Bella Notte/.test(JSON.stringify(mHome.data)), String(mHome.status));
  const mStats = await member("GET", "/api/business/stats");
  check("the member reads the owner's business stats", mStats.status === 200, String(mStats.status));
  const mStaff = await member("GET", "/api/me/staff");
  check("the member can read the staff code surface (the counter team needs it)", mStaff.status === 200 && typeof mStaff.data.staffCode !== "undefined", JSON.stringify(mStaff.data).slice(0, 200));

  console.log("== api: fix pass — walk-in redemption + license requests ride the swap (B2, M1) ==");
  const mWalk = await member("POST", "/api/walkin/redeem", { code: "K7QX-9MDP" });
  check("fix B2: the member redeems the OWNER's walk-in code at the counter", mWalk.status === 200 && mWalk.data.walkins === 1 && mWalk.data.deduped === false, JSON.stringify(mWalk.data).slice(0, 250));
  const oWalk = await owner("POST", "/api/walkin/redeem", { code: "K7QX-9MDP" });
  check("fix B2: the owner redeems the same code too (success where the member succeeded)", oWalk.status === 200, JSON.stringify(oWalk.data).slice(0, 200));
  const mLic = await member("GET", "/api/license-requests");
  check("fix M1: the member's license list shows the OWNER's requests", mLic.status === 200 && (mLic.data.licenseRequests || []).some((l) => l.id === "license-353" && l.status === "countered"), JSON.stringify(mLic.data).slice(0, 250));
  const mLicDec = await member("POST", "/api/license-requests/license-353/counter-decision", { decision: "accept" });
  check("fix M1: the member can counter-decide the owner's license request", mLicDec.status === 200 && mLicDec.data.licenseRequest && mLicDec.data.licenseRequest.status === "granted" && mLicDec.data.licenseRequest.fee === 120, JSON.stringify(mLicDec.data).slice(0, 250));
  const oLic = await owner("GET", "/api/license-requests");
  check("fix M1: the owner sees the member's decision on the shared list", oLic.status === 200 && (oLic.data.licenseRequests || []).some((l) => l.id === "license-353" && l.status === "granted"));

  console.log("== api: fences, member ==");
  check("member: plan pick fenced", fenceHit(await member("POST", "/api/me/plan", { planId: "self-service" })));
  check("member: profile save fenced", fenceHit(await member("PATCH", "/api/me/profile", { businessName: "Nope" })));
  check("member: photo add fenced", fenceHit(await member("POST", "/api/me/photo", { dataUrl: TINY_PNG })));
  check("member: photo remove fenced", fenceHit(await member("DELETE", "/api/me/photo/0", {})));
  check("member: market change fenced", fenceHit(await member("POST", "/api/me/market", { market: "Virginia Beach" })));
  check("member: square mutation fenced", fenceHit(await member("POST", "/api/me/square/disconnect", {})));
  check("member: square connect start fenced", fenceHit(await member("GET", "/api/me/square/start")));
  const mSqStatus = await member("GET", "/api/me/square");
  check("member: square STATUS read still passes", !fenceHit(mSqStatus), JSON.stringify(mSqStatus.data).slice(0, 150));
  check("fix B1: member: billing checkout fenced", fenceHit(await member("POST", "/api/billing/checkout", { planId: "self-service" })));
  check("fix B1: member: billing card fenced", fenceHit(await member("POST", "/api/billing/card", {})));
  check("member: staff PIN rotate fenced", fenceHit(await member("POST", "/api/me/staff/pin", { pin: "1234" })));
  check("member: staff signout-all fenced", fenceHit(await member("POST", "/api/me/staff/signout-all", {})));
  check("member: seat list fenced (manages nothing)", (await member("GET", "/api/business/seats")).status === 403);
  check("member: seat invite fenced", (await member("POST", "/api/business/seats", { email: "x@fixtures.dev" })).status === 403);
  check("member: seat remove fenced", (await member("DELETE", "/api/business/seats", { email: "admin353@fixtures.dev" })).status === 403);
  check("member: role change fenced", (await member("POST", "/api/business/seats/role", { email: "member353@fixtures.dev", role: "admin" })).status === 403);

  console.log("== api: the owner passes every fence ==");
  check("owner: plan pick passes", (await owner("POST", "/api/me/plan", { planId: "self-service" })).status === 200);
  const oProf = await owner("PATCH", "/api/me/profile", { businessName: "Bella Notte" });
  check("owner: profile save passes", oProf.status === 200, JSON.stringify(oProf.data).slice(0, 150));
  check("owner: photo add passes", (await owner("POST", "/api/me/photo", { dataUrl: TINY_PNG })).status === 200);
  check("owner: photo remove passes", (await owner("DELETE", "/api/me/photo/0", {})).status === 200);
  check("owner: staff PIN set passes", (await owner("POST", "/api/me/staff/pin", { pin: "1234" })).status === 200);
  const oMarket = await owner("POST", "/api/me/market", { market: "Virginia Beach" });
  check("owner: market route is not fenced", !fenceHit(oMarket), JSON.stringify(oMarket.data).slice(0, 150));
  const oSq = await owner("GET", "/api/me/square/start");
  check("owner: square connect start is not fenced", !fenceHit(oSq), JSON.stringify(oSq.data).slice(0, 150));
  const oBill = await owner("POST", "/api/billing/checkout", { planId: "self-service" });
  check("fix B1: owner: billing checkout passes the fence (reaches the not-configured answer, not a 403)", !fenceHit(oBill) && oBill.status === 503, JSON.stringify(oBill.data).slice(0, 200));
  const oCard = await owner("POST", "/api/billing/card", {});
  check("fix B1: owner: billing card passes the fence (reaches the not-configured answer, not a 403)", !fenceHit(oCard) && oCard.status === 503, JSON.stringify(oCard.data).slice(0, 200));
  const oStaff = await owner("GET", "/api/me/staff");
  const mStaff2 = await member("GET", "/api/me/staff");
  check("the member's staff read is the OWNER's code and PIN state", mStaff2.status === 200 && mStaff2.data.staffCode === oStaff.data.staffCode && mStaff2.data.staffPinSet === true, JSON.stringify(mStaff2.data).slice(0, 200));

  console.log("== api: admin powers and their limits ==");
  const aInv = await owner("POST", "/api/business/seats", { email: "admin353@fixtures.dev", role: "admin" });
  check("the owner invites an ADMIN seat", aInv.status === 201 && aInv.data.seat.role === "admin", JSON.stringify(aInv.data).slice(0, 200));
  check("the admin accepts", (await admin("POST", "/api/business/seats/accept", { businessId: "biz-owner353" })).status === 200);
  const aMe = await admin("GET", "/api/auth/me");
  check("/auth/me names the admin role", aMe.data.user.seatRole === "admin" && aMe.data.user.seatOf === "biz-owner353");
  check("admin: plan pick fenced", fenceHit(await admin("POST", "/api/me/plan", { planId: "self-service" })));
  check("fix B1: admin: billing checkout fenced", fenceHit(await admin("POST", "/api/billing/checkout", { planId: "self-service" })));
  check("fix B1: admin: billing card fenced", fenceHit(await admin("POST", "/api/billing/card", {})));
  check("admin: profile save fenced", fenceHit(await admin("PATCH", "/api/me/profile", { businessName: "Nope" })));
  check("admin: staff PIN fenced", fenceHit(await admin("POST", "/api/me/staff/pin", { pin: "9999" })));
  const aList = await admin("GET", "/api/business/seats");
  check("admin: the seat list opens, marked viewerRole admin", aList.status === 200 && aList.data.viewerRole === "admin" && (aList.data.seats || []).some((s) => s.email === "member353@fixtures.dev" && s.role === "member"), JSON.stringify(aList.data).slice(0, 250));
  const aInvM = await admin("POST", "/api/business/seats", { email: "member2-353@fixtures.dev" });
  check("admin: inviting a MEMBER works", aInvM.status === 201 && aInvM.data.seat.role === "member", JSON.stringify(aInvM.data).slice(0, 200));
  check("admin: inviting an ADMIN is refused", (await admin("POST", "/api/business/seats", { email: "third353@fixtures.dev", role: "admin" })).status === 403);
  check("admin: a role change is refused", (await admin("POST", "/api/business/seats/role", { email: "member353@fixtures.dev", role: "admin" })).status === 403);
  check("admin: removing an ADMIN seat is refused", (await admin("DELETE", "/api/business/seats", { email: "admin353@fixtures.dev" })).status === 403);
  check("admin: removing a MEMBER seat works", (await admin("DELETE", "/api/business/seats", { email: "member2-353@fixtures.dev" })).status === 200);

  console.log("== api: owner role change, one-team guard, removal, leave ==");
  const roleUp = await owner("POST", "/api/business/seats/role", { email: "member353@fixtures.dev", role: "admin" });
  check("the owner promotes the member to admin", roleUp.status === 200 && roleUp.data.seat.role === "admin", JSON.stringify(roleUp.data).slice(0, 150));
  const mListUp = await member("GET", "/api/business/seats");
  check("the promotion takes effect on the member's NEXT request", mListUp.status === 200 && mListUp.data.viewerRole === "admin", JSON.stringify(mListUp.data).slice(0, 150));
  await owner("POST", "/api/business/seats/role", { email: "member353@fixtures.dev", role: "member" });
  check("demotion takes effect too: the seat list closes again", (await member("GET", "/api/business/seats")).status === 403);
  await other("POST", "/api/business/seats", { email: "member353@fixtures.dev" });
  const crossAcc = await member("POST", "/api/business/seats/accept", { businessId: "biz-other353" });
  check("one team at a time: a seated member cannot accept business B's invite", crossAcc.status === 409, String(crossAcc.status));
  const rm = await owner("DELETE", "/api/business/seats", { email: "member353@fixtures.dev" });
  check("the owner removes the member", rm.status === 200 && rm.data.ok === true);
  const mMeAfter = await member("GET", "/api/auth/me");
  check("after removal the seat standing is gone from /auth/me", !mMeAfter.data.user.seatOf && !mMeAfter.data.user.seatRole, JSON.stringify(mMeAfter.data.user || {}).slice(0, 200));
  const mBizAfter = (mMeAfter.data.user || {}).business || {};
  check("fix M2: removal restores the ex-member's OWN business identity (name, category, about, neighborhood, ZIP)", mBizAfter.businessName === "Member Shell LLC" && mBizAfter.category === "Retail" && mBizAfter.about === "The member's own little shop." && mBizAfter.neighborhood === "Shore Drive" && mBizAfter.zip === "23455", JSON.stringify(mBizAfter).slice(0, 300));
  const mHomeAfter = await member("GET", "/api/me/business-home");
  check("fix M2: the ex-member's business home no longer wears the owner's name or copy", mHomeAfter.status === 200 && !/Bella Notte/.test(JSON.stringify(mHomeAfter.data)) && !/Italian in Virginia Beach/.test(JSON.stringify(mHomeAfter.data)), JSON.stringify(mHomeAfter.data).slice(0, 250));
  const mOffersAfter = await member("GET", "/api/offers");
  check("after removal the owner's offers are out of reach", !(mOffersAfter.data.offers || []).some((o) => o.id === "offer-353"));
  const aLeave = await admin("POST", "/api/business/seats/leave", {});
  check("the admin can leave the team", aLeave.status === 200 && aLeave.data.ok === true, JSON.stringify(aLeave.data).slice(0, 150));
  const aOffersAfter = await admin("GET", "/api/offers");
  check("after leaving, the owner's offers are out of reach", !(aOffersAfter.data.offers || []).some((o) => o.id === "offer-353"));
  const aMeAfter = await admin("GET", "/api/auth/me");
  const aBizAfter = (aMeAfter.data.user || {}).business || {};
  check("fix M2: LEAVE restores the ex-admin's OWN business identity too", aBizAfter.businessName === "Admin Shell LLC" && aBizAfter.category === "Cafes" && aBizAfter.about === "The admin's own coffee cart." && aBizAfter.neighborhood === "Town Center" && aBizAfter.zip === "23452", JSON.stringify(aBizAfter).slice(0, 300));

  console.log("== api: fix pass — a member with NO prior business keeps none of the owner's identity (M2) ==");
  const blank = client();
  check("the blank shell signs in", (await blank("POST", "/api/auth/login", { email: "blank353@fixtures.dev", password: "MemberPass!353" })).status === 200);
  await owner("POST", "/api/business/seats", { email: "blank353@fixtures.dev" });
  check("the blank shell accepts a seat", (await blank("POST", "/api/business/seats/accept", { businessId: "biz-owner353" })).status === 200);
  const bMeSeated = await blank("GET", "/api/auth/me");
  check("while seated, the blank shell carries the owner's mirror", ((bMeSeated.data.user || {}).business || {}).businessName === "Bella Notte", JSON.stringify((bMeSeated.data.user || {}).business || {}).slice(0, 200));
  check("the owner removes the blank shell", (await owner("DELETE", "/api/business/seats", { email: "blank353@fixtures.dev" })).status === 200);
  const bMeAfter = await blank("GET", "/api/auth/me");
  const bBizAfter = (bMeAfter.data.user || {}).business || {};
  check("fix M2: after removal the blank shell does NOT present the owner's name or about as its own", bBizAfter.businessName !== "Bella Notte" && bBizAfter.about !== "Italian in Virginia Beach." && !bBizAfter.seatOf, JSON.stringify(bBizAfter).slice(0, 250));

  console.log("== api: national roles ==");
  const brand = client();
  const legacy = client();
  check("national brand + legacy member sign in", (await brand("POST", "/api/auth/login", { email: "brand353@fixtures.dev", password: "BrandPass!353" })).status === 200
    && (await legacy("POST", "/api/auth/login", { email: "legacy353@fixtures.dev", password: "MemberPass!353" })).status === 200);
  const lMe = await legacy("GET", "/api/national/me");
  check("legacy seat (NO role field) reads as member and still works", lMe.status === 200 && lMe.data.account.seatMember === true && lMe.data.account.seatRole === "member", JSON.stringify(lMe.data.account || {}).slice(0, 250));
  check("legacy member manages no seats", (await legacy("GET", "/api/national/seats")).status === 403);
  check("fix B1: national member: billing checkout fenced (both lanes)", fenceHit(await legacy("POST", "/api/billing/checkout", { planId: "self-service" })));
  check("fix B1: national member: billing card fenced (both lanes)", fenceHit(await legacy("POST", "/api/billing/card", {})));
  check("legacy member: brand profile save fenced in the router (either lane)", fenceHit(await legacy("PATCH", "/api/me/profile", { brandName: "Nope" })));
  const naInv = await brand("POST", "/api/national/seats", { email: "nadmin353@fixtures.dev", role: "admin" });
  check("the brand owner invites an ADMIN seat", naInv.status === 201 && naInv.data.seat.role === "admin", JSON.stringify(naInv.data).slice(0, 200));
  const nadmin = client();
  const naSu = await nadmin("POST", "/api/auth/register", { role: "business", scope: "national", email: "nadmin353@fixtures.dev", password: "MemberPass!353", name: "Nat Admin", businessName: "Nat Admin Shell LLC", agreedTerms: true });
  check("the national admin invitee signs up", naSu.status === 200 || naSu.status === 201, JSON.stringify(naSu.data).slice(0, 200));
  await nadmin("POST", "/api/auth/login", { email: "nadmin353@fixtures.dev", password: "MemberPass!353" });
  check("the national admin accepts", (await nadmin("POST", "/api/national/seats/accept", { businessId: "brand-353" })).status === 200);
  const naMe = await nadmin("GET", "/api/national/me");
  check("/national/me carries the admin seatRole", naMe.status === 200 && naMe.data.account.seatRole === "admin", JSON.stringify(naMe.data.account || {}).slice(0, 200));
  const naAuthMe = await nadmin("GET", "/api/auth/me");
  check("/auth/me carries the national admin's seat standing too", naAuthMe.data.user.seatRole === "admin" && naAuthMe.data.user.seatBusinessName === "Tropic Fixture", JSON.stringify(naAuthMe.data.user || {}).slice(0, 250));
  const naList = await nadmin("GET", "/api/national/seats");
  check("national admin: the seat list opens with roles + viewerRole", naList.status === 200 && naList.data.viewerRole === "admin" && (naList.data.seats || []).some((s) => s.email === "legacy353@fixtures.dev" && s.role === "member"), JSON.stringify(naList.data).slice(0, 300));
  check("national admin: inviting a member works", (await nadmin("POST", "/api/national/seats", { email: "nmember353@fixtures.dev" })).status === 201);
  check("national admin: inviting an admin is refused", (await nadmin("POST", "/api/national/seats", { email: "nthird353@fixtures.dev", role: "admin" })).status === 403);
  check("national admin: a role change is refused", (await nadmin("POST", "/api/national/seats/role", { email: "legacy353@fixtures.dev", role: "admin" })).status === 403);
  check("national admin: removing an admin seat is refused", (await nadmin("DELETE", "/api/national/seats", { email: "nadmin353@fixtures.dev" })).status === 403);
  check("national admin: removing a member seat works", (await nadmin("DELETE", "/api/national/seats", { email: "legacy353@fixtures.dev" })).status === 200);
  const lMeAfter = await legacy("GET", "/api/auth/me");
  const lBizAfter = (lMeAfter.data.user || {}).business || {};
  check("fix M2: a PRE-FIX national seat (no stash) falls back to clearing the owner's mirror on removal", lBizAfter.brandName !== "Tropic Fixture" && lBizAfter.businessName !== "Fixture Nutrition Inc" && lBizAfter.brandAbout !== "Liquid vitamins and daily wellness drinks, sold from our own online store." && lBizAfter.scope !== "national" && !lBizAfter.seatOf, JSON.stringify(lBizAfter).slice(0, 300));
  check("national admin: brand profile save fenced", fenceHit(await nadmin("PATCH", "/api/me/profile", { brandName: "Nope" })));
  const nmember = client();
  await nmember("POST", "/api/auth/register", { role: "business", scope: "national", email: "nmember353@fixtures.dev", password: "MemberPass!353", name: "Nat Member", businessName: "Nat Member Shell LLC", agreedTerms: true });
  await nmember("POST", "/api/auth/login", { email: "nmember353@fixtures.dev", password: "MemberPass!353" });
  check("the national member accepts", (await nmember("POST", "/api/national/seats/accept", { businessId: "brand-353" })).status === 200);
  const nRoleUp = await brand("POST", "/api/national/seats/role", { email: "nmember353@fixtures.dev", role: "admin" });
  check("the brand owner promotes the member to admin", nRoleUp.status === 200 && nRoleUp.data.seat.role === "admin", JSON.stringify(nRoleUp.data).slice(0, 150));
  const nmMe = await nmember("GET", "/api/national/me");
  check("the promotion shows on the member's next /national/me", nmMe.data.account.seatRole === "admin", JSON.stringify(nmMe.data.account || {}).slice(0, 200));
  await brand("POST", "/api/national/seats/role", { email: "nmember353@fixtures.dev", role: "member" });
  check("national member: profile save fenced", fenceHit(await nmember("PATCH", "/api/me/profile", { brandName: "Nope" })));
  const bList = await brand("GET", "/api/national/seats");
  check("the owner's national seat list carries roles + viewerRole owner", bList.status === 200 && bList.data.viewerRole === "owner" && (bList.data.seats || []).every((s) => typeof s.role === "string"), JSON.stringify(bList.data).slice(0, 250));
  check("fix B1: national admin: billing checkout fenced", fenceHit(await nadmin("POST", "/api/billing/checkout", { planId: "self-service" })));
  check("the brand owner removes the national member", (await brand("DELETE", "/api/national/seats", { email: "nmember353@fixtures.dev" })).status === 200);
  const nmMeAfter = await nmember("GET", "/api/auth/me");
  const nmBizAfter = (nmMeAfter.data.user || {}).business || {};
  check("fix M2: national removal restores the ex-member's OWN business name and drops the owner's brand", nmBizAfter.businessName === "Nat Member Shell LLC" && nmBizAfter.brandName !== "Tropic Fixture" && !nmBizAfter.seatOf, JSON.stringify(nmBizAfter).slice(0, 300));
} finally {
  await stopServer();
}

console.log(`\nverify-build353: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
