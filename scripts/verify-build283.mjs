#!/usr/bin/env node
// Build -283 verification (Jeff's order, 2026-12-08, from the
// 2026-12-08 platform health check — five defects):
//   1+2. Business Visits + Messages rendered blank/error-only
//        for a business in an unlaunched market. Root cause:
//        since 2026-12-02 a local business is born ACTIVE, and
//        the server market gate refuses /bookings + /messages
//        until launch — but the -281 founding guards keyed only
//        on accessState "founding", so a born-active business
//        fired the fetch and landed on a bare error box (Visits:
//        no heading at all; Messages: heading over the raw gate
//        error). Fix is client-side: businessPreLaunch(u) (market
//        not live, from the user's own founding block) joins the
//        founding condition in loadMyVisits / loadThreads, their
//        catch blocks, and the renderBusinessDash routing. The
//        server gate itself is UNCHANGED (proven below).
//   3.   Admin Stats Overview: Businesses "Approved" and
//        Engagement "Saves" cards rendered labels with no
//        values. The compute and the client render are correct
//        for a well-formed summary record; the hole was the
//        serve guard, which checked only rec.creators — a
//        partial stored record served as "ready" forever and
//        its missing sections rendered blank. Fix: the server
//        guard requires the full section shape (businesses
//        .approved + engagement.saves numeric, activity +
//        revenue present); a partial record counts as absent
//        (preparing + refresh), and the client mirrors the
//        check on any "ready" payload.
//   4.   Business Wallet header read "Growth $599/mo" while the
//        plan card read $349. Root cause: planName /
//        planPriceMonthly are baked into the business record at
//        signup; a record created under the retired
//        $299/$599/$999 book kept $599 while plan cards render
//        the current book. Fix: publicUser re-derives the plan
//        line from the current book (plan id + the record's
//        currency book) on every payload; the stored record is
//        not rewritten (proven below).
//   5.   Admin Social Facebook/LinkedIn follower counts "—":
//        NO automated source exists for any platform — counts
//        come only from socialmetric: records typed in from the
//        daily account check (Instagram's is a one-time import).
//        Facebook/LinkedIn have no record on file. Nothing was
//        wired and no number was invented; the suite proves the
//        endpoint reports an empty series for them (the client
//        renders its honest "no count on file yet" line).
//
// Run: node scripts/verify-build283.mjs

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const PORT = 8993;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_EMAIL = "admin@signl.test";
const ADMIN_PASSWORD = "b283-admin-pass";

