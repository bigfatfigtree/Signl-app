#!/usr/bin/env node
// verify-build415.mjs — Build -415: agent/manager personalized
// /for/ pages get their own category in the Admin Partner
// Viewer (the Outreach directory), labeled "Agents &
// Managers" (Jeff, 2026-12-15 16:14 ET), and the Select page
// is filed under it.
//
// Proven here:
//   A. Source pins — the -415 stamp, the registry at 202
//      entries (145 partners, 43 businesses, 13 music, 1
//      agents & managers), Select present with cat "agent",
//      the other 201 entries identical to the -414 registry
//      (the -397/-398 hash pins, recomputed over the registry
//      minus the Select entry), the cats array order and
//      labels (Partners, Businesses, Music, Agents &
//      Managers), the LOADER RULE count unchanged (619: no
//      new store reads), the tracking toggles still covering
//      only business/music (agent pages are always-tracked
//      like partner pages; pageViewCategory394 returns null
//      for a bare slug), and the client rendering the new
//      category through the generic (non-music) branch.
//   B. Behavioral — against a fixture store seeded with
//      pageview records for the Select slug: GET
//      /admin/page-views as admin returns a directory with
//      4 categories in order, Agents & Managers holding
//      exactly 1 page (Select) with its seeded opens / reads
//      / longest / lastViewedAt / recent merged exactly like
//      the other categories, and Partners / Businesses /
//      Music still at 145 / 43 / 13 (202 total).
//   C. Rendered — the shipped client functions render the
//      real payload: an "Agents & Managers" block reading
//      "1 pages · 3 opens" containing the Select entry with
//      its "See every open" drill-down, and the block starts
//      collapsed (only Partners starts open).
// Run: node scripts/verify-build415.mjs
import { createRequire } from "node:module";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build415-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!415";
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

check("BUILD_ID is 2026.12.15-415", buildJs.includes('exports.BUILD_ID = "2026.12.15-415"'));
check("shell stamp + asset busts match -415, no stale -414 stamp",
  indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-415"')
  && indexHtml.includes("/app.js?v=2026.12.15-415")
  && !indexHtml.includes("2026.12.15-414") && !buildJs.includes("2026.12.15-414"));

const regStart = routerSrc.indexOf("const PAGE_DIRECTORY396 = [");
const regEnd = routerSrc.indexOf("];", regStart);
const regBlock = routerSrc.slice(regStart, regEnd);
const entries = JSON.parse(regBlock.slice(regBlock.indexOf("[")) + "]");
const countCat = (c) => entries.filter((e) => e.cat === c).length;
check("registry holds 202 entries (145 partners, 43 businesses, 13 music, 1 agents & managers)",
  entries.length === 202 && countCat("partner") === 145 && countCat("business") === 43
  && countCat("music") === 13 && countCat("agent") === 1,
  `${entries.length} total; partner=${countCat("partner")} business=${countCat("business")} music=${countCat("music")} agent=${countCat("agent")}`);
check("registry slugs are unique", new Set(entries.map((e) => e.slug)).size === entries.length);
const selectEntry = entries.find((e) => e.slug === "select-664fy4wbmgrq");
check("Select is filed under cat agent with no group",
  !!selectEntry && selectEntry.name === "Select" && selectEntry.cat === "agent" && !("group" in selectEntry),
  JSON.stringify(selectEntry || {}));
const rest = entries.filter((e) => e.slug !== "select-664fy4wbmgrq");
const restSlugHash = crypto.createHash("sha256").update(JSON.stringify(rest.map((e) => e.slug))).digest("hex");
const restEntryHash = crypto.createHash("sha256").update(JSON.stringify(rest)).digest("hex");
check("the other 201 entries are identical to the -414 registry (hash pins from verify-build397/398)",
  rest.length === 201
  && restSlugHash === "31b20e42522ff5565f8a9e94797a0e112dad4d4f2154a63fc79a7b8de1535acb"
  && restEntryHash === "56f03bc644381934b8fe186704a6440b06b26753befd56d1a91fe737b6c427cf",
  `${restSlugHash} / ${restEntryHash}`);
check("registry ground-truth comment updated to 202 (145/43/13/1)",
  routerSrc.includes("per page (202: 145 partners, 43 businesses, 13 music,")
  && routerSrc.includes("1 agents & managers)"));
