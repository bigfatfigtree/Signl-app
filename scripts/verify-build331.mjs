#!/usr/bin/env node
// verify-build331.mjs — Build -331: Partner Sales Kit (Piece 5
// of Proprietary Build Set 2, Jeff's order 2026-12-12).
//
// The kit lives in BOTH seller surfaces: the partner portal
// (/api/partner/saleskit/*, scoped to the partner's markets)
// and the biz dev side (/api/bdev/saleskit/* for seat holders,
// scoped to the seat's markets, plus /api/admin/saleskit/* for
// HQ with every market and the biz dev lead books). A seller
// picks a business (real business record or biz dev lead) or
// types a name + address; the kit matches the creators whose
// followers live in that business's market from REAL creator
// records only (reported audience share in the market times
// stacked total audience), ranked by local followers; one tap
// generates a printable proposal at /proposal/<token> carrying
// the four business points, the plan book prices from
// markets.js, and "Your first campaign is free" with its
// standing clarifier.
//
// Proven here:
//   A. Source pins: lib, routes in all three surfaces, the
//      netlify rewrite, the client wiring in both shells, the
//      build stamp, no em dashes in kit copy.
//   B. Lib units: local follower math (stacked total x reported
//      share), the match population (approved only, listed in
//      market, share required), ranking, plan book pricing.
//   C. Behavioral (fixture store): Nashville end to end on all
//      three surfaces: the partner scoped to Nashville matches
//      the exact expected creators and totals; a partner
//      without Nashville is refused; the admin picks a real
//      Nashville biz dev lead (the seed book's Cafe Roze shape)
//      and a real business record; the rep sees only their own
//      book; a proposal generates, saves, and its public page
//      renders the same numbers the match returned, with the
//      four points, plan prices, and the free line; a bad
//      token gets the branded not-live page; anonymous and
//      wrong-role calls are refused; cards carry no email and
//      no handle.
// Run: node scripts/verify-build331.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build331-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!331";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const sk = require("../netlify/functions/lib/saleskit.js");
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
const routerSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
const bizdevSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/bizdev.js"), "utf8");
const libSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/saleskit.js"), "utf8");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const toml = fs.readFileSync(path.join(root, "netlify.toml"), "utf8");
const buildJs = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
check("lib: matcher + proposal + handler exported",
  libSrc.includes("function matchCreators331") && libSrc.includes("function proposalHtml331")
  && libSrc.includes("async function handleSalesKit331") && libSrc.includes("function localFollowersInMarket331"));
check("lib: reads shares through audience-markets (the ranking number), never invents geo",
  libSrc.includes("audienceShareInMarket") && libSrc.includes("isListedInMarket")
  && !/miles|radius|zip/i.test(libSrc.split("HONESTY RULES")[1].split("READS:")[0].replace("mile radius", "")));
check("router: partner + admin kit routes and the proposal page route",
  routerSrc.includes('seg[0] === "partner" && seg[1] === "saleskit"')
  && routerSrc.includes('if (seg[1] === "saleskit")')
  && routerSrc.includes('case "saleskit": return need("partners.view")')
  && routerSrc.includes('seg[0] === "proposalpage"')
  && routerSrc.includes("saleskit331.handleSalesKit331"));
check("bizdev: the rep surface delegates to the kit with seat scope",
  bizdevSrc.includes('seg[1] === "saleskit"') && bizdevSrc.includes("saleskit331.handleSalesKit331"));
check("netlify: /proposal/* rewrite lands before the SPA fallback",
  toml.includes('from = "/proposal/*"') && toml.indexOf('from = "/proposal/*"') < toml.indexOf('from = "/*"'));
check("client: partner tab + shared kit code + BD Kit section",
  appJs.includes('tab: "SalesKit"') && appJs.includes('"Businesses", "SalesKit", "Messages"')
  && appJs.includes('sk331Load("skp", "/partner/saleskit")')
  && appJs.includes("function sk331Match") && appJs.includes("function sk331Proposal")
  && appJs.includes("bdRenderSalesKit331") && appJs.includes('sk331Load("skb", "/bdev/saleskit", bdPath)'));
check("build stamp is 2026.12.12-331 in build.js and index.html",
  buildJs.includes('"2026.12.12-331"')
  && fs.readFileSync(path.join(root, "public/index.html"), "utf8").includes("2026.12.12-331"));
check("no em dashes in the kit lib copy or the kit client block",
  !libSrc.includes("—")
  && !appJs.slice(appJs.indexOf("Partner Sales Kit (Build -331)"), appJs.indexOf("function partnerSampleChip")).includes("—"));

