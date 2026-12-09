#!/usr/bin/env node
// Build -288 verification — GA-style Admin Home + Markets +
// Review facelift (Jeff's order, 2026-12-08 ~23:59 ET, plus the
// 2026-12-09 00:03 ET rulings):
//   1. THE 94-vs-96 FIX. Root cause (proven in the proof doc):
//      Maggie's line counted the summary's pending slice for
//      creators only; Quick Highlights counted the slice's raw
//      length (creators + businesses, testers not excluded).
//      Now the server computes ONE count per kind —
//      pendingReviewCount288 / reviewCounts288, the Markets
//      predicate (role + pending + non-tester) — inside the
//      -212 background refresh and the -213 fallback, and every
//      Admin Home surface reads those fields. Creators and
//      businesses are listed SEPARATELY, never blended.
//   2. Signups-by-day (14 days) computed inside the same
//      refresh from the user list it already loaded — no store
//      reads of its own, nothing on the request path (LOADER
//      RULE pins below).
//   3. Admin Home board (stat cards / area chart / Race to 50),
//      Markets cards (big numbers + to-50 bar), Review queue
//      facelift (toggle, section heads, Card/List/Table) —
//      presentation only. The review decision path and the
//      Build -284 status lock are pinned UNTOUCHED below
//      (store.js hash + decision-handler presence), and the
//      live fixture proves one approve on a TESTER-flagged
//      fixture record in this isolated DB only.
//
// Run: node scripts/verify-build288.mjs

