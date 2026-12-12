#!/usr/bin/env node
// verify-build332.mjs — Build -332: Street Bundle.
// Seller-activated pooled buy: a seller (partner / admin /
// biz-dev seat) bundles 2+ same-market businesses with one
// creator for one tour day; the creator's rate splits across
// the businesses (equal by default, seller-adjustable before
// activation, cent-exact); activation mints one paid booking
// per stop through createBookingForOffer (share + 3% from the
// business, 97% of the share to the creator); the business
// side is ONE dashboard card and the creator side is ONE
// itinerary card.
//
// Proven here:
//   A. Source pins: lib, routes, views, client cards, stamp.
//   B. Lib math: equal split cent-exact, custom split rules.
//   C. Behavioral (fixture store, real handler): seller-only
//      writes, market rule, share adjust + lock, activation
//      money, scoped reads for business and creator, the
//      report link landing on the business card after a post.
// Run: node scripts/verify-build332.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build332-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!332";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const { handler } = require("../netlify/functions/api.js");
const sb = require("../netlify/functions/lib/street-bundle.js");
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
const libSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/street-bundle.js"), "utf8");
check("lib: split, math, and the three views exported",
  typeof sb.splitShares332 === "function" && typeof sb.shareMath332 === "function"
  && typeof sb.businessCard332 === "function" && typeof sb.itinerary332 === "function" && typeof sb.sellerView332 === "function");
check("router: lib required + seller gate is partner/admin/bdevrep point read",
  routerSrc.includes('require("./street-bundle")') && routerSrc.includes("async function isSeller332")
  && routerSrc.includes("store.get(`bdevrep:${user.id}`)"));
check("router: bundles routes present (create, shares, activate, options)",
  routerSrc.includes('seg[0] === "bundles"') && routerSrc.includes('seg[1] === "options"')
  && routerSrc.includes('seg[2] === "activate"') && routerSrc.includes('method === "PATCH"'));
check("router: activation reuses createBookingForOffer via street_bundle",
  routerSrc.includes('createBookingForOffer({ offer, creator, via: "street_bundle" })'));
check("router: bookings stamped with bundleId, bundleStop, bundleShare",
  routerSrc.includes("booking.bundleId = bundle.id") && routerSrc.includes("booking.bundleStop = i + 1") && routerSrc.includes("booking.bundleShare = stop.share"));
check("router: business home carries exactly one streetBundle field",
  (routerSrc.match(/streetBundle: streetBundleCard332/g) || []).length === 1);
check("client: business card renders from d.streetBundle exactly once on Home",
  (appJs.match(/streetBundleBizCard332\(d\.streetBundle\)/g) || []).length === 1);
check("client: creator itinerary renders on My Visits from bookings",
  appJs.includes("streetBundleItineraryHtml332(bookings)"));
check("client: seller builder lives on the partner home",
  appJs.includes("streetBundleSellerCard332Html()") && appJs.includes("sb332RenderSeller()") && appJs.includes('api("POST", "/bundles"'));
check("client: no new business tab for street bundles",
  !appJs.includes('"Street bundle",') && !/PARTNER_TABS\s*=/.test(appJs.slice(appJs.indexOf("streetBundleBizCard332"), appJs.indexOf("streetBundleBizCard332") + 10)));
check("build stamp is 2026.12.12-332 in both homes",
  fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8").includes('BUILD_ID = "2026.12.12-332"')
  && fs.readFileSync(path.join(root, "public/index.html"), "utf8").includes("__SIGNL_BUILD__ = \"2026.12.12-332\""));
check("no em dashes in the -332 lib", !libSrc.includes("—"));

// --- B: lib math ----------------------------------------------
console.log("== B: lib math ==");
const eq = sb.splitShares332(300, ["a", "b", "c"]);
check("equal split 300 over 3 = 100 each, sums to rate", !eq.error && eq.shares.every((s) => s.share === 100) && eq.shares.reduce((s, x) => s + x.share, 0) === 300, JSON.stringify(eq));
const odd = sb.splitShares332(100, ["a", "b", "c"]);
check("equal split 100 over 3 is cent-exact (33.34/33.33/33.33, sum 100)",
  !odd.error && odd.shares.map((s) => s.share).join(",") === "33.34,33.33,33.33" && Math.round(odd.shares.reduce((s, x) => s + x.share, 0) * 100) === 10000, JSON.stringify(odd));
