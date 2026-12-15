#!/usr/bin/env node
// verify-selfmatch.mjs — No-self-matching rule (Jeff, 2026-12-14).
// A person/company holding more than one Magpie account must NEVER
// be matched to themselves, platform-wide, checked on identity
// (same record, linked sibling, same email), not just the login.
//
// This promotes the SELF-MATCH-REVIEW.md §4 scratch exercise into a
// standing suite: a local dual pair (creator cr-self ⇄ business
// biz-self, same email, mutual linkedAccountId, both approved,
// creator profile-complete), an unrelated control creator and
// control business, a managed dual pair for the manager gate, and a
// national dual pair (verified/active brand ⇄ creator sibling, one
// open campaign). Asserts: discovery/feed/board exclude self; deal
// create, direct offer create, rebook, apply, direct accept,
// applicant select, manager approve, national raise/pick/book-set/
// shortlist all REFUSE self; no booking is created for a self pair;
// no affiliate fulfillment/code is minted on a self-pick; and every
// control flow still succeeds.
//
// Run: node scripts/verify-selfmatch.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DB_PATH = path.join(os.tmpdir(), `signl-verify-selfmatch-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.SIGNL_TEST_ALLOW_BUSINESS = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!386sm";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
for (const k of ["SIG_AI_API_KEY", "SIG_AI_BASE_URL", "OPENAI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY"]) delete process.env[k];
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const { CREATOR_CATEGORIES } = require("../netlify/functions/lib/markets.js");
const { handler: apiHandler } = require("../netlify/functions/api.js");

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

// --- source pins -------------------------------------------------
console.log("== A: source pins ==");
const routerSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const natSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/national.js"), "utf8");
check("helper selfFamilyIds lives beside linkedSiblingOf in router.js",
  routerSrc.indexOf("async function selfFamilyIds") > routerSrc.indexOf("async function linkedSiblingOf")
  && routerSrc.indexOf("async function selfFamilyIds") < routerSrc.indexOf("async function withLinkedSide") + 400);
check("helper is a no-op for non-creator/non-business viewers (admin/preview/demo safe)",
  routerSrc.slice(routerSrc.indexOf("async function selfFamilyIds"), routerSrc.indexOf("async function selfFamilyIds") + 500).includes('"__preview__"'));
check("discoverCards drops the viewer family", routerSrc.includes("selfFamilyIds(viewer, users"));
check("fanoutOpenOffer uses the family check, not the dead id check",
  routerSrc.slice(routerSrc.indexOf("async function fanoutOpenOffer"), routerSrc.indexOf("async function fanoutOpenOffer") + 1600).includes("selfFamilyIds(business")
  && !routerSrc.slice(routerSrc.indexOf("async function fanoutOpenOffer"), routerSrc.indexOf("async function fanoutOpenOffer") + 1600).includes("u.id !== offer.businessId"));
check("national threads family sets via deps (creatorSelfFamily / buyerSelfFamily)",
  natSrc.includes("deps.creatorSelfFamily") && natSrc.includes("deps.buyerSelfFamily") && routerSrc.includes("selfFamilyIds,"));
