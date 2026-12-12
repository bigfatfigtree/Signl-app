#!/usr/bin/env node
// verify-build336.mjs — Build -336: Rising-Local Radar.
// A per-market "heating up" watch list computed only from
// Magpie's own flow: recent approved signups, completed
// campaigns in the window, and audience growth ONLY when
// per-creator audience snapshot history exists. A daily
// rollup on the metrics-sync seam precomputes radar:market
// records; the partner portal and the admin Biz Dev view read
// them as point gets. Thin markets read honest and empty; the
// list is never padded and no figure is invented.
//
// Proven here:
//   A. Source pins: the lib, the rollup seam wiring, the
//      partner + admin routes, the client surfaces, the stamp.
//   B. Unit (pure compute): rollup math per signal, reason
//      wording, ranking, exclusions (pending, tester), the
//      growth gate (below 5% stays dark, no snapshots stays
//      dark), thin-market honesty, the list cap.
//   C. Behavioral (fixture store, real handler): the rollup
//      writes radar:index + radar:market records and replays
//      identically; the metrics-sync route carries the radar
//      summary; a partner reads only their own markets; an
//      admin reads every market; anonymous reads are refused.
// Run: node scripts/verify-build336.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build336-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!336";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const { handler } = require("../netlify/functions/api.js");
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
const libSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/radar.js"), "utf8");
const cssSrc = fs.readFileSync(path.join(root, "public/theme-v3.css"), "utf8");
check("lib: compute, rollup and read exported",
  typeof radar.computeRadar336 === "function" && typeof radar.runRadarRollup336 === "function" && typeof radar.radarForMarkets336 === "function");
check("router: lib required", routerSrc.includes('require("./radar")'));
check("router: rollup rides the metrics sync seam, failure-isolated",
  routerSrc.includes("radar = await radar336.runRadarRollup336({ store, isTester })")
  && routerSrc.includes("radar = { error: \"radar rollup failed\" }")
  && routerSrc.includes("signupSources, radar }"));
check("router: partner radar route is session-scoped (org markets, no market param)",
  routerSrc.includes('seg[1] === "radar"') && routerSrc.includes("partnerOrgUser(user)")
  && routerSrc.includes("radar336.radarForMarkets336({ store, markets })"));
check("router: admin radar route lives inside the admin block (admin-gated by the block)",
  routerSrc.includes('seg[1] === "radar" && seg.length === 2 && method === "GET"')
  && routerSrc.indexOf('seg[1] === "radar"') < routerSrc.indexOf('return err(404, "Unknown admin route")'));
check("lib: reads are point gets (index + getMany), no prefix scan on the read path",
  libSrc.includes('store.get("radar:index")') && libSrc.includes("store.getMany(keys)")
  && !libSrc.slice(libSrc.indexOf("async function radarForMarkets336")).includes("store.list("));
check("lib: growth reader names the audsnap snapshot lane",
  libSrc.includes('store.list("audsnap:")') && libSrc.includes("audienceSnapshots"));
check("client: partner Markets tab hosts and loads the radar",
  appJs.includes('id="pt-radar"') && appJs.includes('api("GET", "/partner/radar")') && appJs.includes("loadPartnerRadar336()"));
check("client: admin Biz Dev view fetches and renders the radar",
  appJs.includes('api("GET", "/admin/radar")') && appJs.includes("abdRadar336Html()") && appJs.includes("Rising local radar"));
check("client: honest thin state wording present",
  appJs.includes("Not enough activity yet") && appJs.includes("not enough activity yet"));
check("client: radar cards use the shared card renderer, big number first",
  appJs.includes("function radar336CardHtml(e)") && appJs.includes("radar336-num"));
check("css: radar card styles ride the brand gradient, no pill buttons",
  cssSrc.includes(".radar336-card") && cssSrc.includes("background: var(--grad)") && !cssSrc.slice(cssSrc.indexOf(".radar336-grid")).includes("border-radius: 999"));
check("build stamp is 2026.12.12-336 in both homes",
  fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8").includes('BUILD_ID = "2026.12.12-336"')
  && fs.readFileSync(path.join(root, "public/index.html"), "utf8").includes('__SIGNL_BUILD__ = "2026.12.12-336"'));