const custom = sb.splitShares332(300, ["a", "b", "c"], { a: 150, b: 90, c: 60 });
check("custom split honored when it sums to the rate", !custom.error && custom.shares.map((s) => s.share).join(",") === "150,90,60");
check("custom split refused when it does not sum to the rate", !!sb.splitShares332(300, ["a", "b", "c"], { a: 150, b: 90, c: 50 }).error);
check("custom split refused with a missing share", !!sb.splitShares332(300, ["a", "b", "c"], { a: 150, b: 150 }).error);
check("one business is not a bundle", !!sb.splitShares332(300, ["a"]).error);
const m150 = sb.shareMath332(150);
check("share math mirrors paidMath (150 -> pays 154.50, creator 145.50, fee 9)",
  m150.businessTotal === 154.5 && m150.creatorNet === 145.5 && m150.platformFee === 9, JSON.stringify(m150));
const card = sb.businessCard332({ id: "bd1", creatorName: "Maya", visitDate: "2026-12-20", stops: [{ businessId: "b1", share: 150 }, { businessId: "b2", share: 150 }] }, { id: "bk1", businessId: "b1", status: "booked" }, null);
check("business card view carries only that business's share (no stops list)",
  card && card.share === 150 && card.businessTotal === 154.5 && !("stops" in card) && card.reportUrl === null, JSON.stringify(card));
const cardPost = sb.businessCard332({ id: "bd1", creatorName: "Maya", visitDate: "2026-12-20", stops: [{ businessId: "b1", share: 150 }] }, { id: "bk1", businessId: "b1", status: "redeemed" }, { reportToken: "tok123", url: "https://www.instagram.com/reel/x/" });
check("business card gains the report link once a post with a token exists", cardPost.reportUrl === "/report/tok123", JSON.stringify(cardPost));

// --- C: behavioral --------------------------------------------
console.log("== C: behavioral (fixture store, real handler) ==");
const PW = "BundleProof!332";
const { salt, hash } = auth.hashPassword(PW);
const nowIso = new Date().toISOString();
await store.set("config:markets", { flags: { "Virginia Beach": true } });
async function seedUser(rec) {
  await store.set(`email:${rec.email}`, { userId: rec.id });
  await store.set(`user:${rec.id}`, { passwordHash: hash, passwordSalt: salt, status: "approved", createdAt: nowIso, updatedAt: nowIso, ...rec });
}
await seedUser({ id: "seller-332", role: "partner", name: "Pat Seller", email: "seller@proof.test", market: "Virginia Beach", partner: { name: "Proof Media", code: "PROOF332", type: "media", markets: ["Virginia Beach"], status: "active", agreementStatus: "signed", demo: false } });
await seedUser({ id: "seller2-332", role: "partner", name: "Other Seller", email: "seller2@proof.test", market: "Virginia Beach", partner: { name: "Other Media", code: "OTHER332", type: "media", markets: ["Virginia Beach"], status: "active", agreementStatus: "signed", demo: false } });
await seedUser({ id: "creator-332", role: "creator", name: "Maya Reyes", email: "maya@proof.test", market: "Virginia Beach", city: "Virginia Beach", creator: { handle: "mayabites757", categories: ["Food & Drink"], bio: "VB food creator.", followerCount: 12000, audienceStack: { instagram: 12000 }, totalAudience: 12000, localAudiencePct: 62, paidRate: 300, profileComplete: true, publicPage: true } });
const bizSeed = (id, name, market) => seedUser({ id, role: "business", name, email: `${id}@proof.test`, market: market || "Virginia Beach", city: "Virginia Beach", business: { businessName: name, category: "Food & Drink", plan: "self-service", accessState: "active" } });
await bizSeed("biz1-332", "Bella Notte");
await bizSeed("biz2-332", "Coastal Tacos");
await bizSeed("biz3-332", "Harbor Bakery");
await bizSeed("biz4-332", "Nashville Hot", "Nashville");

function makeClient() {
  const jar = new Map();
  return async function api(method, p, body) {
    const headers = { "Content-Type": "application/json" };
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const url = new URL(p, "http://localhost");
    const res = await handler({ httpMethod: method, path: url.pathname, headers, queryStringParameters: Object.fromEntries(url.searchParams.entries()), body: body === undefined ? null : JSON.stringify(body), isBase64Encoded: false });
    const sc = res.headers && (res.headers["Set-Cookie"] || res.headers["set-cookie"]);
    if (sc) for (const piece of String(sc).split(/,(?=[^;]+=)/)) { const mm = piece.trim().match(/^([^=]+)=([^;]*)/); if (mm) { if (mm[2]) jar.set(mm[1], mm[2]); else jar.delete(mm[1]); } }
    let data = null;
    try { data = JSON.parse(res.body); } catch (e) { data = res.body; }
    return { status: res.statusCode, data };
  };
}
async function login(email) {
  const c = makeClient();
  const r = await c("POST", "/api/auth/login", { email, password: PW });
  if (r.status !== 200) throw new Error(`login ${email} -> ${r.status} ${JSON.stringify(r.data).slice(0, 200)}`);
  return c;
}
const seller = await login("seller@proof.test");
const seller2 = await login("seller2@proof.test");
const biz1 = await login("biz1-332@proof.test");
const creatorC = await login("maya@proof.test");