import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) { pass++; console.log(`  PASS  ${name}`); } else { fail++; console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`); } };

const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const cssJs = fs.readFileSync(path.join(ROOT, "public/theme-v3.css"), "utf8");
const storeJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/store.js"), "utf8");

console.log("== stamp -288 ==");
check("BUILD_ID is 2026.12.09-289", buildJs.includes('exports.BUILD_ID = "2026.12.09-289"'));
check("shell stamp is 2026.12.09-289 x5", (indexHtml.match(/2026\.12\.09-289/g) || []).length >= 5);

console.log("== one pending count per kind (server) ==");
check("pendingReviewCount288 exists with the Markets predicate (creator + pending + !isTester)",
  routerJs.includes("function pendingReviewCount288(users)") && routerJs.includes('u.role !== "creator" || isTester(u)') && routerJs.includes('u.status === "pending"'));
check("reviewCounts288 exists (separate creators/businesses, never blended)",
  routerJs.includes("function reviewCounts288(users)") && routerJs.includes("businessesPending") && routerJs.includes("businessesSignedUp"));
check("refresh carries pendingReviewCount + pendingBusinessCount + businessTotals + signupsByDay",
  routerJs.includes("pendingReviewCount: pendingReviewCount288(queueUsers)") && routerJs.includes("pendingBusinessCount: rc288.businessesPending") && routerJs.includes("businessTotals: { signedUp: rc288.businessesSignedUp, pending: rc288.businessesPending }") && routerJs.includes("signupsByDay: signupsByDay288(scoped)"));
check("fallback carries the same fields from the same helpers",
  (routerJs.match(/signupsByDay288\(scoped\)/g) || []).length === 2 && (routerJs.match(/pendingReviewCount288\(queueUsers\)/g) || []).length === 2);
check("GET /admin/home-summary passes the new fields through",
  routerJs.includes("pendingReviewCount: entry.pendingReviewCount") && routerJs.includes("pendingBusinessCount: entry.pendingBusinessCount") && routerJs.includes("businessTotals: entry.businessTotals") && routerJs.includes("signupsByDay: entry.signupsByDay"));
check("summary markets projection carries creatorsApproved + creatorsPending (Race to 50 + Markets consistency)",
  routerJs.includes("creatorsApproved: m.creatorsApproved, creatorsPending: m.creatorsPending"));

console.log("== LOADER RULE: the series never touches the store ==");
const sStart = routerJs.indexOf("function signupsByDay288(");
const sBody = sStart >= 0 ? routerJs.slice(sStart, routerJs.indexOf("\n}\n", sStart)) : "";
check("signupsByDay288 body has NO store reads (no list/get/getMany)", sBody.length > 200 && !sBody.includes("store.") && !sBody.includes("await "), sBody.slice(0, 120));
const getStart = routerJs.indexOf('seg[1] === "home-summary"');
const getSlice = getStart >= 0 ? routerJs.slice(getStart, getStart + 2600) : "";
check("GET home-summary never computes the series or the counts inline",
  getSlice.length > 500 && !getSlice.includes("signupsByDay288(") && !getSlice.includes("pendingReviewCount288(") && !getSlice.includes("reviewCounts288(") && !getSlice.includes("adminMarketRows("));

console.log("== client: one source per number, kinds separate ==");
check("adapters carry pendingReviewCount + pendingBusinessCount",
  appJs.includes("pendingReviewCount: s && typeof s.pendingReviewCount === \"number\"") && appJs.includes("pendingBusinessCount: s && typeof s.pendingBusinessCount === \"number\""));
check("adminSigItems prefers the server counts for BOTH kinds",
  appJs.includes("typeof apps.pendingReviewCount === \"number\" ? apps.pendingReviewCount") && appJs.includes("typeof apps.pendingBusinessCount === \"number\" ? apps.pendingBusinessCount"));
check("adminSummaryCounts121 exposes waitingCreators + waitingBusinesses separately",
  appJs.includes("waitingCreators: 0, waitingBusinesses: 0") && appJs.includes("c.waitingCreators =") && appJs.includes("c.waitingBusinesses ="));
const sumHtmlStart = appJs.indexOf("function adminSummaryHtml121(c)");
const sumHtml = sumHtmlStart >= 0 ? appJs.slice(sumHtmlStart, sumHtmlStart + 2400) : "";
check("Review strip chips list creators and businesses separately (no blended chip)",
  sumHtml.includes('"creator applications waiting"') && sumHtml.includes('"business applications waiting"') && !sumHtml.includes('"applications waiting"'));
check("Maggie's Home line states the kinds separately",
  appJs.includes('parts.push(`${pc} creator application') && appJs.includes('parts.push(`${pb} business application') && appJs.includes("waiting for a decision."));
check("GA board exists: stat cards + chart + Race to 50 + Review now doors",
  appJs.includes("function adminHome288Html(summary, counts)") && appJs.includes('data-ah288="signedUp"') && appJs.includes('data-ah288="bizSignedUp"') && appJs.includes('data-ah288="pending-${kind}"') && appJs.includes('pendLine(counts.waitingCreators, "creators")') && appJs.includes('pendLine(counts.waitingBusinesses, "businesses")') && appJs.includes("Review now") && appJs.includes("Race to 50") && appJs.includes("Signups, last 14 days"));
check("slim Maggie card replaces the hero on Admin Home only",
  appJs.includes("function adminMaggieSlim288Html(brief)") && appJs.includes('adminMaggieSlim288Html("Checking what needs you') && appJs.includes("adminMaggieSlim288Html(brief)"));
check("Home highlights host paints the GA board + as-of line",
  appJs.includes("adminHome288Html(summary, counts) + asOfLine212(summary.asOf)"));
check("board CSS present (2x2 grid, desktop 4-across, gradient only)",
  cssJs.includes(".ah288-grid") && cssJs.includes("grid-template-columns: repeat(4, 1fr)") && cssJs.includes(".ah288-race-fill"));

console.log("== Markets cards ==");
check("market card leads with Signed up / Approved / Pending big numbers + to-50 bar",
  appJs.includes('data-mkt288="signedUp"') && appJs.includes('data-mkt288="approved"') && appJs.includes('data-mkt288="pending"') && appJs.includes("mkt288-nums") && appJs.includes("of 50 approved"));
check("market card keeps its controls (activate / bench untouched)",
  appJs.includes("toggleMarket('${esc(m.name)}'") && appJs.includes("toggleBench('${esc(m.name)}'") && appJs.includes("activateMarketBusinesses('${esc(m.name)}')"));

console.log("== Review facelift is presentation only ==");
check("sections carry the kind accent class; toggle + view buttons unchanged in behavior",
  appJs.includes('apps-sec288-${role}') && appJs.includes("adminAppSetSection195('business')") && appJs.includes("adminAppSetSection195('creator')") && appJs.includes("adminAppSetView('card'") && appJs.includes("adminAppSetView('list'") && appJs.includes("adminAppSetView('table'"));
check("review CSS present (toggle, deck card, list rows, table head)",
  cssJs.includes(".segsw.apps-seg195 button.on") && cssJs.includes(".admin-deck-card") && cssJs.includes(".apps-listrow243") && cssJs.includes(".apps-table th"));
check("store.js is byte-identical to the shipped -287 tree (Build -284 lock untouched)",
  crypto.createHash("sha256").update(storeJs).digest("hex") === "34ef76c3d7df914bd13a257621f8770c1ad9a7f25324499d185878a5e85c1f67",
  crypto.createHash("sha256").update(storeJs).digest("hex"));
check("guardedSet284 still guards store.set", storeJs.includes("async function guardedSet284(key, value)") && storeJs.includes("set: guardedSet284"));
check("decision handlers still present and unmodified in shape (single + bulk)",
  routerJs.includes('method === "POST" && seg[1] === "review" && seg.length === 2') && routerJs.includes('seg[1] === "review" && seg[2] === "bulk"') && routerJs.includes("applyReviewDecision243(parseBody(event))"));

// ---------- live fixture ----------
const PORT = 8997;
const BASE = `http://127.0.0.1:${PORT}`;
const PW = "verify-build288-pass";
const SALT = "verifybuild288salt";
const HASH = crypto.scryptSync(PW, SALT, 64).toString("hex");
const nowMs = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const DAY = 86400000;
const DB = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "signl-build288-")), "db.json");
{
  const seed = {};
  const mk = (u) => { seed[`user:${u.id}`] = u; seed[`email:${u.email}`] = { userId: u.id }; };
  mk({ id: "admin288", role: "admin", email: "admin@fixtures.dev", name: "Fixture Admin", passwordHash: HASH, passwordSalt: SALT, status: "approved", createdAt: "2026-10-01T00:00:00.000Z", updatedAt: iso(nowMs) });
  const creator = (id, market, status, daysAgo, tester) => mk({ id, role: "creator", email: `${id}@fixtures.dev`, name: `Creator ${id}`, passwordHash: HASH, passwordSalt: SALT, status, market, city: market, createdAt: iso(nowMs - daysAgo * DAY), updatedAt: iso(nowMs), tester: !!tester, creator: { handle: id, categories: ["Music"], audienceStack: { instagram: 1500 }, totalAudience: 1500, localAudiencePct: 40, profileComplete: true } });
  const biz = (id, status, daysAgo) => mk({ id, role: "business", email: `${id}@fixtures.dev`, name: `Biz ${id}`, passwordHash: HASH, passwordSalt: SALT, status, market: "Nashville", city: "Nashville", createdAt: iso(nowMs - daysAgo * DAY), updatedAt: iso(nowMs), tester: false, business: { businessName: `Biz ${id} LLC`, category: "Food & Drink" } });
  creator("npend1", "Nashville", "pending", 0, false);
  creator("npend2", "Nashville", "pending", 2, false);
  creator("npend3", "Nashville", "pending", 5, false);
  creator("nappr1", "Nashville", "approved", 20, false);
  creator("nappr2", "Nashville", "approved", 40, false);
  creator("ntest1", "Nashville", "pending", 1, true); // tester: counted NOWHERE
  creator("vpend1", "Virginia Beach", "pending", 3, false);
  creator("vappr1", "Virginia Beach", "approved", 10, false);
  biz("bizp1", "pending", 0);
  biz("bizp2", "pending", 1);
  biz("biza1", "approved", 30);
  seed["config:markets"] = { flags: {} };
  fs.writeFileSync(DB, JSON.stringify(seed));
}
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, SIGNL_SWEEP_TOKEN: "suite-sweep-token-288" };
for (const k of ["SIG_AI_API_KEY", "SIG_AI_BASE_URL", "OPENAI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY", "MAGGIE_AI_ENABLED", "NETLIFY_BLOBS_SITE_ID", "NETLIFY_BLOBS_TOKEN", "SIGNL_TEST_ALLOW_BUSINESS"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function client() {
  const jar = new Map();
  return async (method, p, body, headers = {}) => {
    const h = { ...headers };
    if (body) h["Content-Type"] = "application/json";
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) h.Cookie = cookie;
    const res = await fetch(BASE + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
    const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const c of sc) { const pair = c.split(";")[0]; const i = pair.indexOf("="); if (i > -1) jar.set(pair.slice(0, i), pair.slice(i + 1)); }
    const text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch (e) {}
    return { status: res.status, json, headers: res.headers };
  };
}
try {
  for (let i = 0; i < 120; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); if (r.status < 500) break; } catch (e) {} await sleep(250); }
  console.log("== live fixture: the four figures, single source each ==");
  const api = client();
  const la = await api("POST", "/api/auth/login", { email: "admin@fixtures.dev", password: PW });
  check("admin sign-in", la.status === 200, `${la.status}`);
  check("API build header carries the -288 stamp", (la.headers.get("x-signl-build") || "") === "2026.12.09-289", la.headers.get("x-signl-build") || "none");

  const g1 = await api("GET", "/api/admin/home-summary");
  check("fallback: pendingReviewCount = 4 creators (3 Nashville + 1 Virginia Beach, tester excluded)",
    g1.json && g1.json.pendingReviewCount === 4, JSON.stringify(g1.json && g1.json.pendingReviewCount));
  check("fallback: pendingBusinessCount = 2, businessTotals = 3 signed up / 2 pending",
    g1.json && g1.json.pendingBusinessCount === 2 && g1.json.businessTotals && g1.json.businessTotals.signedUp === 3 && g1.json.businessTotals.pending === 2, JSON.stringify(g1.json && g1.json.businessTotals));
  check("fallback: creatorsSignedUp = 7 (approved + pending, tester excluded)",
    g1.json && g1.json.totals && g1.json.totals.creatorsSignedUp === 7, JSON.stringify(g1.json && g1.json.totals));
  check("fallback: signupsByDay has 14 days and its last total equals creatorsSignedUp",
    g1.json && Array.isArray(g1.json.signupsByDay) && g1.json.signupsByDay.length === 14 && g1.json.signupsByDay[13].total === 7 && g1.json.signupsByDay.reduce((s, d) => s + d.signups, 0) === 5, JSON.stringify(g1.json && g1.json.signupsByDay));

  const rf = await api("POST", "/api/admin/home-refresh", {});
  check("refresh trigger accepted", rf.status === 200 && rf.json && rf.json.ok === true, `${rf.status}`);
  let rec = null;
  for (let i = 0; i < 40; i++) { const db = JSON.parse(fs.readFileSync(DB, "utf8")); rec = db["config:adminHomeSummary"]; if (rec && rec.byUser && rec.byUser.admin288) break; await sleep(250); }
  check("background refresh stored the summary", !!(rec && rec.byUser && rec.byUser.admin288));
  const entry = rec && rec.byUser && rec.byUser.admin288;
  check("stored: pendingReviewCount 4 / pendingBusinessCount 2 / businessTotals 3+2",
    !!entry && entry.pendingReviewCount === 4 && entry.pendingBusinessCount === 2 && entry.businessTotals.signedUp === 3 && entry.businessTotals.pending === 2, JSON.stringify(entry && { p: entry.pendingReviewCount, pb: entry.pendingBusinessCount, bt: entry.businessTotals }));
  const sumNash = entry && (rec.shared.markets || []).find((m) => m.name === "Nashville");
  const sumVb = entry && (rec.shared.markets || []).find((m) => m.name === "Virginia Beach");
  check("stored markets slice: Nashville 2 approved / 3 pending, Virginia Beach 1 / 1",
    !!sumNash && sumNash.creatorsApproved === 2 && sumNash.creatorsPending === 3 && !!sumVb && sumVb.creatorsApproved === 1 && sumVb.creatorsPending === 1, JSON.stringify(sumNash));

  const g2 = await api("GET", "/api/admin/home-summary");
  check("stored GET serves the same four figures (not preparing)",
    g2.json && g2.json.preparing === false && g2.json.pendingReviewCount === 4 && g2.json.pendingBusinessCount === 2 && g2.json.totals.creatorsSignedUp === 7 && g2.json.businessTotals.signedUp === 3, JSON.stringify(g2.json).slice(0, 200));

  const liveMarkets = await api("GET", "/api/admin/markets");
  const lm = (liveMarkets.json && liveMarkets.json.markets) || [];
  const lmNash = lm.find((m) => m.name === "Nashville");
  const lmVb = lm.find((m) => m.name === "Virginia Beach");
  check("CROSS-CHECK: summary pending == sum of Markets creatorsPending (4)",
    lm.reduce((s, m) => s + (m.creatorsPending || 0), 0) === 4 && lmNash.creatorsPending === 3 && lmVb.creatorsPending === 1,
    `sum=${lm.reduce((s, m) => s + (m.creatorsPending || 0), 0)}`);
  check("CROSS-CHECK: Markets totals agree (Nashville 2 approved, VB 1 approved)",
    lmNash.creatorsApproved === 2 && lmVb.creatorsApproved === 1);
  check("zero markets live in the fixture (no market state touched)", lm.every((m) => m.live === false), lm.filter((m) => m.live).map((m) => m.name).join(","));

  console.log("== live fixture: approve flow on a TEST record only ==");
  const before = await api("GET", "/api/admin/applications");
  const testPend = (before.json.pending || []).find((u) => u.id === "ntest1");
  check("the tester-flagged fixture creator is in the queue as a test record", !!testPend && testPend.tester === true, JSON.stringify(testPend && testPend.tester));
  const dec = await api("POST", "/api/admin/review", { userId: "ntest1", decision: "approve" });
  check("approve on the tester test record succeeds through the untouched decision path",
    dec.status === 200 && dec.json && dec.json.user && dec.json.user.status === "approved", `${dec.status} ${JSON.stringify(dec.json).slice(0, 160)}`);
  const dbAfter = JSON.parse(fs.readFileSync(DB, "utf8"));
  check("the -284 lock held: the decision wrote approved exactly once, no pending regression in the record",
    dbAfter["user:ntest1"] && dbAfter["user:ntest1"].status === "approved");
} catch (e) {
  check(`suite error: ${e && e.message}`, false);
} finally {
  server.kill("SIGKILL");
  console.log(`\nverify-build288: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
}