check("no em dashes in the -336 lib or the new client block",
  !libSrc.includes("—") && !appJs.slice(appJs.indexOf("Rising-Local Radar (Build -336)"), appJs.indexOf("Rising-Local Radar (Build -336)") + 3200).includes("—"));

// --- B: unit ---------------------------------------------------
console.log("== B: unit (pure compute) ==");
function creator(id, over) {
  return Object.assign({
    id, role: "creator", status: "approved", name: id, email: `${id}@fixtures.dev`,
    market: "Nashville", createdAt: iso(NOW - 200 * DAY),
    creator: { handle: id, totalAudience: 20000, localAudiencePct: 50, audienceStack: { instagram: 20000 } },
  }, over || {});
}
// A: new signup, 24,600 total, 50% local -> 12,300 local.
const cA = creator("newnova", { name: "Nova New", createdAt: iso(NOW - 5 * DAY), creator: { handle: "newnova", totalAudience: 24600, localAudiencePct: 50 } });
// B: veteran with 3 completed campaigns in the window.
const cB = creator("busybee", { name: "Bee Busy" });
// C: growth creator: current local 11,800 (23,600 x 50%).
const cC = creator("growgal", { name: "Gal Grow", creator: { handle: "growgal", totalAudience: 23600, localAudiencePct: 50 } });
// D: growth below the 5% floor: current local 10,300 vs 10,000.
const cD = creator("slowmo", { name: "Mo Slow", creator: { handle: "slowmo", totalAudience: 20600, localAudiencePct: 50 } });
// E: pending creator with campaigns: excluded.
const cE = creator("pendpat", { status: "pending" });
// F: tester with campaigns: excluded.
const cF = creator("testtom", { tester: true });
// G: thin-market creator: approved, old, no signals.
const cG = creator("quietquinn", { market: "Virginia Beach", creator: { handle: "quietquinn", totalAudience: 9000, localAudiencePct: 40 } });
const biz = { id: "biz336", role: "business", status: "approved", name: "Fixture Cafe", market: "Nashville", business: { businessName: "Fixture Cafe" } };
const users = [cA, cB, cC, cD, cE, cF, cG, biz];
function booking(id, creatorId, atMs, status) {
  return { id, creatorId, businessId: "biz336", market: "Nashville", status: status || "completed", createdAt: iso(atMs - 2 * DAY), updatedAt: iso(atMs) };
}
function post(id, bookingId, creatorId, atMs) {
  return { id, bookingId, creatorId, businessId: "biz336", submittedAt: iso(atMs) };
}
const bookings = [
  booking("bk-b1", "busybee", NOW - 3 * DAY), booking("bk-b2", "busybee", NOW - 9 * DAY), booking("bk-b3", "busybee", NOW - 20 * DAY),
  booking("bk-b-old", "busybee", NOW - 45 * DAY), // outside the window: never counted
  booking("bk-b-open", "busybee", NOW - 2 * DAY, "booked"), // not completed: never counted
  booking("bk-e1", "pendpat", NOW - 4 * DAY), booking("bk-f1", "testtom", NOW - 4 * DAY),
];
const posts = [post("p-b1", "bk-b1", "busybee", NOW - 3 * DAY), post("p-b2", "bk-b2", "busybee", NOW - 9 * DAY), post("p-b3", "bk-b3", "busybee", NOW - 20 * DAY)];
const snaps = new Map([
  ["growgal", [{ userId: "growgal", at: iso(NOW - 30 * DAY), localAudience: 10000 }]],
  ["slowmo", [{ userId: "slowmo", at: iso(NOW - 30 * DAY), localAudience: 10000 }]],
]);
const out = radar.computeRadar336({ users, bookings, posts, snapshotsByCreator: snaps, nowMs: NOW });
const nash = out.markets.find((m) => m.market === "Nashville");
const vb = out.markets.find((m) => m.market === "Virginia Beach");
check("markets present: Nashville heated, Virginia Beach thin",
  !!nash && nash.thin === false && !!vb && vb.thin === true && vb.entries.length === 0, JSON.stringify(out.markets.map((m) => [m.market, m.thin])));
check("ranking: campaigns (45) over new signup (20) over growth (18)",
  !!nash && nash.entries.map((e) => e.creatorId).join(",") === "busybee,newnova,growgal", JSON.stringify(nash && nash.entries.map((e) => [e.creatorId, e.score])));
