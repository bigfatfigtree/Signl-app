#!/usr/bin/env node
// verify-build330.mjs — Build -330 Data Moat: outcomes, price index,
// audience history, quality + best matches. Fixture store only.
import { createRequire } from "node:module";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const DB_PATH = path.join(os.tmpdir(), `signl-verify-build330-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1"; process.env.SIGNL_LOCAL_DB = DB_PATH; process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = "VerifyPass!330"; process.env.ADMIN_PASSWORD = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
fs.writeFileSync(DB_PATH, "{}");
const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const dm = require("../netlify/functions/lib/datamoat.js");
const { handler } = require("../netlify/functions/api.js");
const root = process.cwd();
let passed = 0, failed = 0; const failures = [];
function check(name, cond, extra) { if (cond) { passed++; console.log(`  PASS  ${name}`); } else { failed++; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); } }

console.log("== A: source pins ==");
const routerSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const buildSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
check("build stamp 330", buildSrc.includes("2026.12.12-330"));
check("router: outcome POST + GET routes", routerSrc.includes('seg[2] === "outcome"') && routerSrc.includes("campaign_outcome_confirmed"));
check("router: admin outcomes/price-index/audience-history/quality routes", ["admin/outcomes", "price-index", "audience-history", "admin/quality"].every((x) => routerSrc.includes(x)) || (routerSrc.includes('"outcomes"') && routerSrc.includes('"price-index"') && routerSrc.includes('"audience-history"') && routerSrc.includes('"quality"')));
check("router: matches route + Maggie tools", routerSrc.includes('seg[0] === "matches"') && routerSrc.includes("best_matches") && routerSrc.includes("best_businesses"));
check("router: audience snapshots ride the daily snapshot sweep", routerSrc.includes("snapshotAudiences330") && routerSrc.includes("audsnap:"));
check("client: Outcomes room, outcome tap, best matches strip", appJs.includes("loadAdminOutcomes330") && appJs.includes("submitOutcome330") && appJs.includes("loadBestMatches330") && appJs.includes("outcomeCard330Html"));
check("no item 5: no cross-platform dedupe reach surface", !/dedup.*reach|reach.*dedup/i.test(routerSrc) && !appJs.includes("dedupReach"));

console.log("== B: lib units ==");
check("CPM: $150 over 50,000 views = $3.00 per 1,000", dm.costPer1000Cents(15000, 50000) === 300);
check("CPM: no views, no number (never invented)", dm.costPer1000Cents(15000, 0) === null && dm.costPer1000Cents(null, 5000) === null);
check("outcome input: junk rejected, taps cleaned", dm.cleanOutcomeInput({ worthIt: "maybe" }) === null && dm.cleanOutcomeInput({ worthIt: "worth_it", outcomeKind: "bookings", outcomeCount: 3 }).outcomeCount === 3);
check("quality: null without a local %", dm.computeQuality330({ localPct: null, creator: {} }) === null);
const q = dm.computeQuality330({ localPct: 87, creator: { localAudiencePct: 87, localAudienceSource: "Self-reported" }, completeness: 100, delivered: 4, onTime: 4, outcomes: [] });
check("quality: documented score from real inputs", q && q.score === 79 && q.reasons.includes("87% local audience"), q && JSON.stringify(q));
check("trend: needs two days of real history", dm.audienceTrend330([{ at: "2026-12-01", date: "2026-12-01", localAudiencePct: 80 }]) === null);
const tr = dm.audienceTrend330([{ at: "2026-12-01", date: "2026-12-01", localAudiencePct: 80, totalAudience: 1000 }, { at: "2026-12-12", date: "2026-12-12", localAudiencePct: 87, totalAudience: 1400 }]);
check("trend: delta + line from snapshots", tr && tr.localPctDelta === 7 && tr.line.includes("up 7"));
const idx = dm.computePriceIndex330([{ market: "Nashville", category: "Restaurants", band: "5k to 25k", listedRate: 200 }, { market: "Nashville", category: "Restaurants", band: "5k to 25k", paidAmount: 180, cpmCents: 300, views: 10000 }]);
check("price index: medians trace to records; thin cell not public-eligible", idx.cells.length === 1 && idx.cells[0].medianListedRate === 200 && idx.cells[0].publicEligible === false);

console.log("== C: behavioral (fixture store) ==");
function makeClient() { const jar = new Map(); return async function api(method, p, body, extraHeaders) { const headers = Object.assign({ "Content-Type": "application/json" }, extraHeaders || {}); const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; "); if (cookie) headers.Cookie = cookie; const url = new URL(p, "http://localhost"); const res = await handler({ httpMethod: method, path: url.pathname, headers, queryStringParameters: Object.fromEntries(url.searchParams.entries()), body: body === undefined ? null : JSON.stringify(body), isBase64Encoded: false }); const sc = res.headers && (res.headers["Set-Cookie"] || res.headers["set-cookie"]); if (sc) for (const piece of String(sc).split(/,(?=[^;]+=)/)) { const m = piece.trim().match(/^([^=]+)=([^;]*)/); if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); } } let data = null; try { data = JSON.parse(res.body); } catch (e) { data = res.body; } return { status: res.statusCode, data, raw: res.body }; }; }
const now = Date.now(); const iso = (ms) => new Date(ms).toISOString();
await store.set("config:markets", { flags: { "Virginia Beach": true } });
const creatorId = "creator-330", businessId = "business-330", bookingId = "booking-330";
await store.set(`user:${creatorId}`, { id: creatorId, role: "creator", name: "Maya Reyes", email: "maya@example.test", status: "approved", market: "Virginia Beach", city: "Virginia Beach", creator: { handle: "mayabites757", categories: ["Food & Drink"], localAudiencePct: 87, localAudienceSource: "Self-reported", audienceStack: { instagram: 12000 }, totalAudience: 12000, paidRate: 200, hasPhoto: true } });
await store.set(`user:${businessId}`, { id: businessId, role: "business", name: "Bella Owner", email: "owner@example.test", status: "approved", market: "Virginia Beach", city: "Virginia Beach", accessState: "active", business: { businessName: "Bella Notte", category: "Restaurants", about: "Italian in Virginia Beach", accessState: "active" } });
await store.set(`booking:${bookingId}`, { id: bookingId, creatorId, businessId, businessName: "Bella Notte", creatorName: "Maya Reyes", market: "Virginia Beach", title: "Dinner visit", status: "completed", redeemedAt: iso(now - 3 * 86400000), completedAt: iso(now - 86400000), compCostEntry: { amount: 150 } });
await store.set("post:post-330", { id: "post-330", bookingId, creatorId, businessId, url: "https://www.instagram.com/reel/ABC330/", platform: "instagram", submittedAt: iso(now - 2 * 86400000), onTime: true, views: 50000, likes: 3000, comments: 120, shares: 200, saves: 400, metricSources: { views: "creator" } });
await store.set("redevent:red-330", { id: "red-330", bookingId, kind: "first", amount: 85, at: iso(now - 86400000) });
const bizToken = await auth.createSession(businessId); const biz = makeClient(); const BIZ = { Cookie: `signl_session=${bizToken}` };
const creToken = await auth.createSession(creatorId); const cre = makeClient(); const CRE = { Cookie: `signl_session=${creToken}` };

const badOutcome = await cre("POST", `/api/bookings/${bookingId}/outcome`, { worthIt: "worth_it" }, CRE);
check("creator cannot confirm a business outcome (403)", badOutcome.status === 403, String(badOutcome.status));
const oc = await biz("POST", `/api/bookings/${bookingId}/outcome`, { worthIt: "worth_it", outcomeKind: "bookings", outcomeCount: 4 }, BIZ);
check("business confirms outcome in one tap", oc.status === 200 && oc.data.outcome && oc.data.outcome.worthIt === "worth_it", String(oc.status) + " " + JSON.stringify(oc.data).slice(0, 200));
check("outcome record: cost, CPM, redemptions from real records", oc.data.outcome.cost === 150 && oc.data.outcome.costPer1000Views === 3 && oc.data.outcome.redemptions >= 1 && oc.data.outcome.market === "Virginia Beach" && oc.data.outcome.businessCategory === "Restaurants", JSON.stringify(oc.data.outcome).slice(0, 300));
const storedOutcome = await store.get(`outcome:${bookingId}`);
check("outcome tap stored keyed by booking", !!storedOutcome && storedOutcome.worthIt === "worth_it");

const admin = makeClient(); const login = await admin("POST", "/api/auth/login", { email: process.env.ADMIN_EMAIL, password: ADMIN_PW });
check("admin signs in", login.status === 200, String(login.status));
const outcomesRes = await admin("GET", "/api/admin/outcomes");
check("admin outcomes: totals + the record", outcomesRes.status === 200 && outcomesRes.data.totals.completed === 1 && outcomesRes.data.totals.worthItPct === 100, String(outcomesRes.status));
const idxRes = await admin("GET", "/api/admin/price-index");
check("admin price index: real cells, public held", idxRes.status === 200 && idxRes.data.cells.length >= 1 && idxRes.data.cells.every((c) => c.publicEligible === false), String(idxRes.status) + " " + JSON.stringify(idxRes.data).slice(0, 200));
const qualRes = await admin("GET", `/api/admin/quality?creatorId=${creatorId}`);
check("admin quality: score + weights documented", qualRes.status === 200 && qualRes.data.quality && qualRes.data.quality.score > 0 && qualRes.data.weights.local === 0.35, String(qualRes.status) + " " + JSON.stringify(qualRes.data).slice(0, 200));
const sweepRes = await admin("POST", "/api/admin/audience-history/sweep");
check("audience snapshot sweep answers (snapshot may already be written by the daily clock pass)", sweepRes.status === 200 && sweepRes.data.creators >= 1, String(sweepRes.status) + " " + JSON.stringify(sweepRes.data).slice(0, 200));
const histRes = await admin("GET", `/api/admin/audience-history?creatorId=${creatorId}`);
check("audience history: snapshot stored, trend null until a second day exists", histRes.status === 200 && histRes.data.snapshots.length === 1 && histRes.data.trend === null, String(histRes.status));
const sweep2 = await admin("POST", "/api/admin/audience-history/sweep");
check("snapshot sweep is idempotent per day", sweep2.status === 200 && sweep2.data.written === 0, JSON.stringify(sweep2.data).slice(0, 120));
const matchesBiz = await biz("GET", "/api/matches", undefined, BIZ);
check("business best matches: the seeded creator ranked with quality + reasons", matchesBiz.status === 200 && matchesBiz.data.matches.length === 1 && matchesBiz.data.matches[0].quality && matchesBiz.data.matches[0].quality.score === 79 && (matchesBiz.data.matches[0].reasons || []).length > 0, String(matchesBiz.status) + " " + JSON.stringify(matchesBiz.data).slice(0, 250));
const matchesCre = await cre("GET", "/api/matches", undefined, CRE);
check("creator best matches: 200, scoped shape", matchesCre.status === 200 && matchesCre.data.forRole === "creator" && Array.isArray(matchesCre.data.matches), String(matchesCre.status));
const anon = makeClient(); const anonRes = await anon("GET", "/api/admin/outcomes");
check("admin outcomes refuse anonymous reads", anonRes.status === 401 || anonRes.status === 403, String(anonRes.status));

console.log(`\nverify-build330: ${passed} passed, ${failed} failed`);
if (failed) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
