#!/usr/bin/env node
// verify-build340.mjs — Build -340: the three Admin failures from
// the 2026-12-12 platform health check.
//   1. Admin Messages down: GET /admin/platform-messages +
//      GET /admin/message-templates, awaited as one pair under
//      the client's 12s GET deadline, outran it at production
//      scale (reproduced in the -340 perf harness: 14.1s at the
//      calibrated 35ms/get Blobs model over 4,000 messages /
//      600 users; the templates read alone took 4.2s, 472 store
//      gets, on a SERIAL per-record currentOverride loop over
//      records listRecords had already fetched whole). The
//      fetch aborted and the home rendered "We could not reach
//      Magpie" with no conversations.
//      Fixes: the two server reads run their independent lists
//      in parallel; pmstate reads go through store.getMany
//      (bounded concurrency) instead of an unbounded Promise.all
//      of gets; the templates handler derives each override
//      from the already-fetched record (overrideFromRecord,
//      zero extra gets); the client gives both Messages reads
//      the 60s deadline the bulk-approve chunks use and decouples
//      them, so a template failure can never kill the list.
//   2. Admin Stats "Saves" card blank: the Overview compute's
//      engagement totals rode the booking-joined agg, which
//      only sees the first post mapped to each booking — a
//      reported post with a missing booking, or a second post
//      on one booking, counted toward reportedPosts but
//      contributed nothing to the totals. The compute now sums
//      engagement from every post in the same pass that counts
//      reportedPosts, and both stats-overview guards (server +
//      client) require EVERY engagement field numeric.
//   3. Admin Maggie fallback: the probe "What should I do
//      next?" had no answer anywhere on the admin surface —
//      answerAdmin had no next-step intent (the creator side
//      has answered it from real state since Build -218) and
//      the client admin bank had no next-step topic, while
//      state.waitCounts.adminPending was never written by
//      anyone. Now: answerAdmin answers the probe from the
//      real admin fact sheet (source "data"); the client bank
//      carries a next-step topic answered from the attention
//      items loadAdminSig computes, and loadAdminSig writes
//      both the items and the pending count.
// Run: node scripts/verify-build340.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build340-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!340";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
for (const k of ["SIG_AI_API_KEY", "SIG_AI_BASE_URL", "OPENAI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY"]) delete process.env[k];
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const templatesLib = require("../netlify/functions/lib/templates.js");
const { runAdminStatsSummary244 } = require("../netlify/functions/lib/router.js");
const { handler: apiHandler } = require("../netlify/functions/api.js");
const root = process.cwd();

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

// --- A: source pins -------------------------------------------
console.log("== A: source pins ==");
const routerSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const sigdataSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/sigdata.js"), "utf8");
const templatesSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/templates.js"), "utf8");
const buildSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
check("build stamp 340 (lib + shell)", buildSrc.includes("2026.12.12-340") && indexHtml.includes("2026.12.12-340"));
check("router: templates handler derives overrides from the listed records (no serial currentOverride loop)",
  routerSrc.includes("templatesLib.overrideFromRecord(r)") && !routerSrc.includes("await templatesLib.currentOverride(r.refId)"));
check("templates lib: overrideFromRecord exported and pure (reads versions off the record)",
  typeof templatesLib.overrideFromRecord === "function" && templatesSrc.includes("function overrideFromRecord(rec)"));
check("router: platform-messages overview starts the users list before the message scan and awaits it after",
  routerSrc.includes("const usersPromise340 = allUsers();") && routerSrc.includes("const users = await usersPromise340;"));
check("router: pmstate reads go through store.getMany (bounded), no unbounded per-peer Promise.all of gets",
  routerSrc.includes("await store.getMany(pmKeys340)") && !routerSrc.includes("await store.get(`pmstate:${peerId}`)"));
check("client: Messages reads carry the 60s deadline and the templates read is decoupled with a catch",
  appJs.includes('api("GET", "/admin/platform-messages", null, { deadlineMs: 60000 })')
  && appJs.includes('api("GET", "/admin/message-templates", null, { deadlineMs: 60000 }).catch(() => ({ templates: adminMsg.templates || [] }))'));
check("router: stats compute sums engagement from every post in the reportedPosts pass [as amended by Build -385: the single pass is now the shared postTotals385, which feeds both the count and every total exactly as this pin protected]",
  routerSrc.includes("const postTotals = campaignReport326.postTotals385(posts);") && routerSrc.includes("saves: postTotals.saves"));
check("router: stats-overview guard requires every engagement field numeric",
  routerSrc.includes('["views", "likes", "comments", "shares", "saves", "total", "reportedPosts"].every((k) => numOk(rec.engagement[k]))'));
check("client: stats-overview mirror guard requires every engagement field numeric",
  appJs.includes('["views", "likes", "comments", "shares", "saves", "total", "reportedPosts"].every((k) => typeof d.engagement[k] === "number")'));
check("sigdata: answerAdmin carries the next-step intent answered from the fact sheet",
  sigdataSrc.includes("what should i do next") && sigdataSrc.includes("Here is what to do next, in order:"));
