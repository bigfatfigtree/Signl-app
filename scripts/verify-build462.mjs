#!/usr/bin/env node
// verify-build462.mjs — Build -462 "Admin Stats blanks + the
// creators@ connection row" (Jeff's order, 2026-12-20, on the
// morning platform health check).
//
// Defect 2 (reproduced, then fixed): the Automations
// connections board's creators@signlteam.com row permanently
// read "Could not check just now". Root cause: the row's state
// expression called senderProfileAvailable() — a helper
// lib/email.js exports but lib/router.js never imported — so
// every read threw a ReferenceError, the board's liveOrStale
// wrapper swallowed it, and the fallback string painted. The
// call also passed the mailbox ADDRESS where senderProfile
// takes a profile KEY ("creators"). The row now derives its
// state from the campaign machinery's own facts: the profile
// is on CAMPAIGN_RETIRED_MAILBOXES (SMTP login dead since
// 2026-11-06), so the row says Retired and names where those
// campaigns send now; if the retirement is ever lifted, the
// row falls back to the live senderProfile("creators") read.
//
// Defect 1 (Admin Stats Overview tiles reported label-only):
// the -461 renderer and both completeness guards were proven
// incapable of painting an empty cell from any served payload
// (local end-to-end render, every cell numbered). The one
// mechanism that lets a live screen disagree with the shipped
// code is a stale tab — and the stale-build self-heal that
// exists for exactly that has been silently dead since -434:
// lib/build.js BUILD_ID sat at 2026.12.16-434 while index.html
// moved to -461, so the server never reported a NEWER build
// and no tab ever healed. -462 bumps BUILD_ID in lockstep
// with the shell stamp (both 2026.12.20-462) and adds a
// paint-time check on the Overview: an empty stat cell
// triggers one refetch + repaint, and a still-empty cell
// takes an honest dash with a console warning. Label-only
// can no longer sit on the screen silently.
//
// The campaign lane state itself (founding-creators lane
// paused, stored mailbox "creators", effective "default",
// 3 queued) is a TRUE state of the retired in-app lane —
// campaignView already names stored vs effective — and is
// not changed by this build.
//
// Run: node scripts/verify-build462.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DB_PATH = path.join(os.tmpdir(), `signl-verify-build462-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!462";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
// Production shape: the default mailbox AND the retired
// creators mailbox both have env vars present.
process.env.SIGNL_SMTP_USER = "hello@magpielocal.com";
process.env.SIGNL_SMTP_PASS = "dummy-default-pass";
process.env.SIGNL_SMTP_USER_CREATORS = "creators@signlteam.com";
process.env.SIGNL_SMTP_PASS_CREATORS = "dummy-creators-pass";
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
const STAMP = "2026.12.20-462";
check(`stamp ${STAMP} in lockstep (lib/build.js + index.html shell + asset ?v=)`,
  buildSrc.includes(`exports.BUILD_ID = "${STAMP}"`)
  && indexHtml.includes(`window.__SIGNL_BUILD__ = "${STAMP}"`)
  && indexHtml.includes(`/app.js?v=${STAMP}`));
check("connections: router.js no longer calls the unimported helper with the mailbox address",
  !routerSrc.includes('senderProfileAvailable("creators@signlteam.com")'));
check("connections: the creators row derives from the retirement map",
  routerSrc.includes('Object.prototype.hasOwnProperty.call(CAMPAIGN_RETIRED_MAILBOXES, "creators")')
  && routerSrc.includes('"Retired — its SMTP login is dead, so it sends nothing; campaigns that named it now send from hello@magpielocal.com"'));
check("connections: the creators row's fallback reads the profile by its KEY",
  routerSrc.includes('senderProfile("creators") && senderProfile("creators").available'));
check("overview: the paint-time empty-cell check is wired into the Overview loader",
  appJs.includes("function astOverviewPaintCheck462(host)") && appJs.includes("astOverviewPaintCheck462(host);"));
check("audience-cities surfaces untouched by this build (the -461 machinery is intact)",
  appJs.includes("audienceHomeOnlyAt") && appJs.includes("function audCitiesHelp461El()") && appJs.includes("amAddSuggested461"));

