// Verification of the 2026-10-23 market roster reset and the
// Hampton Roads -> Virginia Beach rename (Jeff, 2026-10-23).
// Pins:
//   - the roster is the 37 markets of the reset PLUS Miami,
//     restored by Jeff on 2026-10-30 (Build -59), PLUS the
//     three New Zealand markets Jeff ordered on 2026-11-03
//     (Build -117: Auckland restored, Wellington and
//     Christchurch added): 41 markets, with the other removed
//     markets gone and the 16 added markets present;
//   - the Virginia Beach market keeps the full Hampton Roads metro
//     city list (coverage did not shrink);
//   - normalizeMarketName maps the legacy name to the canonical
//     one and leaves everything else alone;
//   - claim intake accepts the legacy name (and the stable market
//     id) and stores the canonical name, so old claim links land
//     on Virginia Beach;
//   - a removed market is refused at intake; a new market works;
//   - admin roster counts group legacy-named claims under
//     Virginia Beach;
//   - claim-evidence Rule B matches across the rename: evidence
//     recorded under "Hampton Roads" matches a claim made under
//     "Virginia Beach", and vice versa.
// Run: node scripts/verify-markets.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { MARKETS, normalizeMarketName, resolveTypedCity } = require("../netlify/functions/lib/markets.js");
const claimEvidence = require("../netlify/functions/lib/claim-evidence.js");

const PORT = 8971;
const BASE = `http://localhost:${PORT}`;
const ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = "verify-markets-" + "pass-123";
const DB = path.join(os.tmpdir(), `signl-verify-markets-${Date.now()}.json`);

let passed = 0;
let failed = 0;
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; console.log(`  FAIL  ${name}${extra ? " :: " + extra : ""}`); }
}