check("client: admin bank carries a next-step topic answered from the loaded attention items",
  appJs.includes('id: "nextstep"') && appJs.includes("sigAdminNextStepsText340") && appJs.includes("state.adminAttention340 = items"));
check("client: loadAdminSig writes the pending count the admin fallback and rail badges read",
  appJs.includes("state.waitCounts.adminPending = apps.pendingReviewCount"));
check("client: admin bank route resolves function answers",
  appJs.includes('typeof top.topic.a === "function" ? top.topic.a() : top.topic.a'));

// --- B: units ---------------------------------------------------
console.log("== B: units ==");
const rec340 = { refId: "x", kind: "platform_message", currentVersion: 2, versions: [{ v: 1, text: "old" }, { v: 2, text: "current body", subject: null }] };
check("overrideFromRecord: returns the current version's text", (templatesLib.overrideFromRecord(rec340) || {}).text === "current body");
check("overrideFromRecord: no current version -> null", templatesLib.overrideFromRecord({ currentVersion: 0, versions: [] }) === null);
check("overrideFromRecord: missing version entry -> null", templatesLib.overrideFromRecord({ currentVersion: 9, versions: [{ v: 1, text: "a" }] }) === null);

// Client bank unit: extract the admin next-step builder + bank +
// route (plus the shared scorer they use) and run the probe
// against a stubbed attention list.
{
  const seg = (src, from, to) => { const a = src.indexOf(from); const b = src.indexOf(to, a); return a > -1 && b > a ? src.slice(a, b) : ""; };
  const scorer = seg(appJs, "function sigNorm(text)", "// SIGBANK-END");
  const bankSeg = seg(appJs, "function sigAdminNextStepsText340", "// Admin: distribution partners");
  check("client bank extraction found both segments", !!scorer && !!bankSeg);
  const state = { adminAttention340: [{ text: "5 creator applications are waiting for a decision.", tab: "Applications", btn: "Review queue" }, { text: "2 founding business applications are waiting for a decision.", tab: "Applications", btn: "Review queue" }], waitCounts: { adminPending: 7 } };
  const fn = new Function("state", `${scorer}\n${bankSeg}\nreturn sigAdminRouteAsk("What should I do next?");`);
  const reply = fn(state);
  check("client bank: probe answers from the real attention items, not the fallback",
    !!reply && reply.text.includes("5 creator applications are waiting") && !reply.text.includes("I don't know that one yet"), reply && reply.text);
  const fn2 = new Function("state", `${scorer}\n${bankSeg}\nreturn sigAdminRouteAsk("What should I do next?");`);
  const reply2 = fn2({ adminAttention340: [], waitCounts: {} });
  check("client bank: clear console still answers the probe (no fallback deflection)",
    !!reply2 && reply2.text.includes("Nothing is waiting on you") && !reply2.text.includes("I don't know that one yet"), reply2 && reply2.text);
}

