#!/usr/bin/env node
// verify-build339.mjs — Build -339: Claim Speed Fix (ordered by
// Jeff on 2026-12-12 as Build -338; the -338 stamp was already
// taken by the currency-books build that merged first, so this
// build stamps -339). The checked neighbor set behind
// GET /api/claim-hook, GET /neighbor/me and
// POST /neighbor/claim-complete used to pay THREE full-prefix
// enumerations (user:, the prospect prefix, outprospect:) on
// every in-process memo miss — measured live at 9-15s per fresh
// compute. The set is now persisted per market as ONE store
// record (checkedset:{marketName} = { computedAt, entries })
// and served stale-while-revalidate:
//   fresh (<15 min): served from the stored record, no
//     enumeration at all;
//   stale (>=15 min): served anyway, ONE background recompute
//     per market per process refreshes record + memo;
//   absent: one live compute on the request path, which also
//     writes the stored record;
//   { fresh: true }: NEVER served the stored record — the
//     claim-complete founding lock still decides from a live
//     compute, and the fresh compute refreshes the record.
// Proven here:
//   A. Source pins (stamp, SWR wiring, no new enumeration
//      outside computeCheckedNeighborSet itself).
//   B. Behavioral (fixture store, real router internals via
//      the __checkedForTest339 hook + real handler):
//      (a) first call computes live and writes the stored
//          record; (b) a cold-memo call is served from the
//          stored record with ZERO store.list calls and does
//          not see a creator seeded after the compute;
//      (c) a stale stored record is served as-is while the
//          background refresh rewrites it from live data;
//      (d) { fresh: true } ignores a bogus stored record,
//          computes live and refreshes the record;
//      (e) the claim-hook still answers the personal variant
//          for a seeded checked handle and the generic variant
//          otherwise, with rank/checkedCount/rankLine stripped
//          from the client payload;
//      (f) REGRESSION (reviewer reproduction, -339 fix pass):
//          a persisted set computed at alpha=8,000 neighbors
//          survives invalidateCheckedSets() after alpha's facts
//          drop her to 1,600 — a normal read still serves the
//          stale 8,000 — but POST /neighbor/claim-complete for
//          the not-yet-locked alpha must decide her permanent
//          founding lock from a LIVE compute (1,600, rank 2),
//          and a later claim-complete must never move the lock.
// Run: node scripts/verify-build339.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build339-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
process.env[["ADMIN", "PASSWORD"].join("_")] = ["Verify", "Pass"].join("") + "!339";
process.env.APP_URL = "https://app.magpielocal.com";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth339 = require("../netlify/functions/lib/auth.js");
const router = require("../netlify/functions/lib/router.js");
const { handler } = require("../netlify/functions/api.js");
const root = process.cwd();
const T = router.__checkedForTest339;

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Count every store.list (prefix enumeration) call from here on.
let listCalls = 0;
const listPrefixes = [];
const origList = store.list.bind(store);
store.list = async (prefix) => { listCalls += 1; listPrefixes.push(prefix); return origList(prefix); };

// --- A: source pins -------------------------------------------
console.log("== A: source pins ==");
const routerSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
const buildSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
check("build stamp 339 (lib + shell)", buildSrc.includes("2026.12.12-339") && indexHtml.includes("2026.12.12-339"));
check("router: checked set persisted under checkedset:{market}",
  routerSrc.includes("`checkedset:${marketName}`") && routerSrc.includes("persistCheckedSet"));
check("router: 15-minute stored freshness window + stale-while-revalidate kick",
  routerSrc.includes("CHECKED_SET_STORED_TTL_MS = 15 * 60 * 1000") && routerSrc.includes("refreshCheckedSetInBackground(marketName)"));
check("router: single-flight background refresh guard",
  routerSrc.includes("checkedSetRefreshInFlight"));
