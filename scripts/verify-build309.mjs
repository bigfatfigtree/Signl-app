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
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], {
  cwd: ROOT,
  env: { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, ADMIN_EMAIL, ADMIN_PASSWORD: ADMIN_PW, APP_URL: BASE },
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
  check("four offers wait for a decision", sum.data.counts && sum.data.counts.waitingOffers === 4, JSON.stringify(sum.data.counts));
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
  const declineJordan = await mgr("POST", "/api/manager/offers/demo-offer-3/decline");
  check("declining on a creator's behalf lands", declineJordan.status === 200 && declineJordan.data.state === "declined", JSON.stringify(declineJordan.data).slice(0, 200));
  const declineBooked = await mgr("POST", "/api/manager/offers/demo-offer-5/decline");
  check("a booked offer cannot be declined", declineBooked.status === 409, String(declineBooked.status));
  const approveRiley = await mgr("POST", "/api/manager/offers/demo-offer-7/approve");
  check("deciding on another manager's offer is refused", approveRiley.status === 403, String(approveRiley.status));

  const sum2 = await mgr("GET", "/api/manager/summary");
  const offers2 = sum2.data.offers || [];
  check("after decisions: offer-1 booked, offer-4 waiting on creator, offer-3 declined",
    offers2.some((o) => o.id === "demo-offer-1" && o.state === "booked") &&
    offers2.some((o) => o.id === "demo-offer-4" && o.state === "approved_waiting_creator") &&
    offers2.some((o) => o.id === "demo-offer-3" && o.state === "declined"),
    JSON.stringify(offers2.map((o) => [o.id, o.state])));
  check("one offer still waits (offer-2)", sum2.data.counts && sum2.data.counts.waitingOffers === 1, JSON.stringify(sum2.data.counts));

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
} finally {
  server.kill("SIGTERM");
  try { fs.unlinkSync(DB); } catch (e) {}
}

console.log(`\nverify-build309: ${passed} passed, ${failed} failed`);
if (failures.length) console.log("failures:", failures.join(" | "));
process.exit(failed ? 1 : 0);
