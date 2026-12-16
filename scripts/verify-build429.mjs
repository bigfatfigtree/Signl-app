#!/usr/bin/env node
// verify-build429.mjs — Build -429: The Manc Group
// /for/ page (magpielocal.com/for/themanc, shipped on the
// site in 9787f55e) is registered in the Admin Partner
// Viewer directory (PAGE_DIRECTORY396) under Partners, so
// its opens record and display exactly like the other
// partner pages. Data only: one registry line, no new
// store reads, no behavior change anywhere else.
// Jeff ordered this page directly: he pitched The Manc
// Group himself on 2026-12-01 (to contact@themanc.com),
// Kristen MacGregor-Houlston replied on 2026-12-08 asking
// for the full detail, and Jeff sent the deck the same
// day. (The I Love Manchester page registered in -428 is
// a different Manchester partner.)
//
// Proven here:
//   A. Source pins — the -429 stamp, the registry at 238
//      entries (171 partners, 43 businesses, 23 music, 1
//      agents & managers), themanc present with cat
//      "partner", the other 237 entries identical to the
//      -428 registry (hash pins computed on the -428 tree),
//      the LOADER RULE count unchanged (623: no new store
//      reads), and the client rendering partner entries
//      through the generic branch.
//   B. Behavioral — against a fixture store seeded with
//      pageview records for the themanc slug: GET
//      /admin/page-views as admin returns the directory
//      with 4 categories in order, Partners holding 171
//      pages, and The Manc Group entry carrying its
//      seeded opens / longest / lastViewedAt / recent.
// Run: node scripts/verify-build429.mjs
import { createRequire } from "node:module";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build429-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!429";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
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
const appSrc = fs.readFileSync(path.join(root, "public/app.js"), "utf8");

check("BUILD_ID is 2026.12.16-429", buildJs.includes('exports.BUILD_ID = "2026.12.16-429"'));
check("shell stamp + asset busts match -429, no stale -428 stamp",
  indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.16-429"')
  && indexHtml.includes("/app.js?v=2026.12.16-429")
  && !indexHtml.includes("2026.12.16-428") && !buildJs.includes("2026.12.16-428"));

const regStart = routerSrc.indexOf("const PAGE_DIRECTORY396 = [");
const regEnd = routerSrc.indexOf("];", regStart);
const regBlock = routerSrc.slice(regStart, regEnd);
const entries = JSON.parse(regBlock.slice(regBlock.indexOf("[")) + "]");
const countCat = (c) => entries.filter((e) => e.cat === c).length;
check("registry holds 238 entries (171 partners, 43 businesses, 23 music, 1 agents & managers)",
  entries.length === 238 && countCat("partner") === 171 && countCat("business") === 43
  && countCat("music") === 23 && countCat("agent") === 1,
  `${entries.length} total; partner=${countCat("partner")} business=${countCat("business")} music=${countCat("music")} agent=${countCat("agent")}`);
check("registry slugs are unique", new Set(entries.map((e) => e.slug)).size === entries.length);
const manc = entries.find((e) => e.slug === "themanc");
check("The Manc Group is filed under cat partner with no group",
  !!manc && manc.name === "The Manc Group" && manc.cat === "partner" && !("group" in manc),
  JSON.stringify(manc || {}));
const rest = entries.filter((e) => e.slug !== "themanc");
const restSlugHash = crypto.createHash("sha256").update(JSON.stringify(rest.map((e) => e.slug))).digest("hex");
const restEntryHash = crypto.createHash("sha256").update(JSON.stringify(rest)).digest("hex");
check("the other 237 entries are identical to the -428 registry (hash pins)",
  rest.length === 237
  && restSlugHash === "b20698ee228cb67f0dbd78143890ed0b3fbf593d3253e38d731452caa2af9d0f"
  && restEntryHash === "917a034a508ab83685a311e5f885c63d2421dcc111480017cdd00c803e2e646a",
  `${restSlugHash} / ${restEntryHash}`);