check("stamp untouched (2026.12.15-398)",
  fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8").includes('exports.BUILD_ID = "2026.12.15-398"'));

// --- seed ---------------------------------------------------------
const NOW = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const PW = "FixturePass!386sm";
const pw = () => { const { salt, hash } = auth.hashPassword(PW); return { passwordSalt: salt, passwordHash: hash }; };
const cats = CREATOR_CATEGORIES.slice(0, 3);
function creatorRec(id, email, name, handle, extra = {}) {
  return {
    id, role: "creator", name, email, ...pw(),
    status: "approved", market: "Miami", city: "Miami", country: "United States",
    createdAt: iso(NOW - 30 * 86400000), updatedAt: iso(NOW - 86400000),
    creator: {
      handle, categories: cats, compCategories: [], bio: "Miami food and wellness.", pitchLine: "Honest takes.",
      followerCount: 30000, audienceStack: { instagram: 30000, youtube: 5000 }, totalAudience: 35000,
      localAudiencePct: 40, localAudienceSource: "Self-reported", localAudienceAsOf: iso(NOW - 3 * 86400000),
      audienceMarkets: [{ market: "Miami", pct: 40, active: true }], platformLocalPct: { instagram: 40 },
      compOpen: true, couponOpen: true, paidRate: 200, affiliateOpen: true, charter: true,
      agreedHonestPosts: true, agreedFtcDisclosure: true, agreedPostCompliance: true, agreedAt: iso(NOW - 10 * 86400000),
      ...(extra.creator || {}),
    },
    ...(extra.top || {}),
  };
}
function bizRec(id, email, name, businessName, extra = {}) {
  return {
    id, role: "business", name, email, ...pw(),
    status: "approved", market: "Miami", city: "Miami", country: "United States",
    createdAt: iso(NOW - 20 * 86400000), updatedAt: iso(NOW - 86400000),
    business: {
      scope: "market", businessName, brandName: businessName, category: "Restaurants",
      website: "https://example.com", logoUrl: "/assets/logo.png", about: "A Miami business.",
      verifiedAt: iso(NOW - 10 * 86400000), accessState: "active", planId: "growth", plan: "Growth",
      ...(extra.business || {}),
    },
    ...(extra.top || {}),
  };
}
async function seedUser(rec) { await store.set(`user:${rec.id}`, rec); await store.set(`email:${String(rec.email).toLowerCase()}`, { userId: rec.id }); }

await store.set("config:markets", { flags: {} });
await store.set("config:nationalPublishGate", { hold: false, state: "off", updatedAt: iso(NOW), updatedBy: "verify-selfmatch" });

// Local dual pair (same person, two records, mutual link, same email)
await seedUser(creatorRec("cr-self", "self@example.test", "Sam Self", "samself", { top: { linkedAccountId: "biz-self" } }));
await seedUser(bizRec("biz-self", "self@example.test", "Sam Self", "Self Eats", { top: { linkedAccountId: "cr-self" } }));
// Controls
await seedUser(creatorRec("cr-control", "control@example.test", "Cory Control", "corycontrol"));
await seedUser(bizRec("biz-control", "otherbiz@example.test", "Olive Other", "Other Eats"));
// Managed dual pair (creator runs under a manager; business is the sibling)
await seedUser(creatorRec("cr-mgr", "mgrpair@example.test", "Manny Managed", "mannymanaged", { top: { linkedAccountId: "biz-mgr" }, creator: { managerId: "mgr-1", managerMode: "full" } }));
await seedUser(bizRec("biz-mgr", "mgrpair@example.test", "Manny Managed", "Managed Eats", { top: { linkedAccountId: "cr-mgr" } }));
await seedUser({ id: "mgr-1", role: "manager", name: "Mgr One", email: "mgr1@example.test", ...pw(), status: "approved", market: "Miami", city: "Miami", createdAt: iso(NOW - 20 * 86400000), updatedAt: iso(NOW) });
// National dual pair (verified/active national brand ⇄ creator sibling)
await seedUser(creatorRec("ncr-self", "natself@example.test", "Nat Self", "natself", { top: { linkedAccountId: "brand-self" } }));
await seedUser(bizRec("brand-self", "natself@example.test", "Nat Self", "Self Brand Inc", { top: { linkedAccountId: "ncr-self" }, business: { scope: "national", focusMarkets: ["Miami"] } }));
{ const b = await store.get("user:brand-self"); b.market = "National"; b.city = ""; await store.set("user:brand-self", b); }
await seedUser(creatorRec("ncr-control", "natcontrol@example.test", "Nia Natcontrol", "nianatcontrol"));

// Seeded open offer from the self business (3 days old: past the
// Charter early-access window) + a direct offer to the managed
// creator from her own business.
function offerRec(id, businessId, businessName, extra = {}) {
  return {
    id, businessId, businessName, market: "Miami", category: "Restaurants", categories: cats,
    lane: "open", kind: "comp", covers: 2, dollarCap: 500, title: "Dinner for two, on us",
    whatComped: "Dinner for two: two mains and drinks", includes: "Two mains", experience: "",
    spots: 3, status: "open", creatorId: null,
    createdAt: iso(NOW - 3 * 86400000), publishedAt: iso(NOW - 3 * 86400000), updatedAt: iso(NOW - 3 * 86400000),
    ...extra,
  };
}
await store.set("offer:of-self-open", offerRec("of-self-open", "biz-self", "Self Eats"));
await store.set("offer:of-mgr-self", offerRec("of-mgr-self", "biz-mgr", "Managed Eats", { lane: "direct", creatorId: "cr-mgr" }));
await store.set("offer:of-mgr-control", offerRec("of-mgr-control", "biz-control", "Other Eats", { lane: "direct", creatorId: "cr-mgr" }));

// --- client -------------------------------------------------------
function makeClient(seedCookies) {
  const jar = new Map(Object.entries(seedCookies || {}));
  return async function api(method, p, body) {
    const headers = { "Content-Type": "application/json" };
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const url = new URL(p, "http://localhost");
    const res = await apiHandler({ httpMethod: method, path: url.pathname, headers, queryStringParameters: Object.fromEntries(url.searchParams.entries()), body: body === undefined ? null : JSON.stringify(body), isBase64Encoded: false });
    const sc = res.headers && (res.headers["Set-Cookie"] || res.headers["set-cookie"]);
    if (sc) for (const piece of String(sc).split(/,(?=[^;]+=)/)) { const m = piece.trim().match(/^([^=]+)=([^;]*)/); if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); } }
    let data = null; try { data = JSON.parse(res.body); } catch (e) { data = res.body; }
    return { status: res.statusCode, data };
  };
}
const bizCtl = makeClient(), crCtl = makeClient(), mgr = makeClient(), ncrCtl = makeClient();
const login = async (c, email) => c("POST", "/api/auth/login", { email, password: PW });
// Sibling sides share one email + password: one client lands on the
// primary side, a second client switches to the other side.
async function pairClients(email) {
  const a = makeClient(); await login(a, email);
  const meA = await a("GET", "/api/auth/me");
  const b = makeClient(); await login(b, email);
  const meB0 = await b("GET", "/api/auth/me");
  if (meB0.data.user.role === meA.data.user.role) await b("POST", "/api/auth/switch-side", {});
  const meB = await b("GET", "/api/auth/me");
  const byRole = { [meA.data.user.role]: a, [meB.data.user.role]: b };
  return byRole;
}
const selfPair = await pairClients("self@example.test");
const bizSelf = selfPair.business, crSelf = selfPair.creator;
const natPair = await pairClients("natself@example.test");
const brandSelf = natPair.business, ncrSelf = natPair.creator;
check("sign-ins + side switches land on both sides of each dual pair",
  !!bizSelf && !!crSelf && !!brandSelf && !!ncrSelf
  && (await login(bizCtl, "otherbiz@example.test")).status === 200
  && (await login(crCtl, "control@example.test")).status === 200
  && (await login(mgr, "mgr1@example.test")).status === 200
  && (await login(ncrCtl, "natcontrol@example.test")).status === 200);

