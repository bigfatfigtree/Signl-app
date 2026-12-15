#!/usr/bin/env node
// verify-build410.mjs — Build -410: PASSIVE in-app "Leave us a
// review" presence (Jeff's explicit order, 2026-12-15 14:57 ET).
// A dedicated Review view that renders only when a user taps its
// Menu row themselves: hamburger + Everything panel for creator
// and business (national included), the Street Team menu for
// music accounts. One tap from the view goes out to Magpie's
// Trustpilot review page. Proven here (static, because the build
// is static UI with zero server behaviour):
//   A. Stamp pins — 2026.12.15-410 in build.js + the shell.
//   B. The view — heading, the one honest line, the Trustpilot
//      URL + target _blank, the music flavour, no G2 URL.
//   C. The entries — review410Row() rides the Everything panel
//      (creator + business) and the hamburger (creator, business,
//      national business); the music menu carries its own row.
//   D. PASSIVE locks — openReview410 has exactly three call
//      sites (the shared menu row, the music row, its own
//      definition); the view makes no api() call; no tab list,
//      no PRIMARY_TABS_125 bar, no rail source (moreRowsFor /
//      tabItemsFor) mentions the review; no incentive words in
//      the view; no em dash in any -410 copy.
//   E. LOADER RULE — router.js untouched shape: store.get(
//      count unchanged at 619.
// Run: node scripts/verify-build410.mjs
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}
const app = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const buildJs = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const routerSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
const pkg = fs.readFileSync(path.join(root, "package.json"), "utf8");
function fnWindow(name) {
  const a = app.indexOf(`function ${name}(`);
  if (a < 0) return "";
  const rest = app.slice(a + 10);
  const m = rest.search(/\n(?:async )?function [A-Za-z0-9_]+\(/);
  return m > 0 ? app.slice(a, a + 10 + m) : app.slice(a);
}

// --- A: stamp ---------------------------------------------------
console.log("== A: stamp ==");
check("BUILD_ID is 2026.12.15-410", buildJs.includes('exports.BUILD_ID = "2026.12.15-410"'));
check("shell stamp matches", indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-410"') && (indexHtml.match(/2026\.12\.15-410/g) || []).length >= 5);

// --- B: the view ------------------------------------------------
console.log("== B: the review view ==");
const view = fnWindow("openReview410");
check("openReview410 exists and is a plain function", view.length > 200);
check("Trustpilot URL is the exact evaluate page, defined once as a constant",
  app.includes('const REVIEW410_TRUSTPILOT_URL = "https://www.trustpilot.com/evaluate/magpielocal.com";')
  && (app.match(/trustpilot\.com\/evaluate\/magpielocal\.com/g) || []).length === 1);
check("heading is Leave us a review (standard + music flavours)",
  view.includes('wsHead("Leave us a review")') && view.includes('<div class="st-ptitle" style="margin-top:18px">Leave us a review</div>'));
check("the one line under the heading is the approved honest copy",
  app.includes('const REVIEW410_LINE = "If Magpie has been useful to you, a few words on Trustpilot help other local businesses and creators find us.";'));
check("the Trustpilot link opens external (target _blank, rel noopener) in both flavours",
  (view.match(/target="_blank" rel="noopener"/g) || []).length === 2
  && view.includes("Review Magpie on Trustpilot"));
check("music flavour: Street Team head, menu back row, no business shell",
  view.includes("musicPayloadOf(u)") && view.includes("stHead(m)") && view.includes("return stGo('menu')") && view.includes("Back to Street Team menu"));
check("standard flavour: Back re-renders the current dashboard (state.tab never changed)",
  view.includes('onclick="render(); return false;"') && !view.includes("state.tab"));
check("G2 is NOT a destination anywhere in app.js (documented decision: one destination only)",
  !app.includes("g2.com/products/extra-medium-llc-magpie"));

// --- C: the entries ---------------------------------------------
console.log("== C: menu entries, all three sides ==");
check("the shared menu row exists with the star icon and no badge",
  app.includes('function review410Row()') && app.includes('icon: "star", label: "Leave us a review", sub: "Share your experience on Trustpilot", act: "return openReview410()"')
  && !fnWindow("review410Row").includes("badge"));
check("review410Row() is called exactly 5 times (Everything creator + business, hamburger creator + business + national)",
  (app.match(/review410Row\(\)/g) || []).length === 6, String((app.match(/review410Row\(\)/g) || []).length)); // 5 calls + 1 definition
const ev = fnWindow("everythingGroups125");
const ham = fnWindow("hamburgerGroups137");
check("Everything panel carries the row for creator and business",
  (ev.match(/review410Row\(\)/g) || []).length === 2);
check("hamburger Menu carries the row for creator, business and national business",
  (ham.match(/review410Row\(\)/g) || []).length === 3);
const musicMenu = fnWindow("renderMusicMenu");
check("Street Team menu carries its own review row after the per-kind groups (all kinds share it)",
  musicMenu.includes('onclick="return openReview410()"') && musicMenu.includes("Leave us a review")
  && musicMenu.indexOf("openReview410()") > musicMenu.indexOf("${groups}"));

// --- D: passive locks -------------------------------------------
console.log("== D: passive only, no incentives, bar untouched ==");
check("openReview410 has no call sites beyond the menu rows (no onboarding, banner, popup, post-action or first-login hook)",
  (app.match(/openReview410\(\)/g) || []).length === 3, String((app.match(/openReview410\(\)/g) || []).length)); // definition + shared row act + music row
check("the view makes no api() call and writes no storage (zero data cost, LOADER RULE)",
  !view.includes("api(") && !view.includes("localStorage") && !view.includes("store."));
check("no incentive words in the view or the row (no Momentum, points, reward, unlock)",
  !/momentum|points|reward|unlock/i.test(view + fnWindow("review410Row")));
const block410 = app.slice(app.indexOf("// ---------- Build -410"), app.indexOf("function renderHelpTab()"));
check("no em dash in any -410 copy (block, view, line, row)",
  !/—|–/.test(block410 + view + fnWindow("review410Row")));
check("bottom bar untouched: PRIMARY_TABS_125 creator + business sets are the pre-410 sets, with no Review stop",
  app.includes('creator: ["Dashboard", "Find Offers", "Sig", "Notifications", "__menu137"]')
  && app.includes('business: ["Home", "Discover", "Sig", "Notifications", "__menu137"]')
  && !fnWindow("primaryTabs125").includes("Review"));
check("no tab list gained a Review tab (not a dashboard tab at all)",
  ["LIVE_CREATOR_TABS", "FOUNDING_TABS", "BUSINESS_TABS", "PARTNER_TABS"].every((n) => {
    const line = (app.match(new RegExp(`const ${n} = \\[[^\\]]*\\]`)) || [""])[0];
    return line && !line.includes("Review");
  }));
check("rail sources untouched: moreRowsFor and tabItemsFor carry no review row (Wallet and Sig destinations unchanged there)",
  !fnWindow("moreRowsFor").includes("review410") && !fnWindow("tabItemsFor").includes("review410")
  && fnWindow("moreRowsFor").includes('"Wallet"') && fnWindow("tabItemsFor").includes('label: "Maggie", tab: "Sig"'));

// --- E: loader rule / registration -------------------------------
console.log("== E: loader rule + suite registration ==");
check("LOADER RULE: router point-get count unchanged at 619 (no server change in -410)",
  (routerSrc.match(/store\.get\(/g) || []).length === 619, String((routerSrc.match(/store\.get\(/g) || []).length));
check("package.json registers verify-build410 in the verify chain",
  pkg.includes('"verify-build410": "node scripts/verify-build410.mjs"') && pkg.includes("npm run verify-build410"));

console.log(`\nverify-build410: ${passed} passed, ${failed} failed`);
if (failures.length) console.log("FAILURES:\n - " + failures.join("\n - "));
process.exit(failed ? 1 : 0);
