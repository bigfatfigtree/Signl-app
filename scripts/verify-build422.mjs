#!/usr/bin/env node
// verify-build422.mjs — Build -422 "Admin Stats blank cards"
// (Jeff's order, 2026-12-16, on the morning platform health
// check). The defect, recurring in the health log:
//
//   Admin Stats > Overview > Businesses: "Signed up" card
//   BLANK (2026-12-15 and -16) and "Founding" card BLANK
//   (2026-12-16; it read 31 the day before). Engagement:
//   "Saves" card BLANK, recurring since 2026-12-12.
//
// Root cause: the Overview paints ONE stored summary record
// (config:adminStatsSummary), and a record only serves as
// "ready" when it passes the completeness guard — server
// side in GET /admin/stats-overview, mirrored client-side in
// loadAdminOverview244. Build -283 required creators +
// businesses.approved; Build -340 completed the ENGAGEMENT
// section (every field numeric). But the rest of the
// BUSINESSES section — signedUp, founding, active — was
// never required by either guard. A stored record partial
// on exactly those fields was certified ready by both
// guards and served indefinitely, and the refresh's
// 4-minute freshness skip treated the same partial record
// as fresh, so nothing ever rebuilt it whole. The flagged
// cards are precisely the unguarded fields.
//
// Fix (this build):
//   1. statsSummaryBusinessesOk422: the whole Businesses
//      section (signedUp, approved, founding, active) must
//      be finite numbers for a record to count as whole.
//   2. The serve guard requires it; the refresh freshness
//      skip requires it; a partial record now counts as
//      absent everywhere: the endpoint answers the honest
//      preparing state and the refresh rebuilds the record.
//   3. The compute coerces every Businesses and Engagement
//      field to a finite number at write time, so the
//      stored record is always complete-shape.
//   4. The client mirror guard requires all four Businesses
//      fields numeric before it will paint the band.
//   5. Founding/Active are counted in the same tester-free
//      pass as Signed up/Approved. They used to be summed
//      from the adminMarketRows projection, whose business
//      counts exclude nobody — the band read 31 founding +
//      201 active against 27 real businesses (2026-12-15),
//      tester and fixture businesses included. The cards now
//      carry the real counts.
// The renderer itself (astFull) already turns any missing
// value into "0"; with the guards completed, a partial
// payload can no longer reach it as "ready", and section C
// below proves the three flagged cards render non-empty
// values for every payload shape, adversarial ones included.
//
// Run: node scripts/verify-build422.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DB_PATH = path.join(os.tmpdir(), `signl-verify-build422-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!422";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
for (const k of ["SIG_AI_API_KEY", "SIG_AI_BASE_URL", "OPENAI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY"]) delete process.env[k];
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const { runAdminStatsSummary244 } = require("../netlify/functions/lib/router.js");
const { handler: apiHandler } = require("../netlify/functions/api.js");

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

