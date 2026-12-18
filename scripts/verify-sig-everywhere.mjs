// Sig everywhere — REWRITTEN at Build -437 (assistant removal).
//
// This suite used to prove the assistant's presence on the
// partner dashboard and in Admin. Jeff ordered her removed
// everywhere on 2026-12-17, so it now walks the same surfaces
// and proves absence, plus that what replaced her works:
//   - Partner: no Sig tab, no presence card, no slim Maggie line
//     on the partner Home; PARTNER_TABS carries no "Sig".
//   - Admin: no Sig destination, no loadAdminSig/renderAdminSig;
//     the landing summary strip is painted by the summary-only
//     loader (loadAdminSummary218) from the precomputed home
//     summary; the admin Home has no #ah-sig host and its Next
//     Steps come from the approval queue alone.
//   - Biz Dev: no coach box, no "Maggie noticed" panel, no
//     practice-with-Maggie header; the morning brief survives as
//     a plain panel.
//   - National: no Maggie composer card, no Ask Maggie door.
//   - Street Team: no 'maggie' view, no Talk to Maggie button.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");

let failures = 0;
function check(name, cond, extra) {
  if (cond) console.log("  ok -", name);
  else { failures++; console.log("  FAIL -", name, extra || ""); }
}
function fnWindow(name) {
  const a = appJs.indexOf(`function ${name}(`);
  if (a < 0) return "";
  const rest = appJs.slice(a + 10);
  const m = rest.search(/\n(?:async )?function [A-Za-z0-9_]+\(/);
  return m > 0 ? appJs.slice(a, a + 10 + m) : appJs.slice(a);
}

// Partner
check("partner Sig surface is gone", !appJs.includes("function partnerSigHtml(") && !appJs.includes("partnerSigCardHtml"));
check("partner Home carries no Maggie line", !appJs.includes("partnerMaggieLine300Html") && !appJs.includes("PT301_MAGGIE_LINE"));
check("PARTNER_TABS carries no Sig", !/PARTNER_TABS = \[[^\]]*"Sig"/.test(appJs));
check("renderPartnerTab has no Sig branch", !fnWindow("renderPartnerTab").includes('"Sig"'));

// Admin
check("admin Sig destination is gone", !appJs.includes("function renderAdminSig(") && !appJs.includes("function loadAdminSig("));
check("admin landing paints its summary via the summary-only loader", appJs.includes("function loadAdminSummary218(") && appJs.includes("loadAdminSummary218();"));
check("admin Home has no Maggie brief host", !appJs.includes('id="ah-sig"') && !appJs.includes("adminMaggieSlim288Html"));
check("admin Home Next Steps source carries no Sig items", !appJs.includes("adminSigItems("));
check("admin rail primary set names Requests, not the assistant", appJs.includes('["Home", "Applications", "Requests", "Stats", "Markets"]'));

// Biz Dev
check("biz dev coach box is gone", !appJs.includes("bdCoachSend") && !appJs.includes("sigbox-head"));
check("biz dev alarm panels are neutrally titled", !appJs.includes("Maggie noticed") && appJs.includes("Needs attention"));
check("biz dev morning brief survives as a plain panel", appJs.includes("<h3 style=\"margin-top:0\">Your morning brief</h3>"));
check("biz dev practice tool carries no persona", !appJs.includes("Practice with Maggie"));

// National + composer + claim flow
check("national composer has no Maggie card", !appJs.includes("natMaggieCard187") && !appJs.includes("natAskMaggie187"));
check("campaign composer has no Maggie guide", !appJs.includes("campaignGuideHtml()") && !appJs.includes("campaignGuideStart("));
check("quick-claim conversational flow is gone", !appJs.includes("jbConvoStart") && !appJs.includes('id="jb-convo"'));
check("Street Team has no maggie view or talk button", !appJs.includes('stGo(\'maggie\')') && !appJs.includes("Talk to Maggie"));

console.log(failures ? `\nverify-sig-everywhere: ${failures} FAILURES` : "\nverify-sig-everywhere: all checks pass");
process.exit(failures ? 1 : 0);