const bookingsFor = async (bid, cid) => (await store.list("booking:")).map((r) => r.value).filter((b) => b && b.businessId === bid && b.creatorId === cid);
const notesFor = async (uid, offerId) => (await store.list(`note:${uid}:`)).map((r) => r.value).filter((n) => n && n.data && n.data.offerId === offerId);

// --- local lane ---------------------------------------------------
console.log("== B: local discovery / feeds / board ==");
const disc = await bizSelf("GET", "/api/discover?market=Miami");
const discIds = ((disc.data && disc.data.creators) || []).map((c) => c.userId);
check("discover: business does NOT see its own creator sibling", disc.status === 200 && !discIds.includes("cr-self"), JSON.stringify(discIds));
check("discover: control creator still listed", discIds.includes("cr-control"), JSON.stringify(discIds));

const feed = await crSelf("GET", "/api/offers");
const feedIds = ((feed.data && feed.data.offers) || []).map((o) => o.id);
check("creator feed: own business's open offer excluded", feed.status === 200 && !feedIds.includes("of-self-open"), JSON.stringify(feedIds));
const board = await crSelf("GET", "/api/open-offers");
const boardIds = ((board.data && board.data.offers) || []).map((o) => o.id);
check("open-offers board: own business's offer excluded", board.status === 200 && !boardIds.includes("of-self-open"), JSON.stringify(boardIds));
const feedCtl = await crCtl("GET", "/api/offers");
check("control: the self business's open offer reaches an unrelated creator's feed", ((feedCtl.data && feedCtl.data.offers) || []).some((o) => o.id === "of-self-open"));

