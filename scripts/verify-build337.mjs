#!/usr/bin/env node
// verify-build337.mjs — Build -337: Last-Inch Wiring. Two hand-offs
// left open by Proprietary Build Set 2, closed:
//   1. The -330 outcome layer now READS the -334 walk-in
//      redemption records (walkin:{bookingId}:{id}, write shape
//      untouched): every campaign outcome record carries walkins,
//      and the Admin Outcomes room shows them per campaign and in
//      the totals.
//   2. The -336 radar's growth signal now reads the snapshot
//      shape Build -330 actually writes (audsnap records keyed
//      by creatorId, home share in localAudiencePct, other
//      markets in perMarket): the rollup groups by creatorId and
//      the baseline for a market is that market's own share.
// Proven here:
//   A. Source pins (stamp, reader wiring, UI, adapter, and the
//      -334 write shape unchanged).
//   B. Units: the -330 snapshot shape pinned from the writer
//      itself; the radar baseline math per market (home,
//      perMarket, no-share stays dark, gates hold).
//   C. Behavioral (fixture store, real handler): walk-in records
//      written through the real -334 redemption path land on
//      the single-booking outcome AND the admin outcomes read,
//      with totals; a booking with none reads walkins 0.
//   D. Behavioral (fixture store, real rollup): snapshots built
//      by the -330 writer itself light the radar growth signal
//      with the real span and percentage; a flat creator stays
//      dark. No history is backfilled or fabricated anywhere:
//      fixtures are seeded records, production history accrues
//      from the daily snapshot sweep as it always has.
// Run: node scripts/verify-build337.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build337-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!337";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const { handler } = require("../netlify/functions/api.js");
const dm = require("../netlify/functions/lib/datamoat.js");
const walkin = require("../netlify/functions/lib/walkin.js");
const radar = require("../netlify/functions/lib/radar.js");
const root = process.cwd();

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

const NOW = Date.parse("2026-12-12T15:00:00.000Z");
const DAY = 86400000;
const iso = (ms) => new Date(ms).toISOString();

// --- A: source pins -------------------------------------------
console.log("== A: source pins ==");
const routerSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const radarSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/radar.js"), "utf8");
const walkinSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/walkin.js"), "utf8");
const buildSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
check("build stamp 337 (lib + shell)", buildSrc.includes("2026.12.12-337") && indexHtml.includes("2026.12.12-337"));
check("router: outcome record carries walkins from the -334 reader",
  routerSrc.includes("pre.walkinsByBooking") && routerSrc.includes("walkin334.countWalkins334(store, booking.id)") && routerSrc.includes("walkins,"));
check("router: bulk outcomes prebuild per-booking walk-in counts, bounded chunks, no whole-prefix walkin scan",
  routerSrc.includes("walkinsByBooking") && !routerSrc.includes('store.list("walkin:")') && !routerSrc.includes("store.list('walkin:')"));
check("router: admin outcomes totals include totalWalkins", routerSrc.includes("totalWalkins: outcomes.reduce((a, o) => a + (o.walkins || 0), 0)"));
check("client: Outcomes room shows walk-ins in totals and per campaign",
  appJs.includes("t.totalWalkins") && appJs.includes("o.walkins") && appJs.includes("Walk-ins"));
check("walkin lib: the -334 write shape is untouched",
  walkinSrc.includes("`walkin:${booking.id}:${redemption.id}`") && walkinSrc.includes("redeemedAt: nowIso"));
check("radar: rollup groups snapshots by creatorId as well as userId",
  radarSrc.includes("v.userId || v.creatorId"));
check("radar: baseline resolves the market's own share (perMarket aware)",
  radarSrc.includes("snap.perMarket") && radarSrc.includes("snapshotLocal336(s, market)") && radarSrc.includes("growthFor336(local, snapsOf(u.id), nowMs, windowDays, market)"));

// --- B: units --------------------------------------------------
console.log("== B: units (the -330 shape, from the writer itself) ==");
const writerUser = {
  id: "unitgal", market: "Nashville",
  creator: { localAudiencePct: 60, totalAudience: 16000, audienceMarkets: [{ market: "Austin", pct: 25 }], audienceStack: { instagram: 16000 } },
};
const snap330 = dm.audienceSnapshot330(writerUser, iso(NOW - 30 * DAY));
check("-330 snapshot: keyed by creatorId, no userId field",
  snap330.creatorId === "unitgal" && !("userId" in snap330), JSON.stringify(Object.keys(snap330)));