const FUTURE = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
let r = await biz1("POST", "/api/bundles", { creatorId: "creator-332", businessIds: ["biz1-332", "biz2-332"], visitDate: FUTURE });
check("business cannot create a bundle (seller-activated only)", r.status === 403, `${r.status} ${JSON.stringify(r.data).slice(0, 160)}`);
r = await creatorC("POST", "/api/bundles", { creatorId: "creator-332", businessIds: ["biz1-332", "biz2-332"], visitDate: FUTURE });
check("creator cannot create a bundle either", r.status === 403, `${r.status}`);
r = await biz1("GET", "/api/bundles/options");
check("business cannot read seller options", r.status === 403, `${r.status}`);
r = await seller("GET", "/api/bundles/options");
check("seller options list the fixture businesses and the priced creator",
  r.status === 200 && r.data.businesses.some((b) => b.id === "biz1-332") && r.data.creators.some((c) => c.id === "creator-332" && c.paidRate === 300), JSON.stringify(r.data).slice(0, 200));
r = await seller("POST", "/api/bundles", { creatorId: "creator-332", businessIds: ["biz1-332"], visitDate: FUTURE });
check("one business is refused", r.status === 400, `${r.status} ${JSON.stringify(r.data).slice(0, 160)}`);
r = await seller("POST", "/api/bundles", { creatorId: "creator-332", businessIds: ["biz1-332", "biz4-332"], visitDate: FUTURE });
check("cross-market business is refused (one tour, one market)", r.status === 400 && /market/i.test(r.data.error || ""), `${r.status} ${JSON.stringify(r.data).slice(0, 200)}`);
r = await seller("POST", "/api/bundles", { creatorId: "creator-332", businessIds: ["biz1-332", "biz2-332", "biz3-332"], visitDate: FUTURE, shares: { "biz1-332": 100, "biz2-332": 100, "biz3-332": 50 } });
check("create with shares that do not sum to the rate is refused", r.status === 400, `${r.status} ${JSON.stringify(r.data).slice(0, 200)}`);
r = await seller("POST", "/api/bundles", { creatorId: "creator-332", businessIds: ["biz1-332", "biz2-332", "biz3-332"], visitDate: FUTURE });
check("seller creates a draft bundle, equal split 100/100/100 of the $300 rate",
  r.status === 201 && r.data.bundle.status === "draft" && r.data.bundle.stops.map((s) => s.share).join(",") === "100,100,100" && r.data.bundle.rate === 300, `${r.status} ${JSON.stringify(r.data).slice(0, 300)}`);
const bundleId = r.data.bundle.id;
r = await seller2("PATCH", `/api/bundles/${bundleId}`, { shares: { "biz1-332": 150, "biz2-332": 90, "biz3-332": 60 } });
check("a different seller cannot adjust the shares", r.status === 403, `${r.status}`);
r = await seller("PATCH", `/api/bundles/${bundleId}`, { shares: { "biz1-332": 150, "biz2-332": 90, "biz3-332": 60 } });
check("the building seller adjusts shares before activation (150/90/60)",
  r.status === 200 && r.data.bundle.stops.map((s) => s.share).join(",") === "150,90,60", `${r.status} ${JSON.stringify(r.data).slice(0, 300)}`);
r = await seller2("POST", `/api/bundles/${bundleId}/activate`, {});
check("a different seller cannot activate it", r.status === 403, `${r.status}`);
r = await seller("POST", `/api/bundles/${bundleId}/activate`, {});
check("activation succeeds and totals follow the paid lane (pays 309, creator keeps 291)",
  r.status === 200 && r.data.bundle.status === "active" && r.data.bundle.businessTotal === 309 && r.data.bundle.creatorNet === 291 && r.data.bundle.rate === 300,
  `${r.status} ${JSON.stringify(r.data).slice(0, 300)}`);
const bookingIds = r.data.bundle.stops.map((s) => s.bookingId);
check("every stop has its own booking", bookingIds.every(Boolean) && new Set(bookingIds).size === 3, JSON.stringify(bookingIds));
const bookings = [];
for (const id of bookingIds) bookings.push(await store.get(`booking:${id}`));
check("bookings are paid bookings linked by bundleId with stop order and shares",
  bookings.every((b) => b && b.bundleId === bundleId && b.kind === "paid" && b.paidLane)
  && bookings.map((b) => b.bundleStop).join(",") === "1,2,3"
  && bookings.map((b) => b.bundleShare).join(",") === "150,90,60", JSON.stringify(bookings.map((b) => b && [b.bundleStop, b.bundleShare])));
