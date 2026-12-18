// Sig verification — REWRITTEN at Build -437 (assistant removal).
//
// This suite used to prove the in-app assistant ("Sig", presented
// as "Maggie") worked: its deterministic bank, its matcher, and
// the /api/sig/ask wire. Jeff ordered the assistant removed
// everywhere on 2026-12-17 (a research-first rebuild is planned
// for January), so the suite now proves the opposite, on the
// client:
//   1. The persona is gone: no "Maggie" string anywhere in
//      public/app.js, and no assistant function survives.
//   2. No surface routes to her: no `tab === "Sig"` dispatch in
//      any role renderer, no "Sig" entry in any nav source, no
//      client call to the ask/home endpoints.
//   3. The slot she held is filled, not empty: Bookings ("My
//      Visits" / "Visits & Posts") sits in the creator/business
//      phone bars, Businesses in the partner bar, Requests in
//      the Admin phone bar set.
//   4. The build stamp is the -437 stamp in every spot.
// The server endpoints stay in place, dormant (client removal
// only); nothing here boots them.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const appJs = fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");

let failures = 0;
function check(name, cond, extra) {
  if (cond) console.log("  ok -", name);
  else { failures++; console.log("  FAIL -", name, extra || ""); }
}

check("no 'Maggie' string anywhere in app.js", !appJs.includes("Maggie"));
check("no 'Ask Maggie' affordance remains", !appJs.includes("Ask Maggie"));

const DEAD = [
  "renderSigTab", "sigBankFor", "sigMatch", "sigAsk", "sigAskSubmit", "sigRouteAsk",
  "sigChatBoxHtml", "sigHero137Html", "sigHomeTopHtml", "sigAvatarHtml", "sigMarkHtml",
  "renderAdminSig", "loadAdminSig", "adminSigItems", "partnerSigHtml", "pilotSigHtml",
  "scopedSigChatHtml", "campaignGuideHtml", "campaignGuideStart", "bdCoachSend",
  "natMaggieCard187", "ensureSigFab", "renderAgentFab", "openAgentSheet", "sigBarGo137",
  "loadSigTopNudges", "perfRepeatFromCard", "jbConvoStart", "sigDraftCardHtml",
];
check("no assistant function is defined", DEAD.every((f) => !appJs.includes(`function ${f}(`)), DEAD.filter((f) => appJs.includes(`function ${f}(`)).join(","));
check("no renderer dispatches the Sig tab", !appJs.includes('tab === "Sig"'));
check("no nav source names the Sig tab", appJs.split("\n").every((l) => !l.includes('"Sig"') || l.trim().startsWith("//")));
check("client never calls the Sig ask endpoint", !appJs.includes('"/sig/ask"'));
check("client never fetches the Sig home payload", !appJs.includes('"/sig/home"'));
check("no Sig chat box on the booking page", !appJs.includes('sigChatBoxHtml("book")'));
check("shared nav router kept (sigLinkGo is plain navigation)", appJs.includes("function sigLinkGo("));
check("shared queue wiring kept (wireSigQueue wires Home next steps)", appJs.includes("function wireSigQueue("));
check("prompt-slot card system kept (Build -148)", appJs.includes("function promptSlotHtml(") && appJs.includes("function campaignPromptHtml("));

const prim = appJs.match(/PRIMARY_TABS_125 = \{([\s\S]*?)\n\};/);
check("primary tabs source found", !!prim);
if (prim) {
  check("creator bar carries Bookings in the assistant's slot", prim[1].includes('creator: ["Dashboard", "Find Offers", "My Visits", "Notifications", "__menu137"]'));
  check("business bar carries Bookings in the assistant's slot", prim[1].includes('business: ["Home", "Discover", "Visits & Posts", "Notifications", "__menu137"]'));
  check("partner bar carries Businesses in the assistant's slot", prim[1].includes('partner: ["Home", "Earnings", "Businesses", "Notifications", "__menu137"]'));
}
check("bar short label for the bookings tabs is Bookings", appJs.includes('"My Visits": "Bookings"') && appJs.includes('"Visits & Posts": "Bookings"'));
check("admin phone bar set carries Requests in the assistant's slot", appJs.includes('["Home", "Applications", "Requests", "Stats", "Markets"]'));
check("build stamp is 2026.12.18-442 in index.html (6 spots, no -441 left)", (indexHtml.match(/2026\.12\.18-442/g) || []).length === 6 && !indexHtml.includes("2026.12.18-441"));

console.log(failures ? `\nverify-sig: ${failures} FAILURES` : "\nverify-sig: all checks pass");
process.exit(failures ? 1 : 0);