check("-330 snapshot: home share in localAudiencePct, other markets in perMarket, home never in perMarket",
  snap330.localAudiencePct === 60 && snap330.perMarket.Austin === 25 && !("Nashville" in snap330.perMarket) && snap330.market === "Nashville",
  JSON.stringify(snap330.perMarket));
check("adapter: home-market baseline = total x localAudiencePct",
  radar.snapshotLocal336(snap330, "Nashville") === 9600, String(radar.snapshotLocal336(snap330, "Nashville")));
check("adapter: other-market baseline = total x perMarket share",
  radar.snapshotLocal336(snap330, "Austin") === 4000, String(radar.snapshotLocal336(snap330, "Austin")));
check("adapter: a market the snapshot carries no share for gives no baseline",
  radar.snapshotLocal336(snap330, "Miami") === null);
check("adapter: no-market call keeps the legacy home-share math",
  radar.snapshotLocal336(snap330) === 9600);
check("adapter: the original -336 direct shape still reads",
  radar.snapshotLocal336({ userId: "x", at: iso(NOW - 30 * DAY), localAudience: 7000 }, "Nashville") === 7000);
const nullSnap = dm.audienceSnapshot330({ id: "nullgal", market: "Nashville", creator: { localAudiencePct: null, totalAudience: 5000, audienceMarkets: [], audienceStack: {} } }, iso(NOW - 30 * DAY));
check("adapter: an explicitly null share is no baseline, never a 0 baseline",
  nullSnap.localAudiencePct === null && radar.snapshotLocal336(nullSnap, "Nashville") === null && radar.snapshotLocal336(nullSnap) === null);
const grown = radar.growthFor336(12000, [snap330], NOW, 30, "Nashville");
check("growth: home market, +25% over the real 30-day span",
  !!grown && grown.pct === 25 && grown.days === 30, JSON.stringify(grown));
check("growth: flat audience stays dark", radar.growthFor336(9600, [snap330], NOW, 30, "Nashville") === null);
check("growth: under the 5% floor stays dark", radar.growthFor336(9900, [snap330], NOW, 30, "Nashville") === null);
check("growth: a market with no snapshot share stays dark", radar.growthFor336(5000, [snap330], NOW, 30, "Miami") === null);
const freshSnap = dm.audienceSnapshot330(writerUser, iso(NOW - 3 * DAY));
check("growth: a snapshot under 7 days old is not a baseline", radar.growthFor336(12000, [freshSnap], NOW, 30, "Nashville") === null);

