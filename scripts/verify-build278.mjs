#!/usr/bin/env node
// Build -278 fixture suite: the Nashville launch build.
//   1. POST /api/admin/markets/launch — the scripted form of
//      the two admin launch actions (the market toggle and the
//      bulk business activation), gated by the sweep token or
//      an admin session, activate-only and idempotent, with a
//      dryRun that writes nothing.
//   2. The publish gate's not-open message: the old
//      "Businesses sign up when we are ready to launch" line is
//      gone; a not-yet-open market answers in plain words.
// The live run is production-shaped (NO test override): a
// Nashville creator + a legacy founding Nashville business +
// a legacy founding Miami business are seeded, Nashville is
// launched through the new route, and every effect is read
// back from the store file itself: the config:markets flag,
// the market_activated event (exactly once), the business
// activation + its event, the Build -221 launch nudge, the
// bootstrap marketLive map, and real publish behavior on
// both sides of the flip. Miami is the control: untouched
// by the Nashville launch, still gated, with the new message.
// Run: node scripts/verify-build278.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 8978;
const BASE = `http://localhost:${PORT}`;
const ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PASSWORD = "signl-admin-1234";
const SWEEP = "verify-278-sweep-token";
const DB = path.join(os.tmpdir(), `signl-verify-build278-${Date.now()}.json`);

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

console.log("== stamp -278 ==");
check("BUILD_ID is 2026.12.08-283", buildJs.includes('exports.BUILD_ID = "2026.12.08-283"'));
check("shell stamp is 2026.12.08-283 x5", (indexHtml.match(/2026\.12\.08-283/g) || []).length >= 5);

console.log("== launch route pins ==");
const launchAt = routerJs.indexOf('seg[1] === "markets" && seg[2] === "launch"');
check("launch route exists", launchAt > -1);
const launchBlock = launchAt > -1 ? routerJs.slice(launchAt, launchAt + 5200) : "";
check("launch route accepts the sweep token or an admin session", launchBlock.includes("x-signl-sweep-token") && launchBlock.includes('user.role !== "admin"'));
check("launch route is activate-only (never calls setMarketLive false)", launchBlock.includes("setMarketLive(market.name, true)") && !launchBlock.includes("setMarketLive(market.name, false)"));
check("launch route writes the market_activated event", launchBlock.includes('"market_activated"'));
check("launch route runs the Build -221 launch nudges", launchBlock.includes("runLaunchNudges221"));
check("launch route bulk-activates with the designed via", launchBlock.includes('"bulk_market_activation"'));
check("launch route honors dryRun before any write", launchBlock.indexOf("dryRun") > -1 && launchBlock.indexOf("dryRun") < launchBlock.indexOf("setMarketLive"));
check("launch route sits before the generic admin dispatch", launchAt > -1 && launchAt < routerJs.indexOf('if (seg[0] === "admin") {\n    if (user.role !== "admin")'));

console.log("== publish message pins ==");
check("the old launch line is gone from the server", !routerJs.includes("Businesses sign up when we are ready to launch"));
check("the publish gate answers in plain words", routerJs.includes("has not opened yet. Your draft is saved and goes live the day the market opens. Nothing is due until then."));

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

const AGREE = { agreedHonestPosts: true, agreedFtcDisclosure: true, agreedPostCompliance: true, agreedTerms: true };