// --- B: lib units ----------------------------------------------
console.log("== B: lib units ==");
const mkCreator = (id, over) => Object.assign({
  id, role: "creator", status: "approved", name: id, market: "Nashville",
  creator: { categories: ["Food"], localAudiencePct: 80, audienceStack: { instagram: 10000, tiktok: 5000 }, paidRate: 250 },
}, over || {});
const cUnit = mkCreator("unit-1");
check("local followers: stacked total x reported share (15000 x 80% = 12000)",
  sk.localFollowersInMarket331(cUnit, "Nashville") === 12000);
check("local followers: no share reported in a market answers null, never a guess",
  sk.localFollowersInMarket331(cUnit, "Austin") === null);
check("total audience: legacy followerCount is the fallback when no stack exists",
  sk.totalAudienceOf331({ followerCount: 4000 }) === 4000);
const unitMatch = sk.matchCreators331([
  mkCreator("u-big"),
  mkCreator("u-small", { creator: { categories: [], localAudiencePct: 50, followerCount: 4000 } }),
  mkCreator("u-pending", { status: "pending" }),
  mkCreator("u-noshare", { creator: { categories: [], audienceStack: { instagram: 9000 } } }),
  mkCreator("u-tester", { tester: true }),
], "Nashville");
check("match population: approved + listed + share reported only (2 of 5)",
  !!unitMatch && unitMatch.creatorCount === 2, JSON.stringify(unitMatch && unitMatch.creatorCount));
check("match totals: combined local followers are the real sum (12000 + 2000)",
  !!unitMatch && unitMatch.combinedLocalFollowers === 14000, JSON.stringify(unitMatch && unitMatch.combinedLocalFollowers));
check("match ranking: ranked by local followers, biggest first",
  !!unitMatch && unitMatch.creators[0].userId === "u-big" && unitMatch.creators[1].userId === "u-small");
check("cards carry no email and no handle (in-app norms)",
  !!unitMatch && unitMatch.creators.every((c) => !("email" in c) && !("handle" in c) && !("phone" in c)));
check("unknown market answers null",
  sk.matchCreators331([cUnit], "Atlantis") === null);
const unitModel = sk.proposalModel331({
  businessName: "Unit Biz", address: "1 Test Way", match: unitMatch, generatedAt: new Date().toISOString(),
});
check("proposal pricing comes from the plan book ($199 / $349 / $699)",
  unitModel.plans.map((p) => p.priceMonthly).join(",") === "199,349,699",
  unitModel.plans.map((p) => p.priceMonthly).join(","));
check("proposal carries the four points and the free line with its clarifier",
  unitModel.points.length === 4 && unitModel.freeLine === "Your first campaign is free"
  && unitModel.freeClarifier.includes("Magpie takes nothing"));

// --- C: behavioral ----------------------------------------------
console.log("== C: behavioral (fixture store, Nashville end to end) ==");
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
    return { status: res.statusCode, data, headers: res.headers || {}, raw: res.body };
  };
}
const clientFor = async (userId) => {
  const token = await auth.createSession(userId);
  const c = makeClient();
  c.auth = { Cookie: `signl_session=${token}` };
  c.call = (m, p, b) => c(m, p, b, c.auth);
  return c;
};