check("Build -415 registry comment explains the agent filing rule",
  routerSrc.includes('cat "agent"') && routerSrc.includes("beacon never gates non-prefixed slugs"));

const catsStart = routerSrc.indexOf("const cats = [", routerSrc.indexOf("function pageDirectory396"));
const catsBlock = routerSrc.slice(catsStart, routerSrc.indexOf("];", catsStart));
check("cats array order and labels: Partners, Businesses, Music, Agents & Managers (agent last)",
  catsBlock.includes('{ cat: "partner", label: "Partners" }')
  && catsBlock.includes('{ cat: "business", label: "Businesses" }')
  && catsBlock.includes('{ cat: "music", label: "Music" }')
  && catsBlock.includes('{ cat: "agent", label: "Agents & Managers" }')
  && catsBlock.indexOf('"partner"') < catsBlock.indexOf('"business"')
  && catsBlock.indexOf('"business"') < catsBlock.indexOf('"music"')
  && catsBlock.indexOf('"music"') < catsBlock.indexOf('"agent"'),
  catsBlock.replace(/\s+/g, " ").slice(0, 200));
check("merge still keyed by slug against the summary, carrying opens/reads/longest/lastViewedAt/recent",
  routerSrc.includes("function pageDirectory396(summaryPages)")
  && routerSrc.includes("directory: pageDirectory396(pages)")
  && routerSrc.includes("recent: s ? (s.recent || []) : []")
  && routerSrc.includes("group: e.cat === \"music\" ? (e.group || null) : null"));
