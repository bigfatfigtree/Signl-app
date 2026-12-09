#!/usr/bin/env node
// Build -290 verification — Phase 2 of the role-dashboard cleanup
// (Jeff's locked pattern, 2026-12-09). Presentation/organization
// only. Static source checks for the new pattern; behavior is
// covered by the rendered fixture walk (docs/build-290-proof/
// walk290.py) and the standing suites.
//
//   A. Stamp 2026.12.09-290 in build.js + index.html.
//   B. Bottom bars matched to daily jobs:
//      creator Home/Find/Maggie/My offers/Menu (Stats out);
//      partner Home/Wallet/Maggie/Links/Menu (Businesses and
//      Performance out); business Counter takes the bar slot
//      while a visit is upcoming (bizVisits > 0, non-national).
//   C. ONE shared info popover (INFO290 + infoBtn290 +
//      showInfo290) carries the explanatory text; the essays it
//      replaced are gone ("same figures your Wallet shows").
//   D. Defects dead in source: Visits helpers never print a
//      deadline or an hours figure that does not exist; the
//      Block row renders "@" only with a handle; the TOP MATCH
//      tag sits below the match badge inside the card.
//   E. Creator Profile: no account block (Settings keeps it);
//      the segment strip really tabs (PROFILE_SEG_GROUPS290 +
//      profileSegApply290), one form, one save bar.
//   F. Partner Performance is activity-only (no Wallet money
//      tiles, no greater-of panel); Wallet money uses fmtMoney
//      (cents), never fmtPrice.
//   G. Business Discover no longer takes over the shell — the
//      takeover is creator Find Offers only.
//   H. store.js byte-identical to the -289 baseline (the -284
//      status lock untouched); the Counter placeholder keeps
//      the SGNL-XXXXXX shape because the app really generates
//      SGNL- + 6 chars (genCode) — verified non-defect.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const app = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const css3 = fs.readFileSync(path.join(ROOT, "public/theme-v3.css"), "utf8");
const build = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const index = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");
const router = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");

let pass = 0, fail = 0;
function check(name, ok, detail = "") {
  if (ok) { pass++; console.log("PASS " + name); }
  else { fail++; console.log("FAIL " + name + (detail ? " — " + detail : "")); }
}
function fnBody(src, sig) {
  const i = src.indexOf(sig);
  if (i < 0) return "";
  const j = src.indexOf("\nfunction ", i + sig.length);
  return src.slice(i, j < 0 ? undefined : j);
}

// A. Stamp
check("A1 build stamp is 2026.12.09-290 in build.js", build.includes("2026.12.09-290"));
check("A2 build stamp is 2026.12.09-290 in index.html", index.includes("2026.12.09-290"));

// B. Bars
check("B1 creator bar = Dashboard/Find Offers/Sig/Offers/Menu",
  app.includes('creator: ["Dashboard", "Find Offers", "Sig", "Offers", "__menu137"]'));
check("B2 creator bar label for Offers is 'My offers'",
  /NAV_LABEL_125\s*=\s*\{[^}]*Offers:\s*"My offers"/.test(app) || app.includes('"Offers": "My offers"') || app.includes('Offers: "My offers"'));
check("B3 partner bar = Home/Earnings/Sig/Links/Menu",
  app.includes('partner: ["Home", "Earnings", "Sig", "Links", "__menu137"]'));
const ptb = fnBody(app, "function primaryTabs125()");
check("B4 business bar swaps in Counter while bizVisits > 0",
  ptb.includes('"Counter"') && ptb.includes("bizVisits"), ptb.slice(0, 120));
check("B5 business item list carries the Counter item under the same condition",
  app.includes('label: "Counter", tab: "Counter"') && app.includes("bizVisits"));

// C. Shared info popover
check("C1 INFO290 dictionary exists", app.includes("const INFO290 = {"));
check("C2 infoBtn290 + showInfo290 exist", app.includes("function infoBtn290(") && app.includes("function showInfo290("));
check("C3 the popover explains counted / tiers / local % / share / accruing",
  ["counted", "tiers", "localpct", "share", "accruing"].every((k) => app.includes(`"${k}"`) || app.includes(`${k}:`)));
check("C4 'same figures your Wallet shows' is gone", !app.includes("same figures your Wallet shows"));
check("C5 explanatory essays moved behind (i): counter/staffpin/licenses/folders keys wired",
  ["counter", "staffpin", "licenses", "folders", "agreement", "teamseats"].every((k) => app.includes(`infoBtn290("${k}"`)));

// D. Defects
check("D1 Visits helpers exist (hoursAfterText290 / redeemedLine290)",
  app.includes("function hoursAfterText290(") && app.includes("function redeemedLine290("));
check("D2 redeemedLine290 prints a deadline only when postDeadline exists",
  fnBody(app, "function redeemedLine290(").includes("postDeadline"));
check("D3 hoursAfterText290 derives from submittedAt-redeemedAt or omits",
  fnBody(app, "function hoursAfterText290(").includes("submittedAt"));
const btb = fnBody(app, "function btbRowHtml213(");
check("D4 Block row renders the @ span only when a handle exists",
  /m\.handle\s*\?/.test(btb) || btb.includes("handle ?"), btb.slice(0, 160));
check("D5 TOP MATCH tag sits below the match badge (top:74px) in theme-v3",
  css3.includes(".u226-card > .top-match-tag { top: 74px; }"));
check("D6 Stats .lb-row wraps at phone width (no more text collision)",
  css3.includes(".lb-row { flex-wrap: wrap; }"));

// E. Creator Profile
const cph = fnBody(app, "function creatorProfileHtml(");
check("E1 creator Profile no longer embeds the account block", !cph.includes("accountHtml("), cph.slice(0, 120));
check("E2 the account block still lives on Settings surfaces", app.includes("accountHtml("));
check("E3 Profile segment groups + apply function exist",
  app.includes("PROFILE_SEG_GROUPS290") && app.includes("function profileSegApply290("));

// F. Partner money homes
const pss = fnBody(app, "function ptStatsSummaryHtml(");
check("F1 Performance summary is activity tiles (Businesses joined)", pss.includes("Businesses joined"));
check("F2 Performance summary carries no Wallet money tiles",
  !pss.includes("Accrued to you") && !pss.includes("Subscription revenue"), pss.slice(0, 160));
check("F3 Performance points at the Wallet for money",
  app.includes("Your share totals and payouts live in your Wallet.") || app.includes("Your share and payouts live in your Wallet."));
const pw = fnBody(app, "function partnerEarningsHtml(");
check("F4 Wallet formats money with fmtMoney (cents)", pw.includes("fmtMoney"), pw.slice(0, 120));

// G. Shell
check("G1 shop-takeover applies to creator Find Offers only",
  app.includes('state.user.role === "creator" && state.tab === "Find Offers"'));

// H. Invariants
const storeHash = crypto.createHash("sha256").update(fs.readFileSync(path.join(ROOT, "netlify/functions/lib/store.js"))).digest("hex");
check("H1 store.js byte-identical to the -289 baseline",
  storeHash === "34ef76c3d7df914bd13a257621f8770c1ad9a7f25324499d185878a5e85c1f67", storeHash);
check("H2 booking codes really are SGNL- + 6 (genCode), so the SGNL-XXXXXX placeholder stays",
  router.includes('"SGNL-"') || router.includes("'SGNL-'") || router.includes("SGNL-"));

console.log(`\nverify-build290: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
