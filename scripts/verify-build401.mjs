#!/usr/bin/env node
// Build -401 fixture suite: Singapore gets its SGD founding
// price book (Jeff's decision, 2026-12-15). Jeff set the
// tiers himself as clean local numbers — S$250 / S$450 /
// S$900 a month (5 / 10 / 20 creator visits), 3-month
// minimum, unused visits roll one month — NOT an FX
// conversion of the USD canon. The founding credit mirrors
// the USD book's $100 shape in SGD: S$100, first months
// S$150 / S$350 / S$800. The market record gains the SGD
// currency override in the London shape (Build -89
// pattern): currency "SGD", currencySymbol "S$", paidFloor
// 65 (the $50 canon at a clean local point, USD/SGD ~1.29).
// Data-only in markets.js plus stamps/pins: no router.js
// change, no loader, no store access added. Money stays
// Recorded-class only — no Stripe prices exist for the SGD
// book and none may be created from it. No other market's
// book, floor or currency changes; the roster stays 77
// markets / 21 countries.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(ROOT, "package.json"));
let pass = 0, fail = 0;
const failures = [];
const check = (name, ok, extra = "") => { if (ok) { pass++; console.log(`  PASS  ${name}`); } else { fail++; failures.push(name); console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`); } };

const STAMP = "2026.12.15-410";
const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const marketsJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/markets.js"), "utf8");

console.log("== stamp -401 ==");
check(`BUILD_ID is ${STAMP}`, buildJs.includes(`exports.BUILD_ID = "${STAMP}"`));
check(`shell stamp is ${STAMP} x5`, indexHtml.includes(`window.__SIGNL_BUILD__ = "${STAMP}"`) && (indexHtml.match(/2026\.12\.15-410/g) || []).length >= 5 && !indexHtml.includes("2026.12.15-400"));
check(`app.js stamp is ${STAMP}`, indexHtml.includes(`/app.js?v=${STAMP}`));
check("pre-build asset check: every asset index.html references exists on disk", ["/styles.css", "/theme-v2.css", "/theme-v3.css", "/profile356.css", "/app.js"].every((a) => fs.existsSync(path.join(ROOT, "public", a.slice(1)))));
check("LOADER RULE: router.js untouched by this build (store.get count 619, the -399 count; this build adds none); + 3 sanctioned from Build -402: the bizapp converter's point gets (bizapp record, prior converted user, email index), keyed reads in the intake/admin conversion path only, no prefix scans; + 3 sanctioned from Build -404: the Facebook lane's point gets (the sync pass's user-record read and the sync/page routes' fresh user-record re-reads; single-record reads by primary key, no prefix scans)", (routerJs.match(/store\.get\(/g) || []).length === 619, String((routerJs.match(/store\.get\(/g) || []).length));

console.log("== the SGD book ==");
const { MARKETS, SGD_PLANS, PLAN_BOOK, currencyForMarket, paidFloorForMarket, planBookFor, planInBook } = require(path.join(ROOT, "netlify/functions/lib/markets.js"));
check("roster is unchanged at 77 markets / 21 countries", MARKETS.length === 77 && new Set(MARKETS.map((m) => m.country)).size === 21, String(MARKETS.length));
const sg = MARKETS.find((x) => x.id === "singapore");
check("Singapore record exact (name, label, country, cities)", !!sg && sg.name === "Singapore" && sg.label === "Singapore" && sg.country === "Singapore" && JSON.stringify(sg.cities) === JSON.stringify(["Singapore"]));
check("Singapore carries the SGD override (SGD / S$ / floor 65)", !!sg && sg.currency === "SGD" && sg.currencySymbol === "S$" && sg.paidFloor === 65, sg ? JSON.stringify([sg.currency, sg.currencySymbol, sg.paidFloor]) : "missing");
check("Singapore still sits immediately after Dubai in the roster", MARKETS.findIndex((x) => x.id === "singapore") === MARKETS.findIndex((x) => x.id === "dubai") + 1);
check("currencyForMarket(\"Singapore\") = SGD / S$ / 65, by name and by id", (() => { const a = currencyForMarket("Singapore"); const b = currencyForMarket("singapore"); return a.code === "SGD" && a.symbol === "S$" && a.paidFloor === 65 && b.code === "SGD" && paidFloorForMarket("Singapore") === 65; })(), JSON.stringify(currencyForMarket("Singapore")));
check("PLAN_BOOK has exactly 16 books and SGD is registered", Object.keys(PLAN_BOOK).length === 16 && PLAN_BOOK.SGD === SGD_PLANS, Object.keys(PLAN_BOOK).join(","));
check("planBookFor(\"SGD\") returns the SGD book (3 plans)", planBookFor("SGD") === SGD_PLANS && SGD_PLANS.length === 3);
check("SGD ids/names/minMonths/visits match the shared shape", SGD_PLANS.every((p, i) => p.id === ["self-service", "growth", "managed"][i] && p.name === ["Self-Service", "Growth", "Managed"][i] && p.minMonths === 3 && p.visitsPerMonth === [5, 10, 20][i]));
check("SGD tiers are Jeff's numbers: S$250 / S$450 / S$900", JSON.stringify(SGD_PLANS.map((p) => p.priceMonthly)) === JSON.stringify([250, 450, 900]), JSON.stringify(SGD_PLANS.map((p) => p.priceMonthly)));
check("SGD founding credit is S$100 on every tier, first months S$150 / S$350 / S$800", SGD_PLANS.every((p) => p.foundingCredit === 100) && JSON.stringify(SGD_PLANS.map((p) => p.firstMonthPriceMonthly)) === JSON.stringify([150, 350, 800]));
check("SGD firstMonth = price - credit on every tier", SGD_PLANS.every((p) => p.firstMonthPriceMonthly === p.priceMonthly - p.foundingCredit));
check("SGD vatNote is the GST line on every tier", SGD_PLANS.every((p) => p.vatNote === "Plus GST where it applies."), JSON.stringify(SGD_PLANS.map((p) => p.vatNote)));
check("SGD feature lists match EUR_PLANS exactly (the shared local-book shape)", JSON.stringify(SGD_PLANS.map((p) => p.features)) === JSON.stringify(planBookFor("EUR").map((p) => p.features)));
check("planInBook resolves inside the SGD book", planInBook("growth", "SGD").priceMonthly === 450 && planInBook("self-service", "SGD").priceMonthly === 250 && planInBook("managed", "SGD").priceMonthly === 900);
check("markets.js creates no Stripe price for the SGD book (Recorded-class only)", !/SGD[^]*?price_1/.test(marketsJs) && !marketsJs.includes("STRIPE") );

console.log("== no other market repriced ==");
check("USD book untouched (199/349/699, credit 100, first months 99/249/599)", JSON.stringify(planBookFor("USD").map((p) => [p.priceMonthly, p.foundingCredit, p.firstMonthPriceMonthly])) === JSON.stringify([[199, 100, 99], [349, 100, 249], [699, 100, 599]]));
check("AED book untouched (729/1279/2549)", JSON.stringify(planBookFor("AED").map((p) => p.priceMonthly)) === JSON.stringify([729, 1279, 2549]));
check("GBP book untouched (149/269/549)", JSON.stringify(planBookFor("GBP").map((p) => p.priceMonthly)) === JSON.stringify([149, 269, 549]));
check("ZAR book untouched (3449/6099/12199)", JSON.stringify(planBookFor("ZAR").map((p) => p.priceMonthly)) === JSON.stringify([3449, 6099, 12199]));
check("sample markets keep their currency and floor (Miami USD/50, Dubai AED/180, London GBP/40, Toronto CAD/70)", currencyForMarket("Miami").code === "USD" && currencyForMarket("Miami").paidFloor === 50 && currencyForMarket("Dubai").code === "AED" && currencyForMarket("Dubai").paidFloor === 180 && currencyForMarket("London").code === "GBP" && currencyForMarket("London").paidFloor === 40 && currencyForMarket("Toronto").code === "CAD" && currencyForMarket("Toronto").paidFloor === 70);
check("Singapore is the only market on the SGD book", MARKETS.filter((m) => m.currency === "SGD").map((m) => m.id).join(",") === "singapore", MARKETS.filter((m) => m.currency === "SGD").map((m) => m.id).join(","));

console.log("== the pricing surface a Singapore business sees (saleskit proposal model) ==");
{
  const sk = require(path.join(ROOT, "netlify/functions/lib/saleskit.js"));
  const model = sk.proposalModel331({ businessName: "Fixture SG Biz", address: "1 Test Rd", match: { market: "Singapore", creatorCount: 0, combinedLocalFollowers: 0, combinedTotalFollowers: 0, creators: [] }, generatedAt: "2026-12-15T00:00:00.000Z" });
  check("proposal model for a Singapore business resolves currency SGD / S$", model.currency.code === "SGD" && model.currency.symbol === "S$", JSON.stringify(model.currency));
  check("proposal model plans are S$250 / S$450 / S$900 with first months 150 / 350 / 800", JSON.stringify(model.plans.map((p) => [p.priceMonthly, p.firstMonthPriceMonthly])) === JSON.stringify([[250, 150], [450, 350], [900, 800]]), JSON.stringify(model.plans));
  const html = sk.proposalHtml331(model, { origin: "https://app.magpielocal.com" });
  check("rendered proposal HTML shows S$250, S$450 and S$900", html.includes("S$250") && html.includes("S$450") && html.includes("S$900"));
  check("rendered proposal HTML has no USD plan leak ($199 / $349 / $699)", !html.includes("$199") && !html.includes("$349") && !html.includes("$699"));
}

console.log("== bootstrap over HTTP: Singapore served with its SGD fields ==");
const PORT = 9001;
const BASE = `http://127.0.0.1:${PORT}`;
const DB = path.join(os.tmpdir(), `signl-verify-b401-${Date.now()}.json`);
fs.writeFileSync(DB, "{}");
const env = { ...process.env, SIGNL_LOCAL: "1", SIGNL_LOCAL_DB: DB, SIGNL_MAIL_STUB: "1", APP_URL: BASE, ADMIN_EMAIL: "admin@b401.dev", ADMIN_PASSWORD: "qa-admin-pass-401" };
for (const k of ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN", "NOTIFY_EMAIL_PROVIDER", "FIREBASE_SERVICE_ACCOUNT_JSON", "STRIPE_SECRET_KEY", "STRIPE_CONNECT_CLIENT_ID", "SIGNL_TEST_ALLOW_BUSINESS"]) delete env[k];
const server = spawn("node", ["scripts/dev-server.mjs", String(PORT)], { cwd: ROOT, env, stdio: "ignore" });
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) { try { const r = await fetch(BASE + "/api/bootstrap"); up = r.status > 0; } catch (e) { await new Promise((r) => setTimeout(r, 250)); } }
  check("dev server boots", up);
  const bootRes = await fetch(BASE + "/api/bootstrap");
  check("bootstrap carries the -401 stamp", bootRes.headers.get("x-signl-build") === STAMP, String(bootRes.headers.get("x-signl-build")));
  const boot = await bootRes.json();
  check("bootstrap serves the full 77-market roster", Array.isArray(boot.markets) && boot.markets.length === 77, String(boot.markets && boot.markets.length));
  const bootSg = Array.isArray(boot.markets) ? boot.markets.find((m) => m.id === "singapore") : null;
  check("bootstrap serves Singapore with currency SGD, symbol S$, floor 65", !!bootSg && bootSg.currency === "SGD" && bootSg.currencySymbol === "S$" && bootSg.paidFloor === 65, bootSg ? JSON.stringify([bootSg.currency, bootSg.currencySymbol, bootSg.paidFloor]) : "missing");
  check("bootstrap payments stay gated (billingLive and connectLive false, no Stripe key in fixture)", !!boot.payments && boot.payments.billingLive === false && boot.payments.connectLive === false, JSON.stringify(boot.payments));
  // Fixture-store E2E business signup selecting Singapore
  const reg = await fetch(BASE + "/api/auth/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ role: "business", name: "Fixture Owner", email: "singapore401biz@fixtures.dev", password: "claim-pass-1234", market: "Singapore", businessName: "Fixture SG Biz", agreedTerms: true }) });
  let regData = {};
  try { regData = await reg.json(); } catch (e) {}
  check("fixture business signup selecting Singapore succeeds (201)", reg.status === 201, `${reg.status} ${JSON.stringify(regData).slice(0, 200)}`);
  check("fixture business record carries market \"Singapore\"", !!regData.user && regData.user.market === "Singapore", JSON.stringify(regData.user && regData.user.market));
} finally {
  server.kill();
  try { fs.unlinkSync(DB); } catch (e) { /* already gone */ }
}

console.log(`\nverify-build401: ${pass} passed, ${fail} failed`);
if (failures.length) { console.log("FAILURES:\n - " + failures.join("\n - ")); process.exit(1); }
if (fail) process.exit(1);