check("LOADER RULE: router store.get( count still 619 (no new store reads)",
  (routerSrc.match(/store\.get\(/g) || []).length === 619,
  String((routerSrc.match(/store\.get\(/g) || []).length));
check("tracking toggles still cover only business/music (no agent toggle added)",
  routerSrc.includes('if (slug.startsWith("biz-")) return "business";')
  && routerSrc.includes('if (slug.startsWith("music-")) return "music";')
  && routerSrc.includes('const category = b.category === "business" || b.category === "music" ? b.category : null;')
  && routerSrc.includes("return { business: cfg.business !== false, music: cfg.music !== false };"));
check("client: only partner starts open and only music has the subgroup branch, so agent renders generically",
  appSrc.includes('const open = c.cat === "partner";')
  && appSrc.includes('if (c.cat === "music")')
  && appSrc.includes('body = (c.entries || []).map(adminDirEntry396).join("");'));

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

const GEO = { city: "Norfolk", region: "VA", country: "United States", org: "Comcast Cable" };
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Verify415";
const now = Date.now();
const iso = (msAgo) => new Date(now - msAgo).toISOString();
let seq = 0;
async function seed(slug, at, kind, extra) {
  seq += 1;
  const rec = Object.assign({ slug, at, kind, ua: UA }, extra || {});
  if (kind === "view") rec.geo = GEO;
  await store.set(`pageview:${slug}:${at}:00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`, rec);
}
// Select (agent): 3 opens, longest dwell 180s, 1 engaged read, latest 15 min ago.
const selLast = iso(15 * 60000);
for (let i = 0; i < 3; i += 1) {
  const at = iso((15 + i * 20) * 60000);
  const sid = `sel415sid${i + 1}`;
  await seed("select-664fy4wbmgrq", at, "view", { sid, referrer: "" });
  if (i === 0) await seed("select-664fy4wbmgrq", iso(14 * 60000), "final", { sid, sec: 180 });
}
await seed("select-664fy4wbmgrq", iso(14 * 60000), "engaged", {});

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
check("tracking state still carries only business and music",
  !!res.data.tracking && Object.keys(res.data.tracking).sort().join(",") === "business,music",
  JSON.stringify(res.data.tracking || {}));

const dir = (res.data && res.data.directory) || [];
check("directory has 4 categories in order Partners, Businesses, Music, Agents & Managers",
  dir.length === 4
  && dir[0].cat === "partner" && dir[0].label === "Partners"
  && dir[1].cat === "business" && dir[1].label === "Businesses"
  && dir[2].cat === "music" && dir[2].label === "Music"
  && dir[3].cat === "agent" && dir[3].label === "Agents & Managers",
  dir.map((c) => `${c.cat}:${c.label}`).join(","));
check("category page counts are 145 / 43 / 13 / 1 (202 total)",
  dir[0].pages === 145 && dir[1].pages === 43 && dir[2].pages === 13 && dir[3].pages === 1
  && dir.reduce((n, c) => n + c.pages, 0) === 202,
  dir.map((c) => c.pages).join("/"));
const allDir = dir.flatMap((c) => c.entries || []);
check("all 202 entries appear exactly once",
  allDir.length === 202 && new Set(allDir.map((e) => e.slug)).size === 202, String(allDir.length));
const agentCat = dir[3] || { entries: [] };
const sel = (agentCat.entries || []).find((e) => e.slug === "select-664fy4wbmgrq");
check("Select entry carries its seeded traction merged like the other categories",
  !!sel && sel.opens === 3 && sel.reads === 1 && sel.longestSec === 180 && sel.lastViewedAt === selLast
  && sel.name === "Select" && sel.group === null
  && sel.url === "https://magpielocal.com/for/select-664fy4wbmgrq",
  JSON.stringify(sel || {}));
check("Select entry carries its 3 recent opens, newest first",
  !!sel && Array.isArray(sel.recent) && sel.recent.length === 3 && sel.recent[0].at === selLast
  && sel.recent.every((v, i) => i === 0 || sel.recent[i - 1].at >= v.at),
  JSON.stringify(sel && sel.recent ? sel.recent.map((v) => v.at) : sel));
check("Agents & Managers category open total merges the seeded opens (3)",
  agentCat.opens === 3, String(agentCat.opens));

// --- C: rendered ----------------------------------------------
console.log("== C: rendered (shipped client functions on the real payload) ==");
function extractFn(src, name) {
  const start = src.indexOf(`function ${name}(`);
  if (start < 0) return "";
  let depth = 0; let end = -1;
  for (let i = src.indexOf("{", start); i < src.length; i += 1) {
    if (src[i] === "{") depth += 1;
    else if (src[i] === "}") { depth -= 1; if (depth === 0) { end = i + 1; break; } }
  }
  return end > start ? src.slice(start, end) : "";
}
const fnNames = ["esc", "fmtNum", "pageViewWhen319", "pageViewDwellWords324", "pageViewDevice320", "adminDirWhenET406", "adminDirLoc406", "adminDirDwell406", "adminDirOpenRow406", "adminDirDetail406", "adminDirEntry396", "adminDirectoryHtml396"];
const fnSrc = fnNames.map((n) => extractFn(appSrc, n)).join("\n");
check("render harness extracts every function the directory needs",
  fnSrc.length > 1500 && fnNames.every((n) => fnSrc.includes(`function ${n}(`)), String(fnSrc.length));
let html = "";
try {
  const factory = new Function(`${fnSrc}\nreturn { adminDirectoryHtml396 };`);
  html = factory().adminDirectoryHtml396(res.data);
} catch (e) { check("render harness runs", false, String(e && e.message)); }
check("rendered directory shows the Agents & Managers block with its page/open counts",
  html.includes("Agents &amp; Managers") && html.includes("1 pages") && html.includes("3 opens"),
  html.slice(html.indexOf("Agents &amp; Managers") - 100, html.indexOf("Agents &amp; Managers") + 200));
check("rendered Agents & Managers block contains Select with its link and See every open drill-down",
  html.includes("magpielocal.com/for/select-664fy4wbmgrq") && html.includes("See every open"));
check("rendered Agents & Managers block has no Labels/Managers subgroup heads (generic branch)",
  !html.slice(html.indexOf("Agents &amp; Managers")).includes(">Labels<") && !html.slice(html.indexOf("Agents &amp; Managers")).includes(">Managers<"));
check("rendered order is Partners, Businesses, Music, Agents & Managers",
  html.indexOf("Partners") < html.indexOf("Businesses")
  && html.indexOf("Businesses") < html.indexOf("Music")
  && html.indexOf("Music") < html.indexOf("Agents &amp; Managers"));
const agentBlockStart = html.lastIndexOf("dir396-cat", html.indexOf("Agents &amp; Managers"));
const agentBlock = html.slice(agentBlockStart, html.indexOf("Agents &amp; Managers") + 400);
check("Agents & Managers block starts collapsed (only Partners starts open)",
  agentBlock.includes("dir396-body\" hidden"));

console.log(`\nverify-build415: ${passed} passed, ${failed} failed`);
if (failed) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