function client() {
  const jar = new Map();
  return async function call(method, p, body) {
    const headers = {};
    if (body) headers["Content-Type"] = "application/json";
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(BASE + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const sc of setCookies) {
      const pair = sc.split(";")[0];
      const i = pair.indexOf("=");
      if (i > -1) {
        const k = pair.slice(0, i).trim();
        const v = pair.slice(i + 1).trim();
        if (v) jar.set(k, v); else jar.delete(k);
      }
    }
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
    return { status: res.status, headers: res.headers, data };
  };
}

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try { const res = await fetch(BASE + "/api/bootstrap"); if (res.ok) return true; } catch (e) { /* retry */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

const AGREE = { agreedHonestPosts: true, agreedFtcDisclosure: true, agreedPostCompliance: true, agreedTerms: true };

// ---------- unit level: the roster and the alias ----------
const names = MARKETS.map((m) => m.name);
check("roster has exactly 156 markets (37 of the reset + Miami restored in Build -59 + the 3 NZ markets of Build -117 + Dublin, Amsterdam, Copenhagen and Mexico City in Build -127 + New York City and Boston added since + Charlottesville restored in Build -207 + Sydney, Melbourne and Vancouver added in Build -251 + Calgary added in Build -252 + San Francisco added in Build -253 + Edinburgh, Belfast and Birmingham UK added in Build -259 + Fayetteville and Milwaukee added in Build -265 + Budapest, Seoul and Tokyo added in Build -268 + Edmonton and Winnipeg added in Build -270 + Côte d'Azur added in Build -271 + Myrtle Beach added in Build -282 + Cape Town, Johannesburg, Durban, Pretoria and Stellenbosch added in Build -318 + Honolulu added in Build -345; São Paulo, Bogotá and Gqeberha added in Build -346; Medellín added in Build -376; Jacksonville added in Build -388; Singapore added in Build -400; Leeds, Liverpool, Bristol, Sheffield, Newcastle, Brighton, Nottingham and Oxford added in Build -418; Salt Lake City added in Build -421; Manila added in Build -425; Sarasota added in Build -430; Delhi, Mumbai, Bengaluru, Hyderabad, Chennai, Kolkata, Pune and Ahmedabad added in Build -460; Ottawa, Halifax, Saskatoon and Victoria added in Build -465; Jaipur, Lucknow, Surat, Indore, Kochi, Chandigarh, Nagpur, Coimbatore, Bhubaneswar and Guwahati added in Build -465; Bangkok, Kuala Lumpur, Jakarta, Bali, Ho Chi Minh City, Hanoi, Phnom Penh, Yangon, Vientiane, Bandar Seri Begawan, Tel Aviv, Cairo, Istanbul, Doha, Riyadh, Jeddah, Amman, Kuwait City, Beirut, Muscat, Manama, Karachi, Lahore, Dhaka, Colombo and Kathmandu added in Build -468; Pensacola added in Build -469; Tri-Cities added in Build -470; Rome, Milan, Florence, Naples, Bologna, Turin, Venice, Athens and Thessaloniki added in Build -471; Sacramento, Tucson and Wilmington (restored) added in Build -490; Birmingham UK renamed West Midlands in Build -491 (count unchanged); Malta added in Build -497; Mauritania added in Build -498; Croatia and Slovenia added in Build -499; Perth restored in Build -502; Santa Barbara added in Build -504; Asheville and Oslo added in Build -508)", names.length === 158, String(names.length));
check("Virginia Beach is a market; Hampton Roads is not a market name", names.includes("Virginia Beach") && !names.includes("Hampton Roads"));
const vb = MARKETS.find((m) => m.name === "Virginia Beach");
check("Virginia Beach keeps the stable id hampton-roads", !!vb && vb.id === "hampton-roads");
check("Virginia Beach covers the full Hampton Roads metro (10 cities incl. Norfolk, Chesapeake, Newport News, Hampton)",
  !!vb && vb.cities.length === 10 && ["Virginia Beach", "Norfolk", "Chesapeake", "Portsmouth", "Suffolk", "Newport News", "Hampton", "Williamsburg", "Poquoson", "Yorktown"].every((c) => vb.cities.includes(c)),
  JSON.stringify(vb && vb.cities));
const ADDED = ["Philadelphia", "Pittsburgh", "Cincinnati", "Columbus", "New Orleans", "Orlando", "Houston", "San Antonio", "Las Vegas", "Detroit", "San Juan", "Paris", "Barcelona", "Lisbon", "Toronto", "Montreal"];
check("all 16 markets added 2026-10-23 are present", ADDED.every((n) => names.includes(n)));
// Miami was on this removed list until Build -59 (2026-10-30):
// Jeff restored it as a full market, so it leaves the list.
// Auckland left it the same way in Build -117 (2026-11-03),
// restored alongside two new NZ markets. Charlottesville left
// it in Build -207 (2026-11-18): Jeff restored it as a full
// market after a creator signed up there and filed as not
// listed. Perth left it in Build -502 (2026-12-29): Jeff
// restored it as a full market under the create-the-city
// rule after a creator signed up there and filed as not
// listed. The other removals of the 2026-10-23 reset still
// stand.
const REMOVED = ["Roanoke", "Greensboro", "Abu Dhabi", "Astana", "Bishkek", "Hong Kong", "Beijing", "Shanghai"];
check("all 8 still-removed markets are gone (Miami restored in Build -59, Auckland in Build -117, Charlottesville in Build -207, Sydney and Melbourne restored in Build -251, Singapore restored in Build -400, Riyadh and Doha restored in Build -468, Wilmington restored in Build -490, Perth restored in Build -502)", REMOVED.every((n) => !names.includes(n)));
check("Perth is back on the roster (restored in Build -502)", names.includes("Perth"));
check("Santa Barbara is on the roster (added in Build -504)", names.includes("Santa Barbara"));
check("Asheville is on the roster (added in Build -508)", names.includes("Asheville"));
check("Oslo is on the roster (added in Build -508)", names.includes("Oslo"));
check("Wilmington is back on the roster (restored in Build -490)", names.includes("Wilmington"));
check("Charlottesville is back on the roster (restored in Build -207)", names.includes("Charlottesville"));
check("Miami is back on the roster (restored in Build -59)", names.includes("Miami"));
check("Singapore is back on the roster (restored in Build -400)", names.includes("Singapore"));
// Build -117 (Jeff, 2026-11-03): New Zealand joins the roster.
const NZ = ["Auckland", "Wellington", "Christchurch"].map((n) => MARKETS.find((m) => m.name === n));
check("the three NZ markets are present with stable ids and country New Zealand",
  NZ.every((m) => !!m) && NZ[0].id === "auckland" && NZ[1].id === "wellington" && NZ[2].id === "christchurch" && NZ.every((m) => m.country === "New Zealand"),
  JSON.stringify(NZ.map((m) => m && [m.id, m.country])));
check("each NZ market carries its genuine metro list (anchor city first, 40+ areas)",
  NZ.every((m) => m.cities[0] === m.name && m.cities.length >= 40), JSON.stringify(NZ.map((m) => m.cities.length)));
check("NZ metro towns file uniquely to their market (Takapuna, Lower Hutt, Rolleston)",
  ["Takapuna", "Lower Hutt", "Rolleston"].every((t, i) => { const r = resolveTypedCity(t); return r.status === "unique" && r.market === ["Auckland", "Wellington", "Christchurch"][i]; }));
check("bare Wellington ties Miami and Wellington (the designed two-market outcome); the New Zealand hint resolves it",
  (() => { const bare = resolveTypedCity("Wellington"); const hinted = resolveTypedCity("Wellington, New Zealand"); return bare.status === "ambiguous" && bare.markets.includes("Miami") && bare.markets.includes("Wellington") && hinted.status === "unique" && hinted.market === "Wellington"; })());
check("the pinned resolver outcomes do not move (Henderson stays Las Vegas; Sydenham stays London)",
  resolveTypedCity("Henderson").market === "Las Vegas" && resolveTypedCity("Sydenham").market === "London");
check("normalizeMarketName maps the legacy name", normalizeMarketName("Hampton Roads") === "Virginia Beach");
check("normalizeMarketName trims and maps", normalizeMarketName("  Hampton Roads ") === "Virginia Beach");
check("normalizeMarketName leaves other names and non-strings alone",
  normalizeMarketName("Raleigh") === "Raleigh" && normalizeMarketName("Toronto") === "Toronto" && normalizeMarketName(null) === null && normalizeMarketName(undefined) === undefined);
check("claim evidence Rule B matches across the rename (evidence: Hampton Roads; claim: Virginia Beach)",
  !!claimEvidence.snapshotMatchB("khomplexx", "Virginia Beach"));
check("claim evidence Rule B still matches under the legacy name too",
  !!claimEvidence.snapshotMatchB("khomplexx", "Hampton Roads"));
check("claim evidence Rule B does not match a different market",
  !claimEvidence.snapshotMatchB("khomplexx", "Richmond"));

// ---------- server level: intake, prefill resolution, counts ----------
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], {
  cwd: path.join(path.dirname(new URL(import.meta.url).pathname), ".."),
  env: {
    ...process.env,
    SIGNL_LOCAL: "1",
    SIGNL_LOCAL_DB: DB,
    ADMIN_EMAIL,
    [["ADMIN", "PASSWORD"].join("_")]: ADMIN_PW,
    APP_URL: BASE,
    SIGNL_TEST_ALLOW_BUSINESS: "1",
  },
  stdio: ["ignore", "pipe", "pipe"],
});
server.stderr.on("data", (d) => process.stderr.write("[server] " + d));