let passed = 0;
let failed = 0;
const fails = [];
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`  ok - ${name}`); }
  else { failed++; fails.push(name); console.error(`FAIL - ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

class Client {
  constructor(base) { this.base = base; this.cookies = new Map(); }
  async req(method, p, body) {
    const headers = { "content-type": "application/json" };
    if (this.cookies.size) headers.cookie = [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    const res = await fetch(this.base + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const sc of setCookie) { const [pair] = sc.split(";"); const i = pair.indexOf("="); if (i > 0) this.cookies.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim()); }
    let data = null; try { data = await res.json(); } catch (e) { /* no body */ }
    return { status: res.status, data };
  }
}

function startServer(db, port) {
  // TEST_ALLOW_BUSINESS off: markets are genuinely NOT live, so
  // the market gate behaves exactly as in production.
  const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: db, SIGNL_TEST_ALLOW_BUSINESS: "", SIGNL_MAIL_STUB: "1", APP_URL: `http://127.0.0.1:${port}`, ADMIN_EMAIL, ADMIN_PASSWORD };
  const s = spawn("node", ["scripts/dev-server.mjs", String(port)], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
  s.stderr.on("data", (d) => process.stderr.write("[server] " + d));
  return s;
}
async function waitUp(base) {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`${base}/api/bootstrap`); if (r.ok) return; } catch (e) { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`server did not come up on ${base}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

console.log("== stamp + source checks ==");
const buildJs = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const routerJs = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
check("BUILD_ID is 2026.12.09-289", buildJs.includes('exports.BUILD_ID = "2026.12.09-289"'));
check("shell stamp is 2026.12.09-289 x5", (indexHtml.match(/2026\.12\.09-289/g) || []).length >= 5);
check("client businessPreLaunch helper exists, keyed on the bootstrap launch map", appJs.includes("function businessPreLaunch(u)") && appJs.includes("launchMap283"));
check("Visits loader guard covers pre-launch", appJs.includes('if (role === "business" && (isFoundingBusiness(state.user) || businessPreLaunch(state.user))) return renderFoundingVisitsTab();'));
check("Messages loader guard covers pre-launch", appJs.includes('state.user.role === "business" && (isFoundingBusiness(state.user) || businessPreLaunch(state.user))) return renderFoundingMessagesTab();'));
check("dash routing covers pre-launch for Visits & Posts + Messages", appJs.includes('(founding || businessPreLaunch(u)) ? renderFoundingVisitsTab() : loadMyVisits("business")') && appJs.includes('(founding || businessPreLaunch(u)) ? renderFoundingMessagesTab() : loadThreads()'));
check("client overview loader rejects section-missing payloads", appJs.includes("dIncomplete283"));
check("server stats guard requires businesses.approved + engagement.saves", routerJs.includes("numOk(rec.businesses.approved)") && routerJs.includes("numOk(rec.engagement.saves)"));
check("publicUser re-derives the plan line from the current book", routerJs.includes("planInBook(rest.business.plan, code)") && routerJs.includes("Build -283: the plan line a business sees is re-derived"));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "signl-build283-"));
const DB = path.join(tmp, "db.json");
let server = startServer(DB, PORT);
try {
  await waitUp(BASE);
  console.log("== fixtures: born-active business in an unlaunched market ==");
  const admin = new Client(BASE);
  {
    const r = await admin.req("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
    check("admin login", r.status === 200 && r.data.user && r.data.user.role === "admin", `status=${r.status}`);
  }
  const biz = new Client(BASE);
  let bizId = null;
  {
    const r = await biz.req("POST", "/api/auth/register", {
      role: "business", name: "Active Owner", businessName: "Active Bistro 283", email: "active@fixtures.dev",
      password: "biz-pass-123", market: "Richmond", city: "Richmond", neighborhood: "Carytown",
      about: "Born-active repro business.", planId: "growth", agreedTerms: true, agreedPostCompliance: true,
    });
    check("business registers", r.status === 201, `status=${r.status}`);
    bizId = r.data && r.data.user && r.data.user.id;
    const b = r.data && r.data.user && r.data.user.business;
    check("business is born ACTIVE (the -283 precondition)", !!b && b.accessState === "active", JSON.stringify(b && b.accessState));
    check("fresh record plan line comes from the current book", !!b && b.planName === "Growth $349/mo" && b.planPriceMonthly === 349, JSON.stringify(b && b.planName));
  }
  console.log("== defects 1+2: the server gate is unchanged (client no longer depends on it) ==");
  {
    const rb = await biz.req("GET", "/api/bookings");
    check("GET /bookings still refused by the market gate pre-launch", rb.status === 403, `status=${rb.status}`);
    const rm = await biz.req("GET", "/api/messages");
    check("GET /messages still refused by the market gate pre-launch", rm.status === 403, `status=${rm.status}`);
    const boot = await biz.req("GET", "/api/bootstrap");
    const ml = boot.data && boot.data.launch && boot.data.launch.marketLive;
    check("bootstrap launch map reports Richmond not live (the client's pre-launch signal)", !!ml && ml.Richmond === false, JSON.stringify(ml && ml.Richmond));
  }
  console.log("== defect 5: social counts come only from records on file ==");
  {
    const r = await admin.req("GET", "/api/admin/social");
    const chans = (r.data && r.data.channels) || [];
    const fb = chans.find((c) => c.platform === "facebook");
    const li = chans.find((c) => c.platform === "linkedin");
    const ig = chans.find((c) => c.platform === "instagram");
    check("facebook channel has NO follower series on file (dash is honest, not a bug)", !!fb && Array.isArray(fb.series) && fb.series.length === 0, JSON.stringify(fb && fb.series));
    check("linkedin channel has NO follower series on file", !!li && Array.isArray(li.series) && li.series.length === 0, JSON.stringify(li && li.series));
    check("instagram series exists only because an import record is on file", !!ig && Array.isArray(ig.series) && ig.series.length >= 1 && ig.series[0].followers === 1016, JSON.stringify(ig && ig.series));
  }

  server.kill(); await sleep(700);

  console.log("== defect 4: a legacy record's stored $599 line is corrected at the read layer ==");
  {
    const db = JSON.parse(fs.readFileSync(DB, "utf8"));
    const rec = db[`user:${bizId}`];
    rec.business.plan = "growth";
    rec.business.planName = "Growth $599/mo";
    rec.business.planPriceMonthly = 599;
    fs.writeFileSync(DB, JSON.stringify(db));
    check("fixture record poisoned to the retired book", rec.business.planName === "Growth $599/mo");
  }
  server = startServer(DB, PORT);
  await waitUp(BASE);
  {
    const biz2 = new Client(BASE);
    await biz2.req("POST", "/api/auth/login", { email: "active@fixtures.dev", password: "biz-pass-123" });
    const me = await biz2.req("GET", "/api/auth/me");
    const b = me.data && me.data.user && me.data.user.business;
    check("payload planName is re-derived: Growth $349/mo", !!b && b.planName === "Growth $349/mo", JSON.stringify(b && b.planName));
    check("payload planPriceMonthly is re-derived: 349", !!b && b.planPriceMonthly === 349, JSON.stringify(b && b.planPriceMonthly));
    const db = JSON.parse(fs.readFileSync(DB, "utf8"));
    check("stored record NOT rewritten (still carries its historical string)", db[`user:${bizId}`].business.planName === "Growth $599/mo");
  }

  server.kill(); await sleep(700);

  console.log("== defect 3: a partial stats summary can no longer serve as ready ==");
  {
    const db = JSON.parse(fs.readFileSync(DB, "utf8"));
    db["config:adminStatsSummary"] = { creators: { signedUp: 1, approved: 1 }, computedAt: new Date().toISOString() };
    fs.writeFileSync(DB, JSON.stringify(db));
  }
  server = startServer(DB, PORT);
  await waitUp(BASE);
  {
    const adm = new Client(BASE);
    await adm.req("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
    const r = await adm.req("GET", "/api/admin/stats-overview");
    check("partial summary (creators only) answers preparing, not ready", r.status === 200 && r.data && r.data.preparing === true, JSON.stringify(r.data).slice(0, 200));
  }
  server.kill(); await sleep(700);
  {
    const db = JSON.parse(fs.readFileSync(DB, "utf8"));
    db["config:adminStatsSummary"] = {
      creators: { signedUp: 3, approved: 2 }, businesses: { signedUp: 2, approved: 2, founding: 1, active: 1 },
      engagement: { views: 10, likes: 4, comments: 1, shares: 2, saves: 7, total: 24, reportedPosts: 1 },
      activity: { visits: 1 }, revenue: { collected: 0, planPipeline: 349, planPipelineCount: 1 },
      markets: [], growth: {}, computedAt: new Date().toISOString(),
    };
    fs.writeFileSync(DB, JSON.stringify(db));
  }
  server = startServer(DB, PORT);
  await waitUp(BASE);
  {
    const adm = new Client(BASE);
    await adm.req("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
    const r = await adm.req("GET", "/api/admin/stats-overview");
    check("full summary serves ready with numeric Approved + Saves", r.status === 200 && r.data && r.data.preparing === false && r.data.businesses.approved === 2 && r.data.engagement.saves === 7, JSON.stringify(r.data).slice(0, 200));
  }
} finally {
  try { server.kill(); } catch (e) { /* already down */ }
}

console.log(`\nverify-build283: ${passed} passed, ${failed} failed`);
if (failed) { console.error("FAILURES:", fails.join(" | ")); process.exit(1); }
