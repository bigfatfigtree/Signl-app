#!/usr/bin/env node
// Build -412 verification: (1) a manager can also act as a creator
// (dual role on one account, manager <-> creator linked pair);
// (2) the direct manager signup URL for emails (?join=manager /
// ?open=manager) lands on the manager application door.
// Plus a full re-proof of the four manager capabilities the audit
// covered: create creators (seats), send claim links + oversee
// after claim, batch invites auto-linking at signup, and adding an
// already-signed-up creator via search + creator confirmation.
// Seeds ONLY demo/test fixtures into a throwaway local store.
// Run: node scripts/verify-build412.mjs
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0, fail = 0; const failures = [];
const check = (name, ok, extra = "") => { if (ok) { pass++; console.log(`  PASS  ${name}`); } else { fail++; failures.push(name); console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`); } };

const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");

console.log("== stamp + statics ==");
check("BUILD_ID is 2026.12.15-412", buildJs.includes('exports.BUILD_ID = "2026.12.15-412"'));
check("shell stamp + asset busts match", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-412"') && indexHtml.includes("/app.js?v=2026.12.15-412"));
check("router store.get( count unchanged at 619 (no new store reads; LOADER RULE)", (routerJs.match(/store\.get\(/g) || []).length === 619, String((routerJs.match(/store\.get\(/g) || []).length));
check("boot: ?join=manager / ?open=manager lands on join-manager", appJs.includes('(params.get("join") || "").trim().toLowerCase() === "manager" || openParam238 === "manager"') && appJs.includes('state.view = "join-manager";'));
check("handleAddSide allows manager primary, creator side only", routerJs.includes('"Only creator, business and manager accounts can hold two sides."') && routerJs.includes('ctx.user.role === "manager" && b.role !== "creator"'));
check("handleRegister links a creator side to a manager primary", routerJs.includes('(primary.role === "manager" && role === "creator")'));
check("handleSwitchSide allows creator+manager pair only alongside creator+business", routerJs.includes('pair412 !== "business+creator" && pair412 !== "creator+manager"'));
check("approved-gate exemption: creator manager-consent routes work while pending", routerJs.includes("creatorMgrConsent412") && routerJs.includes('seg[1] === "manager-link"'));
check("identity menu: manager gets Add/Switch creator side rows", appJs.includes('if (u.role === "manager") {') && appJs.includes('"Switch to your creator side"') && appJs.includes('"Switch to your manager side"'));
check("no em dashes in new 412 copy", !appJs.slice(appJs.indexOf("Build -412: the direct manager signup link"), appJs.indexOf("Build -412: the direct manager signup link") + 500).includes("—"));

// ---------- live fixture server (demo seed) ----------
const DB = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "signl-build412-")), "db.json");
execFileSync("node", [path.join(ROOT, "scripts/seed-manager-demo.mjs"), DB], { stdio: "inherit" });
const PORT = 9412;
const BASE = `http://127.0.0.1:${PORT}`;
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL: "admin412@fixtures.dev", ADMIN_PASSWORD: "admin412-pass", SIGNL_TEST_ALLOW_BUSINESS: "1" };
for (const k of ["SIG_AI_API_KEY", "SIG_AI_BASE_URL", "OPENAI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY", "MAGGIE_AI_ENABLED", "NETLIFY_BLOBS_SITE_ID", "NETLIFY_BLOBS_TOKEN", "SIGNL_SWEEP_TOKEN"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));
function client() {
  const jar = new Map();
  return async function call(method, p, body) {
    const headers = {}; if (body) headers["Content-Type"] = "application/json";
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; "); if (cookie) headers.Cookie = cookie;
    const res = await fetch(BASE + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
    for (const sc of (res.headers.getSetCookie ? res.headers.getSetCookie() : [])) { const pair = sc.split(";")[0]; const i = pair.indexOf("="); if (i > -1) { const k = pair.slice(0, i).trim(); const v = pair.slice(i + 1).trim(); if (v) jar.set(k, v); else jar.delete(k); } }
    const text = await res.text(); let data; try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
    return { status: res.status, data, text };
  };
}
const readDb = () => JSON.parse(fs.readFileSync(DB, "utf8"));
const MGR_EMAIL = "demo-manager@magpielocal.com", MGR_PW = "ManagerDemo!309";
const regCreator = (handle, email) => client()("POST", "/api/auth/register", { role: "creator", quickClaim: true, followerCount: 2500, localAudiencePct: 55, email, password: "creator412-pass", market: "Denver", handle, primaryPlatform: "instagram", agreedTerms: true, agreedPostCompliance: true, agreedFtcDisclosure: true, categories: ["Food & Drink"] });

try {
  for (let i = 0; i < 120; i++) { try { const r = await fetch(BASE + "/api/boot"); if (r.status < 500) break; } catch (e) {} await sleepMs(250); }

  console.log("== Basics: manager application door + approval creates account ==");
  const anon = client();
  const apply = await anon("POST", "/api/manager/apply", { agencyName: "412 Talent (Test)", contactName: "Tess Manager412", email: "tess412@fixtures.dev", creatorsCount: "2-5", marketIds: ["nashville"], website: "" });
  check("manager application submits (201, submitted)", apply.status === 201 && apply.data.state === "submitted", `${apply.status} ${apply.text.slice(0, 160)}`);
  const appId = apply.data.application && apply.data.application.id;
  const admin = client();
  const admLogin = await admin("POST", "/api/auth/login", { email: "admin412@fixtures.dev", password: "admin412-pass" });
  check("admin logs in", admLogin.status === 200, String(admLogin.status));
  const appr = await admin("POST", `/api/admin/manager-applications/${appId}/review`, { decision: "approve" });
  check("admin approval creates the manager account", appr.status === 200 && !!appr.data.manager && appr.data.manager.id, `${appr.status} ${appr.text.slice(0, 160)}`);
  const dbA = readDb();
  check("approved manager record exists, role manager, approved", !!appr.data.manager && dbA[`user:${appr.data.manager.id}`] && dbA[`user:${appr.data.manager.id}`].role === "manager" && dbA[`user:${appr.data.manager.id}`].status === "approved");

  console.log("== Basics: manager login lands on manager dashboard data ==");
  const mgr = client();
  const login = await mgr("POST", "/api/auth/login", { email: MGR_EMAIL, password: MGR_PW });
  check("manager logs in", login.status === 200 && login.data.user.role === "manager", String(login.status));
  check("login payload carries agency name", !!(login.data.user.manager && login.data.user.manager.agencyName));
  const sum0 = await mgr("GET", "/api/manager/summary");
  check("GET /manager/summary 200 with roster+offers", sum0.status === 200 && Array.isArray(sum0.data.roster) && Array.isArray(sum0.data.offers), String(sum0.status));
  const home0 = await mgr("GET", "/api/manager/home");
  check("GET /manager/home 200 (dashboard aggregates)", home0.status === 200 && !!home0.data.agency && home0.data.agency.creators === 4, JSON.stringify(home0.data.agency || {}));

  console.log("== Basics: bookings/offers for roster creators ==");
  check("summary offers include Maya's direct offer", (sum0.data.offers || []).some((o) => o.id === "demo-offer-1" && o.creatorHandle === "mayaeatsnyc"), JSON.stringify((sum0.data.offers || []).map((o) => o.id)));
  check("summary offers never include another manager's creator offer", !(sum0.data.offers || []).some((o) => o.id === "demo-offer-7"));
  const maya = await mgr("GET", "/api/manager/creator/demo-creator-maya");
  check("per-creator view carries her booking", maya.status === 200 && (maya.data.bookings || []).some((b) => b.id === "demo-booking-1"), JSON.stringify((maya.data.bookings || []).map((b) => b.id)));
  const notMine = await mgr("GET", "/api/manager/creator/demo-creator-other");
  check("another manager's creator is 404 in the per-creator view", notMine.status === 404, String(notMine.status));

  console.log("== Cap 1: manager also acts as a creator (dual role) ==");
  const mgrDual = client();
  await mgrDual("POST", "/api/auth/login", { email: MGR_EMAIL, password: MGR_PW });
  const addBiz = await mgrDual("POST", "/api/auth/add-side", { role: "business", businessName: "Nope Co", category: "Food & Drink", market: "Nashville", agreedTerms: true });
  check("manager CANNOT add a business side (creator side only)", addBiz.status === 400, `${addBiz.status} ${addBiz.text.slice(0, 140)}`);
  const addCr = await mgrDual("POST", "/api/auth/add-side", { role: "creator", quickClaim: true, handle: "danacreates412", primaryPlatform: "instagram", market: "New York City", followerCount: 12000, localAudiencePct: 60, agreedTerms: true, agreedPostCompliance: true, agreedFtcDisclosure: true });
  check("manager adds a creator side on the same account", addCr.status === 201 && addCr.data.user && addCr.data.user.role === "creator", `${addCr.status} ${addCr.text.slice(0, 240)}`);
  check("add-side lands on the creator side with linkedSide=manager", !!addCr.data.user && !!addCr.data.user.linkedSide && addCr.data.user.linkedSide.role === "manager", JSON.stringify(addCr.data.user && addCr.data.user.linkedSide));
  const creatorSideId = addCr.data.user && addCr.data.user.id;
  const dbDual = readDb();
  check("creator side record is linked both ways, same email", !!dbDual[`user:${creatorSideId}`] && dbDual[`user:${creatorSideId}`].linkedAccountId === "demo-manager-309" && dbDual["user:demo-manager-309"].linkedAccountId === creatorSideId);
  const swBack = await mgrDual("POST", "/api/auth/switch-side", {});
  check("switch-side returns to the manager side", swBack.status === 200 && swBack.data.user.role === "manager" && swBack.data.user.linkedSide && swBack.data.user.linkedSide.role === "creator", `${swBack.status} ${swBack.text.slice(0, 160)}`);
  const swFwd = await mgrDual("POST", "/api/auth/switch-side", {});
  check("switch-side returns to the creator side", swFwd.status === 200 && swFwd.data.user.role === "creator", String(swFwd.status));
  const meDual = await mgrDual("GET", "/api/auth/me");
  check("/auth/me on creator side carries linkedSide manager", meDual.status === 200 && !!meDual.data.user.linkedSide && meDual.data.user.linkedSide.role === "manager", JSON.stringify(meDual.data.user.linkedSide || {}));

  console.log("== Cap 2: manager creates a creator (seat) in the dashboard ==");
  const seat = await mgr("POST", "/api/manager/seats", { name: "Seat Creator412", handle: "seat412", platform: "instagram", market: "Denver" });
  check("seat created 201", seat.status === 201 && !!seat.data.creator.id, `${seat.status} ${seat.text.slice(0, 160)}`);
  const seatId = seat.data.creator && seat.data.creator.id;
  const dbSeat = readDb();
  check("seat record: creator, managerId = manager, seatState seat, NO password", !!dbSeat[`user:${seatId}`] && dbSeat[`user:${seatId}`].creator.managerId === "demo-manager-309" && dbSeat[`user:${seatId}`].creator.seatState === "seat" && !dbSeat[`user:${seatId}`].passwordHash);
  const seatDupe = await mgr("POST", "/api/manager/seats", { name: "Dupe", handle: "seat412", platform: "instagram", market: "Denver" });
  check("duplicate handle seat refused 409", seatDupe.status === 409, String(seatDupe.status));

  console.log("== Cap 3a: manager sends a claim link; creator claims; manager still oversees ==");
  const handoff = await mgr("POST", `/api/manager/creator/${seatId}/handoff`, {});
  check("handoff returns a seatclaim path", handoff.status === 200 && /seatclaim=/.test(handoff.data.claimPath || ""), JSON.stringify(handoff.data));
  const token = (handoff.data.claimPath || "").split("seatclaim=")[1];
  const claimer = client();
  const info = await claimer("GET", `/api/manager/seat-claim/${token}`);
  check("claim link resolves publicly with creator + manager names", info.status === 200 && info.data.creator.handle === "seat412" && !!info.data.manager.agencyName, JSON.stringify(info.data).slice(0, 200));
  const claim = await claimer("POST", `/api/manager/seat-claim/${token}`, { email: "seat412@fixtures.dev", password: "SeatOwn412!", agreedFtcDisclosure: true, agreedVisitRules: true, mode: "full" });
  check("creator claims with her own password + taps", claim.status === 200 && claim.data.claimed === true, `${claim.status} ${claim.text.slice(0, 160)}`);
  const seatLogin = await client()("POST", "/api/auth/login", { email: "seat412@fixtures.dev", password: "SeatOwn412!" });
  check("claimed creator signs in with the password she set", seatLogin.status === 200 && seatLogin.data.user.role === "creator", String(seatLogin.status));
  const sumClaim = await mgr("GET", "/api/manager/summary");
  check("manager still oversees the claimed creator (on roster, claimed)", (sumClaim.data.roster || []).some((r) => r.handle === "seat412" && r.seatState === "claimed"), JSON.stringify((sumClaim.data.roster || []).map((r) => [r.handle, r.seatState])));

  console.log("== Cap 3b: batch invite -> creator signs up -> auto-linked + overseen ==");
  const inv = await mgr("POST", "/api/manager/invites", { entries: [{ name: "Invited412", handle: "invited412", platform: "instagram", market: "Denver" }] });
  check("batch invite submits 201", inv.status === 201 && inv.data.invite.count === 1, `${inv.status} ${inv.text.slice(0, 160)}`);
  const regInv = await regCreator("invited412", "invited412@fixtures.dev");
  check("invited creator signs up 201", regInv.status === 201, `${regInv.status} ${regInv.text.slice(0, 160)}`);
  const dbInv = readDb();
  const invUser = regInv.data.user ? dbInv[`user:${regInv.data.user.id}`] : null;
  check("signup auto-links her to the inviting manager", !!invUser && invUser.creator.managerId === "demo-manager-309");
  const sumInv = await mgr("GET", "/api/manager/summary");
  check("auto-linked creator is on the manager roster", (sumInv.data.roster || []).some((r) => r.handle === "invited412"));

  console.log("== Cap 4: manager joins after creator; search + creator confirms ==");
  const regSolo = await regCreator("solo412", "solo412@fixtures.dev");
  check("independent creator signs up first 201", regSolo.status === 201, String(regSolo.status));
  const soloId = regSolo.data.user && regSolo.data.user.id;
  const sumBefore = await mgr("GET", "/api/manager/summary");
  check("creator is NOT on roster before any link (no silent grab)", !(sumBefore.data.roster || []).some((r) => r.handle === "solo412"));
  const search = await mgr("GET", "/api/manager/search?q=solo412");
  check("manager search finds the existing creator, unlinked", search.status === 200 && (search.data.results || []).some((r) => r.id === soloId && !r.linkedManagerId), JSON.stringify(search.data).slice(0, 200));
  const linkReq = await mgr("POST", "/api/manager/link-request", { creatorId: soloId });
  check("link request sent 200", linkReq.status === 200 && linkReq.data.requested === true, `${linkReq.status} ${linkReq.text.slice(0, 140)}`);
  const sumMid = await mgr("GET", "/api/manager/summary");
  check("still NOT on roster while request is pending", !(sumMid.data.roster || []).some((r) => r.handle === "solo412"));
  const solo = client();
  await solo("POST", "/api/auth/login", { email: "solo412@fixtures.dev", password: "creator412-pass" });
  const soloMgr = await solo("GET", "/api/creator/manager");
  check("creator sees the pending link request", soloMgr.status === 200 && !!soloMgr.data.linkRequest && soloMgr.data.linkRequest.managerId === "demo-manager-309", JSON.stringify(soloMgr.data).slice(0, 200));
  const confirm = await solo("POST", "/api/creator/manager-link/confirm", {});
  check("creator's own tap confirms the link", confirm.status === 200 && confirm.data.linked === true, JSON.stringify(confirm.data));
  const sumAfter = await mgr("GET", "/api/manager/summary");
  check("confirmed creator lands on roster in Monitor mode", (sumAfter.data.roster || []).some((r) => r.handle === "solo412" && r.managerMode === "monitor"), JSON.stringify((sumAfter.data.roster || []).filter((r) => r.handle === "solo412")));
} finally {
  try { server.kill("SIGTERM"); } catch (e) {}
}
console.log(`\nverify-build412: ${pass} passed, ${fail} failed`);
if (failures.length) console.log("failures:", failures.join(" | "));
process.exit(fail ? 1 : 0);