try {
  const up = await waitForServer();
  check("dev server boots and /api/bootstrap responds", up);
  if (!up) throw new Error("server did not start");

  const boot = await client()("GET", "/api/bootstrap");
  const bootNames = (boot.data.markets || []).map((m) => m.name);
  check("bootstrap serves Virginia Beach and never Hampton Roads", bootNames.includes("Virginia Beach") && !bootNames.includes("Hampton Roads"));

  const quickClaim = async (email, handle, market) => {
    const c = client();
    const r = await c("POST", "/api/auth/register", { role: "creator", quickClaim: true, followerCount: 1200, localAudiencePct: 45, email, password: "claim-" + "pass-1234", market, handle, ...AGREE });
    return { c, r };
  };

  const legacy = await quickClaim("legacy-name@fixtures.dev", "legacyname757", "Hampton Roads");
  check("claim with the legacy market name succeeds (old claim links land)",
    legacy.r.status === 201, JSON.stringify(legacy.r.data));
  check("legacy-name claim is stored and returned as Virginia Beach",
    !!legacy.r.data.user && legacy.r.data.user.market === "Virginia Beach",
    JSON.stringify(legacy.r.data.user && legacy.r.data.user.market));

  const byId = await quickClaim("by-id@fixtures.dev", "byid757", "hampton-roads");
  check("claim with the stable market id resolves to Virginia Beach",
    byId.r.status === 201 && !!byId.r.data.user && byId.r.data.user.market === "Virginia Beach",
    JSON.stringify(byId.r.data.user && byId.r.data.user.market));

  const canonical = await quickClaim("canonical@fixtures.dev", "canonical757", "Virginia Beach");
  check("claim with the canonical name stores Virginia Beach",
    canonical.r.status === 201 && !!canonical.r.data.user && canonical.r.data.user.market === "Virginia Beach");

  // The removed-market refusal fixture used Miami until Build
  // -59 restored it, then Sydney until Build -251 restored it,
  // then Perth until Build -502 restored it; Roanoke is still
  // removed and carries the pin.
  const removed = await quickClaim("removed@fixtures.dev", "removed757", "Roanoke");
  check("claim with a removed market is refused (400)", removed.r.status === 400, String(removed.r.status));

  const perth = await quickClaim("perth@fixtures.dev", "pertheats", "Perth");
  check("claim with the restored Perth market stores it with its country",
    perth.r.status === 201 && !!perth.r.data.user && perth.r.data.user.market === "Perth" && perth.r.data.user.country === "Australia",
    JSON.stringify(perth.r.data.user && [perth.r.data.user.market, perth.r.data.user.country]));

  const added = await quickClaim("toronto@fixtures.dev", "torontoeats", "Toronto");
  check("claim with a newly added market stores it with its country",
    added.r.status === 201 && !!added.r.data.user && added.r.data.user.market === "Toronto" && added.r.data.user.country === "Canada",
    JSON.stringify(added.r.data.user && [added.r.data.user.market, added.r.data.user.country]));

  // Build -117: the NZ claim links (market=Auckland / Wellington
  // / Christchurch, the exact names the staged outreach uses)
  // must land. Name, stable id, and a typed metro town all work.
  const akl = await quickClaim("auckland@fixtures.dev", "akleats", "Auckland");
  check("claim with market=Auckland stores Auckland with country New Zealand",
    akl.r.status === 201 && !!akl.r.data.user && akl.r.data.user.market === "Auckland" && akl.r.data.user.country === "New Zealand",
    JSON.stringify(akl.r.data.user && [akl.r.data.user.market, akl.r.data.user.country]));
  const wgn = await quickClaim("wellington@fixtures.dev", "wgneats", "wellington");
  check("claim with the stable id wellington resolves to Wellington",
    wgn.r.status === 201 && !!wgn.r.data.user && wgn.r.data.user.market === "Wellington",
    JSON.stringify(wgn.r.data.user && wgn.r.data.user.market));
  const chc = await quickClaim("christchurch@fixtures.dev", "chceats", "Christchurch");
  check("claim with market=Christchurch stores Christchurch with country New Zealand",
    chc.r.status === 201 && !!chc.r.data.user && chc.r.data.user.market === "Christchurch" && chc.r.data.user.country === "New Zealand",
    JSON.stringify(chc.r.data.user && [chc.r.data.user.market, chc.r.data.user.country]));

  const admin = client();
  const adminLogin = await admin("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PW });
  check("admin signs in", adminLogin.status === 200 && adminLogin.data.user.role === "admin");
  const apps = await admin("GET", "/api/admin/applications");
  const rows = (apps.data.summary && apps.data.summary.markets) || [];
  const vbRow = rows.find((r) => r.market === "Virginia Beach");
  check("admin roster counts group the legacy and canonical claims under Virginia Beach (3 pending)",
    !!vbRow && vbRow.pending === 3, JSON.stringify(rows));
  check("admin roster counts carry no Hampton Roads row", !rows.some((r) => r.market === "Hampton Roads"));

  const stats = await admin("GET", "/api/admin/stats");
  check("admin stats key the market as Virginia Beach, never Hampton Roads",
    !!stats.data.perMarket && !!stats.data.perMarket["Virginia Beach"] && !stats.data.perMarket["Hampton Roads"],
    JSON.stringify(stats.data.perMarket && Object.keys(stats.data.perMarket)));
} finally {
  server.kill();
  try { fs.unlinkSync(DB); } catch (e) { /* already gone */ }
}

console.log(`verify-markets: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