console.log("== C: local booking writes refuse self ==");
const dealSelf = await bizSelf("POST", "/api/deals", { creatorId: "cr-self", kind: "comp", title: "Self deal", whatComped: "Dinner for two", dollarCap: 500 });
check("deal create to own creator refused 403", dealSelf.status === 403, `${dealSelf.status} ${JSON.stringify(dealSelf.data).slice(0, 160)}`);
const dealCtl = await bizSelf("POST", "/api/deals", { creatorId: "cr-control", kind: "comp", title: "Control deal", whatComped: "Dinner for two", dollarCap: 500 });
check("control: deal create to an unrelated creator succeeds", dealCtl.status === 201, `${dealCtl.status} ${JSON.stringify(dealCtl.data).slice(0, 160)}`);

const offerSelf = await bizSelf("POST", "/api/offers", { creatorId: "cr-self", title: "Self direct", whatComped: "Dinner for two", spots: 1, dollarCap: 500 });
check("direct offer create to own creator refused 403", offerSelf.status === 403, `${offerSelf.status} ${JSON.stringify(offerSelf.data).slice(0, 160)}`);
const offerCtl = await bizCtl("POST", "/api/offers", { creatorId: "cr-self", title: "Control direct", whatComped: "Dinner for two", spots: 1, dollarCap: 500 });
check("control: unrelated business can send the self creator a direct offer", offerCtl.status === 201, `${offerCtl.status} ${JSON.stringify(offerCtl.data).slice(0, 160)}`);
const directId = offerCtl.data && offerCtl.data.offer && offerCtl.data.offer.id;

const rebookSelf = await bizSelf("POST", "/api/offers/rebook", { creatorId: "cr-self", title: "Again", whatComped: "Dinner", dollarCap: 100 });
check("rebook to own creator refused 403", rebookSelf.status === 403, `${rebookSelf.status} ${JSON.stringify(rebookSelf.data).slice(0, 160)}`);

const applySelf = await crSelf("POST", "/api/offers/of-self-open/apply", {});
check("apply to own business's open offer refused 403", applySelf.status === 403, `${applySelf.status} ${JSON.stringify(applySelf.data).slice(0, 160)}`);
const applyCtl = await crCtl("POST", "/api/offers/of-self-open/apply", {});
check("control: unrelated creator can apply to the self business's offer", applyCtl.status === 201, `${applyCtl.status} ${JSON.stringify(applyCtl.data).slice(0, 160)}`);
const appId = applyCtl.data && applyCtl.data.application && applyCtl.data.application.id;
const selectSelfPair = await bizSelf("POST", "/api/offers/of-self-open/select", { applicationId: appId });
check("control: business CAN select the unrelated applicant (booking created)", selectSelfPair.status === 201, `${selectSelfPair.status} ${JSON.stringify(selectSelfPair.data).slice(0, 160)}`);

