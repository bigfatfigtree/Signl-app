#!/usr/bin/env node
// Build -467 fixture suite: the approved pricing package (Jeff,
// 2026-12-20, "Approve all changes and builds").
//   - Top tier $699 -> $599 standard / $499 founding (USD book).
//   - Tier display name Managed -> Scale in EVERY currency book;
//     the plan id stays "managed" (stored records carry it).
//   - The 3-month minimum is abolished: minMonths 0 on every plan
//     in every book, month to month, and the billing logic in
//     router.js (ccBusinesses) returns no minimum — the old
//     hardcoded fallback of 3 is removed so a missing value can
//     never silently reinstate a minimum.
//   - "visits" -> "bookings" on the USD plan features, plus the
//     ROI line on all three USD plans.
//   - The partner clawback line in app.js is HELD (partner policy
//     Jeff has not ruled on): it must remain byte-identical.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(ROOT, "package.json"));
let pass = 0, fail = 0;
const failures = [];
const check = (name, ok, extra = "") => { if (ok) { pass++; console.log(`  PASS  ${name}`); } else { fail++; failures.push(name); console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`); } };

const STAMP = "2026.12.20-467";
const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const marketsJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/markets.js"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const bizdevJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/bizdev.js"), "utf8");
const sigaiJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/sigai.js"), "utf8");
const sigdataJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/sigdata.js"), "utf8");

console.log("== stamp -467 ==");
check(`BUILD_ID is ${STAMP}`, buildJs.includes(`exports.BUILD_ID = "${STAMP}"`));
check("shell stamp in lockstep (build + every asset ?v=)", indexHtml.includes(`window.__SIGNL_BUILD__ = "${STAMP}"`) && (indexHtml.match(/2026\.12\.20-467/g) || []).length >= 6 && !indexHtml.includes("2026.12.20-466"));
check("pre-build asset check: every asset index.html references exists on disk", ["/styles.css", "/theme-v2.css", "/theme-v3.css", "/profile356.css", "/app.js"].every((a) => fs.existsSync(path.join(ROOT, "public", a.slice(1)))));

console.log("== the books ==");
const { PLAN_BOOK } = require(path.join(ROOT, "netlify/functions/lib/markets.js"));
const codes = Object.keys(PLAN_BOOK);
check("17 currency books registered", codes.length === 17, codes.join(","));
for (const code of codes) {
  const b = PLAN_BOOK[code];
  check(`${code}: ids/shape intact, minMonths 0 on all, top tier is Scale (id "managed")`,
    Array.isArray(b) && b.length === 3
    && JSON.stringify(b.map((p) => p.id)) === JSON.stringify(["self-service", "growth", "managed"])
    && b.every((p) => p.minMonths === 0)
    && b[2].name === "Scale"
    && JSON.stringify(b.map((p) => p.visitsPerMonth)) === JSON.stringify([5, 10, 20]),
    JSON.stringify(b.map((p) => [p.name, p.minMonths])));
}
const usd = PLAN_BOOK.USD;
check("USD book: $199 / $349 / $599, founding first months $99 / $249 / $499, credit $100",
  JSON.stringify(usd.map((p) => [p.priceMonthly, p.foundingCredit, p.firstMonthPriceMonthly])) === JSON.stringify([[199, 100, 99], [349, 100, 249], [599, 100, 499]]),
  JSON.stringify(usd.map((p) => p.priceMonthly)));
check("USD features: bookings wording + the ROI line on all three plans",
  usd.every((p) => p.features.some((f) => f.includes("bookings / month")) && p.features.includes("Track the ROI on every booking, on a live receipt.")));
check("USD features: no visits-per-month wording, no coordinator/done-for-you copy on Scale",
  usd.every((p) => !p.features.some((f) => f.includes("visits / month")))
  && !usd[2].features.some((f) => /coordinator|spent for you|scheduling handled/.test(f)));
check("non-USD prices unchanged (GBP 149/269/549, EUR 179/309/619, SGD 250/450/900, INR 4999/9999/19999)",
  JSON.stringify(PLAN_BOOK.GBP.map((p) => p.priceMonthly)) === JSON.stringify([149, 269, 549])
  && JSON.stringify(PLAN_BOOK.EUR.map((p) => p.priceMonthly)) === JSON.stringify([179, 309, 619])
  && JSON.stringify(PLAN_BOOK.SGD.map((p) => p.priceMonthly)) === JSON.stringify([250, 450, 900])
  && JSON.stringify(PLAN_BOOK.INR.map((p) => p.priceMonthly)) === JSON.stringify([4999, 9999, 19999]));
check("markets.js source: no minMonths: 3 and no \"Managed\" plan name left",
  !marketsJs.includes("minMonths: 3") && !marketsJs.includes('name: "Managed"'));

console.log("== the minimum is retired in billing logic ==");
check("router.js: no fallback of 3 on planMinMonths / plan.minMonths",
  !/planMinMonths[\s\S]{0,120}:\s*3/.test(routerJs) && !routerJs.includes('? plan.minMonths : 3') && !routerJs.includes(': plan && typeof plan.minMonths === "number" ? plan.minMonths : 3'));
check("router.js: ccBusinesses computes no minimum (months 0, no end date)",
  routerJs.includes("const minMonths = 0;") && routerJs.includes("const minimumEnd = null;")
  && routerJs.includes("minimum: hasAgreement && minMonths > 0 ? { months: minMonths, end: minimumEnd, monthsLeft } : null,"));

console.log("== copy surfaces ==");
check("app.js: no $699 anywhere", !appJs.includes("$699"));
check("app.js: the only '3-month minimum' left is the HELD partner clawback line, byte-identical",
  (appJs.match(/3-month minimum/g) || []).length === 1
  && appJs.includes("clawback only on refunds inside the 3-month minimum. Blended planning value $326.50/business/mo."));
check("app.js: FAQ and cards carry Scale $599 and month to month",
  appJs.includes("Scale is $599 for 20") && (appJs.match(/Month to month\. Founding rate, locked while your plan stays active\./g) || []).length === 3
  && appJs.includes('<option value="599">Founding — $599/mo</option>'));
check("bizdev.js: plan ladder is [199, 349, 599] in the constant and the record validators",
  bizdevJs.includes("const PLANS = [199, 349, 599];") && (bizdevJs.match(/\[199, 349, 599\]\.includes\(Number\(b\.plan\)\)/g) || []).length === 3);
check("sigai.js: Sig's pricing knowledge is Scale $599, first month $499, month to month",
  sigaiJs.includes("Scale $599 for 20") && sigaiJs.includes("(so $99, $249, $499)") && !sigaiJs.includes("Minimum term 3 months"));
check("sigdata.js: no 3-month minimum in plan answers; London book names Scale",
  !sigdataJs.includes("3 month minimum") && !sigdataJs.includes("3-month minimum") && sigdataJs.includes("Scale £549"));

console.log(`\nverify-build467: ${pass} passed, ${fail} failed`);
if (fail) { console.log("failures:\n - " + failures.join("\n - ")); process.exit(1); }
