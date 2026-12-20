#!/usr/bin/env node
// Build -434 verification (Jeff, 2026-12-16):
//   1. GEO ROW: platformTotals126 extended in its own pass —
//      GET /admin/home-summary totals carry totalCities /
//      totalCountries / with + without gap counters over the
//      SAME population (creator, approved + pending, tester
//      out). Fixture hand-count: 5 counted creators (a
//      fixtures.dev creator WITHOUT the tester stamp counts
//      here — the totals fence is the tester stamp alone,
//      unchanged), Nashville + London = 2 cities, US + UK =
//      2 countries, 4 with city / 1 without, 4 with country /
//      1 without, and with + without === creatorsSignedUp.
//   2. REQ 3 (counting only): adminMarketRows business counts
//      exclude tester/demo businesses on BOTH surfaces that
//      project them (GET /admin/stats marketRows = the Stats
//      per-market table; GET /admin/markets = the Markets
//      surface). Seeded tester businesses in Toronto (3) and
//      Vancouver (2) read 0; one real Nashville business
//      reads 1; a tester Nashville business does not move it.
//   3. DEMO MACHINERY INTACT: POST /admin/partners/demo-
//      pattison still seeds; the @sample.signl.demo records
//      exist in the store afterwards; the Stats table STILL
//      reads Toronto 0 with those records present (counting
//      fix, not a data fix). DEMO_SCENARIOS /
//      ensureDemoScenario remain in the source.
//   4. REQ 4 (map followers): GET /admin/creator-map carries
//      per-city followers from the same aggregate — Nashville
//      1,500 + 2,500 = 4,000 (2 creators, 1 approved / 1
//      pending), London 700, the no-place creator's typed
//      "Unknown" row 300; totals.followers 5,000. The tester
//      creator's 999,999 and the fixtures.dev creator's
//      888,888 never enter any sum (the exact totals prove
//      it: the map population is 4, not 6).
//   5. STATIC PINS: build stamps -434; the pinned-header CSS;
//      the geo row + map toggle client wiring; all six
//      business filters carry !isTester(u).
//
// Run: node scripts/verify-build434.mjs
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const PORT = 9246;
const BASE = `http://127.0.0.1:${PORT}`;
const PASS = "fixture-pass-434";