const acceptSelf = await crSelf("POST", `/api/offers/${directId}/accept`, { agreedVisitRules: true });
check("control: creator CAN accept an unrelated business's direct offer", acceptSelf.status === 201, `${acceptSelf.status} ${JSON.stringify(acceptSelf.data).slice(0, 160)}`);
// Self direct accept: biz-mgr's direct offer to cr-mgr is decided by
// her manager; the creator-side accept path is covered by making a
// self direct offer record for cr-self from biz-self by hand (the
// create path above already refuses to mint one via the API).
await store.set("offer:of-self-direct", offerRec("of-self-direct", "biz-self", "Self Eats", { lane: "direct", creatorId: "cr-self" }));
const acceptSelfDirect = await crSelf("POST", "/api/offers/of-self-direct/accept", { agreedVisitRules: true });
check("direct accept of own business's offer refused 403", acceptSelfDirect.status === 403, `${acceptSelfDirect.status} ${JSON.stringify(acceptSelfDirect.data).slice(0, 160)}`);
check("no self booking exists (biz-self x cr-self)", (await bookingsFor("biz-self", "cr-self")).length === 0);
check("control bookings exist (biz-self x cr-control, biz-control x cr-self)",
  (await bookingsFor("biz-self", "cr-control")).length >= 1 && (await bookingsFor("biz-control", "cr-self")).length >= 1);

console.log("== D: manager gate ==");
const mgrSelf = await mgr("POST", "/api/manager/offers/of-mgr-self/approve", {});
check("manager approve of the creator's own business offer refused 403", mgrSelf.status === 403, `${mgrSelf.status} ${JSON.stringify(mgrSelf.data).slice(0, 160)}`);
check("no self booking exists (biz-mgr x cr-mgr)", (await bookingsFor("biz-mgr", "cr-mgr")).length === 0);
const mgrCtl = await mgr("POST", "/api/manager/offers/of-mgr-control/approve", {});
check("control: manager approve of an unrelated business's offer books", mgrCtl.status === 201, `${mgrCtl.status} ${JSON.stringify(mgrCtl.data).slice(0, 160)}`);

console.log("== E: fanout + favorites ==");
const openCtl = await bizSelf("POST", "/api/offers", { title: "Open control offer", whatComped: "Dinner for two", spots: 2, dollarCap: 500 });
check("control: self business can post an open offer", openCtl.status === 201, `${openCtl.status} ${JSON.stringify(openCtl.data).slice(0, 160)}`);
const openId = openCtl.data && openCtl.data.offer && openCtl.data.offer.id;
check("fanout: own creator sibling is NOT notified of the business's open offer", (await notesFor("cr-self", openId)).length === 0);
check("fanout: unrelated creator IS notified", (await notesFor("cr-control", openId)).length >= 1);
const favSelf = await bizSelf("POST", "/api/favorites", { creatorId: "cr-self" });
check("favorite own creator refused 403", favSelf.status === 403, `${favSelf.status} ${JSON.stringify(favSelf.data).slice(0, 160)}`);
const favCtl = await bizSelf("POST", "/api/favorites", { creatorId: "cr-control" });
check("control: favorite an unrelated creator succeeds", favCtl.status === 200 && favCtl.data.isFavorite === true, `${favCtl.status} ${JSON.stringify(favCtl.data).slice(0, 160)}`);

// --- national lane --------------------------------------------------
console.log("== F: national lane ==");
const CAMP = { title: "Try our self brand, free", whatYouGet: "3 products of your choice, free", whatWeAsk: "Post 1 video and tag the brand", picksCount: 3, raiseByAt: "2999-01-01T00:00:00.000Z", details: "Ships within a week.", categories: [], focusMarkets: ["Miami"] };
const c1 = await brandSelf("POST", "/api/national/campaigns", CAMP);
check("national campaign created", c1.status === 201, `${c1.status} ${JSON.stringify(c1.data).slice(0, 160)}`);
const campId = c1.data && c1.data.campaign && c1.data.campaign.id;
const pub = await brandSelf("POST", `/api/national/campaigns/${campId}/publish`, {});
check("national campaign published open", pub.status === 200 && pub.data.campaign.status === "open", `${pub.status} ${JSON.stringify(pub.data).slice(0, 200)}`);

