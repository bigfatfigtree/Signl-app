#!/usr/bin/env node
// Build -279 fixture suite: the Nashville unlaunch build.
//   POST /api/admin/markets/unlaunch — the scripted reversal
//   of the Build -278 launch, step for step: the market flag
//   is removed, and exactly the businesses named in
//   businessIds return to their pre-launch founding shape
//   (accessState / activatedAt / activatedBy deleted). Gated
//   by the sweep token or an admin session, deactivate-only,
//   idempotent, with a dryRun that writes nothing and also
//   reports the national publish gate and the national
//   campaign counts. Deactivation never fires launch nudges.
// The live run is production-shaped: Nashville is first
// LAUNCHED through the -278 route (three founding Nashville
// businesses activate, a creator gets her launch nudge, one
// open and one awaiting_release national campaign sit in the
// store), then the unlaunch reverses exactly two of the
// three businesses and every effect is read back from the
// store file itself.
// Run: node scripts/verify-build279.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 8979;
const BASE = `http://localhost:${PORT}`;
const ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PASSWORD = "signl-admin-1234";
const SWEEP = "verify-279-sweep-token";
const DB = path.join(os.tmpdir(), `signl-verify-build279-${Date.now()}.json`);

let pass = 0, fail = 0;
const failures = [];
function check(name, cond, extra = "") {
  if (cond) { pass++; console.log(`  PASS  ${name}`); }
  else { fail++; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + extra : ""}`); }
}

// ---------- static pins ----------
const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");

console.log("== stamp -279 ==");
check("BUILD_ID is 2026.12.07-280", buildJs.includes('exports.BUILD_ID = "2026.12.07-280"'));
check("shell stamp is 2026.12.07-280 x5", (indexHtml.match(/2026\.12\.07-280/g) || []).length >= 5);

console.log("== unlaunch route pins ==");
const launchAt = routerJs.indexOf('seg[1] === "markets" && seg[2] === "launch"');
const unlaunchAt = routerJs.indexOf('seg[1] === "markets" && seg[2] === "unlaunch"');
check("unlaunch route exists", unlaunchAt > -1);
check("unlaunch route sits next to the launch route (after it, before imports)", launchAt > -1 && unlaunchAt > launchAt && unlaunchAt < routerJs.indexOf('seg[1] === "imports" && seg[2] === "outside"'));
const unlaunchBlock = unlaunchAt > -1 ? routerJs.slice(unlaunchAt, routerJs.indexOf('seg[1] === "imports" && seg[2] === "outside"', unlaunchAt)) : "";
check("unlaunch route accepts the sweep token or an admin session", unlaunchBlock.includes("x-signl-sweep-token") && unlaunchBlock.includes('user.role !== "admin"'));
check("unlaunch route is deactivate-only (setMarketLive false, never true)", unlaunchBlock.includes("setMarketLive(market.name, false)") && !unlaunchBlock.includes("setMarketLive(market.name, true)"));
check("unlaunch route writes the market_deactivated event", unlaunchBlock.includes('"market_deactivated"'));
check("unlaunch route deactivates businesses with the designed via", unlaunchBlock.includes('"bulk_market_deactivation"') && unlaunchBlock.includes('"business_deactivated"'));
check("unlaunch route deletes the three launch keys outright", unlaunchBlock.includes("delete target.business.accessState") && unlaunchBlock.includes("delete target.business.activatedAt") && unlaunchBlock.includes("delete target.business.activatedBy"));
check("unlaunch route NEVER runs launch nudges or any notify path", !unlaunchBlock.includes("runLaunchNudges221") && !/notify|sendMail|sendEmail/.test(unlaunchBlock));
check("unlaunch route requires explicit businessIds for a real run", unlaunchBlock.includes("businessIds is required"));
check("unlaunch route honors dryRun before any write", unlaunchBlock.indexOf("dryRun") > -1 && unlaunchBlock.indexOf("if (dryRun)") < unlaunchBlock.indexOf("setMarketLive"));
check("unlaunch route reports the national gate + campaign counts", unlaunchBlock.includes("nationalPublishGateState") && unlaunchBlock.includes("nationalCampaigns"));

console.log("== launch route unchanged pins ==");
const launchBlock = launchAt > -1 ? routerJs.slice(launchAt, launchAt + 5200) : "";
check("launch route is still activate-only", launchBlock.includes("setMarketLive(market.name, true)") && !launchBlock.includes("setMarketLive(market.name, false)"));
check("launch route still runs the Build -221 launch nudges", launchBlock.includes("runLaunchNudges221"));

// ---------- live fixture ----------
function client() {
  const jar = new Map();
  return async function call(method, p, body, headers = {}) {
    const h = { ...headers };
    if (body) h["Content-Type"] = "application/json";
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) h.Cookie = cookie;
    const res = await fetch(BASE + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
    for (const sc of res.headers.getSetCookie ? res.headers.getSetCookie() : []) {
      const pair = sc.split(";")[0];
      const i = pair.indexOf("=");
      if (i > -1) { const k = pair.slice(0, i).trim(); const v = pair.slice(i + 1).trim(); if (v) jar.set(k, v); else jar.delete(k); }
    }
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
    return { status: res.status, data };
  };
}

let server = null;
function startServer() {
  server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], {
    cwd: ROOT,
    env: { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, ADMIN_EMAIL, ADMIN_PASSWORD, APP_URL: BASE, SIGNL_SWEEP_TOKEN: SWEEP },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stderr.on("data", (d) => process.stderr.write("[server] " + d));
}
async function stopServer() {
  if (!server) return;
  try { server.kill("SIGTERM"); } catch (e) { /* already gone */ }
  await new Promise((r) => setTimeout(r, 300));
  server = null;
}
async function waitUp() {
  for (let i = 0; i < 60; i++) {
    try { const res = await fetch(BASE + "/api/bootstrap"); if (res.ok) return true; } catch (e) { /* retry */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}
function readDb() { return JSON.parse(fs.readFileSync(DB, "utf8")); }
function editDb(fn) { const db = readDb(); fn(db); fs.writeFileSync(DB, JSON.stringify(db)); }
function eventsOf(db, type) {
  return Object.entries(db).filter(([k, v]) => k.startsWith("event:") && v && v.type === type).map(([, v]) => v);
}
function keysWith(db, prefix) { return Object.keys(db).filter((k) => k.startsWith(prefix)); }

const AGREE = { agreedHonestPosts: true, agreedFtcDisclosure: true, agreedPostCompliance: true, agreedTerms: true };

async function registerBiz(email, businessName, market, city, neighborhood) {
  const c = client();
  const reg = await c("POST", "/api/auth/register", {
    role: "business", name: businessName + " Owner", businessName, email,
    password: "business-pass-123", market, city, category: "Restaurant", planId: "growth",
    neighborhood, about: "Fixture restaurant.", agreedTerms: true, agreedPostCompliance: true,
  });
  return reg;
}

try {
  startServer();
  check("server boots (phase A)", await waitUp());

  const admin = client();
  const login = await admin("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  check("admin logs in", login.status === 200, String(login.status));

  const creator = client();
  const regC = await creator("POST", "/api/auth/register", {
    role: "creator", name: "Nashville Fixture Creator", email: "nash-creator279@fixtures.dev", password: "creator-pass-123",
    market: "Nashville", city: "Nashville", handle: "nashfixture279", followerCount: 8400,
    localAudiencePct: 62, categories: ["Food & Drink"], ...AGREE,
  });
  check("Nashville creator registers", regC.status === 201, JSON.stringify(regC.data).slice(0, 160));
  const creatorId = regC.data.user && regC.data.user.id;
  const apprC = await admin("POST", "/api/admin/review", { userId: creatorId, decision: "approve" });
  check("Nashville creator approved", apprC.status === 200 && apprC.data.user.status === "approved", JSON.stringify(apprC.data).slice(0, 160));

  const regA = await registerBiz("nash-biza279@fixtures.dev", "Nashville Fixture A", "Nashville", "Nashville", "East Nashville");
  const regB = await registerBiz("nash-bizb279@fixtures.dev", "Nashville Fixture B", "Nashville", "Nashville", "The Gulch");
  const regCx = await registerBiz("nash-bizc279@fixtures.dev", "Nashville Fixture C", "Nashville", "Nashville", "Midtown");
  const regM = await registerBiz("miami-biz279@fixtures.dev", "Miami Fixture Table", "Miami", "Miami", "Wynwood");
  check("four businesses register", [regA, regB, regCx, regM].every((r) => r.status === 201), [regA, regB, regCx, regM].map((r) => r.status).join(","));
  const bizAId = regA.data.user.id, bizBId = regB.data.user.id, bizCId = regCx.data.user.id, bizMId = regM.data.user.id;

  // Pre-launch shape: founding businesses carry NO accessState
  // key at all. Plus the creator's nudge gap, and one open +
  // one awaiting_release national campaign in the store.
  await stopServer();
  editDb((db) => {
    for (const id of [bizAId, bizBId, bizCId, bizMId]) {
      const rec = db[`user:${id}`];
      if (rec && rec.business) { delete rec.business.accessState; delete rec.business.activatedAt; delete rec.business.activatedBy; }
    }
    const c = db[`user:${creatorId}`];
    if (c && c.creator) c.creator.localAudiencePct = null;
    db["ncampaign:fixture279-open"] = { id: "fixture279-open", businessId: bizMId, status: "open", createdAt: new Date().toISOString() };
    db["ncampaign:fixture279-held"] = { id: "fixture279-held", businessId: bizMId, status: "awaiting_release", createdAt: new Date().toISOString() };
  });
  startServer();
  check("server restarts (phase B)", await waitUp());
  const admin2 = client();
  await admin2("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });

  console.log("== set up the launch to reverse (Build -278 route) ==");
  const launch = await client()("POST", "/api/admin/markets/launch", { market: "Nashville" }, { "x-signl-sweep-token": SWEEP });
  check("launch fires: Nashville live, 3 businesses activated", launch.status === 200 && launch.data.live === true && launch.data.activatedCount === 3, JSON.stringify(launch.data).slice(0, 240));
  check("launch nudges reached the unfinished Nashville creator", !!launch.data.launchNudges && launch.data.launchNudges.sent === 1, JSON.stringify(launch.data.launchNudges));
  const dbL = readDb();
  check("all three Nashville businesses read active after the launch", [bizAId, bizBId, bizCId].every((id) => dbL[`user:${id}`].business.accessState === "active"));
  check("Miami business untouched by the Nashville launch", !("accessState" in dbL[`user:${bizMId}`].business));
  const nudgeKeys0 = keysWith(dbL, "launchnudge:Nashville:").length;
  const msgCount0 = keysWith(dbL, "message:").length;

  console.log("== unlaunch route auth ==");
  const anon = await client()("POST", "/api/admin/markets/unlaunch", { market: "Nashville", businessIds: [bizAId] });
  check("no token and no session is refused (403)", anon.status === 403, String(anon.status));
  const wrongTok = await client()("POST", "/api/admin/markets/unlaunch", { market: "Nashville", businessIds: [bizAId] }, { "x-signl-sweep-token": "not-the-token" });
  check("a wrong token is refused (403)", wrongTok.status === 403, String(wrongTok.status));
  const creatorTry = await creator("POST", "/api/admin/markets/unlaunch", { market: "Nashville", businessIds: [bizAId] });
  check("a non-admin session is refused (403)", creatorTry.status === 403, String(creatorTry.status));
  const unknown = await client()("POST", "/api/admin/markets/unlaunch", { market: "Atlantis", businessIds: [bizAId] }, { "x-signl-sweep-token": SWEEP });
  check("an unknown market is refused (400)", unknown.status === 400, String(unknown.status));

  console.log("== dry run writes nothing ==");
  const before = readDb();
  const dry = await client()("POST", "/api/admin/markets/unlaunch", { market: "Nashville", dryRun: true, businessIds: [bizAId, bizBId] }, { "x-signl-sweep-token": SWEEP });
  check("dry run answers 200, market live", dry.status === 200 && dry.data.dryRun === true && dry.data.live === true, JSON.stringify(dry.data).slice(0, 240));
  check("dry run wouldDeactivate names exactly A and B, both active", Array.isArray(dry.data.wouldDeactivate) && dry.data.wouldDeactivate.length === 2 && dry.data.wouldDeactivate.every((x) => x.accessState === "active" && x.activatedAt), JSON.stringify(dry.data.wouldDeactivate).slice(0, 240));
  check("dry run reports C as the other active business", Array.isArray(dry.data.otherActiveBusinesses) && dry.data.otherActiveBusinesses.length === 1 && dry.data.otherActiveBusinesses[0].id === bizCId, JSON.stringify(dry.data.otherActiveBusinesses).slice(0, 200));
  check("dry run gate: stored on, a market live, NOT effectively holding", !!dry.data.nationalGate && dry.data.nationalGate.storedOn === true && dry.data.nationalGate.anyMarketLive === true && dry.data.nationalGate.effectiveOn === false, JSON.stringify(dry.data.nationalGate));
  check("dry run counts national campaigns by status", !!dry.data.nationalCampaigns && dry.data.nationalCampaigns.open === 1 && dry.data.nationalCampaigns.awaiting_release === 1, JSON.stringify(dry.data.nationalCampaigns));
  const afterDry = readDb();
  check("dry run wrote nothing (flag, businesses, events unchanged)",
    JSON.stringify(afterDry["config:markets"]) === JSON.stringify(before["config:markets"])
    && JSON.stringify(afterDry[`user:${bizAId}`]) === JSON.stringify(before[`user:${bizAId}`])
    && JSON.stringify(afterDry[`user:${bizBId}`]) === JSON.stringify(before[`user:${bizBId}`])
    && keysWith(afterDry, "event:").length === keysWith(before, "event:").length);

  console.log("== validation refuses bad runs whole ==");
  const badId = await client()("POST", "/api/admin/markets/unlaunch", { market: "Nashville", businessIds: [bizAId, "no-such-business"] }, { "x-signl-sweep-token": SWEEP });
  check("an unknown business id is refused (400)", badId.status === 400, String(badId.status));
  const wrongMarket = await client()("POST", "/api/admin/markets/unlaunch", { market: "Nashville", businessIds: [bizMId] }, { "x-signl-sweep-token": SWEEP });
  check("a business from another market is refused (400)", wrongMarket.status === 400, String(wrongMarket.status));
  const noIds = await client()("POST", "/api/admin/markets/unlaunch", { market: "Nashville" }, { "x-signl-sweep-token": SWEEP });
  check("a real run without businessIds is refused (400, no default bulk)", noIds.status === 400, String(noIds.status));
  const emptyIds = await client()("POST", "/api/admin/markets/unlaunch", { market: "Nashville", businessIds: [] }, { "x-signl-sweep-token": SWEEP });
  check("a real run with an empty businessIds list is refused (400)", emptyIds.status === 400, String(emptyIds.status));
  const dbEmpty = readDb();
  check("the empty-list refusal wrote nothing (flag still set, A still active, no new events)",
    !!(dbEmpty["config:markets"].flags || {}).Nashville && dbEmpty[`user:${bizAId}`].business.accessState === "active"
    && eventsOf(dbEmpty, "market_deactivated").length === 0 && eventsOf(dbEmpty, "business_deactivated").length === 0);
  const dbV = readDb();
  check("refused runs wrote nothing (flag + A still active, no deactivation events)",
    !!(dbV["config:markets"].flags || {}).Nashville && dbV[`user:${bizAId}`].business.accessState === "active"
    && eventsOf(dbV, "market_deactivated").length === 0 && eventsOf(dbV, "business_deactivated").length === 0);

  console.log("== the unlaunch ==");
  const un = await client()("POST", "/api/admin/markets/unlaunch", { market: "Nashville", businessIds: [bizAId, bizBId] }, { "x-signl-sweep-token": SWEEP });
  check("unlaunch answers 200, not live, both businesses deactivated", un.status === 200 && un.data.live === false && un.data.alreadyReversed === false && JSON.stringify(un.data.deactivatedBusinessIds) === JSON.stringify([bizAId, bizBId]), JSON.stringify(un.data).slice(0, 300));
  check("unlaunch response flags no longer hold Nashville", !(un.data.flags || {}).Nashville);
  check("unlaunch response gate holds again (effectiveOn true)", !!un.data.nationalGate && un.data.nationalGate.effectiveOn === true && un.data.nationalGate.anyMarketLive === false, JSON.stringify(un.data.nationalGate));

  const db1 = readDb();
  check("config:markets flags are back to empty (pre-launch shape)", !!db1["config:markets"] && Object.keys(db1["config:markets"].flags || {}).length === 0, JSON.stringify(db1["config:markets"]));
  const deactEvents = eventsOf(db1, "market_deactivated").filter((e) => e.market === "Nashville");
  check("exactly one market_deactivated event for Nashville (sweep via)", deactEvents.length === 1 && deactEvents[0].data && deactEvents[0].data.via === "sweep_token", JSON.stringify(deactEvents).slice(0, 200));
  for (const [id, label] of [[bizAId, "A"], [bizBId, "B"]]) {
    const brec = db1[`user:${id}`].business;
    check(`business ${label} lost accessState/activatedAt/activatedBy (founding shape)`, !("accessState" in brec) && !("activatedAt" in brec) && !("activatedBy" in brec), JSON.stringify(brec).slice(0, 200));
    const evs = eventsOf(db1, "business_deactivated").filter((e) => e.subjectId === id);
    check(`exactly one business_deactivated event for ${label} (bulk via)`, evs.length === 1 && evs[0].data && evs[0].data.via === "bulk_market_deactivation", JSON.stringify(evs).slice(0, 160));
  }
  check("business C (not named) stays active, no deactivation event for it", db1[`user:${bizCId}`].business.accessState === "active" && eventsOf(db1, "business_deactivated").filter((e) => e.subjectId === bizCId).length === 0);
  check("no launch nudges fired on deactivation (nudge + message counts unchanged)", keysWith(db1, "launchnudge:Nashville:").length === nudgeKeys0 && keysWith(db1, "message:").length === msgCount0);
  const boot = await client()("GET", "/api/bootstrap");
  check("bootstrap: Nashville not live after the unlaunch", boot.data.launch && boot.data.launch.marketLive.Nashville === false);

  console.log("== idempotency ==");
  const again = await client()("POST", "/api/admin/markets/unlaunch", { market: "Nashville", businessIds: [bizAId, bizBId] }, { "x-signl-sweep-token": SWEEP });
  check("a second identical run reports alreadyReversed, deactivates nobody", again.status === 200 && again.data.alreadyReversed === true && (again.data.deactivatedBusinessIds || []).length === 0 && again.data.live === false, JSON.stringify(again.data).slice(0, 240));
  const db2 = readDb();
  check("no new events after the repeat", eventsOf(db2, "market_deactivated").length === 1 && eventsOf(db2, "business_deactivated").length === 2 && keysWith(db2, "event:").length === keysWith(db1, "event:").length);

  console.log("== launch route behavior unchanged ==");
  const relaunch = await client()("POST", "/api/admin/markets/launch", { market: "Nashville" }, { "x-signl-sweep-token": SWEEP });
  check("launch still works after the unlaunch (live, A+B re-activate, C already active)", relaunch.status === 200 && relaunch.data.live === true && relaunch.data.activatedCount === 2, JSON.stringify(relaunch.data).slice(0, 240));

  console.log("== session parity ==");
  const sessUn = await admin2("POST", "/api/admin/markets/unlaunch", { market: "Nashville", businessIds: [bizAId, bizBId, bizCId] });
  check("an admin session can unlaunch too", sessUn.status === 200 && sessUn.data.live === false && (sessUn.data.deactivatedBusinessIds || []).length === 3, JSON.stringify(sessUn.data).slice(0, 240));
  const db3 = readDb();
  check("session unlaunch logged its market_deactivated via admin_session", eventsOf(db3, "market_deactivated").filter((e) => e.data && e.data.via === "admin_session").length === 1);
} catch (e) {
  fail++; failures.push("suite crashed: " + (e && e.message));
  console.error("SUITE ERROR", e);
} finally {
  await stopServer();
  try { fs.unlinkSync(DB); } catch (e) { /* already gone */ }
}

console.log(`\nverify-build279: ${pass} passed, ${fail} failed`);
if (failures.length) console.log("failures:", failures.join(" | "));
process.exit(fail ? 1 : 0);
