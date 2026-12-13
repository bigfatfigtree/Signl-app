#!/usr/bin/env node
// verify-build354.mjs — Build -354: business signup flow changes
// (Jeff's rulings, 2026-12-12).
//   1. NO PLAN AT SIGNUP (local): the Step 3 founding-plan picker
//      is gone from renderForBusinesses and the planId question is
//      gone from the apply-by-conversation steps. A new local
//      signup lands plan null with ONE free campaign entitlement
//      (business.freeCampaignEntitlement). Consumption is pinned
//      at the moment a campaign goes live: an offer created into
//      "open", or a draft published. Drafts never consume. After
//      it is used, a planless local business creating another
//      live campaign is refused 403 plan_choice_required with the
//      founding plan book in the payload; picking a plan through
//      POST /me/plan lands it at founding terms and creation
//      proceeds. Planned businesses are never gated.
//   2. CATEGORIES: multi-select on both signup paths, the
//      19-value set, Other free text stored as categoryOther and
//      read back on the profile payload and the stored record;
//      legacy category = first selection.
//   3. NATIONAL PARITY: no plan, same multi categories, no
//      entitlement field (scope distinguishes the no-plan state),
//      lands for review.
//   4. DRAFT SETUP REMOVED FROM SIGNUP: no igAssist card, no
//      Instagram handle field, no draft block in the signup
//      segment on either path; the helper itself survives for
//      the creator signup and the business profile editor.
// Run: node scripts/verify-build354.mjs
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const app = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const sigai = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/sigai.js"), "utf8");
const router = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const marketsSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/markets.js"), "utf8");
const buildSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");