const nfeed = await ncrSelf("GET", "/api/national/feed");
check("national feed: creator does NOT see own brand's campaign", nfeed.status === 200 && !((nfeed.data && nfeed.data.campaigns) || []).some((c) => c.id === campId));
const nfeedCtl = await ncrCtl("GET", "/api/national/feed");
check("control: unrelated creator sees the campaign", ((nfeedCtl.data && nfeedCtl.data.campaigns) || []).some((c) => c.id === campId));
const raiseSelf = await ncrSelf("POST", `/api/national/campaigns/${campId}/raise`, {});
check("national raise on own brand's campaign refused", raiseSelf.status === 403, `${raiseSelf.status} ${JSON.stringify(raiseSelf.data).slice(0, 160)}`);
const raiseCtl = await ncrCtl("POST", `/api/national/campaigns/${campId}/raise`, {});
check("control: unrelated creator raises a hand", raiseCtl.status === 200, `${raiseCtl.status} ${JSON.stringify(raiseCtl.data).slice(0, 160)}`);

const ndisc = await brandSelf("GET", "/api/national/discover");
const ndiscIds = ((ndisc.data && ndisc.data.creators) || []).map((c) => c.creatorId || c.userId || c.id);
check("national discover: brand does NOT see its own creator sibling", ndisc.status === 200 && !ndiscIds.includes("ncr-self"), JSON.stringify(ndiscIds).slice(0, 200));
check("national discover: control creator listed", ndiscIds.includes("ncr-control"), JSON.stringify(ndiscIds).slice(0, 200));
const nmatch = await brandSelf("GET", `/api/national/campaigns/${campId}/matches`);
const nmatchIds = ((nmatch.data && nmatch.data.matches) || []).map((c) => c.creatorId || c.userId || c.id);
check("national matches: own creator sibling excluded", nmatch.status === 200 && !nmatchIds.includes("ncr-self"), JSON.stringify(nmatchIds).slice(0, 200));
check("national matches: control creator included", nmatchIds.includes("ncr-control"), JSON.stringify(nmatchIds).slice(0, 200));

const pickSelf = await brandSelf("POST", `/api/national/campaigns/${campId}/pick`, { creatorId: "ncr-self" });
check("national pick of own creator refused (no hand / ineligible)", pickSelf.status === 403 || pickSelf.status === 404 || pickSelf.status === 400, `${pickSelf.status}`);
check("no fulfillment minted for the self pick", !(await store.get(`nfulfill:${campId}:ncr-self`)));
const pickCtl = await brandSelf("POST", `/api/national/campaigns/${campId}/pick`, { creatorId: "ncr-control" });
check("control: brand picks the unrelated raiser", pickCtl.status === 200, `${pickCtl.status} ${JSON.stringify(pickCtl.data).slice(0, 160)}`);
const fCtl = await store.get(`nfulfill:${campId}:ncr-control`);
check("control: pick mints the affiliate fulfillment + code", !!fCtl && !!fCtl.affiliateCode, JSON.stringify(fCtl).slice(0, 160));