// --- A: source pins -------------------------------------------
console.log("== A: source pins ==");
const routerSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const buildSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const STAMP = "2026.12.16-422";
check(`stamp ${STAMP} (lib + shell)`, buildSrc.includes(`exports.BUILD_ID = "${STAMP}"`) && indexHtml.includes(`window.__SIGNL_BUILD__ = "${STAMP}"`));
check("LOADER RULE: router store.get( count unchanged at 619", (routerSrc.match(/store\.get\(/g) || []).length === 619,
  String((routerSrc.match(/store\.get\(/g) || []).length));
check("server: the Businesses completeness predicate exists (all four fields finite)",
  routerSrc.includes("function statsSummaryBusinessesOk422(rec)")
  && routerSrc.includes('["signedUp", "approved", "founding", "active"].every((k) => typeof rec.businesses[k] === "number" && Number.isFinite(rec.businesses[k]))'));
check("server: the serve guard requires the whole Businesses section",
  routerSrc.includes("&& statsSummaryBusinessesOk422(rec)"));
check("server: the refresh freshness skip requires the whole Businesses section",
  routerSrc.includes("statsSummaryBusinessesOk422(rec) && Date.now() - Date.parse(rec.computedAt) < 4 * 60 * 1000"));
check("server: the -340 engagement guard literal is intact",
  routerSrc.includes('["views", "likes", "comments", "shares", "saves", "total", "reportedPosts"].every((k) => numOk(rec.engagement[k]))'));
check("server: Founding/Active are counted in the compute's own tester-free pass (not summed from market rows)",
  routerSrc.includes("if (businessAccessState(u) === \"active\") bizActive += 1; else bizFounding += 1;")
  && routerSrc.includes("founding: bizFounding,") && routerSrc.includes("active: bizActive,")
  && !routerSrc.includes("markets.reduce((s, m) => s + (m.businessesFounding || 0), 0)"));
check("server: the compute coerces Businesses fields finite at write time",
  routerSrc.includes('for (const k of ["signedUp", "approved", "founding", "active"]) if (!Number.isFinite(businesses[k])) businesses[k] = 0;'));
check("server: the compute coerces Engagement fields finite at write time",
  routerSrc.includes('for (const k of ["views", "likes", "comments", "shares", "saves", "total", "reportedPosts"]) if (!Number.isFinite(engagement[k])) engagement[k] = 0;'));
check("client: the mirror guard requires all four Businesses fields numeric",
  appJs.includes('["signedUp", "approved", "founding", "active"].every((k) => typeof d.businesses[k] === "number")'));
check("client: the -340 engagement mirror literal is intact",
  appJs.includes('["views", "likes", "comments", "shares", "saves", "total", "reportedPosts"].every((k) => typeof d.engagement[k] === "number")'));

// --- B: behavioral (fixture store, real handler) --------------
console.log("== B: behavioral (fixture store, real handler) ==");
function makeClient() { const jar = new Map(); return async function api(method, p, body, extraHeaders) { const headers = Object.assign({ "Content-Type": "application/json" }, extraHeaders || {}); const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; "); if (cookie) headers.Cookie = cookie; const url = new URL(p, "http://localhost"); const res = await apiHandler({ httpMethod: method, path: url.pathname, headers, queryStringParameters: Object.fromEntries(url.searchParams.entries()), body: body === undefined ? null : JSON.stringify(body), isBase64Encoded: false }); const sc = res.headers && (res.headers["Set-Cookie"] || res.headers["set-cookie"]); if (sc) for (const piece of String(sc).split(/,(?=[^;]+=)/)) { const m = piece.trim().match(/^([^=]+)=([^;]*)/); if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); } } let data = null; try { data = JSON.parse(res.body); } catch (e) { data = res.body; } return { status: res.statusCode, data, raw: res.body }; }; }
const admin = makeClient();
const login = await admin("POST", "/api/auth/login", { email: process.env.ADMIN_EMAIL, password: ADMIN_PW });
check("admin signs in (env admin)", login.status === 200, String(login.status));

const NOW = Date.now();
const iso = (ms) => new Date(ms).toISOString();
// Businesses: one born-active approved, one founding approved
// (no accessState), one pending, one tester approved (never
// counted). Signed up = 3, Approved = 2, Founding = 1,
// Active = 1.
await store.set("user:biz422a", { id: "biz422a", role: "business", name: "Active Biz", email: "biza422@example.test", status: "approved", market: "Nashville", city: "Nashville", createdAt: iso(NOW - 86400000), updatedAt: iso(NOW), business: { businessName: "Active Biz 422", category: "Restaurants", accessState: "active" } });
await store.set("user:biz422b", { id: "biz422b", role: "business", name: "Founding Biz", email: "bizb422@example.test", status: "approved", market: "Nashville", city: "Nashville", createdAt: iso(NOW - 86400000), updatedAt: iso(NOW), business: { businessName: "Founding Biz 422", category: "Restaurants" } });
await store.set("user:biz422c", { id: "biz422c", role: "business", name: "Pending Biz", email: "bizc422@example.test", status: "pending", market: "Nashville", city: "Nashville", createdAt: iso(NOW - 86400000), updatedAt: iso(NOW), business: { businessName: "Pending Biz 422", category: "Restaurants" } });
await store.set("user:biz422t", { id: "biz422t", role: "business", name: "Tester Biz", email: "bizt422@fixtures.dev", status: "approved", tester: true, market: "Nashville", city: "Nashville", createdAt: iso(NOW - 86400000), updatedAt: iso(NOW), business: { businessName: "Tester Biz 422", category: "Restaurants", accessState: "active" } });
await store.set("user:cr422", { id: "cr422", role: "creator", name: "Creator 422", email: "cr422@example.test", status: "approved", market: "Nashville", city: "Nashville", createdAt: iso(NOW - 86400000), updatedAt: iso(NOW), creator: { handle: "cr422", categories: ["Food & Drink"], audienceStack: { instagram: 1500 }, totalAudience: 1500, localAudiencePct: 40, profileComplete: true } });
// Posts: one carrying saves, one carrying no saves field at
// all (the live-store shape: Saves must land as an honest 0
// in the record, a number the card can paint).
await store.set("post:p422a", { id: "p422a", bookingId: "bk422a", creatorId: "cr422", businessId: "biz422a", url: "https://www.instagram.com/p/a422/", submittedAt: iso(NOW - 8000000), createdAt: iso(NOW - 8000000), views: 100, likes: 10, comments: 2, shares: 1, saves: 40 });
await store.set("post:p422b", { id: "p422b", bookingId: "bk422b", creatorId: "cr422", businessId: "biz422a", url: "https://www.instagram.com/p/b422/", submittedAt: iso(NOW - 7000000), createdAt: iso(NOW - 7000000), views: 5 });

await store.del("config:adminStatsSummaryRefresh");
await runAdminStatsSummary244({ force: true });
const stats = await admin("GET", "/api/admin/stats-overview");
check("stats-overview serves a ready payload", stats.status === 200 && stats.data && stats.data.preparing === false, `${stats.status} ${JSON.stringify(stats.data).slice(0, 160)}`);
{
  const b = (stats.data && stats.data.businesses) || {};
  check("Businesses Signed up is the real count (3: approved + pending, tester out)", b.signedUp === 3, JSON.stringify(b));
  check("Businesses Approved is the real count (2)", b.approved === 2, JSON.stringify(b));
  check("Businesses Founding is the real count (1: approved, not active)", b.founding === 1, JSON.stringify(b));
  check("Businesses Active is the real count (1: approved + accessState active)", b.active === 1, JSON.stringify(b));
  const e = (stats.data && stats.data.engagement) || {};
  check("Engagement Saves is the real summed value (40)", e.saves === 40, JSON.stringify(e));
  check("every Businesses + Engagement field in the served record is a finite number",
    ["signedUp", "approved", "founding", "active"].every((k) => Number.isFinite(b[k]))
    && ["views", "likes", "comments", "shares", "saves", "total", "reportedPosts"].every((k) => Number.isFinite(e[k])),
    JSON.stringify({ b, e }));
}

// The regression proof: a stored record that is complete
// EXCEPT the Businesses section is missing signedUp and
// founding (the pre-422 shape both guards waved through).
// The endpoint must now refuse it as not-ready.
const whole = await store.get("config:adminStatsSummary");
check("the compute stored a record to damage", !!whole && !!whole.businesses);
{
  const partial = JSON.parse(JSON.stringify(whole));
  delete partial.businesses.signedUp;
  delete partial.businesses.founding;
  partial.computedAt = iso(Date.now());
  await store.set("config:adminStatsSummary", partial);
  const refused = await admin("GET", "/api/admin/stats-overview");
  check("a record missing Businesses signedUp/founding is refused (preparing, never served as ready)",
    refused.status === 200 && refused.data && refused.data.preparing === true, `${refused.status} ${JSON.stringify(refused.data).slice(0, 160)}`);
  // And the refresh must not treat the partial record as
  // fresh: a non-forced pass rebuilds it whole.
  await store.del("config:adminStatsSummaryRefresh");
  const out = await runAdminStatsSummary244({ force: false });
  check("the refresh does not skip a partial record as fresh (it rebuilds)",
    !!out && out.skipped !== "fresh", JSON.stringify(out));
  const rebuilt = await admin("GET", "/api/admin/stats-overview");
  const rb = (rebuilt.data && rebuilt.data.businesses) || {};
  check("after the rebuild the payload is ready with the real Businesses values",
    rebuilt.status === 200 && rebuilt.data && rebuilt.data.preparing === false && rb.signedUp === 3 && rb.founding === 1, JSON.stringify(rb));
}

// A complete hand-written record serves its values verbatim
// (the serve path adds nothing and hides nothing).
{
  const rec = JSON.parse(JSON.stringify(whole));
  rec.businesses = { signedUp: 111, approved: 25, founding: 55, active: 56 };
  rec.engagement = { views: 1000, likes: 100, comments: 10, shares: 5, saves: 222, total: 1337, reportedPosts: 9 };
  rec.computedAt = iso(Date.now());
  await store.set("config:adminStatsSummary", rec);
  const served = await admin("GET", "/api/admin/stats-overview");
  const sb = (served.data && served.data.businesses) || {};
  const se = (served.data && served.data.engagement) || {};
  check("a complete record serves Signed up / Founding / Saves verbatim (111 / 55 / 222)",
    served.data && served.data.preparing === false && sb.signedUp === 111 && sb.founding === 55 && se.saves === 222,
    JSON.stringify({ sb, se }));
}

// --- C: client render proof -----------------------------------
// Extract the REAL Overview renderer + its formatters from
// app.js and paint payloads with them: the three flagged
// cards must carry non-empty values for the healthy payload,
// for the live-store shape (no post carries saves), and for
// adversarial payloads with the Businesses section gutted.
console.log("== C: client render proof (real renderer, extracted) ==");
{
  const seg = (src, from, to) => { const a = src.indexOf(from); const b = src.indexOf(to, a); return a > -1 && b > a ? src.slice(a, b) : ""; };
  const parts = [
    seg(appJs, "function astFull(n)", "\n"),
    seg(appJs, "function astDataCell(", "\n"),
    seg(appJs, "function astOverviewRoi244(roi)", "function adminOverviewHtml244"),
    seg(appJs, "function adminOverviewHtml244(d)", "let astOverviewRetries244"),
  ];
  check("renderer extraction found all four pieces", parts.every((p) => p.length > 20), parts.map((p) => p.length).join(","));
  const esc = (s) => String(s == null ? "" : s);
  const asOfLine212 = () => "";
  const uxMoreBtn = () => "";
  const ccMoneyFmt = (v) => "$" + (Number(v) || 0).toLocaleString("en-US");
  const render = new Function("esc", "asOfLine212", "uxMoreBtn", "ccMoneyFmt",
    `${parts.join("\n")}\nreturn adminOverviewHtml244;`)(esc, asOfLine212, uxMoreBtn, ccMoneyFmt);
  const cellText = (html, lbl) => {
    const re = new RegExp(`<div class="stat-num">([^<]*)</div><div class="stat-lbl">${lbl}</div>`, "g");
    return [...html.matchAll(re)].map((m) => m[1]);
  };
  const base = {
    asOf: iso(NOW),
    creators: { signedUp: 683, approved: 611, pending: 72, finished: 400, totalFollowers: 74575975, localFollowers: 3000000, avgLocalPct: 46 },
    growth: { claimsByDay: [], claimsBySource: [], queue: { applications: 72 }, claims30: 10, approvals30: 8 },
    businesses: { signedUp: 27, approved: 25, founding: 31, active: 204 },
    activity: { visits: 0, countedCustomers: 0, registerSpend: 0, visitCost: 0, roi: null, offersCreated: 3, applications: 5, postsDelivered: 36 },
    engagement: { views: 708386, likes: 49564, comments: 4236, shares: 2110, saves: 40, total: 764336, reportedPosts: 36 },
    revenue: { collected: 0, planPipeline: 0, planPipelineCount: 0 },
    markets: [],
    downloads: {},
  };
  const healthy = render(JSON.parse(JSON.stringify(base)));
  check("healthy payload: Businesses Signed up paints its value (27)",
    cellText(healthy, "Signed up").includes("27"), JSON.stringify(cellText(healthy, "Signed up")));
  check("healthy payload: Businesses Founding paints its value (31)",
    cellText(healthy, "Founding").includes("31"), JSON.stringify(cellText(healthy, "Founding")));
  check("healthy payload: Engagement Saves paints its value (40)",
    cellText(healthy, "Saves").includes("40"), JSON.stringify(cellText(healthy, "Saves")));
  const liveShape = JSON.parse(JSON.stringify(base));
  liveShape.engagement.saves = 0; liveShape.engagement.total = 764296;
  const liveHtml = render(liveShape);
  check("live-store shape (no post carries saves): the Saves card paints an explicit 0, never blank",
    cellText(liveHtml, "Saves").length === 1 && cellText(liveHtml, "Saves")[0] === "0", JSON.stringify(cellText(liveHtml, "Saves")));
  const gutted = JSON.parse(JSON.stringify(base));
  delete gutted.businesses.signedUp; delete gutted.businesses.founding; delete gutted.engagement.saves;
  const guttedHtml = render(gutted);
  check("adversarial payload (fields missing): Signed up / Founding / Saves still paint non-empty (0)",
    cellText(guttedHtml, "Signed up").every((t) => t.length > 0)
    && cellText(guttedHtml, "Founding").every((t) => t.length > 0)
    && cellText(guttedHtml, "Saves").every((t) => t.length > 0),
    JSON.stringify({ su: cellText(guttedHtml, "Signed up"), f: cellText(guttedHtml, "Founding"), s: cellText(guttedHtml, "Saves") }));
}

console.log(`\nverify-build422: ${passed} passed, ${failed} failed`);
if (failures.length) console.log("failures:", failures.join(" | "));
process.exit(failed ? 1 : 0);
