#!/usr/bin/env node
// verify-build320.mjs — Build -320: page view location +
// engaged reads, on top of Build -319's partner page view
// tracking (Jeff, 2026-12-11). Each view event captures
// approximate location (city, region, country, network/org)
// from Netlify's x-nf-geo header or a bounded IP lookup at
// ingest; nothing finer than city level is stored. A second
// "engaged" beacon about five seconds after load separates a
// real read from a scanner prefetch; Admin Page Views shows
// the location next to each recent view and totals the reads.
//
// Proven here:
//   A. Source pins — the stamp, the geo capture (header parse
//      + lookup fallback), the kind validation, the summary's
//      engaged/read logic, the client location + device
//      helpers and the Real reads card.
//   B. Behavioral — geo lands from a JSON x-nf-geo header and
//      from a base64 one, with latitude/longitude/postal code
//      provably NOT stored; the country-only fallback works;
//      a private IP triggers no lookup and no failure; an
//      engaged event is stored, counted, and flags its view
//      as read while an unpaired view stays unread; a bad
//      kind is refused and writes nothing; the -319 core
//      (slug rules, CORS, aggregates, anon refusal) holds.
// Run: node scripts/verify-build320.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build320-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!320";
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

check("BUILD_ID is 2026.12.11-320", buildJs.includes('exports.BUILD_ID = "2026.12.11-320"'));
check("shell stamp matches, no stale -319 in shell/build",
  indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.11-320"')
  && (indexHtml.match(/2026\.12\.11-320/g) || []).length >= 5
  && !indexHtml.includes("2026.12.11-319") && !buildJs.includes("2026.12.11-319"));
check("server: geo capture reads the Netlify geo header",
  routerSrc.includes("async function pageViewGeo320(event)") && routerSrc.includes('"x-nf-geo"'));
check("server: bounded IP lookup fallback exists",
  routerSrc.includes("ip-api.com/json/") && routerSrc.includes("pageViewIpIsPrivate320"));
check("server: kind validated to view or engaged",
  routerSrc.includes('kind !== "view" && kind !== "engaged"'));
check("server: summary counts engaged and flags reads (kind normalized in -324)",
  routerSrc.includes('pageViewKind324(v) === "engaged"') && routerSrc.includes("view.read = g.reads.some"));
check("client: location + device helpers and the reads card",
  appSrc.includes("function pageViewLoc320(") && appSrc.includes("function pageViewDevice320(")
  && appSrc.includes('data-pv319="reads"'));
check("client: no em dashes in the page-views view copy",
  !appSrc.slice(appSrc.indexOf("Build -319: Admin Page Views"), appSrc.indexOf("function renderAdmin() {")).includes("—"));
check("server: no em dashes in the tracking router copy",
  !routerSrc.slice(routerSrc.indexOf("Partner page view tracking (Build -319)"), routerSrc.indexOf("Founding business applications (site safety net)")).includes("—"));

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

const SITE = { Origin: "https://magpielocal.com" };
const PRIV = { "x-nf-client-connection-ip": "10.0.0.5" };
const pub = makeClient();

async function lastRecord(slug) {
  const keys = (await store.listKeys(`pageview:${slug}:`)).sort();
  return keys.length ? store.get(keys[keys.length - 1]) : null;
}

// 1. Geo from a JSON x-nf-geo header; finer-than-city fields
// the header carries must NOT be stored.
const geoJson = JSON.stringify({ city: "McLean", subdivision: { code: "VA", name: "Virginia" }, country: { code: "US", name: "United States" }, latitude: 38.9339, longitude: -77.1773, postalCode: "22101", timezone: "America/New_York" });
const r1 = await pub("POST", "/api/page-view", { slug: "gannett", referrer: "" },
  Object.assign({}, SITE, PRIV, { "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15", "x-nf-geo": geoJson }));
check("geo view POST answers 200", r1.status === 200, String(r1.status));
const rec1 = await lastRecord("gannett");
check("geo captured: city, region code, country name",
  !!rec1 && rec1.geo && rec1.geo.city === "McLean" && rec1.geo.region === "VA" && rec1.geo.country === "United States",
  JSON.stringify(rec1 && rec1.geo));
check("nothing finer than city stored (no lat/long/postal keys)",
  !!rec1 && rec1.geo && Object.keys(rec1.geo).sort().join(",") === "city,country,org,region"
  && !JSON.stringify(rec1).includes("38.9339") && !JSON.stringify(rec1).includes("22101"),
  JSON.stringify(rec1 && rec1.geo));