try {
  startServer();
  check("server boots (phase A)", await waitUp());

  const admin = client();
  const login = await admin("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  check("admin logs in", login.status === 200, String(login.status));

  // Nashville creator, approved, profile complete at the door.
  const creator = client();
  const regC = await creator("POST", "/api/auth/register", {
    role: "creator", name: "Nashville Fixture Creator", email: "nash-creator@fixtures.dev", password: "creator-pass-123",
    market: "Nashville", city: "Nashville", handle: "nashfixtureeats", followerCount: 8400,
    localAudiencePct: 62, categories: ["Food & Drink"], ...AGREE,
  });
  check("Nashville creator registers", regC.status === 201, JSON.stringify(regC.data).slice(0, 160));
  const creatorId = regC.data.user && regC.data.user.id;
  const apprC = await admin("POST", "/api/admin/review", { userId: creatorId, decision: "approve" });
  check("Nashville creator approved", apprC.status === 200 && apprC.data.user.status === "approved", JSON.stringify(apprC.data).slice(0, 160));

  // Two businesses, born active like every business since
  // 2026-12-02; both are forced back to the legacy founding
  // shape below (the pre-2026-12-02 record shape).
  const bizN = client();
  const regBN = await bizN("POST", "/api/auth/register", {
    role: "business", name: "Nashville Owner", businessName: "Nashville Fixture Table", email: "nash-biz@fixtures.dev",
    password: "business-pass-123", market: "Nashville", city: "Nashville", category: "Restaurant", planId: "growth",
    neighborhood: "East Nashville", about: "Fixture restaurant in East Nashville.", agreedTerms: true, agreedPostCompliance: true,
  });
  check("Nashville business registers approved + active", regBN.status === 201 && regBN.data.user.business.accessState === "active", JSON.stringify(regBN.data).slice(0, 160));
  const bizNId = regBN.data.user && regBN.data.user.id;

  const bizM = client();
  const regBM = await bizM("POST", "/api/auth/register", {
    role: "business", name: "Miami Owner", businessName: "Miami Fixture Table", email: "miami-biz@fixtures.dev",
    password: "business-pass-123", market: "Miami", city: "Miami", category: "Restaurant", planId: "growth",
    neighborhood: "Wynwood", about: "Fixture restaurant in Miami.", agreedTerms: true, agreedPostCompliance: true,
  });
  check("Miami business registers approved + active", regBM.status === 201 && regBM.data.user.business.accessState === "active", JSON.stringify(regBM.data).slice(0, 160));
  const bizMId = regBM.data.user && regBM.data.user.id;

  // Force the legacy shapes: both businesses founding again,
  // and the creator missing her local audience % (a Build -221
  // launch-nudge gap).
  await stopServer();
  editDb((db) => {
    for (const id of [bizNId, bizMId]) {
      const rec = db[`user:${id}`];
      if (rec && rec.business) { rec.business.accessState = "founding"; rec.business.activatedAt = null; rec.business.activatedBy = null; }
    }
    const c = db[`user:${creatorId}`];
    if (c && c.creator) c.creator.localAudiencePct = null;
  });
  startServer();
  check("server restarts (phase B)", await waitUp());

  const admin2 = client();
  await admin2("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  const bizN2 = client();
  await bizN2("POST", "/api/auth/login", { email: "nash-biz@fixtures.dev", password: "business-pass-123" });
  const bizM2 = client();
  await bizM2("POST", "/api/auth/login", { email: "miami-biz@fixtures.dev", password: "business-pass-123" });

  const boot0 = await client()("GET", "/api/bootstrap");
  check("bootstrap: Nashville not live before the launch", boot0.data.launch && boot0.data.launch.marketLive.Nashville === false, JSON.stringify(boot0.data.launch && boot0.data.launch.marketLive).slice(0, 120));

  console.log("== launch route auth ==");
  const anon = await client()("POST", "/api/admin/markets/launch", { market: "Nashville" });
  check("no token and no session is refused (403)", anon.status === 403, String(anon.status));
  const wrongTok = await client()("POST", "/api/admin/markets/launch", { market: "Nashville" }, { "x-signl-sweep-token": "not-the-token" });
  check("a wrong token is refused (403)", wrongTok.status === 403, String(wrongTok.status));
  const creatorTry = await creator("POST", "/api/admin/markets/launch", { market: "Nashville" });
  check("a non-admin session is refused (403)", creatorTry.status === 403, String(creatorTry.status));

  console.log("== dry run ==");
  const dry = await client()("POST", "/api/admin/markets/launch", { market: "Nashville", dryRun: true }, { "x-signl-sweep-token": SWEEP });
  check("dry run answers 200, market not live, 1 business would activate", dry.status === 200 && dry.data.live === false && dry.data.wouldActivateBusinesses === 1, JSON.stringify(dry.data).slice(0, 200));
  check("dry run wrote no config:markets record", !("config:markets" in readDb()));
  const unknown = await client()("POST", "/api/admin/markets/launch", { market: "Atlantis" }, { "x-signl-sweep-token": SWEEP });
  check("an unknown market is refused (400)", unknown.status === 400, String(unknown.status));

  console.log("== the launch ==");
  const launch = await client()("POST", "/api/admin/markets/launch", { market: "Nashville" }, { "x-signl-sweep-token": SWEEP });
  check("launch answers 200 live, first firing, 1 business activated", launch.status === 200 && launch.data.live === true && launch.data.alreadyLive === false && launch.data.activatedCount === 1, JSON.stringify(launch.data).slice(0, 240));
  check("launch nudges reached the unfinished Nashville creator", !!launch.data.launchNudges && launch.data.launchNudges.sent === 1, JSON.stringify(launch.data.launchNudges));

  const db1 = readDb();
  check("config:markets holds exactly the Nashville flag", !!db1["config:markets"] && JSON.stringify(Object.keys(db1["config:markets"].flags || {})) === JSON.stringify(["Nashville"]) && db1["config:markets"].flags.Nashville === true, JSON.stringify(db1["config:markets"]));
  const actEvents = eventsOf(db1, "market_activated").filter((e) => e.market === "Nashville");
  check("exactly one market_activated event for Nashville", actEvents.length === 1, String(actEvents.length));
  const bizEvents = eventsOf(db1, "business_activated").filter((e) => e.subjectId === bizNId);
  check("the Nashville business activation is on the record (bulk via)", bizEvents.length === 1 && bizEvents[0].data && bizEvents[0].data.via === "bulk_market_activation", JSON.stringify(bizEvents).slice(0, 160));
  check("the Miami business is untouched (still founding)", db1[`user:${bizMId}`].business.accessState === "founding");
  check("the launch nudge claim + message landed", !!db1[`launchnudge:Nashville:${creatorId}`] && db1[`launchnudge:Nashville:${creatorId}`].status === "sent" && Object.keys(db1).some((k) => k.startsWith("message:") && db1[k].toId === creatorId && db1[k].platform === true));

  const boot1 = await client()("GET", "/api/bootstrap");
  check("bootstrap: Nashville live after the launch", boot1.data.launch.marketLive.Nashville === true);
  check("bootstrap: Miami and every other market still not live", boot1.data.launch.marketLive.Miami === false && Object.entries(boot1.data.launch.marketLive).every(([n, v]) => n === "Nashville" ? v === true : v === false), JSON.stringify(boot1.data.launch.marketLive).slice(0, 200));

  console.log("== publish on both sides of the flip ==");
  const draftN = await bizN2("POST", "/api/offers", { title: "Launch night tasting", whatComped: "Dinner for two", dollarCap: 100, spots: 2, draft: true });
  check("activated Nashville business saves a draft", draftN.status === 201 && draftN.data.offer.status === "draft", JSON.stringify(draftN.data).slice(0, 160));
  const pubN = await bizN2("POST", `/api/offers/${draftN.data.offer.id}/publish`, {});
  check("Nashville business publishes in the live market (200, open)", pubN.status === 200 && pubN.data.offer.status === "open", JSON.stringify(pubN.data).slice(0, 200));

  const draftM = await bizM2("POST", "/api/offers", { title: "Miami fixture draft", whatComped: "Dinner for two", dollarCap: 100, spots: 2, draft: true });
  check("founding Miami business saves a draft", draftM.status === 201 && draftM.data.offer.status === "draft", JSON.stringify(draftM.data).slice(0, 160));
  const pubM1 = await bizM2("POST", `/api/offers/${draftM.data.offer.id}/publish`, {});
  check("founding Miami business still cannot publish (403, founding gate)", pubM1.status === 403 && /founding list/.test(pubM1.data.error || ""), JSON.stringify(pubM1.data).slice(0, 200));
  const actM = await admin2("POST", "/api/admin/businesses/activate", { userId: bizMId });
  check("admin activates the Miami business by hand", actM.status === 200 && actM.data.user.business.accessState === "active", JSON.stringify(actM.data).slice(0, 160));
  const pubM2 = await bizM2("POST", `/api/offers/${draftM.data.offer.id}/publish`, {});
  check("active Miami business hits the NEW not-open message", pubM2.status === 403 && /Miami has not opened yet/.test(pubM2.data.error || "") && /Nothing is due until then/.test(pubM2.data.error || ""), JSON.stringify(pubM2.data).slice(0, 200));
  check("the new message carries none of the old contradiction", !/sign up when we are ready/i.test(pubM2.data.error || "") && !/Offers go live when your market opens/.test(pubM2.data.error || ""));

  console.log("== idempotency + session parity ==");
  const again = await client()("POST", "/api/admin/markets/launch", { market: "Nashville" }, { "x-signl-sweep-token": SWEEP });
  check("a second launch reports alreadyLive and activates nobody", again.status === 200 && again.data.alreadyLive === true && again.data.activatedCount === 0, JSON.stringify(again.data).slice(0, 200));
  const db2 = readDb();
  check("still exactly one market_activated event after the repeat", eventsOf(db2, "market_activated").filter((e) => e.market === "Nashville").length === 1);
  check("still exactly one launch nudge after the repeat", Object.keys(db2).filter((k) => k.startsWith("launchnudge:Nashville:")).length === 1);
  const sessLaunch = await admin2("POST", "/api/admin/markets/launch", { market: "Miami" });
  check("an admin session can launch too (Miami, fixture only)", sessLaunch.status === 200 && sessLaunch.data.live === true && sessLaunch.data.activatedCount === 0, JSON.stringify(sessLaunch.data).slice(0, 200));
} catch (e) {
  fail++; failures.push("suite crashed: " + (e && e.message));
  console.error("SUITE ERROR", e);
} finally {
  await stopServer();
  try { fs.unlinkSync(DB); } catch (e) { /* already gone */ }
}

console.log(`\nverify-build278: ${pass} passed, ${fail} failed`);
if (failures.length) console.log("failures:", failures.join(" | "));
process.exit(fail ? 1 : 0);
