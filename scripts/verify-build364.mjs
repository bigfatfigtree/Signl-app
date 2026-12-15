#!/usr/bin/env node
// Admin Stats creator map fixture suite (Jeff, 2026-12-13):
// Admin > Stats gains a Map view fed by ONE new endpoint,
// GET /api/admin/creator-map, gated by the stats.view admin
// permission. The endpoint aggregates the live store
// server-side over allUsers() (its ONLY store read): real
// people only per Jeff's counts ruling — creators approved or
// pending, tester-flagged, banned, rejected and fixture
// records out (fixtures = the tester flag, an @fixtures.dev or
// @magpielocal.com email domain, or the one named stray fixture
// id on a consumer domain). Market strings fold through
// normalizeMarketName (Hampton Roads counts as Virginia Beach);
// listed markets ship their MARKET_COORDS point from
// lib/markets.js; unlisted cities still ship, list-only, with
// lat/lng null. The aggregate cache keys on
// store.versionFor(["user"]), so approving a pending creator
// through the REAL review endpoint moves the split on the very
// next read — proven below, then restored.
// Build -364 (renumbered at deploy by the coordinator from the
// stamp-neutral verify-build-admin-map suite; the code-side
// identifiers carry the 364 suffix from the same pass).
// Run: node scripts/verify-build364.mjs
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) { pass++; console.log(`  PASS  ${name}`); } else { fail++; console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`); } };

const buildSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const marketsJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/markets.js"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const stylesCss = fs.readFileSync(path.join(ROOT, "public/styles.css"), "utf8");

console.log("== stamp ==");
check("stamp: -364 in build.js and the shell", buildSrc.includes('exports.BUILD_ID = "2026.12.15-400";') && indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-400"'));
check("index.html loads /app.js at the -364 bust", indexHtml.includes('/app.js?v=2026.12.15-400'));

console.log("== architecture (static): server ==");
check("permission case: creator-map rides stats.view", routerJs.includes('case "creator-map": return need("stats.view");'));
check("handler present: GET /admin/creator-map serves the aggregate", routerJs.includes('seg[1] === "creator-map" && seg.length === 2 && method === "GET"') && routerJs.includes("return json(200, await creatorMapAggregate364());"));
check("router imports MARKET_COORDS from lib/markets", routerJs.includes("MARKET_COORDS,") && routerJs.includes('require("./markets")'));
const aggStart = routerJs.indexOf("async function creatorMapAggregate364()");
const aggSlice = aggStart >= 0 ? routerJs.slice(aggStart, aggStart + 5200) : "";
check("creatorMapAggregate364 found", aggSlice.length > 2000, `len=${aggSlice.length}`);
check("aggregate source is allUsers() (the only store read)", aggSlice.includes("await allUsers()") && !aggSlice.includes("store.get(") && !aggSlice.includes("store.list(") && !aggSlice.includes("store.getMany("));
check("population: role creator, approved or pending", aggSlice.includes('u.role !== "creator"') && aggSlice.includes('u.status !== "approved" && u.status !== "pending"'));
check("population: banned records out", aggSlice.includes('standingState(u) === "banned"'));
check("population: fixture predicate applied", aggSlice.includes("isCreatorMapFixture364(u)"));
check("grouping folds through normalizeMarketName", aggSlice.includes("normalizeMarketName(u.market)"));
check("listed markets take MARKET_COORDS points", aggSlice.includes("MARKET_COORDS[market.name]"));
check("group key carries the country (no same-name collision)", aggSlice.includes('city + "|" + country'));
check("sort: total desc, then city asc", aggSlice.includes("(b.total - a.total)"));
check("cache keys on store.versionFor([\"user\"]) with a 5-minute TTL", aggSlice.includes('store.versionFor(["user"])') && aggSlice.includes("5 * 60 * 1000"));
const fxStart = routerJs.indexOf("function isCreatorMapFixture364(u)");
const fxSlice = fxStart >= 0 ? routerJs.slice(fxStart, fxStart + 700) : "";
check("fixture predicate found", fxSlice.length > 200, `len=${fxSlice.length}`);
check("fixture predicate: tester flag", fxSlice.includes("isTester(u)"));
check("fixture predicate: @fixtures.dev domain out", fxSlice.includes('"fixtures.dev"'));
check("fixture predicate: @magpielocal.com domain out", fxSlice.includes('"magpielocal.com"'));
check("fixture predicate: the named stray fixture id", routerJs.includes("d283779b-6506-429a-b196-cea4c37d6c37") && routerJs.includes("CREATOR_MAP_FIXTURE_IDS"));
check("fixture comment names the Dec-13 fixtures + the going-forward rule", routerJs.includes("qa328proof") && routerJs.includes("Testcreator") && routerJs.includes("new QA records carry the tester flag"));

console.log("== architecture (static): MARKET_COORDS covers every market ==");
const { MARKETS, MARKET_COORDS } = require(path.join(ROOT, "netlify/functions/lib/markets.js"));
check("MARKETS has 77 founding markets (74 when -364 shipped; Medellín added in Build -376; Jacksonville added in Build -388; Singapore added in Build -400)", MARKETS.length === 77, `n=${MARKETS.length}`);
check("MARKET_COORDS is exported from lib/markets", !!MARKET_COORDS && typeof MARKET_COORDS === "object" && marketsJs.includes("MARKET_COORDS"));
const badCoords = MARKETS.filter((m) => { const c = MARKET_COORDS[m.name]; return !Array.isArray(c) || c.length !== 2 || !Number.isFinite(c[0]) || !Number.isFinite(c[1]) || c[0] < -90 || c[0] > 90 || c[1] < -180 || c[1] > 180; });
check("every MARKETS name has a finite in-range coord pair", badCoords.length === 0, badCoords.map((m) => m.name).join(","));
check("Virginia Beach point is the verified table's", JSON.stringify(MARKET_COORDS["Virginia Beach"]) === JSON.stringify([36.85, -75.98]));
check("Nashville point is the verified table's", JSON.stringify(MARKET_COORDS["Nashville"]) === JSON.stringify([36.16, -86.78]));

console.log("== architecture (static): client ==");
check("Stats tabs gain Map right after Overview", appJs.includes('{ label: "Overview", on: astView === "overview", onclick: "return astSetView(\'overview\')" },\n        { label: "Map", on: astView === "map", onclick: "return astSetView(\'map\')" },'));
check("Map view div beside the other astview divs", appJs.includes('<div id="astview-map"') && appJs.includes('<div id="ast-map"></div>'));
check("loadStats tail kicks the map loader for the map view", appJs.includes('if (astView === "map") { try { loadAdminCreatorMap364(); } catch (e) {} }'));
check("loader fetches the endpoint", appJs.includes('async function loadAdminCreatorMap364()') && appJs.includes('api("GET", "/admin/creator-map")'));
check("loader renders the as-of line + headline band", appJs.includes("asOfLine212(d && d.asOf)") && appJs.includes("astDataCell(astFull(t.total || 0), \"Creators\")") && appJs.includes("astDataCell(astFull(t.countries || 0), \"Countries\")"));
check("ranked city table includes every city", appJs.includes("Every city, ranked") && appJs.includes('data-label="Approved"') && appJs.includes('data-label="Pending"'));
check("plain-words note under the table", appJs.includes("Real people only: approved and waiting creators. Test and fixture records are not counted.") && appJs.includes("Cities without a map point yet are listed here with their counts."));
check("Leaflet 1.9.4 loads lazily from unpkg (CSS + JS)", appJs.includes("https://unpkg.com/leaflet@1.9.4/dist/leaflet.css") && appJs.includes("https://unpkg.com/leaflet@1.9.4/dist/leaflet.js") && appJs.includes("cmEnsureLeaflet"));
check("Esri light base + reference tiles (standalone URLs)", appJs.includes("Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}") && appJs.includes("Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}"));
check("default view matches the standalone ([31, -27], 3)", appJs.includes("setView([31, -27], 3)"));
check("pin diameter formula matches the standalone", appJs.includes("20 + Math.sqrt(c.total) * 5"));
check("permanent labels at total >= 8", appJs.includes("c.total >= 8") && appJs.includes("permanent: true"));
check("old map instance is removed on re-init", appJs.includes("cmMapInstance.remove()"));
check("city/country go through esc() in table, popup and tooltip", appJs.includes("esc(c.city)") && appJs.includes("esc(c.country || \"\")"));
check("map CSS block: panel, pin gradient, labels, mobile height", stylesCss.includes(".cm364-map { height: 520px") && stylesCss.includes(".cm364-pin") && stylesCss.includes("linear-gradient(135deg, #2F7DF6 0%, #27B98A 100%)") && stylesCss.includes(".cm364-city-label") && stylesCss.includes(".cm364-map { height: 420px") && stylesCss.includes("background: #FAF7F1"));

// ---------- live fixture server ----------
const DB = fs.mkdtempSync("/tmp/signl-admin-map-") + "/db.json";
const PW = "verify-admin-map-pass";
const SALT = "verifyadminmapsalt";
const HASH = crypto.scryptSync(PW, SALT, 64).toString("hex");
const nowMs = Date.now();
const iso = (ms) => new Date(ms).toISOString();
{
  const seed = {};
  const mk = (id, over) => {
    const u = Object.assign({ id, role: "creator", email: `${id}@gmail.com`, name: id, passwordHash: HASH, passwordSalt: SALT, status: "approved", market: "Nashville", city: "Nashville", createdAt: iso(nowMs - 20 * 86400000), updatedAt: iso(nowMs), tester: false,
      creator: { handle: id, categories: ["Food & Drink"], audienceStack: { instagram: 7000 }, totalAudience: 7000, localAudiencePct: 50, publicPage: true, streets: [], charter: false } }, over);
    seed[`user:${u.id}`] = u; seed[`email:${u.email}`] = { userId: u.id };
  };
  // (a) approved Nashville creator: counted, approved.
  mk("nashfx");
  // (b) pending, market "Hampton Roads": must fold to
  // Virginia Beach, counted as pending there.
  mk("foldfx", { status: "pending", market: "Hampton Roads", city: "Norfolk" });
  // (c) approved but on a fixtures.dev address: excluded.
  mk("fixfx", { email: "fixfx@fixtures.dev" });
  // (d) approved but banned: excluded.
  mk("bannedfx", { standing: { state: "banned" } });
  // (e) rejected: excluded.
  mk("rejfx", { status: "rejected" });
  // (f) pending, market "Not listed yet" with a typed city:
  // ships list-only with lat/lng null.
  mk("unlistfx", { status: "pending", market: "Not listed yet", city: "Tiny Town", country: "Nowhereland" });
  // (g) approved but tester-flagged: excluded.
  mk("testerfx", { tester: true });
  // The stray named fixture id on a consumer domain: excluded
  // by id even though its email and flags look real.
  mk("d283779b-6506-429a-b196-cea4c37d6c37", { email: "testcreator12345@gmail.com", market: "Dubai", city: "Dubai" });
  // An admin (legacy super: no adminPerms snapshot) and a
  // business, for the gate proofs.
  mk("adminmap", { role: "admin", email: "adminmap@fixtures.dev", creator: undefined });
  mk("bizmap", { role: "business", creator: undefined, business: { name: "Biz Map" } });
  fs.writeFileSync(DB, JSON.stringify(seed));
}

const PORT = 9364;
const BASE = `http://127.0.0.1:${PORT}`;
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE };
for (const k of ["SIG_AI_API_KEY", "SIG_AI_BASE_URL", "OPENAI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY", "MAGGIE_AI_ENABLED", "NETLIFY_BLOBS_SITE_ID", "NETLIFY_BLOBS_TOKEN"]) delete env[k];
let server = null;
const startServer = () => { server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" }); };
startServer();
const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitUp() {
  for (let i = 0; i < 120; i++) { try { const r = await fetch(BASE + "/api/boot"); if (r.status < 500) return; } catch (e) {} await sleepMs(250); }
}

async function login(email) {
  const r = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: PW }) });
  const cookies = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
  return { status: r.status, cookie: cookies.map((c) => c.split(";")[0]).join("; ") };
}
async function getMap(cookie) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  const r = await fetch(BASE + "/api/admin/creator-map", { headers });
  const text = await r.text();
  let body = null; try { body = JSON.parse(text); } catch (e) {}
  return { status: r.status, text, body };
}
const rowOf = (d, city) => ((d && d.cities) || []).find((c) => c.city === city) || null;