// Nashville creator fixtures (the expected match is computed
// by hand from these exact figures):
//   nash-1: stack 15000, home share 80%  -> 12000 local
//   nash-2: Virginia Beach home, Nashville share 40% of 20000 -> 8000 local
//   nash-3: legacy followerCount 4000, share 50% -> 2000 local
//   excluded: pending, tester, and a no-share approved creator.
await store.set("user:nash-1", mkCreator("nash-1", { name: "Nash Eats" }));
await store.set("user:nash-2", mkCreator("nash-2", {
  name: "Beach To Broadway", market: "Virginia Beach",
  creator: { categories: ["Lifestyle"], localAudiencePct: 70, audienceStack: { instagram: 20000 }, audienceMarkets: [{ market: "Nashville", pct: 40 }] },
}));
await store.set("user:nash-3", mkCreator("nash-3", {
  name: "Legacy Local",
  creator: { categories: ["Music"], localAudiencePct: 50, followerCount: 4000 },
}));
await store.set("user:nash-pending", mkCreator("nash-pending", { status: "pending" }));
await store.set("user:nash-tester", mkCreator("nash-tester", { tester: true }));
await store.set("user:nash-noshare", mkCreator("nash-noshare", {
  creator: { categories: [], audienceStack: { instagram: 9000 } },
}));
await store.set("user:biz-nash", {
  id: "biz-nash", role: "business", status: "approved", name: "Hot Chicken Place", market: "Nashville",
  business: { businessName: "Hot Chicken Place", category: "Restaurants & Dining" },
});
await store.set("user:biz-vb", {
  id: "biz-vb", role: "business", status: "approved", name: "Boardwalk Bites", market: "Virginia Beach",
  business: { businessName: "Boardwalk Bites", category: "Restaurants & Dining" },
});
// A Nashville biz dev lead in the seed book's shape (Cafe Roze
// is the first entry of bizdev-seed-nashville.json).
await store.set("bdevlead:lead-cafe-roze", {
  id: "lead-cafe-roze", marketId: "nashville", marketName: "Nashville",
  name: "Cafe Roze", category: "Restaurants & Dining", neighborhood: "East Nashville",
  city: "Nashville", address: "1115 Porter Rd", stage: "Not visited yet",
});
await store.set("user:partner-nash", {
  id: "partner-nash", role: "partner", status: "approved", name: "Nash Media Partner", email: "partner@fixtures.dev",
  partner: { name: "Nash Media", code: "nash-media", markets: ["Nashville"], sharePct: 65, status: "active" },
});
await store.set("user:partner-vb", {
  id: "partner-vb", role: "partner", status: "approved", name: "VB Media Partner", email: "vbpartner@fixtures.dev",
  partner: { name: "VB Media", code: "vb-media", markets: ["Virginia Beach"], sharePct: 65, status: "active" },
});
await store.set("user:admin-331", { id: "admin-331", role: "admin", status: "approved", name: "Admin Fixture", email: "admin@fixtures.dev" });
await store.set("user:rep-331", { id: "rep-331", role: "admin", status: "approved", name: "Rep Fixture", email: "rep@fixtures.dev" });
await store.set("bdevrep:rep-331", {
  userId: "rep-331", marketId: "nashville", marketName: "Nashville", repCode: "NASH-REP",
  active: true, seatState: "active", markets: [{ marketId: "nashville", marketName: "Nashville" }],
});

const partner = await clientFor("partner-nash");
const partnerVb = await clientFor("partner-vb");
const admin = await clientFor("admin-331");
const rep = await clientFor("rep-331");
const anon = makeClient();

const pHome = await partner.call("GET", "/api/partner/saleskit");
check("partner kit home: 200 with the Nashville business record, no VB business, no leads",
  pHome.status === 200 && pHome.data.businesses.some((b) => b.id === "biz-nash")
  && !pHome.data.businesses.some((b) => b.id === "biz-vb")
  && (pHome.data.leads || []).length === 0 && pHome.data.markets.join(",") === "Nashville",
  JSON.stringify(pHome.data).slice(0, 200));
const pMatch = await partner.call("POST", "/api/partner/saleskit/match", { businessId: "biz-nash" });
check("partner match on a real business record: 200",
  pMatch.status === 200, JSON.stringify(pMatch.data).slice(0, 200));
check("match numbers are the hand-computed Nashville truth (3 creators, 22,000 local)",
  pMatch.status === 200 && pMatch.data.match.creatorCount === 3 && pMatch.data.match.combinedLocalFollowers === 22000,
  JSON.stringify(pMatch.data && pMatch.data.match).slice(0, 200));
check("match order is by local followers (12000, 8000, 2000)",
  pMatch.status === 200 && pMatch.data.match.creators.map((c) => c.localFollowers).join(",") === "12000,8000,2000",
  JSON.stringify(pMatch.data && pMatch.data.match && pMatch.data.match.creators).slice(0, 200));
check("pending, tester and no-share creators are all absent",
  pMatch.status === 200 && !pMatch.data.match.creators.some((c) => ["nash-pending", "nash-tester", "nash-noshare"].includes(c.userId)));
const pTyped = await partner.call("POST", "/api/partner/saleskit/match", { businessName: "Typed Tacos", address: "12 Broad St", market: "Nashville" });
check("typed business (name + address + market) matches the same Nashville roster",
  pTyped.status === 200 && pTyped.data.match.creatorCount === 3 && pTyped.data.business.address === "12 Broad St",
  JSON.stringify(pTyped.data).slice(0, 200));
const pOut = await partnerVb.call("POST", "/api/partner/saleskit/match", { businessName: "Nope", market: "Nashville" });
check("a partner outside Nashville is refused for a Nashville match (territory scope)",
  pOut.status === 400 && /territory/.test(pOut.data.error || ""), JSON.stringify(pOut.data).slice(0, 160));
