#!/usr/bin/env node
// Build -311 (Manager CRM) verification: modes (Full run / Monitor
// highlights-only), seats + handoff/claim with the creator's own
// password, standing visit-rules tap completing parked approvals,
// search-and-claim linking, private manager notes, parity payload,
// Sig scoping, creator-side switches. Seeds ONLY the demo fixtures
// into a throwaway store. Run: node scripts/verify-build311.mjs
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 8974;
const BASE = `http://localhost:${PORT}`;
const DB = path.join(os.tmpdir(), `signl-verify-311-${Date.now()}.json`);
let passed = 0, failed = 0; const failures = [];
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
    for (const sc of setCookies) { const pair = sc.split(";")[0]; const i = pair.indexOf("="); if (i > -1) { const k = pair.slice(0, i).trim(); const v = pair.slice(i + 1).trim(); if (v) jar.set(k, v); else jar.delete(k); } }
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
    return { status: res.status, data };
  };
}
async function waitForServer() {
  for (let i = 0; i < 60; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); if (r.ok) return; } catch (e) {} await new Promise((r) => setTimeout(r, 500)); }
  throw new Error("dev server did not come up");
}
execFileSync("node", [path.join(ROOT, "scripts/seed-manager-demo.mjs"), DB], { stdio: "inherit" });
{ // one message thread for Maya so Full-run Messages has content
  const db = JSON.parse(fs.readFileSync(DB, "utf8"));
  db["message:fix-msg-1"] = { id: "fix-msg-1", threadId: ["demo-creator-maya", "demo-biz-bistro"].sort().join("__"), fromId: "demo-biz-bistro", toId: "demo-creator-maya", body: "Loved your last post, Maya.", createdAt: "2026-12-09T20:00:00.000Z" };
  fs.writeFileSync(DB, JSON.stringify(db));
}
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], {
  cwd: ROOT,
  env: { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, APP_URL: BASE, SIGNL_TEST_ALLOW_BUSINESS: "1" },
  stdio: "pipe",
});
server.stderr.on("data", (d) => process.stderr.write(`[server] ${d}`));
try {
  await waitForServer();
  const mgr = client();
  const login = await mgr("POST", "/api/auth/login", { email: "demo-manager@magpielocal.com", password: "ManagerDemo!309" });
  check("manager logs in", login.status === 200, String(login.status));
  const sum = await mgr("GET", "/api/manager/summary");
  const roster = sum.data.roster || [];
  const byHandle = Object.fromEntries(roster.map((r) => [r.handle, r]));
  check("Maya is Full run + claimed", byHandle.mayaeatsnyc && byHandle.mayaeatsnyc.managerMode === "full" && byHandle.mayaeatsnyc.seatState === "claimed", JSON.stringify(byHandle.mayaeatsnyc || {}));
  check("Jordan is Monitor", byHandle.jordfitmia && byHandle.jordfitmia.managerMode === "monitor", JSON.stringify(byHandle.jordfitmia || {}));
  check("Priya is an unclaimed seat in the pipeline", byHandle.priyainatx && byHandle.priyainatx.seatState === "seat" && !!byHandle.priyainatx.pipelineStage, JSON.stringify(byHandle.priyainatx || {}));
  check("Casey (pending link request) is NOT on the roster", !byHandle.caseyeatshtx, "");
  const jordanOffer = (sum.data.offers || []).find((o) => o.id === "demo-offer-3");
  check("Monitor offer terms are stripped server-side", !!jordanOffer && jordanOffer.detailLocked === true && jordanOffer.whatComped === "", JSON.stringify(jordanOffer || {}));
  const mayaOffer = (sum.data.offers || []).find((o) => o.id === "demo-offer-1");
  check("Full run offer carries full detail + business info", !!mayaOffer && mayaOffer.detailLocked === false && !!mayaOffer.whatComped && !!mayaOffer.businessCategory, JSON.stringify(mayaOffer || {}).slice(0, 200));

  const home = await mgr("GET", "/api/manager/home");
  check("Home aggregates load", home.status === 200 && home.data.agency && home.data.agency.creators === 4, JSON.stringify(home.data.agency || {}));
  check("Home needs split: Monitor waiting counted separately", home.data.needs && home.data.needs.monitor >= 1 && home.data.needs.fullRun >= 1, JSON.stringify(home.data.needs || {}));
  check("Home money: per-creator commission rows", Array.isArray(home.data.money.perCreator) && home.data.money.perCreator.length === 4 && home.data.money.perCreator.every((r) => typeof r.commission === "number"), "");
  check("Home stalls include the stalled seat (Priya)", (home.data.stalls || []).some((s) => s.creator.handle === "priyainatx"), JSON.stringify((home.data.stalls || []).map((s) => s.creator.handle)));

  const jFull = await mgr("GET", "/api/manager/creator/demo-creator-jordan/full");
  check("Monitor /full returns highlights ONLY (no wallet rows, no threads, no profile form)", jFull.status === 200 && jFull.data.mode === "monitor" && !!jFull.data.highlights && !jFull.data.threads && !jFull.data.profile && typeof jFull.data.walletHeadline === "number", JSON.stringify(Object.keys(jFull.data || {})));
  const decideMonitor = await mgr("POST", "/api/manager/offers/demo-offer-3/approve");
  check("manager CANNOT decide a Monitor creator's offer", decideMonitor.status === 403, String(decideMonitor.status));
  const editMonitor = await mgr("POST", "/api/manager/creator/demo-creator-jordan/profile", { bio: "hacked" });
  check("manager CANNOT edit a Monitor creator's profile", editMonitor.status === 403, String(editMonitor.status));

  const mFull = await mgr("GET", "/api/manager/creator/demo-creator-maya/full");
  check("Full run /full carries parity: profile, wallet, stats, momentum, bench, referrals", mFull.status === 200 && mFull.data.mode === "full" && !!mFull.data.profile && !!mFull.data.wallet && !!mFull.data.stats && !!mFull.data.momentum && !!mFull.data.bench && !!mFull.data.referrals, JSON.stringify(Object.keys(mFull.data || {})));
  check("Full run /full carries Find Offers (open shelf in her market)", (mFull.data.findOffers || []).some((o) => o.id === "demo-offer-8"), JSON.stringify((mFull.data.findOffers || []).map((o) => o.id)));
  check("Full run /full carries her message threads", (mFull.data.threads || []).some((t) => (t.messages || []).some((m) => String(m.body).includes("Loved your last post"))), "");
  check("Full run /full carries the manager activity feed", Array.isArray(mFull.data.activity) && mFull.data.activity.length >= 1, "");

  const floor = await mgr("POST", "/api/manager/creator/demo-creator-maya/profile", { agreedFtcDisclosure: true });
  check("creator-only floor refused by name (FTC agreement)", floor.status === 403, String(floor.status));
  const floor2 = await mgr("POST", "/api/manager/creator/demo-creator-maya/profile", { password: "whatever123" });
  check("creator-only floor refused by name (password)", floor2.status === 403, String(floor2.status));
  const edit = await mgr("POST", "/api/manager/creator/demo-creator-maya/profile", { paidRate: 475, bio: "NYC food and neighborhood spots. Manager-polished bio." });
  check("Full run profile edit saves (rate + bio)", edit.status === 200 && (edit.data.changed || []).some((x) => x.startsWith("paid rate")), JSON.stringify(edit.data).slice(0, 200));
  const dbAfterEdit = JSON.parse(fs.readFileSync(DB, "utf8"));
  check("rate change is logged in the creator's activity feed", (dbAfterEdit["user:demo-creator-maya"].creator.managerActivity || []).some((a) => String(a.text).includes("paid rate")), "");
  check("rate change notified the creator", Object.entries(dbAfterEdit).filter(([k]) => k.startsWith("note:demo-creator-maya:")).some(([, v]) => v.kind === "manager_profile_updated"), "");

  const notes = await mgr("POST", "/api/manager/creator/demo-creator-maya/notes", { notes: "Prefers weekends. No alcohol brands.", tags: ["weekends", "no-alcohol"] });
  check("private manager notes save", notes.status === 200, String(notes.status));
  const mFull2 = await mgr("GET", "/api/manager/creator/demo-creator-maya/full");
  check("manager reads her own notes back", mFull2.data.managerNotes && mFull2.data.managerNotes.notes.includes("Prefers weekends") && mFull2.data.managerNotes.tags.includes("no-alcohol"), JSON.stringify(mFull2.data.managerNotes || {}));

  const apply = await mgr("POST", "/api/manager/creator/demo-creator-maya/apply", { offerId: "demo-offer-9" });
  check("Full run: manager applies for her (attributed)", apply.status === 201, JSON.stringify(apply.data).slice(0, 160));
  const applyDup = await mgr("POST", "/api/manager/creator/demo-creator-maya/apply", { offerId: "demo-offer-9" });
  check("duplicate application refused", applyDup.status === 409, String(applyDup.status));
  const postLink = await mgr("POST", "/api/manager/creator/demo-creator-maya/post-link", { bookingId: "demo-booking-1", url: "https://instagram.com/p/MAYA-NEW/" });
  check("Full run: manager pastes the post link she was handed", postLink.status === 201, JSON.stringify(postLink.data).slice(0, 160));
  const reply = await mgr("POST", "/api/manager/creator/demo-creator-maya/message-reply", { toUserId: "demo-biz-bistro", body: "Thanks! She will send the reel Friday." });
  check("Full run: manager replies in her thread", reply.status === 201, JSON.stringify(reply.data).slice(0, 160));

  const biz = await mgr("GET", "/api/manager/business/demo-biz-bistro");
  check("business page: addressed offers + roster lens", biz.status === 200 && (biz.data.addressed || []).length >= 2 && (biz.data.openToRoster || []).some((o) => o.id === "demo-offer-8"), JSON.stringify(biz.data).slice(0, 240));
  const sig = await mgr("POST", "/api/manager/sig", { q: "who has waited longest" });
  check("manager Sig answers from roster data only", sig.status === 200 && /longest wait/i.test(sig.data.text || ""), JSON.stringify(sig.data).slice(0, 200));
  const sigC = await mgr("POST", "/api/manager/sig", { q: "how is she doing", creatorId: "demo-creator-maya" });
  check("per-creator Sig is scoped to that creator", sigC.status === 200 && /Maya/.test(sigC.data.text || ""), JSON.stringify(sigC.data).slice(0, 200));

  // Standing visit-rules tap completes a parked manager approval (Sam)
  const samApprove = await mgr("POST", "/api/manager/offers/demo-offer-4/approve");
  check("Sam (Full run, rules not confirmed): approval parks", samApprove.status === 200 && samApprove.data.state === "approved_waiting_creator", JSON.stringify(samApprove.data).slice(0, 160));
  const sam = client();
  const samLogin = await sam("POST", "/api/auth/login", { email: "sam.demo@fixtures.dev", password: "DemoCreator!309" });
  check("Sam logs in himself", samLogin.status === 200, String(samLogin.status));
  const samMgr = await sam("GET", "/api/creator/manager");
  check("creator side: Sam sees no standing agreement yet", samMgr.status === 200 && samMgr.data.standingAgreement === false && samMgr.data.mode === "full", JSON.stringify(samMgr.data).slice(0, 200));
  const samRules = await sam("POST", "/api/creator/visit-rules", { agreedVisitRules: true });
  check("Sam's own standing tap lands", samRules.status === 200 && samRules.data.attested === true, JSON.stringify(samRules.data));
  const sumAfterRules = await mgr("GET", "/api/manager/summary");
  const o4 = (sumAfterRules.data.offers || []).find((o) => o.id === "demo-offer-4");
  check("the parked approval completed to BOOKED on her tap", !!o4 && o4.state === "booked", JSON.stringify(o4 || {}));

  // Search-and-claim (Casey): pending for Dana, completes on HER tap
  const search = await mgr("GET", "/api/manager/search?q=casey");
  check("manager search finds the unlinked creator, request pending", search.status === 200 && (search.data.results || []).some((r) => r.handle === "caseyeatshtx" && r.pendingForYou === true), JSON.stringify(search.data).slice(0, 240));
  const casey = client();
  const caseyLogin = await casey("POST", "/api/auth/login", { email: "casey.demo@fixtures.dev", password: "DemoCreator!309" });
  check("Casey logs in", caseyLogin.status === 200, String(caseyLogin.status));
  const caseyMgr = await casey("GET", "/api/creator/manager");
  check("Casey sees the pending link request in her app", caseyMgr.status === 200 && !!caseyMgr.data.linkRequest, JSON.stringify(caseyMgr.data).slice(0, 200));
  check("Casey's manager view never leaks Dana's private notes", !JSON.stringify(caseyMgr.data).includes("Prefers weekends"), "");
  const confirm = await casey("POST", "/api/creator/manager-link/confirm", {});
  check("Casey's own tap completes the link (Monitor)", confirm.status === 200 && confirm.data.linked === true, JSON.stringify(confirm.data));
  const sumLinked = await mgr("GET", "/api/manager/summary");
  check("Casey lands on the roster in Monitor after her tap", (sumLinked.data.roster || []).some((r) => r.handle === "caseyeatshtx" && r.managerMode === "monitor"), "");
  const unlink = await casey("POST", "/api/creator/manager-mode/unlink", {});
  check("creator can unlink her manager (her call alone)", unlink.status === 200, JSON.stringify(unlink.data));
  const sumUnlinked = await mgr("GET", "/api/manager/summary");
  check("unlinked creator leaves the roster", !(sumUnlinked.data.roster || []).some((r) => r.handle === "caseyeatshtx"), "");

  // Ask for Full run -> creator consent tap -> takeback (Jordan)
  const ask = await mgr("POST", "/api/manager/creator/demo-creator-jordan/ask-fullrun", {});
  check("manager asks for Full run", ask.status === 200, JSON.stringify(ask.data));
  const jordan = client();
  await jordan("POST", "/api/auth/login", { email: "jordan.demo@fixtures.dev", password: "DemoCreator!309" });
  const jMgr = await jordan("GET", "/api/creator/manager");
  check("Jordan sees the Full run request", !!jMgr.data.modeRequest, JSON.stringify(jMgr.data).slice(0, 200));
  const grant = await jordan("POST", "/api/creator/manager-mode/confirm-fullrun", {});
  check("Jordan's tap grants Full run", grant.status === 200 && grant.data.mode === "full", JSON.stringify(grant.data));
  const dbMode = JSON.parse(fs.readFileSync(DB, "utf8"));
  check("the mode change is logged on the creator record", (dbMode["user:demo-creator-jordan"].creator.managerModeLog || []).some((l) => l.to === "full" && l.via === "consent_tap"), "");
  const takeback = await jordan("POST", "/api/creator/manager-mode/takeback", {});
  check("creator takes back Full run instantly (back to Monitor)", takeback.status === 200 && takeback.data.mode === "monitor", JSON.stringify(takeback.data));

  // Seats: create -> handoff -> claim with HER OWN password
  const seat = await mgr("POST", "/api/manager/seats", { name: "New Seat (Demo)", handle: "newseatdemo", platform: "instagram", market: "Denver" });
  check("manager creates a seat", seat.status === 201 && !!seat.data.creator.id, JSON.stringify(seat.data).slice(0, 200));
  const seatId = seat.data.creator.id;
  const dbSeat = JSON.parse(fs.readFileSync(DB, "utf8"));
  check("the seat record has NO password at all", !!dbSeat[`user:${seatId}`] && !dbSeat[`user:${seatId}`].passwordHash, "");
  const handoff = await mgr("POST", `/api/manager/creator/${seatId}/handoff`, {});
  check("handoff issues a claim path", handoff.status === 200 && /seatclaim=/.test(handoff.data.claimPath || ""), JSON.stringify(handoff.data));
  const token = (handoff.data.claimPath || "").split("seatclaim=")[1];
  const anon = client();
  const claimInfo = await anon("GET", `/api/manager/seat-claim/${token}`);
  check("claim link resolves for the creator", claimInfo.status === 200 && claimInfo.data.creator.handle === "newseatdemo", JSON.stringify(claimInfo.data).slice(0, 200));
  const claimNoFtc = await anon("POST", `/api/manager/seat-claim/${token}`, { email: "newseat@fixtures.dev", password: "HerOwnPass!311", mode: "full" });
  check("claim without her FTC tap is refused", claimNoFtc.status === 400, String(claimNoFtc.status));
  const claim = await anon("POST", `/api/manager/seat-claim/${token}`, { email: "newseat@fixtures.dev", password: "HerOwnPass!311", agreedFtcDisclosure: true, agreedVisitRules: true, mode: "monitor" });
  check("claim with her taps lands, her chosen mode honored", claim.status === 200 && claim.data.claimed === true && claim.data.mode === "monitor", JSON.stringify(claim.data));
  const seatLogin = await client()("POST", "/api/auth/login", { email: "newseat@fixtures.dev", password: "HerOwnPass!311" });
  check("she signs in with the password SHE set", seatLogin.status === 200 && seatLogin.data.user.role === "creator", String(seatLogin.status));
  const dbClaim = JSON.parse(fs.readFileSync(DB, "utf8"));
  check("claimed seat: seatState claimed, standing agreement on file from her tap", dbClaim[`user:${seatId}`].creator.seatState === "claimed" && dbClaim[`user:${seatId}`].creator.agreedHonestPosts === true, "");
  const nudge = await mgr("POST", "/api/manager/creator/demo-creator-jordan/nudge", { context: "test" });
  check("nudge lands in Monitor", nudge.status === 200, String(nudge.status));
} finally {
  server.kill("SIGTERM");
  try { fs.unlinkSync(DB); } catch (e) {}
}
console.log(`\nverify-build311: ${passed} passed, ${failed} failed`);
if (failures.length) console.log("failures:", failures.join(" | "));
process.exit(failed ? 1 : 0);
