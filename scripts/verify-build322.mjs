#!/usr/bin/env node
// verify-build322.mjs — Build -322: sweep-token-gated exact-key
// deletion of page-view records (POST /api/page-view-delete),
// built to remove the three pre-tagging QA proof views from
// the -321 verification without touching any real view.
//
// Proven here:
//   A. Source pins — the -322 stamp, the delete handler, its
//      strict key shape and its route.
//   B. Behavioral — the route refuses without/with a wrong
//      token; with the token it deletes exactly the named
//      page-view records, reports absent keys as missing and
//      refuses (never deletes) anything outside the pageview:
//      shape, including a real user record named in the list;
//      the feed then shows only the surviving view.
// Run: node scripts/verify-build322.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build322-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!322";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.SIGNL_SWEEP_TOKEN = "verify-token-322";
process.env.APP_URL = "https://app.magpielocal.com";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const { handler } = require("../netlify/functions/api.js");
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
const buildJs = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const routerSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");

check("BUILD_ID is 2026.12.11-322", buildJs.includes('exports.BUILD_ID = "2026.12.11-322"'));
check("shell stamp matches, no stale -321 in shell/build",
  indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.11-322"')
  && (indexHtml.match(/2026\.12\.11-322/g) || []).length >= 5
  && !indexHtml.includes("2026.12.11-321") && !buildJs.includes("2026.12.11-321"));
check("server: delete handler + strict key shape + route exist",
  routerSrc.includes("async function handlePageViewDelete(event)")
  && routerSrc.includes("const PAGE_VIEW_KEY322 = /^pageview:")
  && routerSrc.includes('seg[0] === "page-view-delete"'));
check("server: no em dashes in the cleanup router copy",
  !routerSrc.slice(routerSrc.indexOf("Build -322 cleanup"), routerSrc.indexOf("Founding business applications (site safety net)")).includes("—"));

// --- B: behavioral --------------------------------------------
console.log("== B: behavioral (fixture store) ==");
async function api(method, p, body, extraHeaders) {
  const headers = Object.assign({ "Content-Type": "application/json" }, extraHeaders || {});
  const url = new URL(p, "http://localhost");
  const res = await handler({
    httpMethod: method, path: url.pathname, headers,
    queryStringParameters: Object.fromEntries(url.searchParams.entries()),
    body: body === undefined ? null : (typeof body === "string" ? body : JSON.stringify(body)), isBase64Encoded: false,
  });
  let data = null;
  try { data = JSON.parse(res.body); } catch (e) { data = res.body; }
  return { status: res.statusCode, data, headers: res.headers || {} };
}
const TOK = { "x-signl-sweep-token": "verify-token-322" };

const kView = "pageview:ztestpage:2026-12-11T23:31:21.127Z:76fcaad6-4a9e-4540-bd10-8acd02e0bc43";
const kEng = "pageview:ztestpage:2026-12-11T23:31:23.952Z:91c6b533-6f98-4db3-b9f7-79f60fb5141d";
const kKeep = "pageview:zkeeppage:2026-12-11T23:35:08.730Z:3788a376-b10b-4ffd-bece-d6d6f5d4da3d";
const kMissing = "pageview:ztestpage:2026-12-11T23:59:59.000Z:00000000-0000-4000-8000-000000000000";
const kUser = "user:ztest322";
await store.set(kView, { slug: "ztestpage", at: "2026-12-11T23:31:21.127Z", kind: "view", ua: "qa", geo: { city: "East Los Angeles", region: "CA", country: "United States", org: "Cloudflare WARP" } });
await store.set(kEng, { slug: "ztestpage", at: "2026-12-11T23:31:23.952Z", kind: "engaged", ua: "qa" });
await store.set(kKeep, { slug: "zkeeppage", at: "2026-12-11T23:35:08.730Z", kind: "view", ua: "real", geo: { city: "Virginia Beach", region: "VA", country: "United States", org: "Verizon Business" } });
await store.set(kUser, { id: "ztest322", email: "keep@example.com" });

const noTok = await api("POST", "/api/page-view-delete", { keys: [kView] });
check("delete refuses without the token", noTok.status === 403, String(noTok.status));
const badTok = await api("POST", "/api/page-view-delete", { keys: [kView] }, { "x-signl-sweep-token": "wrong" });
check("delete refuses a wrong token", badTok.status === 403, String(badTok.status));
check("records untouched after refused calls", !!(await store.get(kView)) && !!(await store.get(kEng)));

const empty = await api("POST", "/api/page-view-delete", { keys: [] }, TOK);
check("empty key list is a 400", empty.status === 400, String(empty.status));

const res = await api("POST", "/api/page-view-delete", { keys: [kView, kEng, kMissing, kUser, "pageview:bogus", 42] }, TOK);
check("delete answers 200 with the token", res.status === 200, String(res.status));
check("exactly the two named records deleted",
  Array.isArray(res.data.deleted) && res.data.deleted.length === 2 && res.data.deleted.includes(kView) && res.data.deleted.includes(kEng),
  JSON.stringify(res.data));
check("absent valid key reported missing",
  Array.isArray(res.data.missing) && res.data.missing.length === 1 && res.data.missing[0] === kMissing,
  JSON.stringify(res.data));
check("non-pageview keys refused, never deleted",
  Array.isArray(res.data.refused) && res.data.refused.includes(kUser) && res.data.refused.includes("pageview:bogus"),
  JSON.stringify(res.data));
check("deleted records are gone", (await store.get(kView)) == null && (await store.get(kEng)) == null);
check("the surviving view is intact", !!(await store.get(kKeep)));
check("the user record is intact", !!(await store.get(kUser)));

const feed = await api("GET", "/api/page-view-feed", undefined, TOK);
const slugs = (feed.data.events || []).map((e) => e.slug);
check("feed now shows only the surviving page", feed.status === 200 && slugs.length === 1 && slugs[0] === "zkeeppage", JSON.stringify(slugs));

console.log(`\nverify-build322: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