// --- B: behavioral (fixture store, real handler) --------------
console.log("== B: behavioral (fixture store, real handler) ==");
function makeClient() { const jar = new Map(); return async function api(method, p, body, extraHeaders) { const headers = Object.assign({ "Content-Type": "application/json" }, extraHeaders || {}); const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; "); if (cookie) headers.Cookie = cookie; const url = new URL(p, "http://localhost"); const res = await apiHandler({ httpMethod: method, path: url.pathname, headers, queryStringParameters: Object.fromEntries(url.searchParams.entries()), body: body === undefined ? null : JSON.stringify(body), isBase64Encoded: false }); const sc = res.headers && (res.headers["Set-Cookie"] || res.headers["set-cookie"]); if (sc) for (const piece of String(sc).split(/,(?=[^;]+=)/)) { const m = piece.trim().match(/^([^=]+)=([^;]*)/); if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); } } let data = null; try { data = JSON.parse(res.body); } catch (e) { data = res.body; } return { status: res.statusCode, data, raw: res.body, headers: res.headers || {} }; }; }
const admin = makeClient();
const login = await admin("POST", "/api/auth/login", { email: process.env.ADMIN_EMAIL, password: ADMIN_PW });
check("admin signs in (env admin)", login.status === 200, String(login.status));
check("API responses carry the -462 build stamp (the self-heal signal)",
  login.headers["x-signl-build"] === STAMP, JSON.stringify(login.headers).slice(0, 200));

// Connections board: the Defect 2 proof.
const conn = await admin("GET", "/api/admin/connections");
const rows = Object.fromEntries(((conn.data && conn.data.rows) || []).map((r) => [r.id, r]));
check("connections board serves", conn.status === 200 && !!rows.smtp_creators, String(conn.status));
check("creators@ row no longer reads 'Could not check just now'",
  !!rows.smtp_creators && rows.smtp_creators.state !== "Could not check just now", JSON.stringify(rows.smtp_creators || {}).slice(0, 200));
check("creators@ row tells the truth: Retired, sends nothing, campaigns resolve to hello@",
  !!rows.smtp_creators && /^Retired — /.test(rows.smtp_creators.state) && /hello@magpielocal\.com/.test(rows.smtp_creators.state),
  JSON.stringify(rows.smtp_creators || {}).slice(0, 240));
check("hello@ row still reads its live state (Sending, env present)",
  !!rows.smtp_default && rows.smtp_default.state === "Sending", JSON.stringify(rows.smtp_default || {}).slice(0, 160));
check("no connections row is stuck on the fallback string",
  Object.values(rows).every((r) => r.state !== "Could not check just now"),
  JSON.stringify(Object.values(rows).filter((r) => r.state === "Could not check just now")));

// Stats Overview: the Defect 1 payload proof, production shape
// (businesses split founding/active; posts with NO saves field).
const NOW = Date.now();
const iso = (ms) => new Date(ms).toISOString();
await store.set("user:biz462a", { id: "biz462a", role: "business", name: "Active Biz", email: "biza462@example.test", status: "approved", market: "Nashville", city: "Nashville", createdAt: iso(NOW - 86400000), updatedAt: iso(NOW), business: { businessName: "Active Biz 462", category: "Restaurants", accessState: "active" } });
await store.set("user:biz462b", { id: "biz462b", role: "business", name: "Founding Biz", email: "bizb462@example.test", status: "approved", market: "Nashville", city: "Nashville", createdAt: iso(NOW - 86400000), updatedAt: iso(NOW), business: { businessName: "Founding Biz 462", category: "Restaurants" } });
await store.set("user:biz462c", { id: "biz462c", role: "business", name: "Founding Biz 2", email: "bizc462@example.test", status: "approved", market: "Nashville", city: "Nashville", createdAt: iso(NOW - 86400000), updatedAt: iso(NOW), business: { businessName: "Founding Biz2 462", category: "Restaurants" } });
await store.set("user:biz462d", { id: "biz462d", role: "business", name: "Pending Biz", email: "bizd462@example.test", status: "pending", market: "Nashville", city: "Nashville", createdAt: iso(NOW - 86400000), updatedAt: iso(NOW), business: { businessName: "Pending Biz 462", category: "Restaurants" } });
await store.set("user:cr462", { id: "cr462", role: "creator", name: "Creator 462", email: "cr462@example.test", status: "approved", market: "Nashville", city: "Nashville", createdAt: iso(NOW - 86400000), updatedAt: iso(NOW), creator: { handle: "cr462", categories: ["Food & Drink"], audienceStack: { instagram: 1500 }, totalAudience: 1500, localAudiencePct: 40, profileComplete: true } });
await store.set("post:p462a", { id: "p462a", bookingId: "bk462a", creatorId: "cr462", businessId: "biz462a", url: "https://www.instagram.com/p/a462/", submittedAt: iso(NOW - 8000000), createdAt: iso(NOW - 8000000), views: 100, likes: 10, comments: 2, shares: 1 });
await store.set("post:p462b", { id: "p462b", bookingId: "bk462b", creatorId: "cr462", businessId: "biz462a", url: "https://www.instagram.com/p/b462/", submittedAt: iso(NOW - 7000000), createdAt: iso(NOW - 7000000), views: 5, likes: 1 });
await store.del("config:adminStatsSummaryRefresh");
await runAdminStatsSummary244({ force: true });
const stats = await admin("GET", "/api/admin/stats-overview");
check("stats-overview serves a ready payload", stats.status === 200 && stats.data && stats.data.preparing === false, `${stats.status} ${JSON.stringify(stats.data).slice(0, 160)}`);
{
  const b = (stats.data && stats.data.businesses) || {};
  check("Businesses Signed up = 4 (3 approved + 1 pending)", b.signedUp === 4, JSON.stringify(b));
  check("Businesses Approved = 3", b.approved === 3, JSON.stringify(b));
  check("Businesses Founding = 2 (approved, not active)", b.founding === 2, JSON.stringify(b));
  check("Businesses Active = 1 (accessState active)", b.active === 1, JSON.stringify(b));
  const e = (stats.data && stats.data.engagement) || {};
  check("Engagement Saves is a number (0 — no post carries saves), never missing",
    e.saves === 0 && typeof e.saves === "number", JSON.stringify(e));
  check("every Businesses + Engagement field served is a finite number",
    ["signedUp", "approved", "founding", "active"].every((k) => Number.isFinite(b[k]))
    && ["views", "likes", "comments", "shares", "saves", "total", "reportedPosts"].every((k) => Number.isFinite(e[k])),
    JSON.stringify({ b, e }));
}

console.log(`\nverify-build462: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("failures:", failures.join(" | ")); process.exit(1); }