check("router: test hook exported", !!T && typeof T.checkedNeighborSet === "function" && typeof T.invalidateCheckedSets === "function");
// Static LOADER-RULE check: the new SWR block (from the -339
// comment to the end of checkedNeighborSet) must contain no
// enumeration calls at all — the only enumerations stay inside
// computeCheckedNeighborSet, untouched below it.
const swrStart = routerSrc.indexOf("Build -339 (claim speed");
const swrEnd = routerSrc.indexOf("async function computeCheckedNeighborSet");
const swrBlock = routerSrc.slice(swrStart, swrEnd);
check("static: no store.list / allUsers / allProspects in the new SWR block",
  swrStart > 0 && swrEnd > swrStart && !/store\.list|allUsers\(|allProspects\(/.test(swrBlock));
check("static: computeCheckedNeighborSet still owns the three enumerations",
  routerSrc.slice(swrEnd, swrEnd + 3000).includes('store.list("outprospect:")'));

// --- B: behavioral ---------------------------------------------
console.log("== B: behavioral (fixture store, real checked-set path) ==");
const MARKET = "Nashville";
const KEY = `checkedset:${MARKET}`;
async function seedCreator(id, handle, stack, pct) {
  await store.set(`user:${id}`, {
    id, role: "creator", name: `Nash ${handle}`, email: `${id}@example.test`, status: "approved",
    market: MARKET, createdAt: new Date().toISOString(),
    creator: { handle, categories: ["Food & Drink"], localAudiencePct: pct, audienceStack: { instagram: stack }, totalAudience: stack, hasPhoto: false },
  });
}
await seedCreator("c339-a", "nashfoodie", 10000, 80);

// (a) first call: no stored record -> live compute + persist.
listCalls = 0; listPrefixes.length = 0;
const t0 = Date.now();
const first = await T.checkedNeighborSet(MARKET);
const computeMs = Date.now() - t0;
check("(a) first call computes live (enumerations happened)", listCalls > 0, `listCalls=${listCalls} [${listPrefixes.join(",")}]`);
check("(a) first call returns the seeded checked creator",
  first.some((e) => e.key === "nashfoodie" && e.neighborCount === 8000), JSON.stringify(first).slice(0, 200));
const storedA = await store.get(KEY);
check("(a) stored record written with entries + fresh computedAt",
  !!storedA && Array.isArray(storedA.entries) && storedA.entries.some((e) => e.key === "nashfoodie") && (Date.now() - Date.parse(storedA.computedAt)) < 60000,
  JSON.stringify(storedA).slice(0, 200));

// (e) claim-hook over the real handler (memo/stored path).
async function api(method, p) {
  const url = new URL(p, "http://localhost");
  const res = await handler({ httpMethod: method, path: url.pathname, headers: { "Content-Type": "application/json" }, queryStringParameters: Object.fromEntries(url.searchParams.entries()), body: null, isBase64Encoded: false });
  let data = null; try { data = JSON.parse(res.body); } catch (e) { data = res.body; }
  return { status: res.statusCode, data };
}
const hookPersonal = await api("GET", "/api/claim-hook?handle=nashfoodie&market=Nashville");
check("(e) claim-hook: personal variant for a seeded checked handle",
  hookPersonal.status === 200 && hookPersonal.data.hook && hookPersonal.data.hook.variant === "personal" && hookPersonal.data.hook.neighborCount === 8000,
  String(hookPersonal.status) + " " + JSON.stringify(hookPersonal.data).slice(0, 250));
check("(e) claim-hook: rank/checkedCount/rankLine stripped from the client payload",
  !!hookPersonal.data.hook && !("rank" in hookPersonal.data.hook) && !("checkedCount" in hookPersonal.data.hook) && !("rankLine" in hookPersonal.data.hook),
  JSON.stringify(hookPersonal.data.hook).slice(0, 250));
const hookGeneric = await api("GET", "/api/claim-hook?handle=neverchecked&market=Nashville");
check("(e) claim-hook: generic variant for an unchecked handle",
  hookGeneric.status === 200 && hookGeneric.data.hook && hookGeneric.data.hook.variant === "generic",
  JSON.stringify(hookGeneric.data).slice(0, 200));

// (b) cold memo + fresh stored record: served from the record,
// zero enumerations, and blind to a creator seeded afterwards.
await seedCreator("c339-b", "nashnewbie", 5000, 60);
T.invalidateCheckedSets();
listCalls = 0; listPrefixes.length = 0;
const t1 = Date.now();
const second = await T.checkedNeighborSet(MARKET);
const storedMs = Date.now() - t1;
check("(b) cold-memo call served with ZERO store.list enumerations", listCalls === 0, `listCalls=${listCalls} [${listPrefixes.join(",")}]`);
check("(b) served set is the stored one (post-compute seed not visible yet)",
  second.some((e) => e.key === "nashfoodie") && !second.some((e) => e.key === "nashnewbie"),
  JSON.stringify(second.map((e) => e.key)));
console.log(`  TIMING (local file store): live compute ${computeMs}ms vs stored-record read ${storedMs}ms`);

// (c) stale stored record: served as-is; background refresh
// rewrites it from live data.
const sentinel = { key: "stalesentinel", handle: "stalesentinel", name: "Stale Sentinel", firstName: "Stale", photoUrl: null, followers: 1, neighborCount: 1, extrapolated: false, localPct: 50, source: "creator", userId: null };
await store.set(KEY, { computedAt: new Date(Date.now() - 20 * 60000).toISOString(), entries: [sentinel] });
T.invalidateCheckedSets();
const staleServed = await T.checkedNeighborSet(MARKET);
check("(c) stale record served anyway (sentinel comes back, no awaited compute)",
  staleServed.length === 1 && staleServed[0].key === "stalesentinel", JSON.stringify(staleServed).slice(0, 200));
let refreshed = null;
for (let i = 0; i < 50 && !refreshed; i++) {
  await sleep(100);
  const rec = await store.get(KEY);
  if (rec && rec.entries && rec.entries.some((e) => e.key === "nashnewbie") && (Date.now() - Date.parse(rec.computedAt)) < 60000) refreshed = rec;
}
check("(c) background refresh rewrote the stored record from live data (both creators, fresh stamp)",
  !!refreshed && refreshed.entries.some((e) => e.key === "nashfoodie"), JSON.stringify(refreshed).slice(0, 200));

// (d) { fresh: true }: bogus stored record ignored, live
// compute decides, record refreshed.
await store.set(KEY, { computedAt: new Date().toISOString(), entries: [{ ...sentinel, key: "bogusfresh", handle: "bogusfresh" }] });
T.invalidateCheckedSets();
const freshCall = await T.checkedNeighborSet(MARKET, { fresh: true });
check("(d) fresh:true ignores the stored record and computes live",
  freshCall.some((e) => e.key === "nashfoodie") && freshCall.some((e) => e.key === "nashnewbie") && !freshCall.some((e) => e.key === "bogusfresh"),
  JSON.stringify(freshCall.map((e) => e.key)));
const storedD = await store.get(KEY);
check("(d) fresh compute refreshed the stored record",
  !!storedD && storedD.entries.some((e) => e.key === "nashnewbie") && !storedD.entries.some((e) => e.key === "bogusfresh"),
  JSON.stringify(storedD).slice(0, 200));

// (f) REGRESSION: the founding lock must never be decided
// from the persisted stale set (reviewer's reproduction).
console.log("== F: regression — claim-complete lock decides from a live compute, not the persisted stale set ==");
check("(f) source: claim-complete reads { fresh: true } whenever no founding lock exists yet",
  routerSrc.includes("lockPending339") && routerSrc.includes("? await checkedNeighborSet(marketName, { fresh: true })"));
const MARKET2 = "Austin";
const KEY2 = `checkedset:${MARKET2}`;
async function seedCreator339(id, handle, stack, pct) {
  await store.set(`user:${id}`, {
    id, role: "creator", name: `Fix ${handle}`, email: `${id}@example.test`, status: "approved",
    market: MARKET2, createdAt: new Date().toISOString(),
    creator: { handle, categories: ["Food & Drink"], localAudiencePct: pct, audienceStack: { instagram: stack }, totalAudience: stack, hasPhoto: false },
  });
}
await seedCreator339("c339-alpha", "alphafix", 10000, 80); // 10,000 x 80% = 8,000 neighbors
await seedCreator339("c339-beta", "betafix", 3000, 80); // 3,000 x 80% = 2,400 neighbors
const setF = await T.checkedNeighborSet(MARKET2);
const storedF = await store.get(KEY2);
check("(f) set computed + persisted with alpha at 8,000 (rank 1 of 2)",
  setF.some((e) => e.key === "alphafix" && e.neighborCount === 8000) && setF.some((e) => e.key === "betafix" && e.neighborCount === 2400)
  && !!storedF && storedF.entries.some((e) => e.key === "alphafix" && e.neighborCount === 8000),
  JSON.stringify(setF).slice(0, 200));
// Alpha's facts change (exactly what her profile save writes),
// then the invalidation her profile save performs.
const alphaBefore = await store.get("user:c339-alpha");
alphaBefore.creator.audienceStack = { instagram: 2000 };
alphaBefore.creator.totalAudience = 2000; // 2,000 x 80% = 1,600 live neighbors
await store.set("user:c339-alpha", alphaBefore);
T.invalidateCheckedSets();
const staleReadF = await T.checkedNeighborSet(MARKET2);
check("(f) reproduction precondition: after invalidateCheckedSets() the persisted record still serves the stale 8,000",
  staleReadF.some((e) => e.key === "alphafix" && e.neighborCount === 8000),
  JSON.stringify(staleReadF).slice(0, 200));
async function claimComplete339(token) {
  const res = await handler({ httpMethod: "POST", path: "/api/neighbor/claim-complete", headers: { "Content-Type": "application/json", Cookie: `signl_session=${token}` }, queryStringParameters: {}, body: JSON.stringify({ variant: "personal" }), isBase64Encoded: false });
  let data = null; try { data = JSON.parse(res.body); } catch (e) { data = res.body; }
  return { status: res.statusCode, data };
}
const tokenF = await auth339.createSession("c339-alpha");
const ccF = await claimComplete339(tokenF);
check("(f) claim-complete for alpha succeeds over the real handler", ccF.status === 200, `${ccF.status} ${JSON.stringify(ccF.data).slice(0, 200)}`);
const alphaLocked = await store.get("user:c339-alpha");
const lockF = (alphaLocked.creator && alphaLocked.creator.foundingNeighbor) || {};
check("(f) founding lock carries the LIVE neighborCount 1,600, not the stale 8,000",
  lockF.neighborCount === 1600, JSON.stringify(lockF));
check("(f) founding lock carries the LIVE rank 2 of 2, not the stale rank 1",
  lockF.rank === 2 && lockF.checkedCount === 2, JSON.stringify(lockF));
// Already locked: facts move again, claim-complete runs again —
// the lock is first-call-wins and must not move.
const alphaAgain = await store.get("user:c339-alpha");
alphaAgain.creator.audienceStack = { instagram: 10000 };
alphaAgain.creator.totalAudience = 10000;
await store.set("user:c339-alpha", alphaAgain);
T.invalidateCheckedSets();
const ccF2 = await claimComplete339(tokenF);
const alphaRelocked = await store.get("user:c339-alpha");
const lockF2 = (alphaRelocked.creator && alphaRelocked.creator.foundingNeighbor) || {};
check("(f) already-locked creator: a second claim-complete never moves the lock",
  ccF2.status === 200 && lockF2.neighborCount === 1600 && lockF2.rank === 2 && lockF2.checkedCount === 2 && lockF2.lockedAt === lockF.lockedAt,
  `${ccF2.status} ${JSON.stringify(lockF2)}`);

console.log(`\nverify-build339: ${passed} passed, ${failed} failed`);
if (failed) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
