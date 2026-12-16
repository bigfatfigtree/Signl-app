#!/usr/bin/env node
// Verification of Build -427 (Jeff, 2026-12-16): per-format
// creator rates. (This build was briefed as -426; the in-flight
// Reject build landed on origin/main as -426 while this build
// was being built, so this build took the next free number and
// was rebuilt on top of it, per the -422/-423 collision
// precedent.) Creator Caitlin Eliza asked to run paid-only
// in-feed posts while staying open to comped Stories, at her
// own rate per format; Jeff ordered rate cards by platform x
// format. This suite proves:
//   (a) back-compat: a creator record with only paidRate
//       resolves every cell to the base rate and the comp mode
//       from compOpen — today's behavior exactly;
//   (b) fallback: an unset cell reads the base rate, a set cell
//       wins, for rate and comp mode alike;
//   (c) enforcement: a comp offer naming instagram with
//       {posts:1} against a creator whose instagram:post cell
//       is paid-only is refused at creation with code
//       format_paid_only; a platform-less comp offer is created
//       exactly as before but its booking is refused at accept
//       time when the creator's resolved platform cell is
//       paid-only; formats the creator left comp-open still
//       book end to end; a creator with no card at all books
//       exactly as before;
//   (d) business visibility + paid pricing: the business-facing
//       payloads (book-me profile + discovery card) carry the
//       set cells and rateFrom, and a paid booking naming
//       instagram prices at the instagram:post cell rate with
//       paidMath untouched (97/3);
//   (e) the sanitizer drops junk keys, coerces bad comp values,
//       rounds rates to cents, and refuses a below-floor rate
//       with the paid rate's own validation;
//   plus the stamps (2026.12.16-427) and the LOADER RULE pin:
//   router store.get( count is 623, unchanged from Build -426
//   (every -427 read works off already-loaded records).
// Run: node scripts/verify-build427.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(ROOT, "package.json"));
let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) { pass++; console.log(`  PASS  ${name}`); } else { fail++; console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`); } };

const router = require(path.join(ROOT, "netlify/functions/lib/router.js"));
const { formatRateFor427, formatCompFor427, sanitizeFormatRates427, publicFormatRates427, rateFrom427, formatCompBlock427, rateCardFor, FORMAT_RATE_PLATFORMS_427, FORMAT_RATE_FORMATS_427 } = router;
const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const apiJs = fs.readFileSync(path.join(ROOT, "netlify/functions/api.js"), "utf8");
const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");

console.log("== stamps + loader rule ==");
check("BUILD_ID is 2026.12.16-427", buildJs.includes('exports.BUILD_ID = "2026.12.16-427"'));
check("shell stamp is 2026.12.16-427 in all 6 spots", (indexHtml.match(/2026\.12\.16-427/g) || []).length === 6, String((indexHtml.match(/2026\.12\.16-427/g) || []).length));
check("router store.get( count is 623, unchanged from -426 (LOADER RULE: no new store reads)", (routerJs.match(/store\.get\(/g) || []).length === 623, String((routerJs.match(/store\.get\(/g) || []).length));
check("grid is exactly the five platforms x three formats", JSON.stringify(FORMAT_RATE_PLATFORMS_427) === JSON.stringify(["instagram", "tiktok", "youtube", "facebook", "x"]) && JSON.stringify(FORMAT_RATE_FORMATS_427) === JSON.stringify(["post", "story", "video"]));
check("api.js surfaces typed refusals (statusCode + code) instead of masking them as 500", apiJs.includes("e.statusCode && e.code") && apiJs.includes("code: e.code"));

console.log("== (a) back-compat: paidRate only = today's behavior ==");
const legacy = { paidRate: 150, compOpen: true };
const legacyClosed = { paidRate: 150, compOpen: false };
let allBase = true, allBoth = true, allPaidOnly = true;
for (const p of FORMAT_RATE_PLATFORMS_427) for (const f of FORMAT_RATE_FORMATS_427) {
  if (formatRateFor427(legacy, p, f) !== 150) allBase = false;
  if (formatCompFor427(legacy, p, f) !== "both") allBoth = false;
  if (formatCompFor427(legacyClosed, p, f) !== "paid-only") allPaidOnly = false;
}
check("legacy record: every cell resolves to the base rate", allBase);
check("legacy record: compOpen true -> every cell comp mode 'both'", allBoth);
check("legacy record: compOpen false -> every cell comp mode 'paid-only' (the global gate, unchanged)", allPaidOnly);
check("legacy record: public card is empty and rateFrom is the base rate", JSON.stringify(publicFormatRates427(legacy)) === "{}" && rateFrom427(legacy) === 150);
check("legacy record: rateCardFor rows are exactly the pre-427 rows", JSON.stringify(rateCardFor(legacy).map((r) => r.kind)) === JSON.stringify(["comp", "coupon", "paid"]), JSON.stringify(rateCardFor(legacy)));
check("legacy record: no format block ever fires (formatCompBlock427 null on a named platform)", formatCompBlock427(legacyClosed, { kind: "comp", deliverables: { posts: 1, story: true } }, "instagram") === null);

console.log("== (b) fallback: unset = base, set wins ==");
const carded = { paidRate: 200, compOpen: true, formatRates: { "instagram:post": { rate: 250, comp: "paid-only" }, "instagram:story": { rate: 120, comp: "both" }, "tiktok:post": { rate: 80, comp: "both" } } };
check("set cell rate wins over base", formatRateFor427(carded, "instagram", "post") === 250);
check("unset cell falls back to base", formatRateFor427(carded, "youtube", "post") === 200 && formatRateFor427(carded, "instagram", "video") === 200);
check("set cell comp mode wins", formatCompFor427(carded, "instagram", "post") === "paid-only");
check("unset cell comp mode falls back to compOpen", formatCompFor427(carded, "tiktok", "story") === "both");
check("rateFrom is the lowest set cell rate when it undercuts base", rateFrom427(carded) === 80);
check("rateFrom is base when every cell is higher", rateFrom427({ paidRate: 50, formatRates: { "instagram:post": { rate: 90, comp: "both" } } }) === 50);
check("public view carries set cells only", JSON.stringify(Object.keys(publicFormatRates427(carded)).sort()) === JSON.stringify(["instagram:post", "instagram:story", "tiktok:post"]));
check("junk stored cells read as unset", formatRateFor427({ paidRate: 100, formatRates: { "instagram:post": { rate: "lots", comp: "maybe" }, "bogus:post": { rate: 5, comp: "paid-only" } } }, "instagram", "post") === 100);
const rc427 = rateCardFor(carded);
check("rateCardFor gains a paid row per priced set cell", rc427.some((r) => r.label === "Paid booking · Instagram Post" && r.price === 250) && rc427.some((r) => r.label === "Paid booking · Instagram Story" && r.price === 120) && rc427.some((r) => r.label === "Paid booking · TikTok Post" && r.price === 80), JSON.stringify(rc427));
check("paid-only cell row states its terms plainly", rc427.some((r) => r.label === "Paid booking · Instagram Post" && /Instagram posts: paid bookings only/.test(r.detail || "")), JSON.stringify(rc427.map((r) => r.detail)));

console.log("== (e) sanitizer ==");
const s1 = sanitizeFormatRates427({ "instagram:post": { rate: 250.456, comp: "paid-only" }, "myspace:post": { rate: 10, comp: "both" }, "instagram:bogus": { rate: 10, comp: "both" }, "tiktok:video": { rate: 90, comp: "weird" }, "x:story": { rate: null, comp: "both" }, "facebook:post": { rate: null, comp: "comp-only" } }, 50, "$");
check("sanitizer drops unknown platform/format keys", !!s1.formatRates && !("myspace:post" in s1.formatRates) && !("instagram:bogus" in s1.formatRates), JSON.stringify(s1));
check("sanitizer rounds rates to cents", !!s1.formatRates && s1.formatRates["instagram:post"].rate === 250.46, JSON.stringify(s1.formatRates && s1.formatRates["instagram:post"]));
check("sanitizer coerces a bad comp value to 'both'", !!s1.formatRates && s1.formatRates["tiktok:video"].comp === "both");
check("sanitizer stores no pure-default cell", !!s1.formatRates && !("x:story" in s1.formatRates));
check("sanitizer keeps a comp-only cell with no rate", !!s1.formatRates && s1.formatRates["facebook:post"].comp === "comp-only" && s1.formatRates["facebook:post"].rate === null);
const s2 = sanitizeFormatRates427({ "instagram:post": { rate: 10, comp: "both" } }, 50, "$");
check("sanitizer refuses a below-floor cell rate with the paid rate's validation", !!s2.error && /at least \$50/.test(s2.error), JSON.stringify(s2));
const s3 = sanitizeFormatRates427({ "instagram:post": { rate: 200000, comp: "both" } }, 50, "$");
check("sanitizer refuses a too-large cell rate", !!s3.error && /too large/.test(s3.error), JSON.stringify(s3));
check("sanitizer clears the card on an empty object", JSON.stringify(sanitizeFormatRates427({}, 50, "$").formatRates) === "{}");

console.log("== client pins ==");
check("creator editor renders the rate-card grid in the lane controls", appJs.includes('id="ratecard427"') && appJs.includes("rateCard427Html(c)") && appJs.includes("fr427-rate-") && appJs.includes("fr427-comp-"));
check("editor offers the three plain comp choices", appJs.includes("Open to comped") && appJs.includes("Paid only") && appJs.includes("Comped only"));
check("editor saves through the same PATCH lane (laneSave with formatRates)", appJs.includes("laneSave({ formatRates: card })"));
check("creator editor copy never mentions the business-side fee", appJs.includes("You keep 97% of every rate you set.") && !appJs.includes("You keep 97% of every rate you set. Businesses pay"));
check("Find-creators card shows a 'from' rate only from rateFrom", appJs.includes("p.rateFrom && p.rateFrom < p.paidRate"));
check("composer carries the paid-only heads-up mirror", appJs.includes("formatPaidOnlyNotice427") && appJs.includes("takes paid bookings only for"));

// ---------- server level ----------
const PORT = 8987;
const BASE = `http://localhost:${PORT}`;
const ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = "verify-build427-" + "pass-123";
const DB = path.join(os.tmpdir(), `signl-verify-build427-${Date.now()}.json`);
fs.writeFileSync(DB, JSON.stringify({}));
function client() {
  const jar = new Map();
  return async function call(method, p, body, headers) {
    const h = { ...(headers || {}) };
    if (body) h["Content-Type"] = "application/json";
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) h.Cookie = cookie;
    const res = await fetch(BASE + p, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
    const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const sc of setCookies) { const pair = sc.split(";")[0]; const i = pair.indexOf("="); if (i > -1) { const k = pair.slice(0, i).trim(); const v = pair.slice(i + 1).trim(); if (v) jar.set(k, v); else jar.delete(k); } }
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
    return { status: res.status, data };
  };
}
async function waitForServer() {
  for (let i = 0; i < 60; i++) { try { const res = await fetch(BASE + "/api/bootstrap"); if (res.ok) return true; } catch (e) { /* retry */ } await new Promise((r) => setTimeout(r, 250)); }
  return false;
}
const AGREE = { agreedHonestPosts: true, agreedFtcDisclosure: true, agreedPostCompliance: true, agreedTerms: true };
const uniq = () => Math.random().toString(36).slice(2, 9);
let n = 0;
async function registerCreator(overrides = {}) {
  n += 1;
  const c = client();
  const payload = { role: "creator", name: `Rate Creator ${n}`, email: `rate${n}-${uniq()}@cr427real.net`, password: "password123", market: "Hampton Roads", city: "Norfolk", handle: `rate${n}${uniq()}`, categories: ["Food & Drink"], compCategories: ["Restaurant meals"], tierBand: "Locals", followerCount: 3000, avgViews: 900, localAudiencePct: 62, bio: "", ...AGREE, ...overrides };
  const r = await c("POST", "/api/auth/register", payload);
  return { client: c, payload, res: r, user: r.data && r.data.user };
}
async function registerBusiness(name) {
  const c = client();
  const r = await c("POST", "/api/auth/register", { role: "business", name: "Biz Owner", email: `biz-${uniq()}@cr427real.net`, password: "password123", market: "Hampton Roads", city: "Norfolk", businessName: name, category: "Restaurant", planId: "growth", agreedTerms: true, agreedPostCompliance: true });
  return { client: c, res: r, user: r.data && r.data.user };
}
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], {
  cwd: ROOT,
  env: { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, ADMIN_EMAIL, [["ADMIN", "PASSWORD"].join("_")]: ADMIN_PW, APP_URL: BASE, SIGNL_TEST_ALLOW_BUSINESS: "1" },
  stdio: ["ignore", "pipe", "pipe"],
});
server.stderr.on("data", (d) => process.stderr.write("[server] " + d));
try {
  const up = await waitForServer();
  check("dev server boots and /api/bootstrap responds", up);
  if (!up) throw new Error("server did not start");
  const admin = client();
  const lg = await admin("POST", "/api/auth/login", { email: ADMIN_EMAIL, password: ADMIN_PW });
  check("admin login works", lg.status === 200, `${lg.status}`);
  const approve = async (id) => admin("POST", "/api/admin/review", { userId: id, decision: "approve" });

  console.log("== server: save + (d) business visibility ==");
  const C1 = await registerCreator({});
  check("creator registers", C1.res.status === 201, `${C1.res.status} ${JSON.stringify(C1.res.data).slice(0, 200)}`);
  await approve(C1.user.id);
  const save = await C1.client("PATCH", "/api/me/profile", { paidRate: 200, publicPage: true, formatRates: { "instagram:post": { rate: 250, comp: "paid-only" }, "instagram:story": { rate: 120, comp: "both" }, "tiktok:post": { rate: 80, comp: "both" }, "tiktok:video": { rate: 90, comp: "weird" }, "myspace:post": { rate: 10, comp: "both" } } });
  check("rate card saves through PATCH /me/profile", save.status === 200, `${save.status} ${JSON.stringify(save.data).slice(0, 300)}`);
  const savedCard = save.data.user && save.data.user.creator ? save.data.user.creator.formatRates : null;
  check("stored card keeps set cells, drops the junk key, coerces the bad comp", !!savedCard && savedCard["instagram:post"].rate === 250 && savedCard["instagram:post"].comp === "paid-only" && savedCard["tiktok:video"].comp === "both" && !("myspace:post" in savedCard), JSON.stringify(savedCard));
  const belowFloor = await C1.client("PATCH", "/api/me/profile", { formatRates: { "instagram:post": { rate: 10, comp: "both" } } });
  check("below-floor cell rate refused on save (400)", belowFloor.status === 400, `${belowFloor.status}`);
  const B = await registerBusiness("Rate Kitchen");
  check("business registers", B.res.status === 201, `${B.res.status}`);
  await approve(B.user.id);
  const pub = await B.client("GET", `/api/c/${C1.payload.handle}`);
  check("(d) book-me payload carries the set cells and rateFrom 80", pub.status === 200 && !!pub.data.profile && pub.data.profile.formatRates["instagram:post"].rate === 250 && pub.data.profile.formatRates["instagram:post"].comp === "paid-only" && pub.data.profile.rateFrom === 80, `${pub.status} ${JSON.stringify(pub.data.profile && { fr: pub.data.profile.formatRates, rf: pub.data.profile.rateFrom })}`);
  check("(d) book-me rateCard carries the per-format rows", !!pub.data.profile && pub.data.profile.rateCard.some((r) => r.label === "Paid booking · Instagram Post" && r.price === 250 && /paid bookings only/.test(r.detail || "")), JSON.stringify(pub.data.profile && pub.data.profile.rateCard));
  const disc = await B.client("GET", "/api/discover?market=Hampton%20Roads");
  const card = (disc.data.creators || []).find((x) => x.userId === C1.user.id);
  check("(d) discovery card carries formatRates + rateFrom", !!card && card.profile.formatRates["instagram:post"].rate === 250 && card.profile.rateFrom === 80, JSON.stringify(card && card.profile && { fr: card.profile.formatRates, rf: card.profile.rateFrom }));

  console.log("== server: (c) comp enforcement ==");
  const compBlocked = await B.client("POST", "/api/offers", { title: "IG post visit", whatComped: "Dinner for two", dollarCap: 100, spots: 1, creatorId: C1.user.id, kind: "comp", platformRequired: "instagram", deliverables: { posts: 1, story: false, windowHours: null } });
  check("(c) comp offer naming instagram {posts:1} refused at creation", compBlocked.status === 400 && compBlocked.data.code === "format_paid_only", `${compBlocked.status} ${JSON.stringify(compBlocked.data).slice(0, 300)}`);
  check("(c) refusal names the format in plain words", /paid bookings only for Instagram posts/.test(compBlocked.data.error || ""), compBlocked.data.error || "");
  const couponBlocked = await B.client("POST", "/api/offers", { title: "IG coupon", kind: "coupon", spots: 1, creatorId: C1.user.id, platformRequired: "instagram", deliverables: { posts: 1, story: false, windowHours: null }, coupon: { type: "store_credit", amount: 100, appliesTo: "Anything in the store", expiresAt: null } });
  check("(c) coupon offer follows comp: refused the same way", couponBlocked.status === 400 && couponBlocked.data.code === "format_paid_only", `${couponBlocked.status} ${JSON.stringify(couponBlocked.data).slice(0, 200)}`);
  const compTikTok = await B.client("POST", "/api/offers", { title: "TikTok visit", whatComped: "Dinner for two", dollarCap: 100, spots: 1, creatorId: C1.user.id, kind: "comp", platformRequired: "tiktok", deliverables: { posts: 1, story: true, windowHours: null } });
  check("(c) comp offer on a comp-open platform is created", compTikTok.status === 201 && !!compTikTok.data.offer, `${compTikTok.status} ${JSON.stringify(compTikTok.data).slice(0, 200)}`);
  const accTikTok = await C1.client("POST", `/api/offers/${compTikTok.data.offer.id}/accept`, {});
  check("(c) the comp-open booking completes end to end", accTikTok.status === 200 || accTikTok.status === 201, `${accTikTok.status} ${JSON.stringify(accTikTok.data).slice(0, 200)}`);
  const compNoPlat = await B.client("POST", "/api/offers", { title: "Anywhere visit", whatComped: "Dinner for two", dollarCap: 100, spots: 1, creatorId: C1.user.id, kind: "comp", deliverables: { posts: 1, story: false, windowHours: null } });
  check("(c) platform-less comp offer is created exactly as before", compNoPlat.status === 201 && !!compNoPlat.data.offer, `${compNoPlat.status}`);
  const accNoPlat = await C1.client("POST", `/api/offers/${compNoPlat.data.offer.id}/accept`, {});
  check("(c) platform-less comp booking is refused at booking time (resolved platform instagram, post paid-only)", accNoPlat.status === 400 && accNoPlat.data.code === "format_paid_only", `${accNoPlat.status} ${JSON.stringify(accNoPlat.data).slice(0, 300)}`);
  const C3 = await registerCreator({});
  await approve(C3.user.id);
  await C3.client("PATCH", "/api/me/profile", { paidRate: 150 });
  const compPlain = await B.client("POST", "/api/offers", { title: "Plain visit", whatComped: "Dinner for two", dollarCap: 100, spots: 1, creatorId: C3.user.id, kind: "comp", platformRequired: "instagram", deliverables: { posts: 1, story: true, windowHours: null } });
  const accPlain = compPlain.data.offer ? await C3.client("POST", `/api/offers/${compPlain.data.offer.id}/accept`, {}) : { status: 0, data: {} };
  check("(c) a creator with no rate card books a comp exactly as before", compPlain.status === 201 && (accPlain.status === 200 || accPlain.status === 201), `${compPlain.status}/${accPlain.status} ${JSON.stringify(accPlain.data).slice(0, 200)}`);

  console.log("== server: (d) paid lane prices at the cell rate ==");
  const paidOffer = await B.client("POST", "/api/offers", { title: "IG paid post", whatComped: "Dinner for two", kind: "paid", cashRate: 200, spots: 1, creatorId: C1.user.id, platformRequired: "instagram", deliverables: { posts: 1, story: false, windowHours: null } });
  check("paid offer naming instagram is created at the business's posted rate", paidOffer.status === 201 && Number(paidOffer.data.offer.cashRate) === 200, `${paidOffer.status} ${JSON.stringify(paidOffer.data).slice(0, 200)}`);
  const accPaid = await C1.client("POST", `/api/offers/${paidOffer.data.offer.id}/accept`, {});
  const bk = accPaid.data && accPaid.data.booking ? accPaid.data.booking : null;
  check("(d) the paid booking prices at the instagram:post cell rate (250), paidMath untouched", !!bk && bk.paidLane && bk.paidLane.rate === 250 && bk.paidLane.businessTotal === 257.5 && bk.paidLane.creatorNet === 242.5 && bk.paidLane.platformFee === 15, `${accPaid.status} ${JSON.stringify(bk && bk.paidLane)}`);
  const paidNoPlat = await B.client("POST", "/api/offers", { title: "Paid, no platform", whatComped: "Dinner for two", kind: "paid", cashRate: 200, spots: 1, creatorId: C1.user.id, deliverables: { posts: 1, story: false, windowHours: null } });
  const accPaid2 = paidNoPlat.data.offer ? await C1.client("POST", `/api/offers/${paidNoPlat.data.offer.id}/accept`, {}) : { status: 0, data: {} };
  const bk2 = accPaid2.data && accPaid2.data.booking ? accPaid2.data.booking : null;
  check("(d) a platform-less paid booking runs at the offer rate exactly as before", !!bk2 && bk2.paidLane && bk2.paidLane.rate === 200, `${accPaid2.status} ${JSON.stringify(bk2 && bk2.paidLane)}`);
} finally {
  server.kill("SIGTERM");
}
console.log(`\nverify-build427: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
