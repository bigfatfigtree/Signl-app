#!/usr/bin/env node
// Build -413 verification: creator/business-facing copy in the
// manager/claim surface family (mgrc region) never states the
// 48-hour posting window (Jeff, 2026-12-15: "Leave out 48 hours
// always"). Exactly four lines changed, each now describes the
// standard visit (one post or reel and one story that shares it,
// honest and disclosed) without the time window.
// Payment-timing lines, link-expiry lines, the deliverables/terms
// summary text, and the generic creator visit-rules attestation
// are deliberately NOT touched and are asserted unchanged below.
// Run: node scripts/verify-build413.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0, fail = 0; const failures = [];
const check = (name, ok, extra = "") => { if (ok) { pass++; console.log(`  PASS  ${name}`); } else { fail++; failures.push(name); console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`); } };

const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");

console.log("== stamp + statics ==");
check("BUILD_ID is 2026.12.15-413", buildJs.includes('exports.BUILD_ID = "2026.12.15-413"'));
check("no -412 stamp left in build.js / index.html", !buildJs.includes("2026.12.15-412") && !indexHtml.includes("2026.12.15-412"));
check("shell stamp + asset busts match -413", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-413"') && indexHtml.includes("/app.js?v=2026.12.15-413") && indexHtml.includes("/styles.css?v=2026.12.15-413") && indexHtml.includes("/theme-v2.css?v=2026.12.15-413") && indexHtml.includes("/theme-v3.css?v=2026.12.15-413") && indexHtml.includes("/profile356.css?v=2026.12.15-413"));

console.log("== the four fixed lines (new wording present) ==");
const NEW_PAREN = "(honest posts, FTC disclosure, one post or reel and one story that shares it)";
check("manager offer card note + manager info/FAQ use new parenthetical (exactly 2x)", (appJs.split(NEW_PAREN).length - 1) === 2, String(appJs.split(NEW_PAREN).length - 1));
check("creator My Manager visit-rules card: new wording", appJs.includes("Honest posts, FTC disclosure on every comp, one post or reel and one story that shares it."));
check("seat claim landing checkbox: new wording", appJs.includes("Confirm the visit rules once, standing: honest posts, FTC disclosure, one post or reel and one story that shares it."));
check("new deliverable phrase appears exactly 4x in app.js", (appJs.split("one post or reel and one story that shares it").length - 1) === 4, String(appJs.split("one post or reel and one story that shares it").length - 1));

console.log("== 48-hour posting window gone from the mgrc/manager-claim region ==");
const mgrStart = appJs.indexOf("// Manager Portal (Build -309");
check("manager portal region marker found", mgrStart > -1);
const mgrRegion = mgrStart > -1 ? appJs.slice(mgrStart) : "";
check('"post within 48 hours" absent from mgrc/manager-claim region', !mgrRegion.includes("post within 48 hours"));
check('"48 hours" absent from mgrc/manager-claim region', !mgrRegion.includes("48 hours"));
check("old parenthetical triad gone everywhere", !appJs.includes("(honest posts, FTC disclosure, post within 48 hours)"));
check("old My Manager card line gone everywhere", !appJs.includes("Honest posts, FTC disclosure on every comp, post within 48 hours."));
check("old seat-claim checkbox line gone everywhere", !appJs.includes("Confirm the visit rules once, standing: honest posts, FTC disclosure, post within 48 hours."));

console.log("== untouched surfaces stay untouched ==");
check("payment-timing lines intact (payment lands within 48 hours)", appJs.includes("payment lands within 48 hours after you complete the booking"));
check("deliverables/terms summary in app.js intact (within 48 hours of the visit)", appJs.includes("1 post or reel + 1 story that shares the post, within 48 hours of the visit, honest and disclosed"));
check("deliverables/terms summary in router.js intact (within 48 hours of the visit)", routerJs.includes("1 post or reel + 1 story that shares the post, within 48 hours of the visit, honest and disclosed"));
check("generic creator visit-rules attestation intact (~21788)", appJs.includes("and I post within 48 hours of each comped visit and paste the link in the app."));

console.log(`\nverify-build413: ${pass} passed, ${fail} failed`);
if (failures.length) console.log("failures:", failures.join(" | "));
process.exit(fail ? 1 : 0);