const bookSetSelf = await brandSelf("POST", `/api/national/campaigns/${campId}/book-set`, { creatorIds: ["ncr-self"] });
const bsRow = ((bookSetSelf.data && bookSetSelf.data.results) || []).find((r) => r.creatorId === "ncr-self");
check("national book-set: own creator not invited", bookSetSelf.status === 200 && bsRow && bsRow.result !== "invited", JSON.stringify(bookSetSelf.data).slice(0, 200));
check("national book-set: no hand created for self", !(await store.get(`nhand:${campId}:ncr-self`)) || (await store.get(`nhand:${campId}:ncr-self`)).status === "withdrawn");
const bookSetCtl = await brandSelf("POST", `/api/national/campaigns/${campId}/book-set`, { creatorIds: ["cr-control"] });
const bsCtlRow = ((bookSetCtl.data && bookSetCtl.data.results) || []).find((r) => r.creatorId === "cr-control");
check("control: book-set invites an unrelated creator", bookSetCtl.status === 200 && bsCtlRow && bsCtlRow.result === "invited", JSON.stringify(bookSetCtl.data).slice(0, 200));

const shortSelf = await brandSelf("POST", "/api/national/shortlist", { creatorId: "ncr-self" });
check("national shortlist of own creator refused 403", shortSelf.status === 403, `${shortSelf.status} ${JSON.stringify(shortSelf.data).slice(0, 160)}`);
const shortCtl = await brandSelf("POST", "/api/national/shortlist", { creatorId: "ncr-control" });
check("control: shortlist an unrelated creator succeeds", shortCtl.status === 200 && shortCtl.data.shortlisted === true, `${shortCtl.status} ${JSON.stringify(shortCtl.data).slice(0, 160)}`);

// --- unlinked same-email pair (damaged/absent link) ----------------
// Reviewer follow-up (2026-12-14): with linkedAccountId missing on
// BOTH sides, the family set collapses to each record's own id, so
// the pair check against the other side's record is what must
// refuse. These pairs sign in through directly seeded sessions
// (one email index can only point at one side, which is exactly
// the damaged state being tested).
console.log("== G: unlinked same-email pair (damaged link) ==");
await seedUser(creatorRec("cr-unlinked", "unlinked@example.test", "Uma Unlinked", "umaunlinked"));
await seedUser(bizRec("biz-unlinked", "unlinked@example.test", "Uma Unlinked", "Unlinked Eats"));
await store.set("offer:of-unlinked-open", offerRec("of-unlinked-open", "biz-unlinked", "Unlinked Eats"));
await store.set("offer:of-unlinked-direct", offerRec("of-unlinked-direct", "biz-unlinked", "Unlinked Eats", { lane: "direct", creatorId: "cr-unlinked" }));
await seedUser(creatorRec("ncr-unlinked", "natunlinked@example.test", "Ned Natunlinked", "nednatunlinked"));
await seedUser(creatorRec("ncr-unlinked-b", "natunlinked@example.test", "Ned Natunlinked", "nednatunlinkedb"));
await seedUser(bizRec("brand-unlinked", "natunlinked@example.test", "Ned Natunlinked", "Unlinked Brand Inc", { business: { scope: "national", focusMarkets: ["Miami"] } }));
{ const b = await store.get("user:brand-unlinked"); b.market = "National"; b.city = ""; await store.set("user:brand-unlinked", b); }
const sessionClient = async (uid) => makeClient({ signl_session: await auth.createSession(uid) });
const crUnl = await sessionClient("cr-unlinked");
const ncrUnl = await sessionClient("ncr-unlinked");
const brandUnl = await sessionClient("brand-unlinked");