const eA = nash.entries.find((e) => e.creatorId === "newnova");
check("new signup math: 24,600 x 50% = 12,300 local, reason names it",
  !!eA && eA.localFollowers === 12300 && eA.reasons.length === 1 && eA.reasons[0] === "New in the last 30 days · 12.3k local followers", JSON.stringify(eA));
const eB = nash.entries.find((e) => e.creatorId === "busybee");
check("campaign math: exactly the 3 in-window completions count",
  !!eB && eB.signals.campaigns === 3 && eB.reasons[0] === "3 campaigns in the last 30 days" && eB.score === 45, JSON.stringify(eB));
const eC = nash.entries.find((e) => e.creatorId === "growgal");
check("growth math: 10,000 to 11,800 is up 18% in 30 days",
  !!eC && eC.signals.growthPct === 18 && eC.reasons[0] === "Local audience up 18% in 30 days", JSON.stringify(eC));
check("below-floor growth (3%) stays dark: no entry for slowmo",
  !nash.entries.some((e) => e.creatorId === "slowmo"));
check("pending and tester creators never appear",
  !nash.entries.some((e) => e.creatorId === "pendpat" || e.creatorId === "testtom"));
const outNoSnaps = radar.computeRadar336({ users, bookings, posts, nowMs: NOW });
const nashNoSnaps = outNoSnaps.markets.find((m) => m.market === "Nashville");
check("no snapshot history: growth signal dark, other signals still rank",
  !!nashNoSnaps && !nashNoSnaps.entries.some((e) => e.creatorId === "growgal")
  && nashNoSnaps.entries.map((e) => e.creatorId).join(",") === "busybee,newnova", JSON.stringify(nashNoSnaps && nashNoSnaps.entries.map((e) => e.creatorId)));
check("count formatting: 12.3k, 1M, plain hundreds",
  radar.fmtCount336(12300) === "12.3k" && radar.fmtCount336(1000000) === "1M" && radar.fmtCount336(950) === "950" && radar.fmtCount336(20000) === "20k");
check("growth needs a baseline at least 7 days old",
  radar.growthFor336(12000, [{ at: iso(NOW - 2 * DAY), localAudience: 10000 }], NOW, 30) === null
  && radar.growthFor336(12000, [{ at: iso(NOW - 90 * DAY), localAudience: 10000 }], NOW, 30) === null);
check("list cap: never more than 8 entries per market", (() => {
  const many = [];
  for (let k = 0; k < 12; k += 1) many.push(creator(`cap${k}`, { createdAt: iso(NOW - k * DAY) }));
  const o = radar.computeRadar336({ users: many, bookings: [], posts: [], nowMs: NOW });
  const m = o.markets.find((x) => x.market === "Nashville");
  return !!m && m.entries.length === radar.RADAR_LIST_MAX_336;
})());

// --- C: behavioral ---------------------------------------------
console.log("== C: behavioral (fixture store, real handler) ==");
for (const u of users) { await store.set(`user:${u.id}`, u); await store.set(`email:${u.email}`, { userId: u.id }); }
for (const b of bookings) await store.set(`booking:${b.id}`, b);
for (const p of posts) await store.set(`post:${p.id}`, p);
for (const s of snaps.get("growgal")) await store.set(`audsnap:growgal:${s.at.slice(0, 10)}`, s);
for (const s of snaps.get("slowmo")) await store.set(`audsnap:slowmo:${s.at.slice(0, 10)}`, s);

const isTesterFn = (u) => !!(u && u.tester);
const run1 = await radar.runRadarRollup336({ store, isTester: isTesterFn, nowMs: NOW });
const idx = await store.get("radar:index");
const nashRec = await store.get("radar:market:nashville");
const vbRec = await store.get("radar:market:virginia-beach");
check("rollup writes the index and one record per market",
  run1.markets === 2 && !!idx && idx.markets.length === 2 && !!nashRec && !!vbRec, JSON.stringify(run1));
check("rollup records match the unit math (order, reasons, growth live from audsnap)",
  !!nashRec && nashRec.entries.map((e) => e.creatorId).join(",") === "busybee,newnova,growgal"
  && nashRec.entries[2].reasons[0] === "Local audience up 18% in 30 days" && run1.growthLive === true,
  JSON.stringify(nashRec && nashRec.entries.map((e) => e.creatorId)));
