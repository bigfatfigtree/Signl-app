#!/usr/bin/env node
// End-to-end verification of the Manager Portal (Build -309,
// Jeff, 2026-12-10): manager role + roster scoping (a manager
// sees ONLY creators whose records name her), the offers inbox
// with approve / decline on a creator's behalf (attested creator
// books at once; an unattested creator's approval waits on their
// own rules confirmation), batch founding invites, the admin
// create-manager endpoint, and role isolation in both directions.
// Seeds ONLY the demo fixtures (scripts/seed-manager-demo.mjs)
// into a throwaway store. Run: node scripts/verify-build309.mjs
import { spawn, execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 8973;
const BASE = `http://localhost:${PORT}`;
const ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = "mgr309-admin-pass-123";
const DB = path.join(os.tmpdir(), `signl-verify-309-${Date.now()}.json`);

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + extra : ""}`); }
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
      if (i > -1) {
        const k = pair.slice(0, i).trim();
        const v = pair.slice(i + 1).trim();
        if (v) jar.set(k, v); else jar.delete(k);
      }
    }
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
    return { status: res.status, data };
  };
}

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(BASE + "/api/bootstrap"); if (r.ok) return; } catch (e) {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("dev server did not come up");
}

execFileSync("node", [path.join(ROOT, "scripts/seed-manager-demo.mjs"), DB], { stdio: "inherit" });

// ---- Fix-pass fixtures (B1/B2/B3 + should-fixes) ----
// Real-side fixtures (tester:false) cloned from the demo records,
// plus one real-side business, so the shared gates (fencing,
// market listing, status) run exactly as they do in production.
// The demo pairs stay tester-flagged and keep passing through
// the narrow fully-demo exception in managerApproveGate309.
{
  const require309 = createRequire(import.meta.url);
  const auth309 = require309("../netlify/functions/lib/auth.js");
  const db = JSON.parse(fs.readFileSync(DB, "utf8"));
  const now = new Date().toISOString();
  function cloneCreator(id, handle, email, mods = {}, creatorMods = {}) {
    const u = JSON.parse(JSON.stringify(db["user:demo-creator-maya"]));
    u.id = id; u.email = email; u.name = `Fix ${handle}`;
    Object.assign(u, mods);
    Object.assign(u.creator, { handle, instagramUrl: `https://instagram.com/${handle}`, primaryProfileUrl: `https://instagram.com/${handle}` }, creatorMods);
    db[`user:${id}`] = u; db[`email:${email}`] = { userId: id };
    return u;
  }
  function offer(id, businessId, businessName, market, creatorId, creatorHandle, extra = {}) {
    db[`offer:${id}`] = { id, businessId, businessName, market, category: "Restaurants & Dining", creatorId, creatorHandle, lane: "direct", kind: "comp", covers: 2, paidBrief: null, cashRate: null, targetTiers: null, title: `Fix offer ${id}`, whatComped: "A fix-pass fixture visit", includes: "A fix-pass fixture visit", experience: "", dollarCap: 100, visitWindow: "Any day this week", windowMode: "7days", spots: 1, status: "open", createdAt: now, updatedAt: now, ...extra };
  }
  function booking(id, offerId, creatorId, creatorName, creatorHandle) {
    const b = JSON.parse(JSON.stringify(db["booking:demo-booking-1"]));
    Object.assign(b, { id, offerId, creatorId, creatorName, creatorHandle, businessId: "fix-biz-real", businessName: "Fix Fixture Kitchen", createdAt: now, updatedAt: now });
    db[`booking:${id}`] = b;
  }
  // one real-side business
  const biz = JSON.parse(JSON.stringify(db["user:demo-biz-bistro"]));
  biz.id = "fix-biz-real"; biz.email = "fixbiz@fixtures.dev"; biz.name = "Fix Biz Owner"; biz.tester = false;
  biz.business = { ...biz.business, businessName: "Fix Fixture Kitchen" };
  db["user:fix-biz-real"] = biz; db["email:fixbiz@fixtures.dev"] = { userId: "fix-biz-real" };
  const BIZ = "Fix Fixture Kitchen", BIZID = "fix-biz-real", MGR = "demo-manager-309";
  // B1: Wally — approved, profile complete, rules NOT confirmed
  const wallyPw = auth309.hashPassword("WallyFix!309");
  cloneCreator("fix-creator-wally", "wallyfixnash", "wally@fixtures.dev",
    { tester: false, market: "Nashville", city: "Nashville", passwordSalt: wallyPw.salt, passwordHash: wallyPw.hash },
    { managerId: MGR, agreedHonestPosts: false, agreedFtcDisclosure: false, agreedPostCompliance: false, agreedAt: null });
  offer("fix-offer-w1", BIZID, BIZ, "Nashville", "fix-creator-wally", "wallyfixnash");
  offer("fix-offer-w2", BIZID, BIZ, "Nashville", "fix-creator-wally", "wallyfixnash");
  // B3 gate fixtures — one creator per gate so each refusal is unambiguous
  cloneCreator("fix-creator-late", "latefix", "late@fixtures.dev", { tester: false, lateStreakPauseUntil: new Date(Date.now() + 7 * 86400000).toISOString() }, { managerId: MGR });
  offer("fix-offer-late", BIZID, BIZ, "New York City", "fix-creator-late", "latefix");
  cloneCreator("fix-creator-cap", "capfix", "cap@fixtures.dev", { tester: false }, { managerId: MGR, maxVisitsPerWeek: 1 });
  booking("fix-booking-cap", "fix-offer-other", "fix-creator-cap", "Fix capfix", "capfix");
  offer("fix-offer-cap", BIZID, BIZ, "New York City", "fix-creator-cap", "capfix");
  cloneCreator("fix-creator-pending", "pendingfix", "pending@fixtures.dev", { tester: false, status: "pending", reviewedAt: null }, { managerId: MGR });
  offer("fix-offer-pending", BIZID, BIZ, "New York City", "fix-creator-pending", "pendingfix");
  cloneCreator("fix-creator-showcase", "showcasefix", "showcase@fixtures.dev", { tester: false, demoShowcase: true }, { managerId: MGR });
  offer("fix-offer-showcase", BIZID, BIZ, "New York City", "fix-creator-showcase", "showcasefix");
  cloneCreator("fix-creator-base", "basefix", "base@fixtures.dev", { tester: false }, { managerId: MGR });
  offer("fix-offer-unlisted", BIZID, BIZ, "Miami", "fix-creator-base", "basefix");
  offer("fix-offer-decline", BIZID, BIZ, "New York City", "fix-creator-base", "basefix");
  offer("fix-offer-spots", BIZID, BIZ, "New York City", "fix-creator-base", "basefix", { spots: 1 });
  booking("fix-booking-spots", "fix-offer-spots", "demo-creator-maya", "Maya Chen (Demo)", "mayaeatsnyc");
  offer("fix-offer-fenced", "demo-biz-bistro", "Blue Door Bistro (Demo)", "New York City", "fix-creator-base", "basefix");
  offer("fix-offer-filled", BIZID, BIZ, "New York City", "fix-creator-base", "basefix", { spots: 2, status: "filled" });
  booking("fix-booking-filled", "fix-offer-filled", "demo-creator-maya", "Maya Chen (Demo)", "mayaeatsnyc");
  // B2 admin-link fixture: a signed-up creator with NO manager,
  // named in a batch that predates the automatic signup link
  const orphan = cloneCreator("fix-creator-orphan", "orphanfix", "orphan@fixtures.dev", { tester: false }, {});
  delete orphan.creator.managerId; delete orphan.creator.managerLinkedAt;
  db["user:fix-creator-orphan"] = orphan;
  db["mgrinvite:fix-invite-orphan"] = { id: "fix-invite-orphan", managerId: MGR, status: "submitted", createdAt: now, entries: [{ name: "Fix orphanfix", handle: "orphanfix", platform: "instagram", market: "New York City" }] };
  fs.writeFileSync(DB, JSON.stringify(db));
}

