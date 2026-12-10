#!/usr/bin/env node
// Seed the Build -310 rendered-QA fixture store: three real
// December pending creators (staggered Dec 8 / 9 / 10), two
// backdated tester pending creators in demo dress (Tremblay,
// @sample.signl.demo), one approved tester creator (decided),
// and one pending tester business (the QA bistro). NO real
// pending business, mirroring production after the fix, so the
// queue must open on Creators. Also stores the Stats + Home
// summaries so those screens render their real numbers.
// Usage: node docs/build-310-proof/seed-fixture310.mjs <dbPath>
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const DB_PATH = process.argv[2];
if (!DB_PATH) { console.error("usage: seed-fixture310.mjs <dbPath>"); process.exit(2); }
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
process.env.ADMIN_PASSWORD = "<redacted>";
process.env.APP_URL = "http://localhost:8952";
process.env.SIGNL_TEST_ALLOW_BUSINESS = "1";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../../netlify/functions/lib/store.js");
const { handler } = require("../../netlify/functions/api.js");
const { runAdminStatsSummary244, runAdminHomeRefresh212 } = require("../../netlify/functions/lib/router.js");

function makeClient() {
  const jar = new Map();
  return async function api(method, p, body) {
    const headers = { "Content-Type": "application/json" };
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const url = new URL(p, "http://localhost");
    const res = await handler({ httpMethod: method, path: url.pathname, headers, queryStringParameters: Object.fromEntries(url.searchParams.entries()), body: body === undefined ? null : JSON.stringify(body), isBase64Encoded: false });
    const sc = res.headers && (res.headers["Set-Cookie"] || res.headers["set-cookie"]);
    if (sc) for (const piece of String(sc).split(/,(?=[^;]+=)/)) { const m = piece.trim().match(/^([^=]+)=([^;]*)/); if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); } }
    let data = null;
    try { data = JSON.parse(res.body); } catch (e) { data = res.body; }
    return { status: res.statusCode, data };
  };
}
async function claimCreator(handle) {
  const c = makeClient();
  const reg = await c("POST", "/api/auth/register", { role: "creator", quickClaim: true, handle, market: "Nashville", email: `${handle}@fixtures.dev`, password: [handle, "pass", "123"].join("-"), agreedTerms: true, agreedPostCompliance: true, agreedFtcDisclosure: true, agreedHonestPosts: true, followerCount: 1200, localAudiencePct: 40 });
  if (reg.status !== 201) throw new Error(`claim ${handle}: ${reg.status} ${JSON.stringify(reg.data).slice(0, 200)}`);
  return reg.data.user.id;
}
async function mutate(id, fn) { const u = await store.get(`user:${id}`); fn(u); await store.set(`user:${id}`, u); }

const ids = {};
for (const [key, name, handle, date] of [
  ["dec08", "Maya Rivers", "mayarivers310", "2026-12-08T15:00:00.000Z"],
  ["dec09", "Jordan Lee", "jordanlee310", "2026-12-09T15:00:00.000Z"],
  ["dec10", "Priya Nair", "priyanair310", "2026-12-10T15:00:00.000Z"],
]) {
  const id = await claimCreator(handle);
  await mutate(id, (u) => { u.name = name; u.createdAt = date; });
  ids[key] = id;
}
for (const [key, name, handle, email, date, status] of [
  ["isla", "Isla Tremblay", "islatremblaytoro", "isla@sample.signl.demo", "2026-08-02T12:00:00.000Z", "pending"],
  ["caleb", "Caleb Tremblay", "calebtremblaytoro", "caleb@sample.signl.demo", "2026-10-09T12:00:00.000Z", "pending"],
  ["freya", "Freya Tremblay", "freyatremblaytoro", "freya@sample.signl.demo", "2026-08-16T12:00:00.000Z", "approved"],
]) {
  const id = await claimCreator(handle);
  await mutate(id, (u) => { u.tester = true; u.name = name; u.email = email; u.createdAt = date; u.status = status; if (status === "approved") u.reviewedAt = "2026-12-01T12:00:00.000Z"; if (u.creator) u.creator.handle = handle; });
  ids[key] = id;
}
{
  const c = makeClient();
  const reg = await c("POST", "/api/auth/register", { role: "business", name: "Owner", email: "bistro310@fixtures.dev", password: "biz-pass-123", businessName: "Placeholder", category: "Food & Drink", market: "Nashville", city: "Nashville", agreedTerms: true });
  if (reg.status !== 201) throw new Error(`biz: ${reg.status}`);
  ids.bistro = reg.data.user.id;
  await mutate(ids.bistro, (u) => { u.tester = true; u.status = "pending"; if (u.business) u.business.businessName = "E2E QA Test Bistro"; });
}

await runAdminStatsSummary244({ force: true });
await runAdminHomeRefresh212({ force: true });
const stats = await store.get("config:adminStatsSummary");
console.log(JSON.stringify({ ids, statsPending: stats && stats.creators.pending, statsQueue: stats && stats.growth.queue.applications }, null, 2));
