#!/usr/bin/env node
// verify-build358.mjs — Build -358: business signup sections
// (Jeff, 2026-12-13). Four fixes on renderForBusinesses (one form,
// both scopes):
//   1. SECTIONS: every block gets its own designed section card
//      (stall capture, Step 1, Step 2 with sub-bands, terms and
//      submit footer, the after-form block), in the -352 language.
//      Substance frozen: the field id list is identical to the
//      pristine origin/main (3cb0531) segment, pinned below.
//   2. CATEGORY BUG: signup no longer pre-selects the first
//      category; nothing starts selected. An unselected chip is
//      plain (no focus ring left after a tap, pinned in CSS); a
//      selected chip keeps the -352 gradient wash + ring. The
//      conversation path never pre-selected (pinned). The
//      profile editor still pre-fills from the saved record.
//      EMPTY selection behavior, pinned over HTTP: registration
//      succeeds and the server stores categories ["Other"]
//      (its standing default), category "Other".
//   3. WEBSITE: jb-website and nb-website are type=text with
//      inputmode/autocomplete url and a bare-domain placeholder
//      (no browser URL nag). Server normalization
//      (national.normalizeWebsite358) in the register handler
//      and the profile PATCH: trim, empty stays empty,
//      https:// prepended when no scheme, full URL untouched.
//   4. NATIONAL PRICING: the same words, same position, now in a
//      designed soft ink gradient band (.jb-pricing-band), no
//      longer a pale notice in the form flow.
// Run: node scripts/verify-build358.mjs
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const app = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const router = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const nationalSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/national.js"), "utf8");
const v3 = fs.readFileSync(path.join(ROOT, "public/theme-v3.css"), "utf8");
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
const convoSeg = app.slice(app.indexOf("function jbConvoSteps"), app.indexOf("async function jbConvoFile"));
const css358 = v3.slice(v3.indexOf("Build -358"));