let passed = 0, failed = 0;
const fails = [];
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`  ok - ${name}`); }
  else { failed++; fails.push(name); console.error(`FAIL - ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}
class Client {
  constructor(base) { this.base = base; this.cookies = new Map(); }
  cookieHeader() { return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; "); }
  async req(method, p, body) {
    const headers = { "content-type": "application/json" };
    if (this.cookies.size) headers.cookie = this.cookieHeader();
    const res = await fetch(this.base + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const sc of setCookie) { const [pair] = sc.split(";"); const i = pair.indexOf("="); if (i > 0) this.cookies.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim()); }
    let data = null; try { data = await res.json(); } catch (e) { /* no body */ }
    return { status: res.status, data };
  }
}

// ---------- seeds ----------
const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync(PASS, salt, 64).toString("hex");
const D1 = "2026-11-01T00:00:00.000Z";
const data = {};
const addUser = (u) => { data[`user:${u.id}`] = u; data[`email:${u.email}`] = { userId: u.id }; };
const creatorUser = (id, email, extra) => ({
  id, role: "creator", email, name: id, passwordSalt: salt, passwordHash: hash,
  createdAt: D1, updatedAt: D1,
  creator: { handle: id.replace(/-/g, ""), categories: ["Food & Drink"], localAudiencePct: 50 },
  ...extra,
});
const bizUser = (id, email, extra) => ({
  id, role: "business", email, name: id, passwordSalt: salt, passwordHash: hash,
  createdAt: D1, updatedAt: D1, business: { businessName: id, category: "Bakery" },
  ...extra,
});

// Geo + map creators. audienceStack drives audienceTotalOf.
addUser(creatorUser("v-nash-a", "nasha@b434.dev", { status: "approved", market: "Nashville", city: "Nashville", country: "United States", creator: { handle: "vnasha", categories: ["Food & Drink"], localAudiencePct: 50, audienceStack: { instagram: 1500 }, totalAudience: 1500 } }));
addUser(creatorUser("v-nash-b", "nashb@b434.dev", { status: "pending", market: "Nashville", city: "Nashville", country: "United States", creator: { handle: "vnashb", categories: ["Food & Drink"], localAudiencePct: 50, audienceStack: { instagram: 2500 }, totalAudience: 2500 } }));
addUser(creatorUser("v-lon", "lon@b434.dev", { status: "approved", market: "London", city: "London", country: "United Kingdom", creator: { handle: "vlon", categories: ["Food & Drink"], localAudiencePct: 50, audienceStack: { instagram: 700 }, totalAudience: 700 } }));
addUser(creatorUser("v-fix", "demo@fixtures.dev", { status: "approved", market: "Nashville", city: "Nashville", country: "United States", creator: { handle: "vfix", categories: ["Food & Drink"], localAudiencePct: 50, audienceStack: { instagram: 888888 }, totalAudience: 888888 } }));
addUser(creatorUser("v-gap", "gap@b434.dev", { status: "approved", market: "Not listed yet", city: "", country: "", creator: { handle: "vgap", categories: ["Food & Drink"], localAudiencePct: 50, audienceStack: { instagram: 300 }, totalAudience: 300 } }));
addUser(creatorUser("v-test", "test@b434.dev", { status: "approved", market: "Nashville", city: "Nashville", country: "United States", tester: true, creator: { handle: "vtest", categories: ["Food & Drink"], localAudiencePct: 50, audienceStack: { instagram: 999999 }, totalAudience: 999999 } }));
addUser(creatorUser("v-rej", "rej@b434.dev", { status: "rejected", market: "London", city: "London", country: "United Kingdom", creator: { handle: "vrej", categories: ["Food & Drink"], localAudiencePct: 50, audienceStack: { instagram: 555 }, totalAudience: 555 } }));

// Req 3 businesses: tester/demo records that used to inflate
// the Canada rows, one real business, one tester business in
// the real business's market.
for (let i = 1; i <= 3; i++) addUser(bizUser(`v-demo-tor-${i}`, `demo${i}@sample.signl.demo`, { status: "approved", market: "Toronto", city: "Toronto", country: "Canada", tester: true }));
for (let i = 1; i <= 2; i++) addUser(bizUser(`v-demo-van-${i}`, `demov${i}@sample.signl.demo`, { status: "approved", market: "Vancouver", city: "Vancouver", country: "Canada", tester: true }));
addUser(bizUser("v-biz-nash", "biz@b434.dev", { status: "approved", market: "Nashville", city: "Nashville", country: "United States" }));
addUser(bizUser("v-biz-test", "biztest@b434.dev", { status: "approved", market: "Nashville", city: "Nashville", country: "United States", tester: true }));

const dbPath = path.join(os.tmpdir(), `signl-verify-434-${process.pid}.json`);
fs.writeFileSync(dbPath, JSON.stringify(data));
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: dbPath, SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL: "admin@b434.dev", ADMIN_PASSWORD: PASS };
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
server.stderr.on("data", (d) => process.stderr.write("[server] " + d));
process.on("exit", () => { try { server.kill("SIGKILL"); } catch (e) { /* gone */ } });
for (let i = 0; i < 60; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); if (r.ok) break; } catch (e) { /* not up */ } await new Promise((r) => setTimeout(r, 250)); }
const db = () => JSON.parse(fs.readFileSync(dbPath, "utf8"));
async function loginAs(email) {
  const c = new Client(BASE);
  const r = await c.req("POST", "/api/auth/login", { email, password: PASS });
  if (r.status !== 200) throw new Error(`login ${email}: ${r.status}`);
  return c;
}
const admin = await loginAs("admin@b434.dev");

// ---------- 1: geo totals ----------
console.log("Geo totals (Admin home-summary)");
const hs = await admin.req("GET", "/api/admin/home-summary");
const totals = (hs.data && hs.data.totals) || {};
check("home-summary 200 with totals", hs.status === 200 && !!hs.data.totals, hs.status);
check("creatorsSignedUp = 5 (tester + rejected out, fixtures.dev non-tester in)", totals.creatorsSignedUp === 5, JSON.stringify(totals));
check("totalCities = 2 (Nashville, London)", totals.totalCities === 2, String(totals.totalCities));
check("totalCountries = 2 (United States, United Kingdom)", totals.totalCountries === 2, String(totals.totalCountries));
check("creatorsWithCity = 4, creatorsWithoutCity = 1", totals.creatorsWithCity === 4 && totals.creatorsWithoutCity === 1, `${totals.creatorsWithCity}/${totals.creatorsWithoutCity}`);
check("creatorsWithCountry = 4, creatorsWithoutCountry = 1", totals.creatorsWithCountry === 4 && totals.creatorsWithoutCountry === 1, `${totals.creatorsWithCountry}/${totals.creatorsWithoutCountry}`);
check("reconciliation: with + without === creatorsSignedUp (city and country)", totals.creatorsWithCity + totals.creatorsWithoutCity === totals.creatorsSignedUp && totals.creatorsWithCountry + totals.creatorsWithoutCountry === totals.creatorsSignedUp);
check("totalFollowers unchanged by the geo extension = 893,888 (1,500+2,500+700+888,888+300; tester 999,999 out)", totals.totalFollowers === 893888, String(totals.totalFollowers));

// ---------- 2: req 3 market rows on both surfaces ----------
console.log("Req 3: per-market business counts (Stats table + Markets surface)");
const stats = await admin.req("GET", "/api/admin/stats");
const rows = (stats.data && stats.data.marketRows) || [];
const rowFor = (rs, name) => rs.find((r) => r.name === name) || {};
check("stats marketRows present", stats.status === 200 && rows.length > 0, stats.status);
check("Toronto businessesApproved = 0 (3 tester demo businesses uncounted)", rowFor(rows, "Toronto").businessesApproved === 0, JSON.stringify(rowFor(rows, "Toronto")));
check("Vancouver businessesApproved = 0 (2 tester demo businesses uncounted)", rowFor(rows, "Vancouver").businessesApproved === 0, JSON.stringify(rowFor(rows, "Vancouver")));
check("Toronto founding + active also 0", rowFor(rows, "Toronto").businessesFounding === 0 && rowFor(rows, "Toronto").businessesActive === 0, JSON.stringify(rowFor(rows, "Toronto")));
check("Nashville businessesApproved = 1 (the one real business; the tester business does not count)", rowFor(rows, "Nashville").businessesApproved === 1, JSON.stringify(rowFor(rows, "Nashville")));
const mk = await admin.req("GET", "/api/admin/markets");
const mrows = (mk.data && mk.data.markets) || [];
check("Markets surface: Toronto businessesApproved = 0", rowFor(mrows, "Toronto").businessesApproved === 0, JSON.stringify(rowFor(mrows, "Toronto")));
check("Markets surface: Vancouver businessesApproved = 0, Nashville = 1", rowFor(mrows, "Vancouver").businessesApproved === 0 && rowFor(mrows, "Nashville").businessesApproved === 1);

// ---------- 3: demo machinery intact ----------
console.log("Req 3: demo machinery untouched and functional");
const demo = await admin.req("POST", "/api/admin/partners/demo-pattison", {});
check("POST /admin/partners/demo-pattison succeeds", demo.status === 200 && !!(demo.data && demo.data.partner), `${demo.status} ${JSON.stringify(demo.data).slice(0, 160)}`);
const stored = db();
const sampleRecords = Object.values(stored).filter((v) => v && typeof v === "object" && typeof v.email === "string" && v.email.endsWith("@sample.signl.demo"));
check("seeded demo records exist in the store after seeding (>= 10)", sampleRecords.length >= 10, String(sampleRecords.length));
const stats2 = await admin.req("GET", "/api/admin/stats");
const rows2 = (stats2.data && stats2.data.marketRows) || [];
check("with the demo records present, Toronto still reads 0 businesses", rowFor(rows2, "Toronto").businessesApproved === 0, JSON.stringify(rowFor(rows2, "Toronto")));
check("with the demo records present, Vancouver still reads 0 businesses", rowFor(rows2, "Vancouver").businessesApproved === 0, JSON.stringify(rowFor(rows2, "Vancouver")));

// ---------- 4: creator map followers ----------
console.log("Req 4: creator-map followers");
const cm = await admin.req("GET", "/api/admin/creator-map");
const cities = (cm.data && cm.data.cities) || [];
const cityFor = (name) => cities.find((c) => c.city === name) || {};
check("creator-map 200 with cities", cm.status === 200 && cities.length === 3, `${cm.status} ${cities.length}`);
check("Nashville: 2 creators (1 approved / 1 pending), followers 4,000", cityFor("Nashville").total === 2 && cityFor("Nashville").approved === 1 && cityFor("Nashville").pending === 1 && cityFor("Nashville").followers === 4000, JSON.stringify(cityFor("Nashville")));
check("London: 1 creator, followers 700", cityFor("London").total === 1 && cityFor("London").followers === 700, JSON.stringify(cityFor("London")));
check("Unknown (no usable place): 1 creator, followers 300", cityFor("Unknown").total === 1 && cityFor("Unknown").followers === 300, JSON.stringify(cityFor("Unknown")));
const ct = (cm.data && cm.data.totals) || {};
check("map totals: 4 creators, followers 5,000, 3 cities, 2 countries (tester 999,999 + fixtures.dev 888,888 never entered)", ct.total === 4 && ct.followers === 5000 && ct.cities === 3 && ct.countries === 2, JSON.stringify(ct));

// ---------- 5: static pins ----------
console.log("Static pins");
const buildJs = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const themeV3 = fs.readFileSync(path.join(root, "public/theme-v3.css"), "utf8");
const routerJs = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
check("BUILD_ID is 2026.12.20-464", buildJs.includes('exports.BUILD_ID = "2026.12.20-464"'));
check("index.html pins carry -434 (6 stamps)", (indexHtml.match(/2026\.12\.16-434/g) || []).length === 6, String((indexHtml.match(/2026\.12\.16-434/g) || []).length));
check("no -433 stamp survives in build.js / index.html", !buildJs.includes("2026.12.16-433") && !indexHtml.includes("2026.12.16-433"));
check("geo row wired in the client (data-ah434 + totals gate)", appJs.includes('data-ah434="totalCities"') && appJs.includes("typeof totals.totalCities === \"number\""));
check("pinned admin header CSS present", themeV3.includes("body.rail-on #toprow { position: sticky; top: 0; z-index: 95;"));
check("geo grid CSS present (two across at every width)", themeV3.includes(".ah288-grid.ah434-geo { grid-template-columns: 1fr 1fr; }"));
check("map toggle wired (cmSetMode434 + segmented buttons)", appJs.includes("function cmSetMode434") && appJs.includes("cm434-segbtn") && appJs.includes("ranked by followers"));
const amrStart = routerJs.indexOf("async function adminMarketRows()");
const amrEnd = routerJs.indexOf("function verifyCountsRecount", amrStart);
const amrBody = routerJs.slice(amrStart, amrEnd);
check("all six business filters in adminMarketRows carry !isTester(u)", (amrBody.match(/role === "business" && u\.status === "approved" && !isTester\(u\)/g) || []).length === 6, String((amrBody.match(/role === "business" && u\.status === "approved" && !isTester\(u\)/g) || []).length));
check("no business filter inside adminMarketRows lacks the tester exclusion", (amrBody.match(/role === "business" && u\.status === "approved"(?! && !isTester)/g) || []).length === 0);
check("demo machinery present in source (DEMO_SCENARIOS + ensureDemoScenario + demo-pattison route)", routerJs.includes("const DEMO_SCENARIOS = [") && routerJs.includes("async function ensureDemoScenario(") && routerJs.includes('"demo-pattison"'));
check("map aggregate sums followers inside the existing pass", routerJs.includes("g.followers += creatorFollowers434") && routerJs.includes("followers: totalFollowers364"));

console.log(`\n${passed} passed, ${failed} failed`);
if (fails.length) console.log("FAILED:", fails.join("; "));
try { server.kill("SIGKILL"); } catch (e) { /* gone */ }
try { fs.unlinkSync(dbPath); } catch (e) { /* gone */ }
process.exit(failed ? 1 : 0);
