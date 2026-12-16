#!/usr/bin/env node
// Build -419 fixture suite: Singapore back to LISTED.
//   Jeff's correction (2026-12-15, 21:57 ET): "Singapore
//   isn't live. Sorry. I meant make it live on our sites as
//   an option." The Dec 15 flip (Build -400) was flag-only —
//   zero businesses were activated — and the Build -279
//   unlaunch route refused a real run without a non-empty
//   businessIds, so a flag-only launch had no scripted
//   reversal. Build -419 amends ONLY that guard: an
//   explicitly provided EMPTY businessIds array proceeds
//   when, and only when, the market has zero active
//   businesses (allActiveInMarket empty); the run removes
//   the flag, logs one market_deactivated event, deactivates
//   nothing, and answers flagOnly: true. An empty list with
//   any active business in the market still refuses 400, a
//   missing/non-array businessIds still refuses 400, and
//   the named-id path is unchanged.
// The live run is production-shaped: the Singapore flag is
// set in the store exactly as the Dec 15 flip left it
// (config:markets {"Singapore": true}, zero businesses),
// the flag-only reversal runs, and every effect is read
// back from the store file itself. A second phase re-flags
// Singapore with one ACTIVE business to prove the empty
// list still refuses and the named-id path still reverses.
// Run: node scripts/verify-build419.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 9419;
const BASE = `http://localhost:${PORT}`;
const ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PASSWORD = "signl-admin-1234";
const SWEEP = "verify-419-sweep-token";
const DB = path.join(os.tmpdir(), `signl-verify-build419-${Date.now()}.json`);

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
const pkgJson = fs.readFileSync(path.join(ROOT, "package.json"), "utf8");
const unlaunchPy = fs.readFileSync(path.join(ROOT, "scripts/unlaunch-market-2026-12-07.py"), "utf8");

console.log("== stamp -419 ==");
check("BUILD_ID is 2026.12.15-419", buildJs.includes('exports.BUILD_ID = "2026.12.15-419"'));
check("shell stamp is 2026.12.15-419 x6", (indexHtml.match(/2026\.12\.15-419/g) || []).length === 6, String((indexHtml.match(/2026\.12\.15-419/g) || []).length));
check("no -418 stamp left in build.js + shell", !buildJs.includes("2026.12.15-418") && !indexHtml.includes("2026.12.15-418"));

