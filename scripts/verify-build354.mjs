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
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const app = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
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
check("stamp: -354 in build.js and the shell", buildSrc.includes("2026.12.12-354") && indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.12-354"'));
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

part("D. Behavioral over HTTP");
const PORT = 8954;
const BASE = `http://127.0.0.1:${PORT}`;
const DB = path.join(os.tmpdir(), `signl-verify-b354-${Date.now()}.json`);
fs.writeFileSync(DB, JSON.stringify({ "config:markets": { flags: { Nashville: true } } }));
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
  check("bootstrap carries the -354 stamp", bootRes.headers.get("x-signl-build") === "2026.12.12-354", String(bootRes.headers.get("x-signl-build")));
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