// --- C: behavioral, walk-ins into outcomes ---------------------
console.log("== C: behavioral (fixture store, real handler + real -334 write path) ==");
function makeClient() { const jar = new Map(); return async function api(method, p, body, extraHeaders) { const headers = Object.assign({ "Content-Type": "application/json" }, extraHeaders || {}); const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; "); if (cookie) headers.Cookie = cookie; const url = new URL(p, "http://localhost"); const res = await handler({ httpMethod: method, path: url.pathname, headers, queryStringParameters: Object.fromEntries(url.searchParams.entries()), body: body === undefined ? null : JSON.stringify(body), isBase64Encoded: false }); const sc = res.headers && (res.headers["Set-Cookie"] || res.headers["set-cookie"]); if (sc) for (const piece of String(sc).split(/,(?=[^;]+=)/)) { const m = piece.trim().match(/^([^=]+)=([^;]*)/); if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); } } let data = null; try { data = JSON.parse(res.body); } catch (e) { data = res.body; } return { status: res.statusCode, data, raw: res.body }; }; }
const now = Date.now();
await store.set("config:markets", { flags: { "Virginia Beach": true } });
const creatorId = "creator-337", businessId = "business-337", bookingId = "booking-337", booking2Id = "booking-337-b";
await store.set(`user:${creatorId}`, { id: creatorId, role: "creator", name: "Maya Reyes", email: "maya@example.test", status: "approved", market: "Virginia Beach", city: "Virginia Beach", createdAt: iso(now - 90 * DAY), creator: { handle: "mayabites757", categories: ["Food & Drink"], localAudiencePct: 87, localAudienceSource: "Self-reported", audienceStack: { instagram: 12000 }, totalAudience: 12000, paidRate: 200, hasPhoto: true } });
await store.set(`user:${businessId}`, { id: businessId, role: "business", name: "Bella Owner", email: "owner@example.test", status: "approved", market: "Virginia Beach", city: "Virginia Beach", accessState: "active", business: { businessName: "Bella Notte", category: "Restaurants", about: "Italian in Virginia Beach", accessState: "active" } });
await store.set(`booking:${bookingId}`, { id: bookingId, creatorId, businessId, businessName: "Bella Notte", creatorName: "Maya Reyes", market: "Virginia Beach", title: "Dinner visit", status: "completed", redeemedAt: iso(now - 3 * DAY), completedAt: iso(now - DAY), compCostEntry: { amount: 150 } });
await store.set(`booking:${booking2Id}`, { id: booking2Id, creatorId, businessId, businessName: "Bella Notte", creatorName: "Maya Reyes", market: "Virginia Beach", title: "Quiet visit", status: "completed", redeemedAt: iso(now - 3 * DAY), completedAt: iso(now - DAY), compCostEntry: { amount: 90 } });
await store.set("post:post-337", { id: "post-337", bookingId, creatorId, businessId, url: "https://www.instagram.com/reel/ABC337/", platform: "instagram", submittedAt: iso(now - 2 * DAY), onTime: true, views: 50000, likes: 3000, comments: 120, shares: 200, saves: 400, metricSources: { views: "creator" } });
await store.set("redevent:red-337", { id: "red-337", bookingId, kind: "first", amount: 85, at: iso(now - DAY) });

// Three real redemptions through the -334 write path itself
// (spaced past the 60s double-tap guard): these are exactly the
// records production holds.
const bookingRec = await store.get(`booking:${bookingId}`);
const codeRec = await walkin.ensureWalkinCode334(store, bookingRec);
check("walk-in code minted for the fixture booking", !!codeRec && !!codeRec.code);
let redeemOk = 0;
for (let k = 0; k < 3; k++) {
  const r = await walkin.redeemWalkin334(store, { input: codeRec.code, businessId, source: "entry", nowMs: now - 3 * 3600000 + k * 61000 });
  if (r.ok && !r.deduped) redeemOk += 1;
}
check("three redemptions counted through the -334 path", redeemOk === 3, String(redeemOk));
const wRows = (await store.list(`walkin:${bookingId}:`)).map((r) => r.value);
check("redemption records carry the agreed -334 shape",
  wRows.length === 3 && wRows.every((w) => w.bookingId === bookingId && w.creatorId === creatorId && w.businessId === businessId && w.codeId === codeRec.codeId && !!w.redeemedAt),
  JSON.stringify(wRows[0] || {}));

const bizToken = await auth.createSession(businessId); const biz = makeClient(); const BIZ = { Cookie: `signl_session=${bizToken}` };
const one = await biz("GET", `/api/bookings/${bookingId}/outcome`, undefined, BIZ);
check("single-booking outcome: walkins ride alongside views, cost, redemptions",
  one.status === 200 && one.data.outcome && one.data.outcome.walkins === 3 && one.data.outcome.views === 50000 && one.data.outcome.redemptions >= 1,
  String(one.status) + " " + JSON.stringify(one.data && one.data.outcome).slice(0, 300));
const admin = makeClient(); const login = await admin("POST", "/api/auth/login", { email: process.env.ADMIN_EMAIL, password: ADMIN_PW });
check("admin signs in", login.status === 200, String(login.status));
const outcomesRes = await admin("GET", "/api/admin/outcomes");
const rec337 = outcomesRes.data && (outcomesRes.data.outcomes || []).find((o) => o.bookingId === bookingId);
const rec337b = outcomesRes.data && (outcomesRes.data.outcomes || []).find((o) => o.bookingId === booking2Id);
check("admin outcomes: the campaign record shows its 3 walk-ins",
  outcomesRes.status === 200 && !!rec337 && rec337.walkins === 3, String(outcomesRes.status) + " " + JSON.stringify(rec337 || {}).slice(0, 200));
check("admin outcomes: totals carry totalWalkins",
  !!outcomesRes.data && outcomesRes.data.totals.totalWalkins === 3, JSON.stringify(outcomesRes.data && outcomesRes.data.totals));
check("admin outcomes: a campaign with no walk-in records reads 0, not missing",
  !!rec337b && rec337b.walkins === 0, JSON.stringify(rec337b || {}).slice(0, 200));

// --- D: behavioral, radar growth on real -330 snapshots --------
console.log("== D: behavioral (fixture store, real -336 rollup, -330-shaped snapshots) ==");
async function seedCreator(u) { await store.set(`user:${u.id}`, u); await store.set(`email:${u.email}`, { userId: u.id }); }
await seedCreator({ id: "growgal", role: "creator", name: "Gwen Grow", email: "gwen@example.test", status: "approved", market: "Nashville", createdAt: iso(NOW - 90 * DAY), creator: { handle: "gwengrow", categories: ["Food & Drink"], localAudiencePct: 60, totalAudience: 20000, audienceStack: { instagram: 20000 } } });
await seedCreator({ id: "multimaria", role: "creator", name: "Maria Multi", email: "maria@example.test", status: "approved", market: "Austin", createdAt: iso(NOW - 90 * DAY), creator: { handle: "mariamulti", categories: ["Lifestyle"], localAudiencePct: 50, totalAudience: 10000, audienceMarkets: [{ market: "Nashville", pct: 40 }], audienceStack: { instagram: 10000 } } });
await seedCreator({ id: "flatfred", role: "creator", name: "Fred Flat", email: "fred@example.test", status: "approved", market: "Nashville", createdAt: iso(NOW - 90 * DAY), creator: { handle: "fredflat", categories: ["Lifestyle"], localAudiencePct: 50, totalAudience: 9000, audienceStack: { instagram: 9000 } } });
// Snapshots produced by the -330 writer itself, from each
// creator's state 30 days ago, stored at the real key shape.
async function seedSnap(u, daysAgo) {
  const s = dm.audienceSnapshot330(u, iso(NOW - daysAgo * DAY));
  await store.set(`audsnap:${u.id}:${s.date}`, s);
  return s;
}
await seedSnap({ id: "growgal", market: "Nashville", creator: { localAudiencePct: 60, totalAudience: 16000, audienceMarkets: [], audienceStack: { instagram: 16000 } } }, 30);
await seedSnap({ id: "multimaria", market: "Austin", creator: { localAudiencePct: 50, totalAudience: 8000, audienceMarkets: [{ market: "Nashville", pct: 25 }], audienceStack: { instagram: 8000 } } }, 30);
await seedSnap({ id: "flatfred", market: "Nashville", creator: { localAudiencePct: 50, totalAudience: 9000, audienceMarkets: [], audienceStack: { instagram: 9000 } } }, 30);
const roll = await radar.runRadarRollup336({ store, nowMs: NOW });
check("rollup sees the -330 snapshots (growth lane live)", roll.growthLive === true, JSON.stringify(roll));
const nash = await store.get("radar:market:nashville");
const gwen = nash && (nash.entries || []).find((e) => e.creatorId === "growgal");
check("radar: home-market growth fires from the real -330 shape, real span named",
  !!gwen && gwen.signals.growthPct === 25 && (gwen.reasons || []).some((r) => r === "Local audience up 25% in 30 days"),
  JSON.stringify(gwen || {}));
const mariaNash = nash && (nash.entries || []).find((e) => e.creatorId === "multimaria");
check("radar: perMarket baseline fires for a second market (+100% off the 25% share)",
  !!mariaNash && mariaNash.signals.growthPct === 100, JSON.stringify(mariaNash || {}));
const austin = await store.get("radar:market:austin");
const mariaAustin = austin && (austin.entries || []).find((e) => e.creatorId === "multimaria");
check("radar: her home market reads its own share too (+25%)",
  !!mariaAustin && mariaAustin.signals.growthPct === 25, JSON.stringify(mariaAustin || {}));
check("radar: the flat creator earns no entry from growth (never fabricated)",
  !!nash && !(nash.entries || []).some((e) => e.creatorId === "flatfred"), JSON.stringify((nash && nash.entries || []).map((e) => e.creatorId)));

console.log(`\nverify-build337: ${passed} passed, ${failed} failed`);
if (failed) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