part("A. Stamp");
check("stamp: -358 in build.js and the shell", buildSrc.includes('exports.BUILD_ID = "2026.12.13-358";') && indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.13-358"'));

part("B. Sections: every block in its own designed home");
check("panel carries the jb358 scope alongside jb352", seg.includes('form-panel jb352 jb358'));
check("stall capture is its own section before Step 1", seg.includes('class="jb-sec jb-sec-stall"') && seg.indexOf("jb-sec-stall") < seg.indexOf("Step 1 · Your business"));
check("Step 1 is a designed section card", seg.includes('<div class="fgroup tint jb-sec">'));
check("Step 2 is a designed section card", seg.includes('<div class="fgroup jb-sec">'));
check("terms and submit live in their own Finish section", seg.includes('class="jb-sec jb-sec-submit"') && seg.includes('<p class="fg-kicker">Finish</p>') && seg.indexOf("jb-sec-submit") > seg.indexOf("Step 2 · Where and what"));
check("the after-form block (conversation link, foot line) has a designed home", seg.includes('class="jb-sec jb-sec-after"') && seg.indexOf("jb-sec-after") > seg.indexOf('id="jb-submit"'));
check("sub-bands divide the groups inside the steps (at least 5)", (seg.match(/class="jb-subband"/g) || []).length >= 5, String((seg.match(/class="jb-subband"/g) || []).length));
check("section CSS: white cards, real spacing, ruled section headers, light wash ground", css358.includes(".jb358 .jb-sec") && css358.includes("background: #fff") && css358.includes("margin: 0 0 18px") && css358.includes("border-image: linear-gradient(92deg, #185BFF, #00B67A) 1") && css358.includes("linear-gradient(180deg, #FBFDFC, #F2F7F4)"));
check("section CSS paints no black in the -358 block", !css358.includes("var(--black)") && !css358.includes("#000"));
check("no em dashes in the signup segment or the -358 CSS", !seg.includes("—") && !css358.includes("—"));

part("C. Substance freeze: field ids identical to pristine origin/main 3cb0531");
const FIELD_IDS = ["jb-headline", "jb-active-line", "jb-hl-1", "jb-hl-3", "jb-prefill", "jb-error", "jb-scope", "jb-national-fields", "jb-brand", "jb-website", "jb-name", "jb-business", "jb-email", "jb-password", "jb-category-other-wrap", "jb-category-other", "jb-market-field", "jb-market-search", "jb-market", "jb-custom-wrap", "jb-city-text", "jb-country-text", "jb-state-text", "jb-city-row", "jb-city", "jb-neighborhood", "jb-zip", "jb-about", "jb-pos-other", "jb-terms", "jb-submit", "jb-convo-start", "jb-convo", "jb-foot-line"];
check("every literal field id from the pristine segment is still present, none added or lost", FIELD_IDS.every((id) => seg.includes(`id="${id}"`)), FIELD_IDS.filter((id) => !seg.includes(`id="${id}"`)).join(","));
check("helper-rendered ids survive (category, register, stall capture)", seg.includes('multiChipSelectHtml("jb-category"') && seg.includes('chipSelectHtml("jb-pos"') && seg.includes('stallCapture226Html("business_signup")'));
check("order pin: stall, Step 1, Step 2, terms in the pristine order", seg.indexOf("jb-sec-stall") < seg.indexOf('id="jb-scope"') && seg.indexOf('id="jb-scope"') < seg.indexOf('id="jb-category-other"') && seg.indexOf('id="jb-category-other"') < seg.indexOf('id="jb-terms"'));

part("D. Category select state");
check("signup passes an EMPTY pre-selected list to the category control", seg.includes('multiChipSelectHtml("jb-category", state.boot.businessCategories.map((c) => ({ value: c, label: c })), [], "jbCategorySync354")'));
check("the old first-category pre-select is gone from the whole client", !app.includes("[state.boot.businessCategories[0]]"));
check("conversation path renders its category chips with nothing on", convoSeg.includes('class="chip" data-val=') && !convoSeg.includes('class="chip on"'));
check("profile editor still pre-fills categories from the saved record (unchanged)", app.includes('multiChipSelectHtml("bp-category", state.boot.businessCategories.map((c) => ({ value: c, label: c })), Array.isArray(b.categories) && b.categories.length ? b.categories : (b.category ? [b.category] : []), "bpCategorySync354")'));
check("unselected chip is plain after a tap: focus rules strip outline, ring and fill for :not(.on)", css358.includes(".jb358 .rchip:not(.on):focus") && css358.includes("box-shadow: none") && css358.includes(".jb358 .rchip:focus, .jb358 .rchip:focus-visible { outline: none; }"));
check("selected chip keeps the -352 gradient wash + ring, including on focus", v3.includes(".jb352 .rchip.on") && v3.includes("inset 0 0 0 2px #0AA6C2") && css358.includes(".jb358 .rchip.on:focus { box-shadow: inset 0 0 0 2px #0AA6C2; }"));

part("E. Website field + normalization");
check("jb-website is a text input with url inputmode/autocomplete and a bare-domain placeholder", seg.includes('<input id="jb-website" type="text" inputmode="url" autocomplete="url" placeholder="yourbrand.com">'));
check("no type=url website input remains in the signup segment", !seg.includes('id="jb-website" type="url"'));
check("nb-website (national brand editor) carries the same treatment", app.includes('<input id="nb-website" type="text" inputmode="url" autocomplete="url"') && app.includes('id="nb-website" type="text" inputmode="url" autocomplete="url" value="${esc(bz.website || "")}" placeholder="yourbrand.com"'));
check("normalizeWebsite358 is defined and exported in national.js", nationalSrc.includes("function normalizeWebsite358(raw)") && nationalSrc.includes("normalizeWebsite358,"));
check("register handler stores the normalized website", router.includes("websiteUrl = national.normalizeWebsite358(b.website);"));
check("profile PATCH normalizes the website and lets empty stay empty", router.includes("const normalized358 = national.normalizeWebsite358(b.website);") && router.includes('bz.website = "";') && router.includes("bz.website = normalized358;"));
const require = createRequire(path.join(ROOT, "package.json"));
const national = require(path.join(ROOT, "netlify/functions/lib/national.js"));
check("normalize: bare domain gains https://", national.normalizeWebsite358("tropicaloasis.com") === "https://tropicaloasis.com", national.normalizeWebsite358("tropicaloasis.com"));
check("normalize: www. address gains https://", national.normalizeWebsite358("www.examplebrand.com") === "https://www.examplebrand.com");
check("normalize: full URL is left exactly as typed", national.normalizeWebsite358("https://full.example.com/menu") === "https://full.example.com/menu" && national.normalizeWebsite358("http://plain.example.com") === "http://plain.example.com");
check("normalize: empty stays empty and whitespace trims", national.normalizeWebsite358("") === "" && national.normalizeWebsite358("   ") === "" && national.normalizeWebsite358("  spaced.com  ") === "https://spaced.com");

part("F. National pricing band");
check("pricing band carries the exact standing words", seg.includes('class="jb-pricing-band"') && seg.includes("National pricing is custom Enterprise pricing, set with the Magpie team. Nothing is charged at signup, and there is no checkout."));
check("pricing no longer renders as a pale notice in the flow", !seg.includes('<div class="notice blue">National pricing'));
check("pricing band uses the soft ink gradient family", css358.includes(".jb358 .jb-pricing-band") && css358.includes("linear-gradient(120deg, #1E4A41, #173B34 55%, #122E2A)"));
check("pricing band sits inside the national fields, in its standing position", seg.indexOf("jb-pricing-band") > seg.indexOf('id="jb-website"') && seg.indexOf("jb-pricing-band") < seg.indexOf('id="jb-name"'));

part("G. Behavioral over HTTP");
const PORT = 8958;
const BASE = `http://127.0.0.1:${PORT}`;
const DB = path.join(os.tmpdir(), `signl-verify-b358-${Date.now()}.json`);
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL: "admin@b358.dev", ADMIN_PASSWORD: "qa-admin-pass-358" };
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
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); up = r.status > 0; } catch (e) { await new Promise((r) => setTimeout(r, 250)); } }
  check("dev server boots", up);
  const bootRes = await fetch(BASE + "/api/bootstrap");
  check("bootstrap carries the -358 stamp", bootRes.headers.get("x-signl-build") === "2026.12.13-358", String(bootRes.headers.get("x-signl-build")));

  const natBody = (email, website, extra) => ({ role: "business", scope: "national", name: "Nat Owner", businessName: "Nat Fixture " + email, brandName: "Nat Fixture", email, password: "NatPass!358", agreedTerms: true, ...(website !== undefined ? { website } : {}), ...(extra || {}) });

  const n1 = client();
  const r1 = await n1("POST", "/api/auth/register", natBody("nat1@fixtures.dev", "tropicaloasis.com", { categories: [] }));
  check("national signup with a bare domain and NO categories succeeds", r1.status === 200 || r1.status === 201, `${r1.status} ${JSON.stringify(r1.j).slice(0, 200)}`);
  const b1 = (r1.j.user || {}).business || {};
  check("bare domain stored as https://domain", b1.website === "https://tropicaloasis.com", String(b1.website));
  check("EMPTY categories behavior pinned: server default stores categories [\"Other\"], category \"Other\", no error", JSON.stringify(b1.categories) === JSON.stringify(["Other"]) && b1.category === "Other", JSON.stringify({ cats: b1.categories, cat: b1.category }));

  const n2 = client();
  const r2 = await n2("POST", "/api/auth/register", natBody("nat2@fixtures.dev", "www.examplebrand.com", { categories: ["Retail"] }));
  const b2 = (r2.j.user || {}).business || {};
  check("www. address stored with https://", (r2.status === 200 || r2.status === 201) && b2.website === "https://www.examplebrand.com", `${r2.status} ${String(b2.website)}`);

  const n3 = client();
  const r3 = await n3("POST", "/api/auth/register", natBody("nat3@fixtures.dev", "https://full.example.com/menu", { categories: ["Retail"] }));
  const b3 = (r3.j.user || {}).business || {};
  check("full URL stored unchanged", (r3.status === 200 || r3.status === 201) && b3.website === "https://full.example.com/menu", `${r3.status} ${String(b3.website)}`);

  const p1 = await n1("PATCH", "/api/me/profile", { website: "patchbrand.com" });
  const pb1 = (p1.j.user || {}).business || {};
  check("profile PATCH stores a bare domain as a full URL", p1.status === 200 && pb1.website === "https://patchbrand.com", `${p1.status} ${String(pb1.website)}`);
  const p2 = await n1("PATCH", "/api/me/profile", { website: "" });
  const pb2 = (p2.j.user || {}).business || {};
  check("profile PATCH: empty website stays empty (clears, no error)", p2.status === 200 && pb2.website === "", `${p2.status} ${JSON.stringify(pb2.website)}`);

  const loc = client();
  const rl = await loc("POST", "/api/auth/register", { role: "business", name: "Local Owner", businessName: "Local Fixture Cafe", email: "local358@fixtures.dev", password: "LocalPass!358", market: "Nashville", city: "Nashville", categories: [], agreedTerms: true });
  const bl = (rl.j.user || {}).business || {};
  check("local signup with EMPTY categories also lands on the server default [\"Other\"]", (rl.status === 200 || rl.status === 201) && JSON.stringify(bl.categories) === JSON.stringify(["Other"]), `${rl.status} ${JSON.stringify(bl.categories)}`);
} finally {
  server.kill("SIGTERM");
}

console.log(`\nverify-build358: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