check("thin market record is stored thin with zero entries",
  !!vbRec && vbRec.thin === true && vbRec.entries.length === 0);
const run2 = await radar.runRadarRollup336({ store, isTester: isTesterFn, nowMs: NOW });
const nashRec2 = await store.get("radar:market:nashville");
check("rollup replay is a pure recompute: identical entries",
  JSON.stringify(nashRec2.entries) === JSON.stringify(nashRec.entries) && run2.entries === run1.entries, JSON.stringify(run2));

function makeClient() {
  const jar = new Map();
  return async function api(method, p, body, extraHeaders) {
    const headers = Object.assign({ "Content-Type": "application/json" }, extraHeaders || {});
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const url = new URL(p, "http://localhost");
    const res = await handler({
      httpMethod: method, path: url.pathname, headers,
      queryStringParameters: Object.fromEntries(url.searchParams.entries()),
      body: body === undefined ? null : JSON.stringify(body), isBase64Encoded: false,
    });
    const sc = res.headers && (res.headers["Set-Cookie"] || res.headers["set-cookie"]);
    if (sc) for (const piece of String(sc).split(/,(?=[^;]+=)/)) { const m = piece.trim().match(/^([^=]+)=([^;]*)/); if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); } }
    let data = null;
    try { data = JSON.parse(res.body); } catch (e) { data = res.body; }
    return { status: res.statusCode, data };
  };
}
const anon = makeClient();
const anonP = await anon("GET", "/api/partner/radar");
const anonA = await anon("GET", "/api/admin/radar");
check("anonymous partner radar read is refused", anonP.status === 401 || anonP.status === 403, String(anonP.status));
check("anonymous admin radar read is refused", anonA.status === 401 || anonA.status === 403, String(anonA.status));

// A partner whose markets are Nashville only.
const { salt, hash } = auth.hashPassword("RadarPartner!336");
await store.set("user:partner-radar", {
  id: "partner-radar", role: "partner", email: "radar@fixtures.dev", name: "Rae Radar",
  passwordSalt: salt, passwordHash: hash, status: "approved", market: "Nashville", createdAt: iso(NOW - 90 * DAY),
  partner: { name: "Radar Media", contactName: "Rae Radar", code: "radar-media", markets: ["Nashville"], sharePct: 65, status: "active", demo: false },
});
await store.set("email:radar@fixtures.dev", { userId: "partner-radar" });
const partner = makeClient();
check("partner signs in", (await partner("POST", "/api/auth/login", { email: "radar@fixtures.dev", password: "RadarPartner!336" })).status === 200);
const pRes = await partner("GET", "/api/partner/radar");
check("partner reads only their own market, with the ranked list",
  pRes.status === 200 && pRes.data.markets.length === 1 && pRes.data.markets[0].market === "Nashville"
  && pRes.data.markets[0].entries.map((e) => e.creatorId).join(",") === "busybee,newnova,growgal",
  JSON.stringify(pRes.data).slice(0, 300));
const admin = makeClient();
check("admin signs in", (await admin("POST", "/api/auth/login", { email: process.env.ADMIN_EMAIL, password: ADMIN_PW })).status === 200);
const aRes = await admin("GET", "/api/admin/radar");
check("admin reads every market, thin one included and honest",
  aRes.status === 200 && aRes.data.markets.length === 2
  && aRes.data.markets.some((m) => m.market === "Virginia Beach" && m.thin === true && m.entries.length === 0),
  JSON.stringify(aRes.data).slice(0, 300));
const aOne = await admin("GET", "/api/admin/radar?market=Nashville");
check("admin single-market read honors ?market=",
  aOne.status === 200 && aOne.data.markets.length === 1 && aOne.data.markets[0].market === "Nashville");
const syncRes = await admin("POST", "/api/admin/metrics/sync", {});
check("metrics sync route carries the radar summary",
  syncRes.status === 200 && !!syncRes.data.radar && typeof syncRes.data.radar.entries === "number" && !syncRes.data.radar.error,
  JSON.stringify(syncRes.data).slice(0, 300));

console.log(`\n${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