// --- C: behavioral (fixture store, real handler) ---------------
console.log("== C: behavioral (fixture store, real handler) ==");
function makeClient() { const jar = new Map(); return async function api(method, p, body, extraHeaders) { const headers = Object.assign({ "Content-Type": "application/json" }, extraHeaders || {}); const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; "); if (cookie) headers.Cookie = cookie; const url = new URL(p, "http://localhost"); const res = await apiHandler({ httpMethod: method, path: url.pathname, headers, queryStringParameters: Object.fromEntries(url.searchParams.entries()), body: body === undefined ? null : JSON.stringify(body), isBase64Encoded: false }); const sc = res.headers && (res.headers["Set-Cookie"] || res.headers["set-cookie"]); if (sc) for (const piece of String(sc).split(/,(?=[^;]+=)/)) { const m = piece.trim().match(/^([^=]+)=([^;]*)/); if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); } } let data = null; try { data = JSON.parse(res.body); } catch (e) { data = res.body; } return { status: res.statusCode, data, raw: res.body }; }; }
const admin = makeClient();
const login = await admin("POST", "/api/auth/login", { email: process.env.ADMIN_EMAIL, password: ADMIN_PW });
check("admin signs in (env admin, jeff@joinsignl.com)", login.status === 200, String(login.status));

const NOW = Date.now();
const iso = (ms) => new Date(ms).toISOString();
// Three pending creators (the Review queue the probe must name).
for (let i = 0; i < 3; i++) {
  await store.set(`user:pend${i}`, { id: `pend${i}`, role: "creator", name: `Pending Creator ${i}`, email: `pend${i}@example.test`, status: "pending", market: "Nashville", city: "Nashville", createdAt: iso(NOW - 86400000), creator: { handle: `pend${i}`, categories: ["Food & Drink"], audienceStack: { instagram: 900 }, totalAudience: 900, localAudiencePct: 50, profileComplete: false } });
  await store.set(`email:pend${i}@example.test`, { userId: `pend${i}` });
}
// One approved creator with a platform thread: team wrote last
// in thread A (no reply owed), the creator wrote last in
// thread B (reply owed).
await store.set("user:peer1", { id: "peer1", role: "creator", name: "Peer One", email: "peer1@example.test", status: "approved", market: "Nashville", city: "Nashville", createdAt: iso(NOW - 90000000), creator: { handle: "peerone", categories: ["Food & Drink"], audienceStack: { instagram: 2000 }, totalAudience: 2000, localAudiencePct: 60, profileComplete: true } });
await store.set("email:peer1@example.test", { userId: "peer1" });
const msg = (id, fromId, toId, body, at) => store.set(`message:${id}`, { id, threadId: "peer1__signl-team", fromId, toId, body, createdAt: at, platform: true });
await msg("m1", "signl-team", "peer1", "Welcome to Magpie.", iso(NOW - 80000000));
await msg("m2", "peer1", "signl-team", "Thanks! One question.", iso(NOW - 70000000));
await store.set("template:tmpl340", { refId: "tmpl340", kind: "platform_message", displayName: "340 Welcome", currentVersion: 1, versions: [{ v: 1, subject: null, text: "Stored template body 340", editedAt: iso(NOW) }], createdAt: iso(NOW), updatedAt: iso(NOW) });

const overview = await admin("GET", "/api/admin/platform-messages");
check("Messages overview answers 200 with the real thread list",
  overview.status === 200 && Array.isArray(overview.data.threads) && overview.data.threads.length === 1, `${overview.status} ${JSON.stringify(overview.data).slice(0, 160)}`);
const thread = overview.data && overview.data.threads && overview.data.threads[0];
check("thread carries the peer, the last message, and needsReply from the creator's last word",
  !!thread && thread.peerId === "peer1" && thread.needsReply === true && thread.lastMessage && thread.lastMessage.body === "Thanks! One question.", JSON.stringify(thread).slice(0, 200));
const templates = await admin("GET", "/api/admin/message-templates");
check("message-templates includes the stored platform_message override read from its record",
  templates.status === 200 && (templates.data.templates || []).some((t) => t.id === "tmpl340" && t.body === "Stored template body 340"), JSON.stringify(templates.data).slice(0, 200));

// Stats: post 1 on a booking reports views only; post 2 on the
// SAME booking reports saves 7 (the old agg saw only post 1);
// post 3 has NO booking record and reports saves 3 + views 10
// (the old agg never saw it at all). reportedPosts counts all 3.
await store.set("booking:bk340", { id: "bk340", creatorId: "peer1", businessId: "biz340", market: "Nashville", title: "Visit", status: "completed", createdAt: iso(NOW - 9000000) });
await store.set("post:po340a", { id: "po340a", bookingId: "bk340", creatorId: "peer1", businessId: "biz340", submittedAt: iso(NOW - 8000000), views: 100, reportedAt: iso(NOW - 7000000) });
await store.set("post:po340b", { id: "po340b", bookingId: "bk340", creatorId: "peer1", businessId: "biz340", submittedAt: iso(NOW - 8000000), saves: 7, reportedAt: iso(NOW - 7000000) });
await store.set("post:po340c", { id: "po340c", bookingId: "gone340", creatorId: "peer1", businessId: "biz340", submittedAt: iso(NOW - 8000000), views: 10, saves: 3, reportedAt: iso(NOW - 7000000) });
await runAdminStatsSummary244({ force: true });
const stats = await admin("GET", "/api/admin/stats-overview");
check("stats-overview serves a ready payload", stats.status === 200 && stats.data && stats.data.preparing === false, `${stats.status} ${JSON.stringify(stats.data).slice(0, 160)}`);
const eng = (stats.data && stats.data.engagement) || {};
check("Saves card value = every reported post's saves (7 on the second post + 3 on the booking-less post)",
  eng.saves === 10, JSON.stringify(eng));
check("engagement views include the booking-less post too (100 + 10)", eng.views === 110, JSON.stringify(eng));
check("reportedPosts counts all three reported posts", eng.reportedPosts === 3, JSON.stringify(eng));

// Maggie: the probe, as admin, with no AI configured (the data
// path must answer; before this build it returned unavailable
// and the client fell to the canned fallback).
const sig = await admin("POST", "/api/sig/ask", { q: "What should I do next?" });
check("admin Maggie probe answers from real admin data (source data)",
  sig.status === 200 && sig.data && sig.data.source === "data" && typeof sig.data.text === "string", `${sig.status} ${JSON.stringify(sig.data).slice(0, 200)}`);
check("the answer names the real next step: the 3 waiting applications",
  !!sig.data && typeof sig.data.text === "string" && sig.data.text.includes("Here is what to do next") && sig.data.text.includes("3 applications waiting"), sig.data && sig.data.text);
check("the answer is not the fallback", !!sig.data && typeof sig.data.text === "string" && !sig.data.text.includes("I don't know that one yet"));

console.log(`\nverify-build340: ${passed} passed, ${failed} failed`);
if (failures.length) console.log("failures:", failures.join(" | "));
process.exit(failed ? 1 : 0);
