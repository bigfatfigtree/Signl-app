#!/usr/bin/env node
// Build -414 verification: the 48-hour posting window is removed
// from the canonical deliverables/terms summary, the general
// creator visit-rules attestation + server gate, app home/landing
// copy, FAQ/Sig answers, and the app shell meta (Jeff, 2026-12-15
// 15:56 ET: the 48-hour posting requirement is dropped entirely).
// The rest of the terms stay: 1 post or reel + 1 story that shares
// the post, honest and disclosed, live at least 30 days.
// Payment-timing "within 48 hours after you complete the booking"
// lines are NOT posting copy and are asserted intact.
// Enforcement logic (windowHours, postDeadline, compliance sweep)
// is deliberately NOT touched in this build; see the -414
// enforcement inventory in the proof record.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0, fail = 0; const failures = [];
const check = (name, ok, extra = "") => { if (ok) { pass++; console.log(`  PASS  ${name}`); } else { fail++; failures.push(name); console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`); } };
const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const sigai = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/sigai.js"), "utf8");
const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
console.log("== stamp + statics ==");
check("BUILD_ID is 2026.12.15-414", buildJs.includes('exports.BUILD_ID = "2026.12.15-414"'));
check("no -413 stamp left in build.js / index.html", !buildJs.includes("2026.12.15-413") && !indexHtml.includes("2026.12.15-413"));
check("shell stamp + asset busts match -414", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-414"') && indexHtml.includes("/app.js?v=2026.12.15-414"));
console.log("== canonical summary: window gone, rest intact (app + router) ==");
for (const [n, s] of [["app.js", appJs], ["router.js", routerJs]]) {
  check(`${n} summary has no 48-hour window`, s.includes("1 post or reel + 1 story that shares the post, honest and disclosed, live at least 30 days"));
  check(`${n} summary keeps rights/license text`, s.includes("live at least 30 days, with tracked delivery proof. These standards apply to comped visits;"));
}
check("old summary sentence gone everywhere", !appJs.includes("within 48 hours of the visit, honest and disclosed") && !routerJs.includes("within 48 hours of the visit, honest and disclosed"));
check("standard visit row: no within 48h", appJs.includes("1 post/reel + 1 story &middot; live 30 days") && !appJs.includes("within 48h &middot; live 30 days"));
console.log("== attestation + server gate ==");
check("attestation: no 48 hours (EN)", appJs.includes("and I post for each comped visit and paste the link in the app."));
check("attestation old line gone", !appJs.includes("post within 48 hours of each comped visit"));
check("attestation hint: no 48 hours", !appJs.includes("post within 48 hours and paste the link"));
check("server gate: no 48 hours", routerJs.includes("and you post for the visit and paste the link in the app.") && !routerJs.includes("you post within 48 hours of the visit"));
console.log("== FAQ / Sig / home / landing ==");
check("business FAQ visit answer clean", !appJs.includes("the goal is a post within 48 hours of the visit and one week is the hard deadline"));
check("creator FAQ owe answer clean", !appJs.includes("Post within 48 hours to be on time; the hard deadline is one week"));
check("Sig comped answer clean", !sigai.includes("within 48 hours of the visit"));
check("landing rule row clean", appJs.includes("1 post + 1 story on every comped visit*"));
check("app shell meta clean", indexHtml.includes("creators post honestly, and every post is tracked.") && !indexHtml.includes("post honestly within 48 hours"));
check("deliverableLineFor: no window/hard deadline", !routerJs.includes("one week is the hard deadline.`"));
check("brief deliverables comp line clean", routerJs.includes('comp: "1 post + 1 story that shares the post."'));
console.log("== untouched: payment timing + enforcement data ==");
check("payment-timing lines intact", appJs.includes("payment lands within 48 hours after you complete the booking") && routerJs.includes("payment lands within 48 hours after you complete the booking"));
check("enforcement data untouched (windowHours standard still 48 in code)", routerJs.includes("comp: { posts: 1, story: true, windowHours: 48 }"));
console.log(`\nverify-build414: ${pass} passed, ${fail} failed`);
if (failures.length) console.log("failures:", failures.join(" | "));
process.exit(fail ? 1 : 0);
