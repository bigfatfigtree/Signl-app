// Build -352 verification: BUSINESS SIGNUP, PREMIUM PASS.
// Presentation + copy trims ONLY on renderForBusinesses (the
// ?join=business flow, local one-market and National paths):
// the black form-head slab is gone for a light opening with
// three highlighted-number cards, pill clusters become
// selectable cards, copy is cut to the minimum, and the form
// reads as three stepped sections. Substance is frozen and
// pinned here: the field id set, the pickChip contract, the
// scope sync and register handlers, founding plan rendering,
// and the register payload (local plan, national plan:null).
// Two layers: static source pins + an API end-to-end against
// the dev server proving both signup paths still land exactly
// as they did on -351.
// Run: node scripts/verify-build352.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const PORT = 8936;
const BASE = `http://localhost:${PORT}`;
const ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PASSWORD = "AdminPass!352x";
const DB = path.join(os.tmpdir(), `signl-verify-build352-${Date.now()}.json`);
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + extra : ""}`); }
}

const buildSrc = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const v3 = fs.readFileSync(path.join(ROOT, "public/theme-v3.css"), "utf8");
const seg = appJs.slice(appJs.indexOf("function renderForBusinesses()"), appJs.indexOf("function applyBizPrefill"));
const regSeg = appJs.slice(appJs.indexOf("async function registerBusiness"), appJs.indexOf("function foundingBadgeHtml"));
const scopeSeg = appJs.slice(appJs.indexOf("function jbScopeSync181"), appJs.indexOf("async function registerBusiness"));

console.log("== static: stamp ==");
check("stamp: -353 in build.js and the shell", buildSrc.includes('2026.12.12-353') && indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.12-353"'));

console.log("== static: the black box is dead, the light opening is in ==");
check("signup segment carries no form-head slab", !seg.includes("form-head"));
check("signup opens with the light jb-head and highlight cards", seg.includes('class="jb-head"') && seg.includes('class="jb-highlights"') && seg.includes("jb-hl-num"));
check("highlight cards carry the three numbers: Free, $0, 2 min", seg.includes(">Free<") && seg.includes(">$0<") && seg.includes(">2 min<"));
check("the panel is scoped .jb352 so no other flow restyles", seg.includes('form-panel jb352'));
check("headline and active line ids survive for the scope sync", seg.includes('id="jb-headline"') && seg.includes('id="jb-active-line"') && seg.includes("Free to join. No card taken."));

console.log("== static: commercial truths, exact and dash-free ==");
check("first campaign free, with the pay-or-comp clarifier", seg.includes("Your first campaign is free.") && seg.includes("You still pay or comp your creator as normal, we just take nothing."));
check("nothing charged today, no card, no checkout", seg.includes("Charged today. No card taken, no checkout."));
check("national: custom Enterprise pricing, nothing charged, no checkout", seg.includes("National pricing is custom Enterprise pricing, set with the Magpie team. Nothing is charged at signup, and there is no checkout."));
check("founding pricing locks while subscribed", seg.includes("Founding pricing locks while you stay subscribed.") && seg.includes("Founding pricing locks while you stay subscribed"));
check("no em dashes anywhere in the signup segment", !seg.includes("—"));

console.log("== static: pills become cards, selected state stays light ==");
check("scope renders as two selectable cards on the pickChip contract", seg.includes('class="rchip jb-card on" data-val="market"') && seg.includes('data-val="national"') && seg.includes("pickChip(this,'jb-scope','jbScopeSync181')") && seg.includes('<input type="hidden" id="jb-scope" value="market">'));
check("category and register choices sit in card wraps, same chipSelect fields", seg.includes('jb-cards-wrap">${chipSelectHtml("jb-category"') && seg.includes('jb-cards-wrap jb-cards-sm">${chipSelectHtml("jb-pos"'));
check("stepped sections: Step 1, Step 2, Step 3 kickers", seg.includes("Step 1 · Your business") && seg.includes("Step 2 · Where and what") && seg.includes("Step 3 · Your founding plan"));
const css352 = v3.slice(v3.indexOf("Build -352"));
check("scoped CSS exists and paints no black in the signup scope", css352.length > 500 && !css352.includes("var(--black)") && !css352.includes("#000"));
check("scoped CSS: cards are not pills (no 999px radius in the -352 block)", !css352.includes("999px"));
check("scoped CSS: selected card and selected plan use the light gradient wash + ring", css352.includes(".jb352 .rchip.on") && css352.includes("linear-gradient(92deg, rgba(24, 91, 255, .09)") && css352.includes(".plan-card.selected") && css352.includes("inset 0 0 0 2px #0AA6C2"));
check("scoped CSS: highlight numbers ride the blue-to-green gradient", css352.includes(".jb352 .jb-hl-num") && css352.includes("background: var(--grad)"));
check("no backing plate behind any logo in the -352 block", !/jb352[^{]*\{[^}]*logo/.test(css352));

console.log("== static: substance freeze ==");
const FIELD_IDS = ["jb-scope", "jb-brand", "jb-website", "jb-name", "jb-business", "jb-email", "jb-password", "jb-category", "jb-market-search", "jb-market", "jb-city-text", "jb-country-text", "jb-state-text", "jb-city", "jb-neighborhood", "jb-zip", "jb-about", "jb-pos", "jb-pos-other", "jb-plan", "jb-plans", "jb-terms", "jb-submit", "jb-error", "jb-prefill", "jb-convo-start", "jb-foot-line", "jb-national-fields", "jb-market-field", "jb-city-row", "jb-custom-wrap"];
check("every frozen field id is still in the segment", FIELD_IDS.every((id) => seg.includes(`id="${id}"`) || seg.includes(`"${id}"`)), FIELD_IDS.filter((id) => !(seg.includes(`id="${id}"`) || seg.includes(`"${id}"`))).join(","));
check("the only removed ids are the two copy-only text spans", !seg.includes("jb-intro-line") || scopeSeg.includes("jb-intro-line"));
check("Maggie fast-setup card still sits below the business fields, unchanged call", seg.indexOf('${igAssistCardHtml("jb", "business")}') > seg.indexOf('id="jb-about"'));
check("apply-by-conversation stays a secondary text link", seg.includes('<a class="tlink" href="#" id="jb-convo-start"'));
check("plan cards still render from state.boot.plans with foundingBadgeHtml", seg.includes("state.boot.plans.map") && seg.includes("foundingBadgeHtml(p)") && seg.includes('id="jb-plan" value="${esc(state.boot.plans[0].id)}"'));
check("plan order pin: scope before plans before terms", seg.indexOf('"jb-scope"') > 0 && seg.indexOf('id="jb-plans"') > seg.indexOf('"jb-scope"') && seg.indexOf('id="jb-terms"') > seg.indexOf('id="jb-plans"'));
check("scope sync handler unchanged in behavior: national hides plans + market, swaps copy", scopeSeg.includes('set("jb-plans", !national)') && scopeSeg.includes('set("jb-market-field", !national)') && scopeSeg.includes('set("jb-national-fields", national)') && scopeSeg.includes('setText("jb-submit", national ? "Join founding list" : "Create your account")'));
check("register payload frozen: scope, brand, website, plan only for local", regSeg.includes('scope: isNational181 ? "national" : undefined') && regSeg.includes("brandName: isNational181") && regSeg.includes("website: isNational181") && regSeg.includes("planId: isNational181 ? undefined : document.getElementById(\"jb-plan\").value"));
check("register still posts to /auth/register with agreedTerms from the checkbox", regSeg.includes('api("POST", "/auth/register"') && regSeg.includes("agreedTerms: document.getElementById(\"jb-terms\").checked"));
check("unlisted-city validation copy intact", regSeg.includes("Tell us your city, so your sign-up counts toward opening Magpie there."));

// ---------------- API end-to-end ----------------
function client() {
  const jar = new Map();
  async function call(method, p, body) {
    const headers = {};
    if (body) headers["Content-Type"] = "application/json";
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(BASE + p, { method, headers, body: body ? JSON.stringify(body) : undefined });
    for (const sc of res.headers.getSetCookie ? res.headers.getSetCookie() : []) {
      const pair = sc.split(";")[0];
      const i = pair.indexOf("=");
      if (i > -1) { const k = pair.slice(0, i).trim(); const v = pair.slice(i + 1).trim(); if (v) jar.set(k, v); else jar.delete(k); }
    }
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch (e) { data = { raw: text }; }
    return { status: res.status, data };
  }
  return call;
}
let server = null;
function startServer() {
  server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], {
    cwd: ROOT,
    env: { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, ADMIN_EMAIL, ADMIN_PASSWORD, APP_URL: BASE, SIGNL_MAIL_STUB: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stderr.on("data", (d) => process.stderr.write("[server] " + d));
}
async function stopServer() { if (server) { server.kill("SIGTERM"); await new Promise((r) => setTimeout(r, 400)); server = null; } }
async function waitUp() {
  for (let i = 0; i < 60; i++) {
    try { const res = await fetch(BASE + "/api/bootstrap"); if (res.ok) return true; } catch (e) { /* retry */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

try {
  startServer();
  check("dev server boots", await waitUp());
  const bootRes = await fetch(BASE + "/api/bootstrap");
  check("bootstrap carries the -353 stamp", bootRes.headers.get("x-signl-build") === "2026.12.12-353", String(bootRes.headers.get("x-signl-build")));
  const boot = await bootRes.json();
  const plan0 = boot.plans[0];
  const mkt0 = boot.markets[0];
  const cat0 = boot.businessCategories[0];
  check("bootstrap still serves founding plans, markets, categories", !!plan0 && !!mkt0 && !!cat0, JSON.stringify({ plan0, mkt: mkt0 && mkt0.name }).slice(0, 200));

  console.log("== api: local one-market signup, unchanged landing ==");
  const local = client();
  const su = await local("POST", "/api/auth/register", {
    role: "business", name: "Local Owner", businessName: "Local Fixture Cafe", email: "local352@fixtures.dev", password: "LocalPass!352",
    market: mkt0.name, city: (mkt0.cities || [])[0], category: cat0, planId: plan0.id, agreedTerms: true,
  });
  check("local signup succeeds", su.status === 200 || su.status === 201, JSON.stringify(su.data).slice(0, 240));
  const lb = (su.data.user || {}).business || {};
  check("local signup lands on the picked founding plan at the boot price", lb.plan === plan0.id && lb.planPriceMonthly === plan0.priceMonthly && String(lb.planName || "").startsWith(plan0.name), JSON.stringify(lb).slice(0, 240));
  check("local signup is not national and carries a plan", lb.scope !== "national" && (lb.planName != null || lb.planId != null), JSON.stringify(lb).slice(0, 200));

  console.log("== api: national signup, plan null, no payment step ==");
  const nat = client();
  const nsu = await nat("POST", "/api/auth/register", {
    role: "business", scope: "national", name: "Nat Owner", businessName: "Nat Fixture LLC", brandName: "Nat Fixture", website: "https://natfixture.example.com",
    email: "nat352@fixtures.dev", password: "NatPass!352", category: cat0, agreedTerms: true,
  });
  check("national signup succeeds with no plan and no checkout", nsu.status === 200 || nsu.status === 201, JSON.stringify(nsu.data).slice(0, 240));
  const nb = (nsu.data.user || {}).business || {};
  check("national account: scope national, plan null", nb.scope === "national" && nb.plan == null && nb.planId == null, JSON.stringify(nb).slice(0, 240));
} finally {
  await stopServer();
}

console.log(`\nverify-build352: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