try {
  await waitUp();

  console.log("== behavior (live fixture): the gate ==");
  const anon = await getMap(null);
  check("signed-out: no data (401/403, no totals leak)", (anon.status === 401 || anon.status === 403) && !anon.text.includes('"totals"'), `${anon.status} ${anon.text.slice(0, 120)}`);
  const creatorLogin = await login("nashfx@gmail.com");
  check("creator login works (session is real)", creatorLogin.status === 200 && !!creatorLogin.cookie, `${creatorLogin.status}`);
  const creatorRes = await getMap(creatorLogin.cookie);
  check("creator session: denied, no data", (creatorRes.status === 401 || creatorRes.status === 403) && !creatorRes.text.includes('"totals"'), `${creatorRes.status}`);
  const bizLogin = await login("bizmap@gmail.com");
  check("business login works (session is real)", bizLogin.status === 200 && !!bizLogin.cookie, `${bizLogin.status}`);
  const bizRes = await getMap(bizLogin.cookie);
  check("business session: denied, no data", (bizRes.status === 401 || bizRes.status === 403) && !bizRes.text.includes('"totals"'), `${bizRes.status}`);

  console.log("== behavior (live fixture): the aggregate ==");
  const adminLogin = await login("adminmap@fixtures.dev");
  check("admin login works", adminLogin.status === 200 && !!adminLogin.cookie, `${adminLogin.status}`);
  const d1 = await getMap(adminLogin.cookie);
  check("admin: 200 with the payload", d1.status === 200 && !!d1.body && !!d1.body.totals, `${d1.status} ${d1.text.slice(0, 120)}`);
  const t1 = (d1.body && d1.body.totals) || {};
  check("totals count ONLY (a) + (b) + (f): total 3, approved 1, pending 2", t1.total === 3 && t1.approved === 1 && t1.pending === 2, JSON.stringify(t1));
  check("totals: 3 cities, 2 countries", t1.cities === 3 && t1.countries === 2, JSON.stringify(t1));
  check("payload carries an asOf timestamp", !!d1.body && Number.isFinite(Date.parse(d1.body.asOf || "")));
  const nash = rowOf(d1.body, "Nashville");
  check("Nashville row: 1 total, 1 approved, 0 pending, verified point", !!nash && nash.total === 1 && nash.approved === 1 && nash.pending === 0 && nash.lat === 36.16 && nash.lng === -86.78 && nash.country === "United States", JSON.stringify(nash));
  const vb = rowOf(d1.body, "Virginia Beach");
  check("Hampton Roads folds to Virginia Beach: 1 pending there", !!vb && vb.total === 1 && vb.approved === 0 && vb.pending === 1 && vb.lat === 36.85 && vb.lng === -75.98, JSON.stringify(vb));
  check("no Hampton Roads row of its own", !rowOf(d1.body, "Hampton Roads"));
  const tiny = rowOf(d1.body, "Tiny Town");
  check("unlisted typed city ships list-only with lat/lng null", !!tiny && tiny.total === 1 && tiny.pending === 1 && tiny.lat === null && tiny.lng === null && tiny.country === "Nowhereland", JSON.stringify(tiny));
  check("excluded records appear nowhere (fixtures.dev, banned, rejected, tester, named fixture id)", !d1.text.includes("Dubai") && (d1.body.cities || []).every((c) => c.total === 1), d1.text.slice(0, 200));
  const order = (d1.body.cities || []).map((c) => c.city);
  check("rows sort total desc then city asc", JSON.stringify(order) === JSON.stringify(["Nashville", "Tiny Town", "Virginia Beach"]), order.join(","));

  console.log("== behavior (live fixture): the approve flip ==");
  const flip = await fetch(BASE + "/api/admin/review", { method: "POST", headers: { "Content-Type": "application/json", Cookie: adminLogin.cookie }, body: JSON.stringify({ userId: "foldfx", decision: "approve" }) });
  check("real review endpoint approves the seeded pending creator", flip.status === 200, `${flip.status} ${(await flip.text()).slice(0, 120)}`);
  const d2 = await getMap(adminLogin.cookie);
  const vb2 = rowOf(d2.body, "Virginia Beach");
  const t2 = (d2.body && d2.body.totals) || {};
  check("flip moves the split at once: Virginia Beach approved +1 / pending -1 (version-keyed cache invalidated)", !!vb2 && vb2.approved === 1 && vb2.pending === 0 && t2.approved === 2 && t2.pending === 1, JSON.stringify({ vb2, t2 }));
  // Restore: set the record back to pending in the seeded test
  // store and re-read. No endpoint un-approves (the status lock
  // forbids an approved-to-pending regression by design), and
  // the local file store caches its DB in memory, so the edit
  // lands through a server restart against the same DB file —
  // the in-process invalidation direction is the flip above,
  // which this restore mirrors from the stored state.
  server.kill("SIGKILL");
  await sleepMs(400);
  const dbBack = JSON.parse(fs.readFileSync(DB, "utf8"));
  dbBack["user:foldfx"].status = "pending";
  fs.writeFileSync(DB, JSON.stringify(dbBack));
  startServer();
  await waitUp();
  const adminLogin2 = await login("adminmap@fixtures.dev");
  check("admin re-login works after the restore restart", adminLogin2.status === 200 && !!adminLogin2.cookie, `${adminLogin2.status}`);
  const d3 = await getMap(adminLogin2.cookie);
  const vb3 = rowOf(d3.body, "Virginia Beach");
  const t3 = (d3.body && d3.body.totals) || {};
  check("split returns after the restore: Virginia Beach 0 approved / 1 pending, totals back to 1 / 2", !!vb3 && vb3.approved === 0 && vb3.pending === 1 && t3.approved === 1 && t3.pending === 2 && t3.total === 3, JSON.stringify({ vb3, t3 }));
} finally {
  server.kill("SIGKILL");
}

console.log(`\nAdmin Stats creator map verification: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