const feedUnl = await crUnl("GET", "/api/offers");
check("unlinked: creator feed excludes own (unlinked) business's open offer", feedUnl.status === 200 && !((feedUnl.data && feedUnl.data.offers) || []).some((o) => o.id === "of-unlinked-open"), JSON.stringify(((feedUnl.data || {}).offers || []).map((o) => o.id)));
const boardUnl = await crUnl("GET", "/api/open-offers");
check("unlinked: board excludes own (unlinked) business's offer", boardUnl.status === 200 && !((boardUnl.data && boardUnl.data.offers) || []).some((o) => o.id === "of-unlinked-open"), JSON.stringify(((boardUnl.data || {}).offers || []).map((o) => o.id)));
const feedCtlUnl = await crCtl("GET", "/api/offers");
check("unlinked control: an unrelated creator still sees the unlinked business's offer", ((feedCtlUnl.data && feedCtlUnl.data.offers) || []).some((o) => o.id === "of-unlinked-open"));
const applyUnl = await crUnl("POST", "/api/offers/of-unlinked-open/apply", {});
check("unlinked: apply to own (unlinked) business's offer refused 403", applyUnl.status === 403, `${applyUnl.status} ${JSON.stringify(applyUnl.data).slice(0, 160)}`);
const acceptUnl = await crUnl("POST", "/api/offers/of-unlinked-direct/accept", { agreedVisitRules: true });
check("unlinked: direct accept of own (unlinked) business's offer refused 403", acceptUnl.status === 403, `${acceptUnl.status} ${JSON.stringify(acceptUnl.data).slice(0, 160)}`);
check("unlinked: NO self booking created (biz-unlinked x cr-unlinked)", (await bookingsFor("biz-unlinked", "cr-unlinked")).length === 0);

const c2 = await brandUnl("POST", "/api/national/campaigns", { ...CAMP, title: "Unlinked brand campaign, free" });
const camp2Id = c2.data && c2.data.campaign && c2.data.campaign.id;
const pub2 = await brandUnl("POST", `/api/national/campaigns/${camp2Id}/publish`, {});
check("unlinked national: campaign published open", pub2.status === 200 && pub2.data.campaign.status === "open", `${pub2.status} ${JSON.stringify(pub2.data).slice(0, 200)}`);
const nfeedUnl = await ncrUnl("GET", "/api/national/feed");
check("unlinked national: feed excludes own (unlinked) brand's campaign", nfeedUnl.status === 200 && !((nfeedUnl.data && nfeedUnl.data.campaigns) || []).some((c) => c.id === camp2Id));
const raiseUnl = await ncrUnl("POST", `/api/national/campaigns/${camp2Id}/raise`, {});
check("unlinked national: raise on own (unlinked) brand's campaign refused", raiseUnl.status === 403, `${raiseUnl.status}`);
// A hand record that predates the damage (the reviewer's probe
// shape): seeded directly, so pick must refuse on eligibility,
// before any fulfillment can be minted.
await store.set(`nhand:${camp2Id}:ncr-unlinked`, { campaignId: camp2Id, creatorId: "ncr-unlinked", businessId: "brand-unlinked", status: "raised", createdAt: iso(NOW - 86400000), updatedAt: iso(NOW - 86400000), pickedAt: null, decidedBy: null });
const pickUnl = await brandUnl("POST", `/api/national/campaigns/${camp2Id}/pick`, { creatorId: "ncr-unlinked" });
check("unlinked national: pick of own (unlinked) creator refused", pickUnl.status === 400 || pickUnl.status === 403, `${pickUnl.status} ${JSON.stringify(pickUnl.data).slice(0, 160)}`);
check("unlinked national: NO fulfillment/affiliate code minted on the refused pick", !(await store.get(`nfulfill:${camp2Id}:ncr-unlinked`)));
const bsUnl = await brandUnl("POST", `/api/national/campaigns/${camp2Id}/book-set`, { creatorIds: ["ncr-unlinked-b"] });
const bsUnlRow = ((bsUnl.data && bsUnl.data.results) || []).find((r) => r.creatorId === "ncr-unlinked-b");
check("unlinked national: book-set of own (unlinked) creator not invited", bsUnl.status === 200 && bsUnlRow && bsUnlRow.result !== "invited", JSON.stringify(bsUnl.data).slice(0, 200));
check("unlinked national: book-set created no hand for the unlinked creator", !(await store.get(`nhand:${camp2Id}:ncr-unlinked-b`)));

console.log(`\nverify-selfmatch: ${passed} passed, ${failed} failed`);
if (failures.length) console.log("failures:", failures.join(" | "));
process.exit(failed ? 1 : 0);