console.log("== loader rule ==");
check("LOADER RULE: router store.get( count still 619 (the -419 guard adds zero store reads; allActiveInMarket derives from the allUsers() read the route already makes)", (routerJs.match(/store\.get\(/g) || []).length === 619, String((routerJs.match(/store\.get\(/g) || []).length));

console.log("== unlaunch -419 pins ==");
const unlaunchAt = routerJs.indexOf('seg[1] === "markets" && seg[2] === "unlaunch"');
const unlaunchBlock = unlaunchAt > -1 ? routerJs.slice(unlaunchAt, routerJs.indexOf('seg[1] === "imports" && seg[2] === "outside"', unlaunchAt)) : "";
check("unlaunch route exists", unlaunchAt > -1);
check("missing businessIds still refuses with the original message", unlaunchBlock.includes('if (!hasIds) return err(400, "businessIds is required'));
check("empty list refuses when any business is active in the market", unlaunchBlock.includes("if (flagOnly && allActiveInMarket.length > 0) return err(400,"));
check("flagOnly derives from the explicitly empty array", unlaunchBlock.includes("const flagOnly = businessIds.length === 0;"));
check("success responses carry flagOnly only on the empty-array path", (unlaunchBlock.match(/flagOnly: true/g) || []).length === 2 && unlaunchBlock.includes("...(flagOnly ? { flagOnly: true } : {})"));
check("header comment carries the Build -419 amendment note", routerJs.slice(Math.max(0, unlaunchAt - 6000), unlaunchAt).includes("Build -419 amendment"));
check("unlaunch route is still deactivate-only (setMarketLive false, never true)", unlaunchBlock.includes("setMarketLive(market.name, false)") && !unlaunchBlock.includes("setMarketLive(market.name, true)"));
check("unlaunch route still NEVER runs launch nudges or any notify path", !unlaunchBlock.includes("runLaunchNudges221") && !/notify|sendMail|sendEmail/.test(unlaunchBlock));
check("runner passes an explicit empty --business-ids through (ids_given)", unlaunchPy.includes("ids_given") && unlaunchPy.includes('if not dry and not ids_given'));
check("verify chain wires verify-build419", pkgJson.includes('"verify-build419": "node scripts/verify-build419.mjs"') && pkgJson.includes("npm run verify-build419"));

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

async function registerBiz(email, businessName, market, city, neighborhood) {
  const c = client();
  return c("POST", "/api/auth/register", {
    role: "business", name: businessName + " Owner", businessName, email,
    password: "business-pass-123", market, city, category: "Restaurant", planId: "growth",
    neighborhood, about: "Fixture restaurant.", agreedTerms: true, agreedPostCompliance: true,
  });
}

try {
  startServer();
  check("server boots (phase A)", await waitUp());

  const admin = client();
  const login = await admin("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  check("admin logs in", login.status === 200, String(login.status));

  const regSG = await registerBiz("sg-biz419@fixtures.dev", "Singapore Fixture Table", "Singapore", "Singapore", "Tiong Bahru");
  const regSG2 = await registerBiz("sg-biz2-419@fixtures.dev", "Singapore Fixture Two", "Singapore", "Singapore", "Joo Chiat");
  const regM = await registerBiz("miami-biz419@fixtures.dev", "Miami Fixture Table", "Miami", "Miami", "Wynwood");
  check("three businesses register", [regSG, regSG2, regM].every((r) => r.status === 201), [regSG, regSG2, regM].map((r) => r.status).join(","));
  const sgId = regSG.data.user.id, sg2Id = regSG2.data.user.id, miamiId = regM.data.user.id;
  for (const id of [sgId, sg2Id, miamiId]) {
    const appr = await admin("POST", "/api/admin/review", { userId: id, decision: "approve" });
    check(`business ${id.slice(0, 8)} approved`, appr.status === 200 && appr.data.user.status === "approved", JSON.stringify(appr.data).slice(0, 120));
  }

  // Production shape of the Dec 15 flip: the flag is set,
  // NO business is active (founding shape, no accessState).
  await stopServer();
  editDb((db) => {
    for (const id of [sgId, sg2Id, miamiId]) {
      const rec = db[`user:${id}`];
      if (rec && rec.business) { delete rec.business.accessState; delete rec.business.activatedAt; delete rec.business.activatedBy; }
    }
    db["config:markets"] = { ...(db["config:markets"] || {}), flags: { Singapore: true } };
  });
  startServer();
  check("server restarts (phase B)", await waitUp());

  console.log("== (f) dryRun with an empty array writes nothing ==");
  const beforeF = readDb();
  const dryF = await client()("POST", "/api/admin/markets/unlaunch", { market: "Singapore", dryRun: true, businessIds: [] }, { "x-signl-sweep-token": SWEEP });
  check("dry run answers 200, Singapore live, no other active businesses", dryF.status === 200 && dryF.data.dryRun === true && dryF.data.live === true && (dryF.data.otherActiveBusinesses || []).length === 0, JSON.stringify(dryF.data).slice(0, 240));
  check("dry run gate: stored on, a market live, NOT effectively holding", !!dryF.data.nationalGate && dryF.data.nationalGate.storedOn === true && dryF.data.nationalGate.anyMarketLive === true && dryF.data.nationalGate.effectiveOn === false, JSON.stringify(dryF.data.nationalGate));
  check("dry run counts zero national campaigns", !!dryF.data.nationalCampaigns && dryF.data.nationalCampaigns.total === 0, JSON.stringify(dryF.data.nationalCampaigns));
  const afterF = readDb();
  check("dry run wrote nothing (flag, businesses, events unchanged)",
    JSON.stringify(afterF["config:markets"]) === JSON.stringify(beforeF["config:markets"])
    && JSON.stringify(afterF[`user:${sgId}`]) === JSON.stringify(beforeF[`user:${sgId}`])
    && keysWith(afterF, "event:").length === keysWith(beforeF, "event:").length);

  console.log("== (a) flag-only reversal: flag set, zero active businesses, businessIds [] ==");
  const un = await client()("POST", "/api/admin/markets/unlaunch", { market: "Singapore", businessIds: [] }, { "x-signl-sweep-token": SWEEP });
  check("unlaunch answers 200, flagOnly true, not live, nobody deactivated", un.status === 200 && un.data.flagOnly === true && un.data.live === false && un.data.alreadyReversed === false && JSON.stringify(un.data.deactivatedBusinessIds) === "[]", JSON.stringify(un.data).slice(0, 300));
  check("unlaunch response flags are empty", !!un.data.flags && Object.keys(un.data.flags).length === 0, JSON.stringify(un.data.flags));
  check("unlaunch response gate holds again (anyMarketLive false, effectiveOn true)", !!un.data.nationalGate && un.data.nationalGate.anyMarketLive === false && un.data.nationalGate.effectiveOn === true, JSON.stringify(un.data.nationalGate));
  const dbA = readDb();
  check("config:markets no longer holds Singapore", !(dbA["config:markets"].flags || {}).Singapore, JSON.stringify(dbA["config:markets"]));
  const deactA = eventsOf(dbA, "market_deactivated").filter((e) => e.market === "Singapore");
  check("exactly one market_deactivated event for Singapore (sweep via)", deactA.length === 1 && deactA[0].data && deactA[0].data.via === "sweep_token", JSON.stringify(deactA).slice(0, 200));
  check("no business_deactivated events at all", eventsOf(dbA, "business_deactivated").length === 0);
  check("both Singapore businesses untouched (still founding shape)", [sgId, sg2Id].every((id) => !("accessState" in dbA[`user:${id}`].business)));
  const bootA = await client()("GET", "/api/bootstrap");
  check("bootstrap: Singapore not live after the reversal", bootA.data.launch && bootA.data.launch.marketLive.Singapore === false);

  console.log("== (e) re-run after the reversal ==");
  const again = await client()("POST", "/api/admin/markets/unlaunch", { market: "Singapore", businessIds: [] }, { "x-signl-sweep-token": SWEEP });
  check("second run reports alreadyReversed, flagOnly true, deactivates nobody", again.status === 200 && again.data.alreadyReversed === true && again.data.flagOnly === true && (again.data.deactivatedBusinessIds || []).length === 0 && again.data.live === false, JSON.stringify(again.data).slice(0, 240));
  const dbE = readDb();
  check("no second market_deactivated event", eventsOf(dbE, "market_deactivated").filter((e) => e.market === "Singapore").length === 1 && keysWith(dbE, "event:").length === keysWith(dbA, "event:").length);

  // Phase C: re-flag Singapore and make ONE Singapore
  // business active, straight in the store.
  await stopServer();
  editDb((db) => {
    db["config:markets"] = { ...(db["config:markets"] || {}), flags: { Singapore: true } };
    const rec = db[`user:${sgId}`];
    rec.business.accessState = "active";
    rec.business.activatedAt = new Date().toISOString();
    rec.business.activatedBy = "fixture-admin";
  });
  startServer();
  check("server restarts (phase C)", await waitUp());

  console.log("== (b) empty array with one ACTIVE business in the market refuses ==");
  const refuse = await client()("POST", "/api/admin/markets/unlaunch", { market: "Singapore", businessIds: [] }, { "x-signl-sweep-token": SWEEP });
  check("empty list + active business is refused (400)", refuse.status === 400, String(refuse.status) + " " + JSON.stringify(refuse.data).slice(0, 160));
  const dbB = readDb();
  check("the refusal wrote nothing (flag still set, business still active, no new events)",
    !!(dbB["config:markets"].flags || {}).Singapore && dbB[`user:${sgId}`].business.accessState === "active"
    && eventsOf(dbB, "market_deactivated").filter((e) => e.market === "Singapore").length === 1
    && eventsOf(dbB, "business_deactivated").length === 0);

  console.log("== (d) businessIds missing entirely refuses ==");
  const missing = await client()("POST", "/api/admin/markets/unlaunch", { market: "Singapore" }, { "x-signl-sweep-token": SWEEP });
  check("a real run without businessIds is refused (400)", missing.status === 400, String(missing.status));
  const nonArray = await client()("POST", "/api/admin/markets/unlaunch", { market: "Singapore", businessIds: "not-an-array" }, { "x-signl-sweep-token": SWEEP });
  check("a non-array businessIds is refused (400)", nonArray.status === 400, String(nonArray.status));

  console.log("== (c) named-id path unchanged ==");
  const named = await client()("POST", "/api/admin/markets/unlaunch", { market: "Singapore", businessIds: [sgId] }, { "x-signl-sweep-token": SWEEP });
  check("named run answers 200, NOT flagOnly, the business deactivated", named.status === 200 && named.data.flagOnly !== true && named.data.live === false && JSON.stringify(named.data.deactivatedBusinessIds) === JSON.stringify([sgId]), JSON.stringify(named.data).slice(0, 300));
  const dbC = readDb();
  const brec = dbC[`user:${sgId}`].business;
  check("named business is back to founding shape (three launch keys deleted)", !("accessState" in brec) && !("activatedAt" in brec) && !("activatedBy" in brec), JSON.stringify(brec).slice(0, 200));
  check("exactly one business_deactivated event for the named business (bulk via)", eventsOf(dbC, "business_deactivated").filter((e) => e.subjectId === sgId && e.data && e.data.via === "bulk_market_deactivation").length === 1);
  check("flag removed by the named run too, gate holds", !(dbC["config:markets"].flags || {}).Singapore && !!named.data.nationalGate && named.data.nationalGate.effectiveOn === true, JSON.stringify(named.data.nationalGate));
  check("the other Singapore business and the Miami business were never touched", !("accessState" in dbC[`user:${sg2Id}`].business) && !("accessState" in dbC[`user:${miamiId}`].business));
} catch (e) {
  fail++; failures.push("suite crashed: " + (e && e.message));
  console.error("SUITE ERROR", e);
} finally {
  await stopServer();
  try { fs.unlinkSync(DB); } catch (e) { /* already gone */ }
}

console.log(`\nverify-build419: ${pass} passed, ${fail} failed`);
if (failures.length) console.log("failures:", failures.join(" | "));
process.exit(fail ? 1 : 0);