const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], {
  cwd: ROOT,
  env: { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, ADMIN_EMAIL, ADMIN_PASSWORD: ADMIN_PW, APP_URL: BASE, SIGNL_TEST_ALLOW_BUSINESS: "1" },
  stdio: "pipe",
});
server.stderr.on("data", (d) => process.stderr.write(`[server] ${d}`));

try {
  await waitForServer();
  const anon = client();
  const mgr = client();
  const creator = client();
  const admin = client();

  const noAuth = await anon("GET", "/api/manager/summary");
  check("unauthenticated summary is refused", noAuth.status === 401 || noAuth.status === 403, String(noAuth.status));

  const login = await mgr("POST", "/api/auth/login", { email: "demo-manager@magpielocal.com", password: "ManagerDemo!309" });
  check("demo manager logs in", login.status === 200, JSON.stringify(login.data).slice(0, 200));
  check("manager session carries the manager role", login.data && login.data.user && login.data.user.role === "manager", JSON.stringify(login.data && login.data.user && login.data.user.role));

  const sum = await mgr("GET", "/api/manager/summary");
  check("summary loads", sum.status === 200, String(sum.status));
  const roster = (sum.data && sum.data.roster) || [];
  const handles = roster.map((r) => r.handle);
  check("roster holds the four linked creators", ["mayaeatsnyc", "jordfitmia", "priyainatx", "samshootsnash"].every((h) => handles.includes(h)), handles.join(","));
  check("unmatched batch invite shows as an Invited row", roster.some((r) => r.handle === "leoplatesla" && r.status === "invited"), JSON.stringify(roster.map((r) => [r.handle, r.status])));
  check("another manager's creator never appears", !handles.includes("rileyinvb"), handles.join(","));
  const maya = roster.find((r) => r.handle === "mayaeatsnyc");
  check("Maya's local followers = 62% of her 51,100 stack", maya && maya.localFollowers === Math.round(51100 * 0.62) && maya.totalFollowers === 51100, JSON.stringify(maya));
  check("Priya reads In review (pending)", roster.some((r) => r.handle === "priyainatx" && r.status === "pending"));

  const offers = (sum.data && sum.data.offers) || [];
  const offerIds = offers.map((o) => o.id);
  check("offers inbox holds the six roster offers", ["demo-offer-1", "demo-offer-2", "demo-offer-3", "demo-offer-4", "demo-offer-5", "demo-offer-6"].every((id) => offerIds.includes(id)), offerIds.join(","));
  check("the other manager's offer never appears", !offerIds.includes("demo-offer-7"));
  check("four offers wait for a decision", ["demo-offer-1", "demo-offer-2", "demo-offer-3", "demo-offer-4"].every((id) => offers.some((o) => o.id === id && o.state === "waiting")), JSON.stringify(offers.map((o) => [o.id, o.state])));
  check("offer-5 reads booked, offer-6 reads declined", offers.some((o) => o.id === "demo-offer-5" && o.state === "booked") && offers.some((o) => o.id === "demo-offer-6" && o.state === "declined"));

  const detail = await mgr("GET", "/api/manager/creator/demo-creator-maya");
  check("creator switcher detail loads for Maya", detail.status === 200 && detail.data.creator && detail.data.creator.handle === "mayaeatsnyc", String(detail.status));
  check("Maya's detail carries her past booking and post count", detail.data.bookings && detail.data.bookings.some((b) => b.id === "demo-booking-1") && detail.data.postsCount === 1, JSON.stringify(detail.data.bookings && detail.data.bookings.length));
  const otherDetail = await mgr("GET", "/api/manager/creator/demo-creator-other");
  check("another manager's creator detail is refused", otherDetail.status === 403 || otherDetail.status === 404, String(otherDetail.status));

  const approveMaya = await mgr("POST", "/api/manager/offers/demo-offer-1/approve");
  check("approving for an attested creator books at once", approveMaya.status === 201 && approveMaya.data.state === "booked" && !!approveMaya.data.bookingId, JSON.stringify(approveMaya.data).slice(0, 200));
  const approveSam = await mgr("POST", "/api/manager/offers/demo-offer-4/approve");
  check("approving for an unattested creator waits on their rules confirm", approveSam.status === 200 && approveSam.data.state === "approved_waiting_creator", JSON.stringify(approveSam.data).slice(0, 200));
  // Build -311: Jordan is a MONITOR creator in the seed now — she
  // decides her own offers, so a manager decline is refused by
  // design (Jeff's Monitor ruling). The decline path itself is
  // exercised on a Full-run fixture creator below.
  const declineJordan = await mgr("POST", "/api/manager/offers/demo-offer-3/decline");
  check("declining a Monitor creator's offer is refused (she decides)", declineJordan.status === 403, JSON.stringify(declineJordan.data).slice(0, 200));
  const declineFix = await mgr("POST", "/api/manager/offers/fix-offer-decline/decline");
  check("declining on a Full-run creator's behalf lands", declineFix.status === 200 && declineFix.data.state === "declined", JSON.stringify(declineFix.data).slice(0, 200));
  const declineBooked = await mgr("POST", "/api/manager/offers/demo-offer-5/decline");
  check("a booked offer cannot be declined", declineBooked.status === 409, String(declineBooked.status));
  const approveRiley = await mgr("POST", "/api/manager/offers/demo-offer-7/approve");
  check("deciding on another manager's offer is refused", approveRiley.status === 403, String(approveRiley.status));

  const sum2 = await mgr("GET", "/api/manager/summary");
  const offers2 = sum2.data.offers || [];
  check("after decisions: offer-1 booked, offer-4 waiting on creator, offer-3 still waiting (Monitor decides), fixture decline landed",
    offers2.some((o) => o.id === "demo-offer-1" && o.state === "booked") &&
    offers2.some((o) => o.id === "demo-offer-4" && o.state === "approved_waiting_creator") &&
    offers2.some((o) => o.id === "demo-offer-3" && o.state === "waiting") &&
    offers2.some((o) => o.id === "fix-offer-decline" && o.state === "declined"),
    JSON.stringify(offers2.map((o) => [o.id, o.state])));
  check("demo offers still waiting: offer-2 (Full run) and offer-3 (Monitor)", offers2.some((o) => o.id === "demo-offer-2" && o.state === "waiting") && offers2.some((o) => o.id === "demo-offer-3" && o.state === "waiting") && !offers2.some((o) => ["demo-offer-1", "demo-offer-4"].includes(o.id) && o.state === "waiting"), JSON.stringify(offers2.map((o) => [o.id, o.state])));

  const invite = await mgr("POST", "/api/manager/invites", { entries: [
    { name: "Test Person One", handle: "@testpersonone", market: "Denver", platform: "instagram" },
    { name: "Test Person Two", handle: "testpersontwo", market: "Chicago", platform: "tiktok" },
  ] });
  check("batch invite submits", invite.status === 201 || invite.status === 200, JSON.stringify(invite.data).slice(0, 200));
  const sum3 = await mgr("GET", "/api/manager/summary");
  check("submitted names appear as Invited roster rows", ["testpersonone", "testpersontwo"].every((h) => (sum3.data.roster || []).some((r) => r.handle === h && r.status === "invited")), JSON.stringify((sum3.data.roster || []).map((r) => r.handle)));
  check("the submission is listed for the manager", (sum3.data.invites || []).length >= 2, JSON.stringify((sum3.data.invites || []).length));
  const emptyInvite = await mgr("POST", "/api/manager/invites", { entries: [] });
  check("an empty batch is refused in plain words", emptyInvite.status === 400, String(emptyInvite.status));

  const cLogin = await creator("POST", "/api/auth/login", { email: "maya.demo@fixtures.dev", password: "DemoCreator!309" });
  check("the creator's own login still works untouched", cLogin.status === 200 && cLogin.data.user.role === "creator", String(cLogin.status));
  const cSummary = await creator("GET", "/api/manager/summary");
  check("a creator cannot read the manager summary", cSummary.status === 403, String(cSummary.status));

  const aLogin = await admin("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PW });
  check("admin logs in", aLogin.status === 200, String(aLogin.status));
  const created = await admin("POST", "/api/admin/managers", { email: "second.manager@fixtures.dev", name: "Second Manager (Demo)", agencyName: "Second Agency (Demo)" });
  check("admin creates a manager account", created.status === 201 && created.data.manager && !!created.data.manager.id, JSON.stringify(created.data).slice(0, 200));
  // The created manager gets a set-password link, not a known
  // password, so assert the stored record itself: role manager,
  // born approved, agency on the record.
  const storedDb = JSON.parse(fs.readFileSync(DB, "utf8"));
  const storedMgr = created.data.manager ? storedDb[`user:${created.data.manager.id}`] : null;
  check("created record is a born-approved manager", !!storedMgr && storedMgr.role === "manager" && storedMgr.status === "approved" && storedMgr.manager && storedMgr.manager.agencyName === "Second Agency (Demo)", JSON.stringify(storedMgr && storedMgr.role));
  const dup = await admin("POST", "/api/admin/managers", { email: "second.manager@fixtures.dev", name: "Dup", agencyName: "Dup" });
  check("a duplicate manager email is refused", dup.status === 400 || dup.status === 409, String(dup.status));

  // ================= FIX PASS =================
  // ---- B3: manager approve passes the same gates as creator accept ----
  const gLate = await mgr("POST", "/api/manager/offers/fix-offer-late/approve");
  check("B3 late-post pause gates manager approve", gLate.status === 403, `${gLate.status} ${JSON.stringify(gLate.data).slice(0, 160)}`);
  const gCap = await mgr("POST", "/api/manager/offers/fix-offer-cap/approve");
  check("B3 weekly visit cap gates manager approve", gCap.status === 403, `${gCap.status} ${JSON.stringify(gCap.data).slice(0, 160)}`);
  const gPending = await mgr("POST", "/api/manager/offers/fix-offer-pending/approve");
  check("B3 creator status (pending) gates manager approve", gPending.status === 403, `${gPending.status} ${JSON.stringify(gPending.data).slice(0, 160)}`);
  const gShowcase = await mgr("POST", "/api/manager/offers/fix-offer-showcase/approve");
  check("B3 demo-showcase fence gates manager approve", gShowcase.status === 403, `${gShowcase.status} ${JSON.stringify(gShowcase.data).slice(0, 160)}`);
  const gUnlisted = await mgr("POST", "/api/manager/offers/fix-offer-unlisted/approve");
  check("B3 market listing gates manager approve", gUnlisted.status === 403, `${gUnlisted.status} ${JSON.stringify(gUnlisted.data).slice(0, 160)}`);
  const gSpots = await mgr("POST", "/api/manager/offers/fix-offer-spots/approve");
  check("B3 spots capacity gates manager approve", gSpots.status === 409, `${gSpots.status} ${JSON.stringify(gSpots.data).slice(0, 160)}`);
  const gFenced = await mgr("POST", "/api/manager/offers/fix-offer-fenced/approve");
  check("B3 offer fencing gates manager approve (real creator, tester business)", gFenced.status === 404, `${gFenced.status} ${JSON.stringify(gFenced.data).slice(0, 160)}`);

  // ---- should-fix: decline cannot desync a filled offer ----
  const dFilled = await mgr("POST", "/api/manager/offers/fix-offer-filled/decline");
  check("decline of an offer filled via another spot is refused", dFilled.status === 409, `${dFilled.status} ${JSON.stringify(dFilled.data).slice(0, 160)}`);
  const dbMid = JSON.parse(fs.readFileSync(DB, "utf8"));
  check("the filled offer's status is untouched after the refused decline", dbMid["offer:fix-offer-filled"] && dbMid["offer:fix-offer-filled"].status === "filled", dbMid["offer:fix-offer-filled"] && dbMid["offer:fix-offer-filled"].status);

  // ---- B1: attestation completes a manager-approved offer ----
  const wApprove = await mgr("POST", "/api/manager/offers/fix-offer-w1/approve");
  check("B1 setup: approving for unattested Wally waits on the creator", wApprove.status === 200 && wApprove.data.state === "approved_waiting_creator", JSON.stringify(wApprove.data).slice(0, 160));
  const wally = client();
  const wLogin = await wally("POST", "/api/auth/login", { email: "wally@fixtures.dev", password: "WallyFix!309" });
  check("B1 Wally (the creator) logs in", wLogin.status === 200, String(wLogin.status));
  const wAccept = await wally("POST", "/api/offers/fix-offer-w2/accept", { agreedVisitRules: true });
  check("B1 Wally attests by accepting another offer (his own booking lands)", wAccept.status === 201 && !!wAccept.data.booking, `${wAccept.status} ${JSON.stringify(wAccept.data).slice(0, 200)}`);
  const sumW = await mgr("GET", "/api/manager/summary");
  const w1 = (sumW.data.offers || []).find((o) => o.id === "fix-offer-w1");
  check("B1 the manager-approved offer completed to BOOKED after attestation", !!w1 && w1.state === "booked" && !!w1.bookingId, JSON.stringify(w1));
  const dbB1 = JSON.parse(fs.readFileSync(DB, "utf8"));
  const w1Booking = Object.values(dbB1).find((v) => v && v.offerId === "fix-offer-w1" && v.creatorId === "fix-creator-wally" && v.status === "booked");
  check("B1 a real booking record exists for the completed offer", !!w1Booking, "");
  const bizNote = Object.entries(dbB1).filter(([k]) => k.startsWith("note:fix-biz-real:")).map(([, v]) => v);
  check("B1 the business was notified of the completed booking", bizNote.some((n) => n.kind === "booking_confirmed" && String(n.text || "").includes("Fix offer fix-offer-w1")), JSON.stringify(bizNote.map((n) => n.kind)));

  // ---- should-fix: invite dedupe against signed-up creators ----
  const dedupe = await mgr("POST", "/api/manager/invites", { entries: [
    { name: "Maya Again", handle: "@mayaeatsnyc", market: "New York City", platform: "instagram" },
    { name: "Brand New", handle: "@brandnewfix99", market: "Denver", platform: "instagram" },
  ] });
  check("dedupe: batch with one signed-up creator still submits the new name", dedupe.status === 201 && dedupe.data.invite && dedupe.data.invite.count === 1, JSON.stringify(dedupe.data).slice(0, 240));
  check("dedupe: the signed-up creator is reported as skipped (already on Magpie)", Array.isArray(dedupe.data.skipped) && dedupe.data.skipped.some((s) => s.handle === "mayaeatsnyc" && s.reason === "already_on_magpie"), JSON.stringify(dedupe.data.skipped || []));
  const dedupeOnly = await mgr("POST", "/api/manager/invites", { entries: [{ name: "Maya Only", handle: "mayaeatsnyc", market: "New York City", platform: "instagram" }] });
  check("dedupe: a batch of only signed-up creators is refused in plain words", dedupeOnly.status === 400, `${dedupeOnly.status} ${JSON.stringify(dedupeOnly.data).slice(0, 160)}`);
  const sumD = await mgr("GET", "/api/manager/summary");
  check("dedupe: the already-signed-up name never renders as an Invited row", !(sumD.data.roster || []).some((r) => r.handle === "mayaeatsnyc" && r.status === "invited"), "");

  // ---- should-fix: invite platform is stored as chosen, not hardcoded ----
  const plat = await mgr("POST", "/api/manager/invites", { entries: [{ name: "YT Creator", handle: "@ytfixcreator", market: "Denver", platform: "youtube" }] });
  check("platform: a YouTube invite submits", plat.status === 201, JSON.stringify(plat.data).slice(0, 160));
  const dbPlat = JSON.parse(fs.readFileSync(DB, "utf8"));
  const ytEntry = Object.values(dbPlat).filter((v) => v && Array.isArray(v.entries)).flatMap((v) => v.entries).find((e) => e.handle === "ytfixcreator");
  check("platform: the stored entry carries youtube, not instagram", !!ytEntry && ytEntry.platform === "youtube", JSON.stringify(ytEntry || {}));

  // ---- B2: admin surface reads submissions; signup links automatically ----
  const admList = await admin("GET", "/api/admin/manager-invites");
  check("B2 admin can read manager batch submissions", admList.status === 200 && Array.isArray(admList.data.submissions) && admList.data.submissions.length >= 2, `${admList.status} ${JSON.stringify(admList.data).slice(0, 200)}`);
  const orphanRow = (admList.data.submissions || []).find((s) => s.id === "fix-invite-orphan");
  check("B2 the orphan batch shows its creator as signed up but not linked", !!orphanRow && orphanRow.entries.some((e) => e.handle === "orphanfix" && e.signedUp && !e.linkedUserId), JSON.stringify(orphanRow || {}).slice(0, 240));
  const admLink = await admin("POST", "/api/admin/manager-invites/fix-invite-orphan/link", { handle: "orphanfix" });
  check("B2 admin link stamps the manager on the signed-up creator", admLink.status === 200 && !!admLink.data.creatorId, `${admLink.status} ${JSON.stringify(admLink.data).slice(0, 160)}`);
  const dbLink = JSON.parse(fs.readFileSync(DB, "utf8"));
  check("B2 the linked creator record carries the submitting manager", !!dbLink["user:fix-creator-orphan"] && dbLink["user:fix-creator-orphan"].creator.managerId === "demo-manager-309", "");
  const admReview = await admin("POST", "/api/admin/manager-invites/demo-invite-1/review", {});
  check("B2 admin can mark a batch reviewed", admReview.status === 200 && admReview.data.submission && admReview.data.submission.status === "reviewed", `${admReview.status} ${JSON.stringify(admReview.data).slice(0, 160)}`);
  const cAdm = await creator("GET", "/api/admin/manager-invites");
  check("B2 a non-admin cannot read the batch surface", cAdm.status === 403, String(cAdm.status));

  const subBatch = await mgr("POST", "/api/manager/invites", { entries: [{ name: "New Batch", handle: "@newbatchfix", market: "Denver", platform: "tiktok" }] });
  check("B2 setup: batch for a not-yet-joined creator submits", subBatch.status === 201, JSON.stringify(subBatch.data).slice(0, 160));
  const anon2 = client();
  const reg = await anon2("POST", "/api/auth/register", { role: "creator", quickClaim: true, followerCount: 1500, localAudiencePct: 50, email: "newbatchfix@fixtures.dev", password: "<MASKED_SECRET_002>", market: "Denver", handle: "newbatchfix", primaryPlatform: "tiktok", agreedTerms: true, agreedPostCompliance: true, agreedFtcDisclosure: true, categories: ["Food & Drink"] });
  check("B2 the submitted creator can sign up", reg.status === 201, `${reg.status} ${JSON.stringify(reg.data).slice(0, 240)}`);
  const dbB2 = JSON.parse(fs.readFileSync(DB, "utf8"));
  const newUser = reg.data && reg.data.user ? dbB2[`user:${reg.data.user.id}`] : null;
  check("B2 signup auto-links her to the submitting manager", !!newUser && newUser.creator && newUser.creator.managerId === "demo-manager-309", JSON.stringify(newUser && newUser.creator && newUser.creator.managerId));
  const admList2 = await admin("GET", "/api/admin/manager-invites");
  const batchRow = (admList2.data.submissions || []).find((s) => (s.entries || []).some((e) => e.handle === "newbatchfix"));
  check("B2 the admin surface shows the signup as linked after the fact", !!batchRow && batchRow.entries.some((e) => e.handle === "newbatchfix" && e.signedUp && !!e.linkedUserId), JSON.stringify(batchRow || {}).slice(0, 240));
  const sumB2 = await mgr("GET", "/api/manager/summary");
  check("B2 the newly linked creator lands on the manager's roster", (sumB2.data.roster || []).some((r) => r.handle === "newbatchfix" && r.status === "pending"), JSON.stringify((sumB2.data.roster || []).map((r) => r.handle)));

  // ---- re-review fix: handle matching is case-insensitive ----
  const caseBatch = await mgr("POST", "/api/manager/invites", { entries: [{ name: "Case Test", handle: "@CaseFix309", market: "Denver", platform: "instagram" }] });
  check("case: a capitalised batch entry submits", caseBatch.status === 201, JSON.stringify(caseBatch.data).slice(0, 160));
  const anon3 = client();
  const regCase = await anon3("POST", "/api/auth/register", { role: "creator", quickClaim: true, followerCount: 1600, localAudiencePct: 50, email: "casefix309@fixtures.dev", password: "<MASKED_SECRET_002>", market: "Denver", handle: "casefix309", primaryPlatform: "instagram", agreedTerms: true, agreedPostCompliance: true, agreedFtcDisclosure: true, categories: ["Food & Drink"] });
  check("case: the creator signs up with different capitalisation", regCase.status === 201, `${regCase.status} ${JSON.stringify(regCase.data).slice(0, 200)}`);
  const dbCase = JSON.parse(fs.readFileSync(DB, "utf8"));
  const caseUser = regCase.data && regCase.data.user ? dbCase[`user:${regCase.data.user.id}`] : null;
  check("case: signup still auto-links despite the capitalisation difference", !!caseUser && caseUser.creator && caseUser.creator.managerId === "demo-manager-309", JSON.stringify(caseUser && caseUser.creator && caseUser.creator.managerId));
  const admList3 = await admin("GET", "/api/admin/manager-invites");
  const caseRow = (admList3.data.submissions || []).find((s) => (s.entries || []).some((e) => e.handle === "CaseFix309"));
  check("case: the admin surface shows her as signed up and linked", !!caseRow && caseRow.entries.some((e) => e.handle === "CaseFix309" && e.signedUp && !!e.linkedUserId), JSON.stringify(caseRow || {}).slice(0, 240));

  // ---- re-review fix: ambiguous same-handle entries never auto-link ----
  await mgr("POST", "/api/manager/invites", { entries: [{ name: "Ambi YT", handle: "@ambifix", market: "Denver", platform: "youtube" }] });
  await mgr("POST", "/api/manager/invites", { entries: [{ name: "Ambi FB", handle: "ambifix", market: "Denver", platform: "facebook" }] });
  const anon4 = client();
  const regAmbi = await anon4("POST", "/api/auth/register", { role: "creator", quickClaim: true, followerCount: 1700, localAudiencePct: 50, email: "ambifix@fixtures.dev", password: "<MASKED_SECRET_002>", market: "Denver", handle: "AmbiFix", primaryPlatform: "instagram", agreedTerms: true, agreedPostCompliance: true, agreedFtcDisclosure: true, categories: ["Food & Drink"] });
  check("ambiguity: the creator signs up", regAmbi.status === 201, `${regAmbi.status} ${JSON.stringify(regAmbi.data).slice(0, 200)}`);
  const dbAmbi = JSON.parse(fs.readFileSync(DB, "utf8"));
  const ambiUser = regAmbi.data && regAmbi.data.user ? dbAmbi[`user:${regAmbi.data.user.id}`] : null;
  check("ambiguity: two platforms claim the handle, neither is hers, so no auto-link fires", !!ambiUser && ambiUser.creator && !ambiUser.creator.managerId, JSON.stringify(ambiUser && ambiUser.creator && ambiUser.creator.managerId));
  await mgr("POST", "/api/manager/invites", { entries: [{ name: "Dual One", handle: "@dualfix", market: "Denver", platform: "instagram" }] });
  await mgr("POST", "/api/manager/invites", { entries: [{ name: "Dual Two", handle: "dualfix", market: "Denver", platform: "instagram" }] });
  const anon5 = client();
  const regDual = await anon5("POST", "/api/auth/register", { role: "creator", quickClaim: true, followerCount: 1800, localAudiencePct: 50, email: "dualfix@fixtures.dev", password: "<MASKED_SECRET_002>", market: "Denver", handle: "dualfix", primaryPlatform: "instagram", agreedTerms: true, agreedPostCompliance: true, agreedFtcDisclosure: true, categories: ["Food & Drink"] });
  const dbDual = JSON.parse(fs.readFileSync(DB, "utf8"));
  const dualUser = regDual.data && regDual.data.user ? dbDual[`user:${regDual.data.user.id}`] : null;
  check("ambiguity: two entries match her platform too, so no auto-link fires", regDual.status === 201 && !!dualUser && dualUser.creator && !dualUser.creator.managerId, JSON.stringify(dualUser && dualUser.creator && dualUser.creator.managerId));
} finally {
  server.kill("SIGTERM");
  try { fs.unlinkSync(DB); } catch (e) {}
}

console.log(`\nverify-build309: ${passed} passed, ${failed} failed`);
if (failures.length) console.log("failures:", failures.join(" | "));
process.exit(failed ? 1 : 0);