// 2. Geo from a base64 x-nf-geo header.
const geoB64 = Buffer.from(JSON.stringify({ city: "Austin", subdivision: { code: "TX", name: "Texas" }, country: { code: "US", name: "United States" } }), "utf8").toString("base64");
await pub("POST", "/api/page-view", { slug: "gannett", referrer: "" },
  Object.assign({}, SITE, PRIV, { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", "x-nf-geo": geoB64 }));
const rec2 = await lastRecord("gannett");
check("base64 geo header parsed too", !!rec2 && rec2.geo && rec2.geo.city === "Austin" && rec2.geo.region === "TX", JSON.stringify(rec2 && rec2.geo));

// 3. Country-only fallback header.
await pub("POST", "/api/page-view", { slug: "watch", referrer: "" },
  Object.assign({}, SITE, PRIV, { "User-Agent": "Mozilla/5.0", "x-country": "CA" }));
const rec3 = await lastRecord("watch");
check("country fallback lands when no geo header", !!rec3 && rec3.geo && rec3.geo.country === "CA" && rec3.geo.city === "", JSON.stringify(rec3 && rec3.geo));

// 4. No geo at all, private IP: still a clean 200, empty geo.
const r4 = await pub("POST", "/api/page-view", { slug: "watch", referrer: "" },
  Object.assign({}, SITE, PRIV, { "User-Agent": "Mozilla/5.0" }));
const rec4 = await lastRecord("watch");
check("no-geo view still records with empty location", r4.status === 200 && !!rec4 && rec4.geo && rec4.geo.city === "" && rec4.geo.org === "", JSON.stringify(rec4 && rec4.geo));

// 5. Engaged pairing: view + engaged from the same browser
// flags the view read; a view with no engaged stays unread.
const IPHONE = { "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15" };
await pub("POST", "/api/page-view", { slug: "caxton", referrer: "" }, Object.assign({}, SITE, PRIV, IPHONE));
await pub("POST", "/api/page-view", { slug: "caxton", kind: "engaged" }, Object.assign({}, SITE, PRIV, IPHONE));
await pub("POST", "/api/page-view", { slug: "caxton", referrer: "" }, Object.assign({}, SITE, PRIV, { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)" }));
const caxtonKeys = await store.listKeys("pageview:caxton:");
check("caxton stored 2 views + 1 engaged", caxtonKeys.length === 3, String(caxtonKeys.length));

// 6. A bad kind is refused and writes nothing.
const badKind = await pub("POST", "/api/page-view", { slug: "caxton", kind: "scroll" }, Object.assign({}, SITE, PRIV));
check("bad kind refused with 400", badKind.status === 400, String(badKind.status));
check("bad kind wrote nothing", (await store.listKeys("pageview:caxton:")).length === 3);

// 7. -319 core still holds: bad slug, OPTIONS, anon refusal.
check("bad slug still refused", (await pub("POST", "/api/page-view", { slug: "Bad Slug!" }, SITE)).status === 400);
check("OPTIONS still 204", (await pub("OPTIONS", "/api/page-view", undefined, SITE)).status === 204);
const anonRead = await makeClient()("GET", "/api/admin/page-views");
check("anonymous read still refused", anonRead.status === 401 || anonRead.status === 403, String(anonRead.status));

// 8. Admin aggregate: engaged counted, read flags right, geo
// rides along on recent views.
const admin = makeClient();
check("admin signs in", (await admin("POST", "/api/auth/login", { email: process.env.ADMIN_EMAIL, password: ADMIN_PW })).status === 200);
const res = await admin("GET", "/api/admin/page-views");
const bySlug = Object.fromEntries(((res.data && res.data.pages) || []).map((p) => [p.slug, p]));
check("caxton: 2 views, 1 engaged, paired view read, unpaired not",
  !!bySlug.caxton && bySlug.caxton.total === 2 && bySlug.caxton.engaged === 1
  && bySlug.caxton.recent.length === 2
  && bySlug.caxton.recent.some((v) => v.read === true) && bySlug.caxton.recent.some((v) => v.read === false),
  JSON.stringify(bySlug.caxton || {}));
check("gannett recent views carry their geo",
  !!bySlug.gannett && bySlug.gannett.total === 2
  && bySlug.gannett.recent.some((v) => v.geo && v.geo.city === "McLean" && v.geo.region === "VA")
  && bySlug.gannett.recent.some((v) => v.geo && v.geo.city === "Austin"),
  JSON.stringify((bySlug.gannett || {}).recent || []));
check("watch: 2 views, country fallback visible in a recent row",
  !!bySlug.watch && bySlug.watch.total === 2 && bySlug.watch.recent.some((v) => v.geo && v.geo.country === "CA"),
  JSON.stringify(bySlug.watch || {}));

console.log(`\nverify-build320: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