check("registry comment records the themanc addition at Jeff's order",
  routerSrc.includes("The Manc Group (2026-12-16): 1 more partner page"));
check("LOADER RULE: router store.get( count still 623 (no new store reads)",
  (routerSrc.match(/store\.get\(/g) || []).length === 623,
  String((routerSrc.match(/store\.get\(/g) || []).length));
check("client: partner entries render through the generic branch (only music subgroups)",
  appSrc.includes('const open = c.cat === "partner";')
  && appSrc.includes('if (c.cat === "music")'));

// --- B: behavioral --------------------------------------------
console.log("== B: behavioral (fixture store) ==");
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
      body: body === undefined ? null : (typeof body === "string" ? body : JSON.stringify(body)), isBase64Encoded: false,
    });
    const sc = res.headers && (res.headers["Set-Cookie"] || res.headers["set-cookie"]);
    if (sc) for (const piece of String(sc).split(/,(?=[^;]+=)/)) { const m = piece.trim().match(/^([^=]+)=([^;]*)/); if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); } }
    let data = null;
    try { data = JSON.parse(res.body); } catch (e) { data = res.body; }
    return { status: res.statusCode, data, headers: res.headers || {} };
  };
}

const GEO = { city: "Manchester", region: "England", country: "United Kingdom", org: "Virgin Media" };
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Verify429";
const now = Date.now();
const iso = (msAgo) => new Date(now - msAgo).toISOString();
let seq = 0;
async function seed(slug, at, kind, extra) {
  seq += 1;
  const rec = Object.assign({ slug, at, kind, ua: UA }, extra || {});
  if (kind === "view") rec.geo = GEO;
  await store.set(`pageview:${slug}:${at}:00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`, rec);
}
// The Manc Group: 3 opens, longest dwell 240s, latest 10 min ago.
for (let i = 0; i < 3; i += 1) {
  const at = iso((10 + i * 20) * 60000);
  const sid = `manc429sid${i + 1}`;
  await seed("themanc", at, "view", { sid, referrer: "" });
  if (i === 0) await seed("themanc", iso(9 * 60000), "final", { sid, sec: 240 });
}
await seed("themanc", iso(9 * 60000), "engaged", {});

const anon = makeClient();
const anonRes = await anon("GET", "/api/admin/page-views");
check("anonymous page-views read is refused", anonRes.status === 401 || anonRes.status === 403, String(anonRes.status));

const admin = makeClient();
const login = await admin("POST", "/api/auth/login", { email: process.env.ADMIN_EMAIL, password: ADMIN_PW });
check("admin signs in", login.status === 200, String(login.status));
const res = await admin("GET", "/api/admin/page-views");
check("page-views answers 200 with pages, tracking and directory",
  res.status === 200 && Array.isArray(res.data.pages) && !!res.data.tracking && Array.isArray(res.data.directory),
  String(res.status));

const dir = (res.data && res.data.directory) || [];
check("directory has 4 categories in order Partners, Businesses, Music, Agents & Managers",
  dir.length === 4
  && dir[0].cat === "partner" && dir[0].label === "Partners"
  && dir[1].cat === "business" && dir[1].label === "Businesses"
  && dir[2].cat === "music" && dir[2].label === "Music"
  && dir[3].cat === "agent" && dir[3].label === "Agents & Managers",
  dir.map((c) => `${c.cat}:${c.label}`).join(","));
const partners = dir.length ? dir[0].entries || [] : [];
check("Partners holds 171 pages", partners.length === 171, String(partners.length));
const mancEntry = partners.find((e) => e.slug === "themanc");
check("The Manc Group entry carries its seeded opens, longest and last view",
  !!mancEntry && mancEntry.opens === 3 && mancEntry.longestSec === 240
  && typeof mancEntry.lastViewedAt === "string" && mancEntry.lastViewedAt.length > 0
  && Array.isArray(mancEntry.recent) && mancEntry.recent.length >= 1,
  JSON.stringify(mancEntry || {}).slice(0, 300));

console.log(`\nverify-build429: ${passed} passed, ${failed} failed`);
if (failed) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