let passed = 0, failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 240) : ""}`); }
}
function part(t) { console.log(`\n== ${t}`); }

const seg = app.slice(app.indexOf("function renderForBusinesses()"), app.indexOf("function applyBizPrefill"));
const regSeg = app.slice(app.indexOf("async function registerBusiness"), app.indexOf("function foundingBadgeHtml"));
const convoSeg = app.slice(app.indexOf("function jbConvoSteps"), app.indexOf("function jbConvoStart"));

part("A. Stamp + signup DOM source pins (both paths share renderForBusinesses)");
check("stamp: -354 in build.js and the shell", buildSrc.includes("2026.12.13-368") && indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.13-368"'));
check("no plan picker in the signup segment: no jb-plans, no jb-plan, no Step 3, no plan cards", !seg.includes("jb-plans") && !seg.includes("jb-plan") && !seg.includes("Step 3") && !seg.includes("plan-card"));
check("no draft setup block in signup: no igAssist call, no Instagram handle field, no Draft my setup", !seg.includes("igAssistCardHtml") && !seg.includes("ig-handle") && !seg.includes("Draft my setup") && !seg.includes("Instagram handle"));
check("register payload sends NO planId", !regSeg.includes("planId"));
check("conversation steps carry no planId question", !convoSeg.includes("planId") && !convoSeg.includes("Which founding plan fits"));
check("the draft helper itself survives for post-signup surfaces (creator signup + business profile)", app.includes('igAssistCardHtml("jc", "creator")') && app.includes('igAssistCardHtml("bp", "business")') && app.includes("function igAssistCardHtml"));
check("signup header cards stay truthful: free first campaign with the clarifier, $0, 2 min", seg.includes("Your first campaign is free.") && seg.includes("You still pay or comp your creator as normal, we just take nothing.") && seg.includes(">$0<") && seg.includes(">2 min<"));
check("signup says no plan is picked today", seg.includes("no plan to pick today"));
check("no em dashes in the signup segment", !seg.includes("—"));

part("B. Categories: set, control, Other");
const EXPECTED_CATS = ["Restaurant", "Bar", "Coffee & Bakery", "Salon & Barbershop", "Fitness Studio", "Retail", "Attraction", "Local Services", "Brewery & Winery", "Spa & Wellness", "Medical & Dental", "Auto Services", "Home Services", "Pet Services", "Entertainment & Events", "Hotel & Stay", "Nonprofit", "Professional Services", "Other"];
check("BUSINESS_CATEGORIES is exactly the shipped 19", EXPECTED_CATS.every((c) => marketsSrc.includes(`"${c}"`)), EXPECTED_CATS.filter((c) => !marketsSrc.includes(`"${c}"`)).join(","));
check("signup category control is the multi-select with the Other reveal wired", seg.includes('multiChipSelectHtml("jb-category"') && seg.includes("jbCategorySync354") && seg.includes('id="jb-category-other-wrap"') && seg.includes('id="jb-category-other"'));
check("register payload sends categories list + categoryOther", regSeg.includes("categories: multiChipValues(\"jb-category\")") && regSeg.includes("categoryOther:"));
check("conversation files categories as a list with categoryOther", app.includes("categories: Array.isArray(a.category) ? a.category :"));
check("profile editor uses the same multi-select + Other field", app.includes('multiChipSelectHtml("bp-category"') && app.includes('id="bp-category-other"'));
check("joined label helper exists and the profile card uses it", app.includes("function bizCategoryLabel(bz)") && app.includes("bizCategoryLabel(bz) || \"Business\""));

part("C. Server pins: entitlement, gate, no-plan registration");
check("router: entitlement helper + gate + consumption are defined", router.includes("function freeCampaignEntitlementOf354") && router.includes("function freeCampaignGate354") && router.includes("function consumeFreeCampaign354"));
check("router: gate answers plan_choice_required with the plan book", router.includes('code: "plan_choice_required"') && router.includes("freeCampaignGate354(user)"));
check("router: local registration stamps the entitlement and a null plan when no planId arrives", router.includes("freeCampaignEntitlement: { state: \"available\"") && router.includes("plan: plan354 ? plan354.id : null"));
check("router: national registration gets categories but NO entitlement", router.includes("natCats354") && router.includes("National gets NO"));
check("router: profile PATCH accepts the categories list", router.includes("cleanBusinessCategories354(b.categories, null)"));
check("client: gate error opens the plan picker in the composer", app.includes('err.data.code === "plan_choice_required") openPlanChoice255();') || app.includes('err.data && err.data.code === "plan_choice_required") openPlanChoice255();'));

part("C2. Fix pass pins: B1/B2/M1 gates, M2 copy, minors");
check("router: Block book meets the -354 gate before storing (B1)", router.includes("const blockLive354") && router.includes("if (blockLive354) {\n        const gate354 = freeCampaignGate354(user);"));
check("router: Block book consumes once on the first open offer (B1)", router.includes("firstOpenOffer354") && router.includes("await consumeFreeCampaign354(user, firstOpenOffer354, nowIso())"));
check("router: swap meets the -354 gate before storing (B2)", router.includes("const swapGate354 = freeCampaignGate354(user);"));
check("router: swap consumes on the live swap offer (B2)", router.includes("await consumeFreeCampaign354(user, offer, ts);\n    if (swapConsumed354)"));
check("router: materializeDeal gates + consumes at materialization (M1)", router.includes("const gate354 = biz354 ? freeCampaignGate354(biz354) : null;") && router.includes("if (gate354) return { gate354 };") && router.includes("await consumeFreeCampaign354(biz354, offer, ts)"));
check("router: both materializeDeal callers answer the gate sentinel with 403", (router.match(/booking\.gate354\) return json\(403, booking\.gate354\)/g) || []).length === 2);
check("router: planless derivation fix in businessHome + readout (m2)", (router.match(/businessHasPlan354\(user\) \? PLANS\[0\] : null\)/g) || []).length === 2);
const marketbizSeg = app.slice(app.indexOf('id: "marketbiz"'), app.indexOf('id: "counting"'));
check("Sig marketbiz answer: no plan at sign-up, new model stated (M2)", !marketbizSeg.includes("pick a plan at sign-up") && marketbizSeg.includes("sign up free") && marketbizSeg.includes("your first campaign is free") && marketbizSeg.includes("only after your free campaign is used"), marketbizSeg.slice(0, 200));
const opensSeg = app.slice(app.indexOf('id: "opens"'), app.indexOf('id: "delete-account"'));
check("Sig opens answer: no 'your plan starts', free campaign first (M2)", !opensSeg.includes("your plan starts") && opensSeg.includes("your first campaign is free") && opensSeg.includes("only after you use that free campaign"), opensSeg.slice(0, 200));
check("Maggie knowledge base: no plan at sign-up survivor (M2)", !sigai.includes("pick a plan at sign-up") && sigai.includes("no plan is picked at sign-up"));
check("no answer-set survivor: 'pick a plan at sign-up' is gone everywhere", !app.includes("pick a plan at sign-up") && !app.includes("pick a plan at signup"));
const scopeSeg = app.slice(app.indexOf("function jbScopeSync181"), app.indexOf("async function registerBusiness"));
check("national header cards carry national wording (m1)", seg.includes('id="jb-hl-1"') && seg.includes('id="jb-hl-3"') && scopeSeg.includes("Custom Enterprise pricing") && scopeSeg.includes("submitted to the Magpie team for review"));
check("planless Wallet rows state the true state (m2)", app.includes('value: "No plan yet"') && app.includes("No plan yet. Your first campaign is free"));
check("router: rebook meets the -354 gate before storing (B3, fix pass 2)", router.includes("const rebookGate354 = freeCampaignGate354(user);"));
check("router: rebook consumes on the live rebook offer (B3, fix pass 2)", router.includes("const rebookConsumed354 = await consumeFreeCampaign354(user, offer, ts);"));
check("admin Business Preview narration states the new model (m5, fix pass 2)", app.includes("not at sign-up. A business joins the founding list with no plan picked and no card charged") && app.includes("it picks one of these plans only after that free campaign is used") && !app.includes("recorded at sign-up"));

part("D. Behavioral over HTTP");
const PORT = 8954;
const BASE = `http://127.0.0.1:${PORT}`;
const DB = path.join(os.tmpdir(), `signl-verify-b354-${Date.now()}.json`);
// Fix-pass fixtures (B1/B2): seeded planless businesses and
// approved Nashville creators written straight into the store
// before the server boots (the review probe's pattern): a
// fresh-entitlement and a used-entitlement business for Block,
// and the same pair carrying cancelled bookings for the swap.
const SEED = path.join(os.tmpdir(), `seed-b354-${Date.now()}.mjs`);
fs.writeFileSync(SEED, `
import { createRequire } from "node:module";
import fs from "node:fs";
const DB_PATH = process.argv[2];
process.env.SIGNL_LOCAL = "1"; process.env.SIGNL_LOCAL_DB = DB_PATH; process.env.SIGNL_MAIL_STUB = "1";
fs.writeFileSync(DB_PATH, "{}");
const require = createRequire(import.meta.url);
const store = require("${ROOT}/netlify/functions/lib/store.js");
const auth = require("${ROOT}/netlify/functions/lib/auth.js");
const { CREATOR_CATEGORIES } = require("${ROOT}/netlify/functions/lib/markets.js");
const NOW = new Date().toISOString();
const pw = (p) => { const s = auth.hashPassword(p); return { passwordSalt: s.salt, passwordHash: s.hash }; };
await store.set("config:markets", { flags: { Nashville: true } });
const FFC = { state: "available", grantedAt: NOW, offerId: null, bookingId: null, completedAt: null };
async function biz(id, email, password, ent) {
  await store.set("email:" + email, { userId: id });
  await store.set("user:" + id, { id, role: "business", name: "Seed Owner", email, ...pw(password), status: "approved", market: "Nashville", city: "Nashville", createdAt: NOW, updatedAt: NOW, business: { scope: "market", businessName: "Seed " + id, category: "Restaurant", categories: ["Restaurant"], accessState: "active", plan: null, planName: null, planSelectedAt: null, freeCampaignEntitlement: ent, freeFirstCampaign: FFC } });
}
const AVAIL = { state: "available", grantedAt: NOW, usedAt: null, offerId: null };
const USED = { state: "used", grantedAt: NOW, usedAt: NOW, offerId: "seed-earlier-offer" };
await biz("biz-block-fresh", "blockfresh@fixtures.dev", "BlockFresh!1", AVAIL);
await biz("biz-block-used", "blockused@fixtures.dev", "BlockUsed!1", USED);
await biz("biz-swap-fresh", "swapfresh@fixtures.dev", "SwapFresh!1", AVAIL);
await biz("biz-swap-used", "swapused@fixtures.dev", "SwapUsed!1", USED);
await biz("biz-rebook-fresh", "rebookfresh@fixtures.dev", "RebookFresh!1", AVAIL);
await biz("biz-rebook-used", "rebookused@fixtures.dev", "RebookUsed!1", USED);
await biz("biz-rebook-planned", "rebookplanned@fixtures.dev", "RebookPlanned!1", null);
const rpRec = await store.get("user:biz-rebook-planned");
rpRec.business.plan = "growth"; rpRec.business.planName = "Growth"; rpRec.business.planSelectedAt = NOW;
await store.set("user:biz-rebook-planned", rpRec);
async function creator(id, email, handle) {
  await store.set("email:" + email, { userId: id });
  await store.set("user:" + id, { id, role: "creator", name: "Seed " + handle, email, ...pw("CreatorPass!1"), status: "approved", market: "Nashville", city: "Nashville", createdAt: NOW, updatedAt: NOW, creator: { handle, categories: CREATOR_CATEGORIES.slice(0, 2), compCategories: [], bio: "Nashville creator.", followerCount: 9000, audienceStack: { instagram: 9000 }, totalAudience: 9000, localAudiencePct: 80, localAudienceSource: "Self-reported", localAudienceAsOf: NOW, compOpen: true, paidRate: 150, profileComplete: true, hasPhoto: false } });
}
await creator("creator-b354-1", "creator1@fixtures.dev", "b354one");
await creator("creator-b354-2", "creator2@fixtures.dev", "b354two");
async function swapFixture(bizId, bkId, offerId) {
  await store.set("offer:" + offerId, { id: offerId, businessId: bizId, businessName: "Seed " + bizId, market: "Nashville", title: "Swap orig visit", kind: "comp", lane: "direct", status: "filled", spots: 1, dollarCap: 60, covers: 2, whatComped: "Dinner", createdAt: NOW, updatedAt: NOW });
  await store.set("booking:" + bkId, { id: bkId, offerId, businessId: bizId, businessName: "Seed " + bizId, creatorId: "creator-b354-1", creatorName: "Seed b354one", market: "Nashville", title: "Swap orig visit", kind: "comp", dollarCap: 60, status: "cancelled", createdAt: NOW, updatedAt: NOW });
}
await swapFixture("biz-swap-fresh", "booking-swap-fresh", "offer-swap-fresh-orig");
await swapFixture("biz-swap-fresh", "booking-swap-fresh2", "offer-swap-fresh-orig2");
await swapFixture("biz-swap-used", "booking-swap-used", "offer-swap-used-orig");
console.log("seeded");
`);
execFileSync("node", [SEED, DB], { cwd: ROOT, stdio: "pipe" });
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL: "admin@b354.dev", ADMIN_PASSWORD: "qa-admin-pass-354" };
for (const k of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN", "NOTIFY_EMAIL_PROVIDER", "FIREBASE_SERVICE_ACCOUNT_JSON", "STRIPE_SECRET_KEY", "STRIPE_CONNECT_CLIENT_ID"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
function client() {
  const jar = new Map();
  return async (method, p, body) => {
    const headers = { "Content-Type": "application/json" };
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(BASE + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
    for (const sc of res.headers.getSetCookie ? res.headers.getSetCookie() : []) {
      const pair = sc.split(";")[0]; const i = pair.indexOf("=");
      if (i > -1) { const k = pair.slice(0, i).trim(); const v = pair.slice(i + 1).trim(); if (v) jar.set(k, v); else jar.delete(k); }
    }
    let j = null; try { j = await res.json(); } catch (e) { /* not json */ }
    return { status: res.status, j };
  };
}
const compOffer = (title, extra) => ({ title, whatComped: "Dinner for two", kind: "comp", dollarCap: 85, covers: 2, spots: 1, ...(extra || {}) });
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); up = r.status > 0; } catch (e) { await new Promise((r) => setTimeout(r, 250)); } }
  check("dev server boots", up);
  const bootRes = await fetch(BASE + "/api/bootstrap");
  check("bootstrap carries the -354 stamp", bootRes.headers.get("x-signl-build") === "2026.12.13-368", String(bootRes.headers.get("x-signl-build")));
  const boot = await bootRes.json();
  check("bootstrap serves the 19 categories in order", JSON.stringify(boot.businessCategories) === JSON.stringify(EXPECTED_CATS), JSON.stringify(boot.businessCategories));

  part("D1. Local signup: no plan, entitlement, multi categories + Other");
  const local = client();
  const su = await local("POST", "/api/auth/register", {
    role: "business", name: "Local Owner", businessName: "Local Fixture Cafe", email: "local354@fixtures.dev", password: "LocalPass!354",
    market: "Nashville", city: "Nashville", categories: ["Restaurant", "Other"], categoryOther: "Food truck", agreedTerms: true,
  });
  check("local signup succeeds with no planId in the payload", su.status === 200 || su.status === 201, `${su.status} ${JSON.stringify(su.j).slice(0, 200)}`);
  const lb = (su.j.user || {}).business || {};
  check("lands in the no-plan state: plan null, planName null, planSelectedAt null", lb.plan == null && lb.planName == null && lb.planSelectedAt == null, JSON.stringify({ plan: lb.plan, planName: lb.planName, sel: lb.planSelectedAt }));
  check("no-plan state is local, not national: scope is not national", lb.scope !== "national");
  check("free campaign entitlement present and available", !!lb.freeCampaignEntitlement && lb.freeCampaignEntitlement.state === "available" && !lb.freeCampaignEntitlement.usedAt, JSON.stringify(lb.freeCampaignEntitlement));
  check("multi categories stored, legacy category = first selection", JSON.stringify(lb.categories) === JSON.stringify(["Restaurant", "Other"]) && lb.category === "Restaurant", JSON.stringify({ cats: lb.categories, cat: lb.category }));
  check("Other free text stored on the record", lb.categoryOther === "Food truck", String(lb.categoryOther));
  const meL = await local("GET", "/api/auth/me");
  const mb = (meL.j.user || {}).business || {};
  check("profile payload reads the categories + Other back", JSON.stringify(mb.categories) === JSON.stringify(["Restaurant", "Other"]) && mb.categoryOther === "Food truck");

  part("D2. Profile save keeps the full list (no truncation)");
  const patch = await local("PATCH", "/api/me/profile", { categories: ["Spa & Wellness", "Other", "Retail"], categoryOther: "Day spa and sauna" });
  const pb = (patch.j.user || {}).business || {};
  check("profile PATCH stores the new list whole", patch.status === 200 && JSON.stringify(pb.categories) === JSON.stringify(["Spa & Wellness", "Other", "Retail"]) && pb.category === "Spa & Wellness" && pb.categoryOther === "Day spa and sauna", `${patch.status} ${JSON.stringify(pb).slice(0, 200)}`);
  const patchLegacy = await local("PATCH", "/api/me/profile", { category: "Retail" });
  const plb = (patchLegacy.j.user || {}).business || {};
  check("a legacy single-category save does not truncate the stored list", JSON.stringify(plb.categories) === JSON.stringify(["Spa & Wellness", "Other", "Retail"]), JSON.stringify(plb.categories));

  part("D3. Free campaign: draft does not consume, publish consumes");
  const d1 = await local("POST", "/api/offers", compOffer("Local draft campaign", { draft: true }));
  check("draft campaign created", (d1.status === 201 || d1.status === 200) && d1.j.offer && d1.j.offer.status === "draft", `${d1.status} ${JSON.stringify(d1.j).slice(0, 160)}`);
  const meD = await local("GET", "/api/auth/me");
  check("entitlement still available after a draft", meD.j.user.business.freeCampaignEntitlement.state === "available");
  const pub = await local("POST", `/api/offers/${d1.j.offer.id}/publish`);
  check("draft publishes in the live market", pub.status === 200 && pub.j.offer && pub.j.offer.status === "open", `${pub.status} ${JSON.stringify(pub.j).slice(0, 160)}`);
  const meP = await local("GET", "/api/auth/me");
  const entP = meP.j.user.business.freeCampaignEntitlement;
  check("publish consumed the entitlement against that offer", entP.state === "used" && entP.offerId === d1.j.offer.id && !!entP.usedAt, JSON.stringify(entP));
  check("the published campaign is the designated free first campaign", pub.j.offer.freeFirstCampaign === true);

  part("D4. Second campaign while planless is gated, nothing created");
  const before = await local("GET", "/api/offers");
  const countBefore = ((before.j && before.j.offers) || []).length;
  const gated = await local("POST", "/api/offers", compOffer("Local second campaign"));
  check("second live campaign refused with the plan-gate answer", gated.status === 403 && gated.j && gated.j.code === "plan_choice_required", `${gated.status} ${JSON.stringify(gated.j).slice(0, 200)}`);
  check("gate payload carries the founding ladder 199/349/699", !!gated.j && Array.isArray(gated.j.plans) && JSON.stringify(gated.j.plans.map((p) => p.priceMonthly)) === JSON.stringify([199, 349, 699]), JSON.stringify(gated.j && gated.j.plans));
  const after = await local("GET", "/api/offers");
  check("no campaign was created by the gated attempt", ((after.j && after.j.offers) || []).length === countBefore);
  const draftOk = await local("POST", "/api/offers", compOffer("Local gated-era draft", { draft: true }));
  check("drafts are never gated", draftOk.status === 201 || draftOk.status === 200, `${draftOk.status}`);

  part("D5. Picking a founding plan at the gate lands it, creation proceeds");
  const pick = await local("POST", "/api/me/plan", { planId: "growth" });
  const pickB = (pick.j.user || {}).business || {};
  check("plan pick lands Growth at founding terms ($349, recorded, no card)", pick.status === 200 && pickB.plan === "growth" && pickB.planPriceMonthly === 349 && !!pickB.planSelectedAt, `${pick.status} ${JSON.stringify(pickB).slice(0, 200)}`);
  const third = await local("POST", "/api/offers", compOffer("Local second campaign after pick"));
  check("campaign creation succeeds after the pick", third.status === 201 || third.status === 200, `${third.status} ${JSON.stringify(third.j).slice(0, 160)}`);

  part("D6. Create-into-open consumes too; planned business ungated");
  const planned = client();
  const psu = await planned("POST", "/api/auth/register", {
    role: "business", name: "Planned Owner", businessName: "Planned Fixture", email: "planned354@fixtures.dev", password: "PlannedPass!354",
    market: "Nashville", city: "Nashville", category: "Retail", planId: "growth", agreedTerms: true,
  });
  const pbiz = (psu.j.user || {}).business || {};
  check("a caller that still sends a planId lands planned, as before", psu.status < 300 && pbiz.plan === "growth", `${psu.status} ${JSON.stringify(pbiz).slice(0, 160)}`);
  const p1 = await planned("POST", "/api/offers", compOffer("Planned campaign one"));
  const p2 = await planned("POST", "/api/offers", compOffer("Planned campaign two"));
  check("planned business creates campaigns ungated, twice", (p1.status === 201 || p1.status === 200) && (p2.status === 201 || p2.status === 200), `${p1.status}/${p2.status}`);
  const fresh = client();
  const fsu = await fresh("POST", "/api/auth/register", {
    role: "business", name: "Fresh Owner", businessName: "Fresh Fixture", email: "fresh354@fixtures.dev", password: "FreshPass!354",
    market: "Nashville", city: "Nashville", category: "Bar", agreedTerms: true,
  });
  check("fresh planless signup succeeds", fsu.status === 200 || fsu.status === 201, `${fsu.status}`);
  const f1 = await fresh("POST", "/api/offers", compOffer("Fresh first campaign"));
  check("first campaign created straight into open", (f1.status === 201 || f1.status === 200) && f1.j.offer.status === "open", `${f1.status} ${JSON.stringify(f1.j).slice(0, 160)}`);
  const meF = await fresh("GET", "/api/auth/me");
  check("create-into-open consumed the entitlement", meF.j.user.business.freeCampaignEntitlement.state === "used" && meF.j.user.business.freeCampaignEntitlement.offerId === f1.j.offer.id, JSON.stringify(meF.j.user.business.freeCampaignEntitlement));
  const f2 = await fresh("POST", "/api/offers", compOffer("Fresh second campaign"));
  check("fresh business is gated on the second campaign", f2.status === 403 && f2.j && f2.j.code === "plan_choice_required", `${f2.status}`);

  part("D7. National parity");
  const nat = client();
  const nsu = await nat("POST", "/api/auth/register", {
    role: "business", scope: "national", name: "Nat Owner", businessName: "Nat Fixture LLC", brandName: "Nat Fixture", website: "https://natfixture.example.com",
    email: "nat354@fixtures.dev", password: "NatPass!354", categories: ["Retail", "Other"], categoryOther: "Airport shops", agreedTerms: true,
  });
  check("national signup succeeds with no plan", nsu.status === 200 || nsu.status === 201, `${nsu.status} ${JSON.stringify(nsu.j).slice(0, 200)}`);
  const nb = (nsu.j.user || {}).business || {};
  check("national: scope national, plan null", nb.scope === "national" && nb.plan == null, JSON.stringify({ scope: nb.scope, plan: nb.plan }));
  check("national: NO free campaign entitlement field (scope distinguishes the states)", !("freeCampaignEntitlement" in nb));
  check("national: multi categories + Other stored the same way", JSON.stringify(nb.categories) === JSON.stringify(["Retail", "Other"]) && nb.category === "Retail" && nb.categoryOther === "Airport shops", JSON.stringify({ cats: nb.categories, other: nb.categoryOther }));
  check("national lands for review (not active)", (nsu.j.user || {}).status !== "approved" || nb.accessState === "founding", JSON.stringify({ status: (nsu.j.user || {}).status, access: nb.accessState }));

  part("E. Fix pass B1: Book the Block meets the gate and consumes once");
  const blockBody = { creatorIds: ["creator-b354-1"], kind: "comp", title: "Block fixture campaign", whatComped: "Dinner for two", dollarCap: 60, covers: 2 };
  const bf = client();
  await bf("POST", "/api/auth/login", { email: "blockfresh@fixtures.dev", password: "BlockFresh!1" });
  const bb1 = await bf("POST", "/api/block/book", blockBody);
  check("fresh planless local: first Block booking goes live", bb1.status === 201 && bb1.j.block && bb1.j.block.sent === 1 && bb1.j.results && bb1.j.results[0].status === "open", `${bb1.status} ${JSON.stringify(bb1.j).slice(0, 220)}`);
  const bfMe = await bf("GET", "/api/auth/me");
  const bfEnt = bfMe.j.user.business.freeCampaignEntitlement;
  check("the Block booking consumed the entitlement against its first open offer", bfEnt.state === "used" && bfEnt.offerId === bb1.j.results[0].offerId, JSON.stringify(bfEnt));
  const bfOffers = await bf("GET", "/api/offers");
  const bfOffer = ((bfOffers.j && bfOffers.j.offers) || []).find((o) => o.id === bb1.j.results[0].offerId) || {};
  check("the Block offer is designated the free first campaign", bfOffer.freeFirstCampaign === true, JSON.stringify({ ffc: bfOffer.freeFirstCampaign }));
  const bb2 = await bf("POST", "/api/block/book", { ...blockBody, title: "Block fixture campaign two" });
  check("second Block booking is gated 403 plan_choice_required", bb2.status === 403 && bb2.j && bb2.j.code === "plan_choice_required", `${bb2.status} ${JSON.stringify(bb2.j).slice(0, 200)}`);
  const bfOffers2 = await bf("GET", "/api/offers");
  check("the gated Block attempt stored no new offer", ((bfOffers2.j && bfOffers2.j.offers) || []).length === ((bfOffers.j && bfOffers.j.offers) || []).length);
  const bu = client();
  await bu("POST", "/api/auth/login", { email: "blockused@fixtures.dev", password: "BlockUsed!1" });
  const buTry = await bu("POST", "/api/block/book", blockBody);
  check("used-entitlement planless local: Block booking refused 403 with the plan book", buTry.status === 403 && buTry.j && buTry.j.code === "plan_choice_required" && Array.isArray(buTry.j.plans) && buTry.j.plans.length === 3, `${buTry.status} ${JSON.stringify(buTry.j).slice(0, 200)}`);
  const buOffers = await bu("GET", "/api/offers");
  check("the refused Block booking stored nothing", ((buOffers.j && buOffers.j.offers) || []).length === 0);

  part("F. Fix pass B2: the Swap Bench meets the gate and consumes");
  const sf = client();
  await sf("POST", "/api/auth/login", { email: "swapfresh@fixtures.dev", password: "SwapFresh!1" });
  const sw1 = await sf("POST", "/api/bookings/booking-swap-fresh/swap", { creatorId: "creator-b354-2" });
  check("fresh planless local: first swap sends a live offer", sw1.status === 201 && sw1.j.offer && sw1.j.offer.status === "open", `${sw1.status} ${JSON.stringify(sw1.j).slice(0, 200)}`);
  const sfMe = await sf("GET", "/api/auth/me");
  const sfEnt = sfMe.j.user.business.freeCampaignEntitlement;
  check("the swap consumed the entitlement against the swap offer", sfEnt.state === "used" && sfEnt.offerId === sw1.j.offer.id, JSON.stringify(sfEnt));
  check("the swap offer is designated the free first campaign", sw1.j.offer.freeFirstCampaign === true);
  const sw2 = await sf("POST", "/api/bookings/booking-swap-fresh2/swap", { creatorId: "creator-b354-2" });
  check("second swap is gated 403 plan_choice_required", sw2.status === 403 && sw2.j && sw2.j.code === "plan_choice_required", `${sw2.status} ${JSON.stringify(sw2.j).slice(0, 200)}`);
  const sfOffers = await sf("GET", "/api/offers");
  check("the gated swap stored no new offer", ((sfOffers.j && sfOffers.j.offers) || []).filter((o) => o.swapFromBookingId).length === 1);
  const su2 = client();
  await su2("POST", "/api/auth/login", { email: "swapused@fixtures.dev", password: "SwapUsed!1" });
  const suTry = await su2("POST", "/api/bookings/booking-swap-used/swap", { creatorId: "creator-b354-2" });
  check("used-entitlement planless local: swap refused 403 plan_choice_required", suTry.status === 403 && suTry.j && suTry.j.code === "plan_choice_required", `${suTry.status} ${JSON.stringify(suTry.j).slice(0, 200)}`);
  const suOffers = await su2("GET", "/api/offers");
  check("the refused swap stored nothing", ((suOffers.j && suOffers.j.offers) || []).filter((o) => o.swapFromBookingId).length === 0);

  part("G. Fix pass M1: deal materialization gates and consumes");
  const admin = client();
  const admLogin = await admin("POST", "/api/auth/login", { email: "admin@b354.dev", password: "qa-admin-pass-354" });
  check("admin login for deal fixtures", admLogin.status === 200, `${admLogin.status}`);
  const AGREE = { agreedHonestPosts: true, agreedFtcDisclosure: true, agreedPostCompliance: true, agreedTerms: true };
  async function regBizDeal(email) {
    const c = client();
    const r = await c("POST", "/api/auth/register", { role: "business", name: "Deal Owner", businessName: "Deal " + email, email, password: "DealPass!354", market: "Nashville", city: "Nashville", category: "Restaurant", agreedTerms: true });
    const id = r.j && r.j.user && r.j.user.id;
    if (id) {
      await admin("POST", "/api/admin/review", { userId: id, decision: "approve" });
      await admin("POST", "/api/admin/businesses/activate", { userId: id });
    }
    return { c, id };
  }
  async function regCreatorDeal(handle, email) {
    const c = client();
    const r = await c("POST", "/api/auth/register", { role: "creator", name: "Cr " + handle, email, password: "DealPass!354", market: "Nashville", city: "Nashville", handle, categories: ["Food & Drink"], compCategories: ["Restaurant meals"], tierBand: "Locals", followerCount: 4000, avgViews: 1200, localAudiencePct: 66, ...AGREE });
    const id = r.j && r.j.user && r.j.user.id;
    if (id) {
      await admin("POST", "/api/admin/review", { userId: id, decision: "approve" });
      await c("PATCH", "/api/me/profile", { paidRate: 120 });
    }
    return { c, id };
  }
  const standing = await regCreatorDeal("b354standing", "standing354@fixtures.dev");
  await standing.c("PUT", "/api/me/negotiation", { autoAcceptMin: 80 });
  const plain = await regCreatorDeal("b354plain", "plain354@fixtures.dev");
  check("deal fixtures registered", !!standing.id && !!plain.id, JSON.stringify({ s: standing.id, p: plain.id }));
  const dealFresh = await regBizDeal("dealfresh354@fixtures.dev");
  const autoDeal = await dealFresh.c("POST", "/api/deals", { creatorId: standing.id, kind: "paid", cashRate: 85, hours: 24 });
  check("fresh planless local: standing-terms deal auto-accepts and books", autoDeal.status === 201 && autoDeal.j.deal && autoDeal.j.deal.status === "accepted" && !!(autoDeal.j.booking && autoDeal.j.booking.id), `${autoDeal.status} ${JSON.stringify(autoDeal.j).slice(0, 220)}`);
  const dfMe = await dealFresh.c("GET", "/api/auth/me");
  check("materialization consumed the entitlement", dfMe.j.user.business.freeCampaignEntitlement.state === "used" && dfMe.j.user.business.freeCampaignEntitlement.offerId === (autoDeal.j.booking || {}).offerId, JSON.stringify(dfMe.j.user.business.freeCampaignEntitlement));
  const dealUsed = await regBizDeal("dealused354@fixtures.dev");
  const duFirst = await dealUsed.c("POST", "/api/offers", compOffer("Deal-used first campaign"));
  check("deal-used fixture spends its free campaign on a normal offer first", (duFirst.status === 201 || duFirst.status === 200), `${duFirst.status}`);
  const autoGated = await dealUsed.c("POST", "/api/deals", { creatorId: standing.id, kind: "paid", cashRate: 85, hours: 24 });
  check("used-entitlement planless local: auto-accept materialization is gated 403", autoGated.status === 403 && autoGated.j && autoGated.j.code === "plan_choice_required", `${autoGated.status} ${JSON.stringify(autoGated.j).slice(0, 200)}`);
  const pendDeal = await dealUsed.c("POST", "/api/deals", { creatorId: plain.id, kind: "paid", cashRate: 90, hours: 48 });
  check("a plain deal proposal itself is not gated (a proposal is not a live campaign)", pendDeal.status === 201 && pendDeal.j.deal && pendDeal.j.deal.status === "pending", `${pendDeal.status} ${JSON.stringify(pendDeal.j).slice(0, 200)}`);
  const accGated = await plain.c("POST", `/api/deals/${pendDeal.j.deal.id}/respond`, { action: "accept" });
  check("creator acceptance for a gated business is refused 403 plan_choice_required", accGated.status === 403 && accGated.j && accGated.j.code === "plan_choice_required", `${accGated.status} ${JSON.stringify(accGated.j).slice(0, 200)}`);
  const dealView = await plain.c("GET", `/api/deals/${pendDeal.j.deal.id}`);
  check("the gated deal stays pending, nothing materialized", dealView.j && dealView.j.deal && dealView.j.deal.status === "pending", JSON.stringify(dealView.j && dealView.j.deal && dealView.j.deal.status));
  const duBookings = await dealUsed.c("GET", "/api/bookings");
  check("no booking was stored by the gated materializations", ((duBookings.j && duBookings.j.bookings) || []).filter((b) => b.dealId).length === 0);

  part("H. Fix pass 2 B3: rebook meets the gate and consumes");
  const rebookBody = { creatorId: "creator-b354-1", whatComped: "Dinner for two", dollarCap: 60 };
  const rf = client();
  await rf("POST", "/api/auth/login", { email: "rebookfresh@fixtures.dev", password: "RebookFresh!1" });
  const rb1 = await rf("POST", "/api/offers/rebook", rebookBody);
  check("fresh planless local: first rebook goes live open", rb1.status === 201 && rb1.j.offer && rb1.j.offer.status === "open", `${rb1.status} ${JSON.stringify(rb1.j).slice(0, 200)}`);
  const rfMe = await rf("GET", "/api/auth/me");
  const rfEnt = rfMe.j.user.business.freeCampaignEntitlement;
  check("the rebook consumed the entitlement against the rebook offer", rfEnt.state === "used" && rfEnt.offerId === rb1.j.offer.id, JSON.stringify(rfEnt));
  check("the rebook offer is designated the free first campaign", rb1.j.offer.freeFirstCampaign === true);
  const rb2 = await rf("POST", "/api/offers/rebook", rebookBody);
  check("second rebook is gated 403 plan_choice_required", rb2.status === 403 && rb2.j && rb2.j.code === "plan_choice_required", `${rb2.status} ${JSON.stringify(rb2.j).slice(0, 200)}`);
  const ru = client();
  await ru("POST", "/api/auth/login", { email: "rebookused@fixtures.dev", password: "RebookUsed!1" });
  const ruBefore = await ru("GET", "/api/offers");
  const ruCountBefore = ((ruBefore.j && ruBefore.j.offers) || []).length;
  const ruTry = await ru("POST", "/api/offers/rebook", rebookBody);
  check("used-entitlement planless local: rebook refused 403 with the plan book", ruTry.status === 403 && ruTry.j && ruTry.j.code === "plan_choice_required" && Array.isArray(ruTry.j.plans) && ruTry.j.plans.length === 3, `${ruTry.status} ${JSON.stringify(ruTry.j).slice(0, 200)}`);
  const ruAfter = await ru("GET", "/api/offers");
  check("the refused rebook stored nothing (offer count unchanged)", ((ruAfter.j && ruAfter.j.offers) || []).length === ruCountBefore, `${ruCountBefore} -> ${((ruAfter.j && ruAfter.j.offers) || []).length}`);
  const rp2 = client();
  await rp2("POST", "/api/auth/login", { email: "rebookplanned@fixtures.dev", password: "RebookPlanned!1" });
  const rpTry = await rp2("POST", "/api/offers/rebook", rebookBody);
  check("planned business rebooks ungated", rpTry.status === 201 && rpTry.j.offer && rpTry.j.offer.status === "open", `${rpTry.status} ${JSON.stringify(rpTry.j).slice(0, 200)}`);
  const rpMe = await rp2("GET", "/api/auth/me");
  check("the planned rebook left the plan untouched and materialized no entitlement gate state", rpMe.j.user.business.plan === "growth" && !rpMe.j.user.business.freeCampaignEntitlement, JSON.stringify({ plan: rpMe.j.user.business.plan, ent: rpMe.j.user.business.freeCampaignEntitlement }));

  part("D8. Stored record carries it all (admin read-back)");
  const db = JSON.parse(fs.readFileSync(DB, "utf8"));
  const stored = Object.values(db).find((v) => v && v.role === "business" && v.email === "local354@fixtures.dev");
  check("stored local record: categories, categoryOther, entitlement used, plan growth after the gate pick", !!stored && JSON.stringify(stored.business.categories) === JSON.stringify(["Spa & Wellness", "Other", "Retail"]) && stored.business.categoryOther === "Day spa and sauna" && stored.business.freeCampaignEntitlement.state === "used" && stored.business.plan === "growth", stored ? JSON.stringify(stored.business).slice(0, 240) : "record missing");
} finally {
  server.kill();
  try { fs.unlinkSync(DB); } catch (e) { /* already gone */ }
}

console.log(`\nverify-build354: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