const pCross = await partner.call("POST", "/api/partner/saleskit/match", { businessId: "biz-vb" });
check("a business record outside the partner's markets does not exist for them",
  pCross.status === 400, JSON.stringify(pCross.data).slice(0, 160));

const aHome = await admin.call("GET", "/api/admin/saleskit");
check("admin kit home: business records AND the Nashville lead book",
  aHome.status === 200 && aHome.data.businesses.some((b) => b.id === "biz-nash")
  && aHome.data.leads.some((l) => l.id === "lead-cafe-roze" && l.address === "1115 Porter Rd"),
  JSON.stringify(aHome.data).slice(0, 240));
const aLead = await admin.call("POST", "/api/admin/saleskit/match", { leadId: "lead-cafe-roze" });
check("admin match on the Cafe Roze lead: Nashville roster, lead address carried",
  aLead.status === 200 && aLead.data.match.creatorCount === 3
  && aLead.data.business.name === "Cafe Roze" && aLead.data.business.address === "1115 Porter Rd",
  JSON.stringify(aLead.data).slice(0, 240));

const rHome = await rep.call("GET", "/api/bdev/saleskit");
check("rep kit home: seat scope (Nashville leads + Nashville businesses only)",
  rHome.status === 200 && rHome.data.leads.some((l) => l.id === "lead-cafe-roze")
  && rHome.data.businesses.some((b) => b.id === "biz-nash")
  && !rHome.data.businesses.some((b) => b.id === "biz-vb"),
  JSON.stringify(rHome.data).slice(0, 240));
const rMatch = await rep.call("POST", "/api/bdev/saleskit/match", { leadId: "lead-cafe-roze" });
check("rep match on their own book lead works end to end",
  rMatch.status === 200 && rMatch.data.match.combinedLocalFollowers === 22000,
  JSON.stringify(rMatch.data).slice(0, 200));

const prop = await partner.call("POST", "/api/partner/saleskit/proposal", { businessId: "biz-nash" });
check("proposal generates with a token path",
  prop.status === 200 && /^\/proposal\/.+/.test(prop.data.path || ""), JSON.stringify(prop.data).slice(0, 200));
const saved = prop.status === 200 ? await store.get(`saleskit:${prop.data.token}`) : null;
check("proposal snapshot is saved under saleskit:{token} with its model",
  !!saved && saved.model && saved.model.creatorCount === 3 && saved.createdBy === "partner-nash");
const page = await anon("GET", prop.status === 200 ? prop.data.path : "/proposal/none");
check("public proposal page renders with no login",
  page.status === 200 && /text\/html/.test(page.headers["Content-Type"] || ""), String(page.status));
check("page numbers match the match payload exactly (3 creators, 22,000 local)",
  page.raw.includes(">3<") && page.raw.includes("22,000") && page.raw.includes("12,000") && page.raw.includes("8,000"));
check("page carries the business name, the four points, plan prices, and the free line + clarifier",
  page.raw.includes("Hot Chicken Place")
  && page.raw.includes("ROI you can actually track") && page.raw.includes("Vetted and approved creators")
  && page.raw.includes("Real local numbers, up front") && page.raw.includes("Usage rights handled")
  && page.raw.includes("$199") && page.raw.includes("$349") && page.raw.includes("$699")
  && page.raw.includes("Your first campaign is free") && page.raw.includes("Magpie takes nothing"));
check("page carries no creator email, no handle, and no em dash",
  !page.raw.includes("@fixtures.dev") && !page.raw.includes("—") && !/@\w/.test(page.raw.replace(/@media|@print/g, "")));
check("page is honest about market level matching (no fake radius)",
  page.raw.includes("Market level figures") && !/\bmiles?\b/i.test(page.raw));
const badPage = await anon("GET", "/proposal/00000000-0000-4000-8000-000000000000");
check("bad token gets the branded not-live page, never data",
  badPage.status === 404 && badPage.raw.includes("not live"), String(badPage.status));
const anonKit = await anon("GET", "/api/partner/saleskit");
check("anonymous kit access is refused", anonKit.status === 401 || anonKit.status === 403, String(anonKit.status));
const creatorClient331 = await clientFor("nash-1");
const wrongRole = await creatorClient331.call("GET", "/api/admin/saleskit");
check("a creator session cannot use the admin kit", wrongRole.status === 403, String(wrongRole.status));
const evRows = (await store.list("event:")).map((r) => r.value).filter((e) => e && e.type === "saleskit_proposal");
check("the proposal generation is on the event log", evRows.length >= 1);

console.log(`\nBuild -331 sales kit: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