check("each booking's paidLane is paidMath of its share (150->154.50/145.50, 90->92.70/87.30, 60->61.80/58.20)",
  bookings[0].paidLane.businessTotal === 154.5 && bookings[0].paidLane.creatorNet === 145.5
  && bookings[1].paidLane.businessTotal === 92.7 && bookings[1].paidLane.creatorNet === 87.3
  && bookings[2].paidLane.businessTotal === 61.8 && bookings[2].paidLane.creatorNet === 58.2,
  JSON.stringify(bookings.map((b) => b.paidLane)));
check("creator nets sum to 97% of the $300 rate (291) and business totals to 309",
  Math.round(bookings.reduce((s, b) => s + b.paidLane.creatorNet, 0) * 100) === 29100
  && Math.round(bookings.reduce((s, b) => s + b.paidLane.businessTotal, 0) * 100) === 30900);
check("each booking runs on the tour date (visitDate + redeemBy end of day)",
  bookings.every((b) => b.visitDate === FUTURE && String(b.redeemBy).startsWith(FUTURE)), JSON.stringify(bookings.map((b) => [b.visitDate, b.redeemBy])));
const bundleRec = await store.get(`bundle:${bundleId}`);
check("bundle record shape: stops carry offerId + bookingId after activation",
  bundleRec && bundleRec.status === "active" && bundleRec.stops.every((s) => s.offerId && s.bookingId), JSON.stringify(bundleRec && bundleRec.stops));
r = await seller("POST", `/api/bundles/${bundleId}/activate`, {});
check("double activation is refused", r.status === 409, `${r.status}`);
r = await seller("PATCH", `/api/bundles/${bundleId}`, { shares: { "biz1-332": 100, "biz2-332": 100, "biz3-332": 100 } });
check("shares lock after activation", r.status === 409, `${r.status}`);

// Scoped reads
r = await biz1("GET", "/api/me/business-home");
const cardApi = r.data && r.data.streetBundle;
check("business home carries the ONE street bundle card with biz1's own share only",
  r.status === 200 && !!cardApi && cardApi.share === 150 && cardApi.businessTotal === 154.5 && cardApi.reportUrl === null && !("stops" in cardApi),
  `${r.status} ${JSON.stringify(cardApi)}`);
check("business home payload never names another stop's share",
  !JSON.stringify(r.data).includes("\"share\":90") && !JSON.stringify(r.data).includes("\"share\":60"), "");
r = await biz1("GET", `/api/bundles/${bundleId}`);
check("business bundle read is the card view, not the bundle",
  r.status === 200 && r.data.bundle.kind === "street_bundle" && r.data.bundle.share === 150 && !("stops" in r.data.bundle), JSON.stringify(r.data).slice(0, 240));
r = await creatorC("GET", `/api/bundles/${bundleId}`);
check("creator bundle read is ONE itinerary with ordered stops and the $291 day total",
  r.status === 200 && r.data.bundle.kind === "street_bundle" && r.data.bundle.stops.map((s) => s.stop).join(",") === "1,2,3"
  && r.data.bundle.stops.map((s) => s.businessName).join("|") === "Bella Notte|Coastal Tacos|Harbor Bakery"
  && r.data.bundle.creatorNet === 291 && r.data.bundle.totalRate === 300, JSON.stringify(r.data).slice(0, 300));
r = await creatorC("GET", "/api/bookings");
check("creator bookings carry the bundle link and a code per stop",
  r.status === 200 && (r.data.bookings || []).filter((b) => b.bundleId === bundleId).length === 3
  && (r.data.bookings || []).filter((b) => b.bundleId === bundleId).every((b) => !!b.code), `${r.status}`);
r = await seller2("GET", `/api/bundles/${bundleId}`);
check("an unrelated seller cannot read the bundle", r.status === 404, `${r.status}`);

// Report link lands after the visit + post (existing lanes only)
const bk1 = bookings[0];
r = await biz1("POST", `/api/bookings/${bk1.id}/confirm`, {});
check("business confirms the tour visit through the existing confirm lane", r.status === 200 && !!r.data.booking.redeemedAt, `${r.status} ${JSON.stringify(r.data).slice(0, 200)}`);
r = await creatorC("POST", "/api/posts", { bookingId: bk1.id, url: "https://www.instagram.com/reel/BUNDLE332/" });
check("creator posts through the existing post lane", r.status === 201 || r.status === 200, `${r.status} ${JSON.stringify(r.data).slice(0, 240)}`);
r = await biz1("GET", "/api/me/business-home");
check("after the post, the business card carries its own campaign report link",
  r.status === 200 && !!r.data.streetBundle.reportUrl && r.data.streetBundle.reportUrl.startsWith("/report/"),
  JSON.stringify(r.data && r.data.streetBundle));

console.log(`\nverify-build332: ${passed} passed, ${failed} failed`);
if (failures.length) console.log("failures:", failures.join(" | "));
process.exit(failed ? 1 : 0);
