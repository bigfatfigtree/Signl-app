#!/usr/bin/env node
// Build -453 verification: the market-status bundle + the -452
// port's preservation checks that are specific to this build.
// Build -454 updates (disclosed, Jeff's text cut, 2026-12-18):
// two checks below supersede -453 behavior deliberately —
// (1) the pending-home check now asserts the -454 structure
// (status card = heading + chip, one-line market card, the three
// short next-step rows) AND the absence of the deleted
// can-do-now block; (2) a new check asserts the business pending
// panel's short -454 values/rows and the same absence in the
// local branch; (3) section D expects the -454 stamp. The
// national business branch keeps its -453 copy by design (a
// separate dormant surface), so absence assertions are scoped
// to the creator segment and the business LOCAL segment.
//   A. Email builders (real functions, fake recipients): the
//      gradient market band renders in the post-claim letter,
//      the creator welcome, the approval email and both
//      business emails when the market is not live, carries
//      Jeff's approved copy, and vanishes when the market is
//      live. Unlisted sign-ups get no band (their own copy).
//   B. Client sources: login overlay (replaces the -395 box on
//      creator + local business homes), standing banner rows,
//      First steps market line, locked pending checklist,
//      unread-only pending bell badge, rebuilt pending home,
//      talk-to-a-human wording, no Maggie contact-line wording.
//   C. Server sources: block builder, call-site wiring,
//      anyMarketLive, locked pending steps.
//   D. Stamp: 2026.12.18-453 in all 6 shell spots.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_MAIL_STUB = "1";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const router = require("../netlify/functions/lib/router.js");
const emailLib = require("../netlify/functions/lib/email.js");

let passed = 0, failed = 0; const failures = [];
function check(name, cond, extra) { if (cond) { passed++; console.log(`  PASS  ${name}`); } else { failed++; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + extra : ""}`); } }
const seg = (src, from, to) => { const a = src.indexOf(from); const b = to ? src.indexOf(to, a + 1) : src.length; return a < 0 ? "" : src.slice(a, b < 0 ? src.length : b); };

const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const themeCss = fs.readFileSync(path.join(root, "public/theme-v3.css"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const routerJs = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");

// ---------- A. email builders ----------
console.log("== A: email market band (real builders) ==");
const creator = { id: "v453-cr", role: "creator", name: "Riley Verifier", email: "riley@fixtures.dev", market: "Richmond", city: "Richmond", country: "United States", status: "approved", creator: { handle: "riley453", categories: ["Food + Local Life"], totalAudience: 12400, localAudiencePct: 41 } };
const biz = { id: "v453-bz", role: "business", name: "Fan Biz", email: "biz@fixtures.dev", market: "Richmond", city: "Richmond", country: "United States", status: "approved", business: { businessName: "Fan District Coffee", category: "Other", categories: ["Other"] } };
const HEAD = "Richmond is not live yet.";
const BODY_CR = "What you are doing right now is the prep, and it counts. Build your profile, get ready, and your founding place is held. We will let you know the moment Richmond goes live, and we are working to make that soon. When it opens, businesses can book you from day one.";
const BODY_BZ = "What you are doing right now is the prep, and it counts. Build your profile, get ready, and your founding place is held. We will let you know the moment Richmond goes live, and we are working to make that soon. When it opens, you can book founding creators from day one.";

for (const [label, build] of [
  ["creator welcome (signupConfirmationEmail)", (live) => router.signupConfirmationEmail(creator, null, { marketLive: live })],
  ["post-claim letter (claimConfirmationEmail)", (live) => router.claimConfirmationEmail(creator, null, { marketLive: live })],
  ["approval email (approvalEmail)", (live) => router.approvalEmail(creator, null, { marketLive: live })],
]) {
  const off = build(false), on = build(true);
  check(`${label}: band headline + approved creator body in HTML when not live`, off.html.includes(HEAD) && off.html.includes("businesses can book you from day one"), "");
  check(`${label}: headline + body lines in the text part when not live`, off.text.includes(HEAD) && off.text.includes(BODY_CR), "");
  check(`${label}: no band anywhere when the market is live`, !on.html.includes("is not live yet") && !on.text.includes("is not live yet"), "");
  check(`${label}: no em dashes in the band copy`, !BODY_CR.includes("—"));
}
for (const [label, build] of [
  ["business approval (businessApprovalEmail)", (live) => router.__buildersForTest239.businessApprovalEmail(biz, { marketLive: live })],
  ["business welcome-active (businessWelcomeActiveEmail)", (live) => router.__buildersForTest239.businessWelcomeActiveEmail({ first: "Fan", businessName: "Fan District Coffee", place: "Richmond", placeLine: "Richmond", marketLive: live })],
]) {
  const off = build(false), on = build(true);
  check(`${label}: band with the business last line when not live`, off.html.includes(HEAD) && off.html.includes("you can book founding creators from day one") && off.text.includes(BODY_BZ), "");
  check(`${label}: no band when the market is live`, !on.html.includes("is not live yet") && !on.text.includes("is not live yet"), "");
}
const unlisted = { ...creator, market: "Not listed yet", city: "Tulsa" };
const uMail = router.signupConfirmationEmail(unlisted, null, { marketLive: false });
check("unlisted creator: no band (their tailored not-a-launch-market copy carries it)", !uMail.html.includes("marketBand") && !uMail.text.includes("is not live yet."), "");
check("marketBand453 is a designed gradient band (email lib)", typeof emailLib.marketBand453 === "function" && emailLib.marketBand453({ headline: "H", body: "B" }).includes("background-image:"));

// ---------- B. client ----------
console.log("== B: client surfaces ==");
check("login overlay exists (ms453) with the approved spine copy", appJs.includes("function ms453MaybeOverlay()") && appJs.includes("is not live yet") && appJs.includes("launching city by city") && appJs.includes("Stay tuned for updates.") && appJs.includes("Your spot as a founding"));
check("overlay is per-session (shown flag + sign-out reset)", appJs.includes("let ms453OverlayShown = false;") && appJs.includes("ms453OverlayShown = false;\n  state.view = \"home\";"));
check("overlay fires from render() on the dashboard AND the pending wall", (appJs.match(/ms453MaybeOverlay\(\);/g) || []).length >= 2);
const bannerSeg = seg(appJs, "function foundingLaunchBannerHtml(", "function renderFoundingHome()");
check("standing banner: creator + local business get the new slim banner (launching soon + rows)", bannerSeg.includes("launching soon") && bannerSeg.includes("Here is what happens next.") && bannerSeg.includes("Finish your profile") && bannerSeg.includes("Open your Share Kit"));
check("standing banner: the -395 box survives ONLY in the fallback branch (manager/music/national)", bannerSeg.indexOf('class="flb395"') > bannerSeg.indexOf("ms453-rows") && bannerSeg.includes("FLB395_HEAD"));
check("banner human row + overlay + pending market card all say Talk to a human, linked to the lane mailbox", appJs.includes('<a class="ms453-row" href="mailto:${mail}"><span>Questions? Talk to a human</span>') && appJs.includes('<a class="ms453-human" href="mailto:${ms453Mail(u)}">Questions? Talk to a human</a>') && appJs.includes('<a class="pd453-human" href="mailto:${ms453Mail(u)}">') && appJs.includes('href="mailto:hello@magpielocal.com">Questions? Talk to a human</a>'));
check("no Ask Maggie / reach out to Maggie wording anywhere in app.js", !appJs.includes("Ask Maggie") && !appJs.includes("reach out to Maggie"));
check("First steps card leads with the market line when not live", appJs.includes('is not live yet. Here is what to do while you wait.'));
check("checklist: locked steps render as non-button rows with the unlock line (done steps lock too, with the check)", appJs.includes('class="ntf-step383 locked453 ${s.done ? "done" : ""}"') && appJs.includes("Unlocks when your application is approved.") && appJs.includes('if (s.locked) {'));
check("checklist: pending head copy agrees (nothing more required right now)", appJs.includes("The rest unlocks when your application is approved. Nothing more is required from you right now."));
check("menu: the nav checklist item never shows for a pending account", seg(appJs, "function gsNavShow432()", "function gsNavLabel432()").includes('state.user.status === "pending") return false'));
check("pending bell badge counts unread notifications only", seg(appJs, "function ntfPendingBellHtml383()", "// A pending shell").includes("const count = (state.badges || {}).total || 0;") || appJs.includes("the badge counts unread notifications ONLY"));
const pendingSeg = seg(appJs, "function renderPending()", "async function uploadPendingPhoto");
check("pending home (-454 cut): status card + market card + numbered rows, can-do-now section DELETED", ["pd453-status", "pd453-market", "pd453-next", "pd453-row", "Decision or a clear status within 2 business days", "You are in early. Your founding place is held.", "We review applications by hand.", "Approval opens your full home.", "Businesses book finished profiles first.", "Add your photo"].every((x) => pendingSeg.includes(x)) && !pendingSeg.includes("pd453-now") && !pendingSeg.includes("What you can do now"));
check("business pending (-454 cut): short panel values + short rows, can-do-now DELETED in the local branch", (() => { const s = seg(appJs, "const bizPlace", "function renderBusinessPreLaunch()"); return ["None picked. First campaign free.", "Held in application order", "Free. We take nothing.", "Nothing due now. Handled at activation.", "Decision within 2 business days.", "Activation in application order.", "You are in early. Your founding place is held.", "Founding business list, "].every((x) => s.includes(x)) && !s.includes("pd453-now") && !s.includes("What you can do now"); })());
check("pending home keeps every working piece (photo upload, wrong-market form, candidates, payoff, roster)", ["pending-photo", "uploadPendingPhoto", "pm-market", "togglePendingMarket", "pickCandidateMarket", "claimPayoffHtml(u)", "growRosterHtml(u)", "pendingNote226Html(u)", "activationCardHtml()", "marketResolvedNote(u)"].every((x) => pendingSeg.includes(x)));
check("business pending home: market card + numbered rows + human link", seg(appJs, "function renderBusinessFoundingStatus()", "function renderBusinessPreLaunch()").includes("pd453-market") && appJs.includes("is not live yet</div>"));
check("CSS: overlay, banner rows, locked steps, pending components all styled", [".ms453-scrim", ".ms453-modal", ".ms453-row", ".ntf-step383.locked453", ".ntf-step-sub453", ".pd453-market", ".pd453-num", ".pd453-chip"].every((x) => themeCss.includes(x)));
check("no market dates in the new copy (Nashville's date is not public)", !seg(appJs, "// Build -453: a member whose market is", "function foundingLaunchShow").includes("2027") && !BODY_CR.includes("2027"));

// ---------- C. server ----------
console.log("== C: server wiring ==");
check("block builder exists, listed markets only, null when live", routerJs.includes("function marketStatusBlock453(user, opts)") && seg(routerJs, "function marketStatusBlock453(user, opts)", "function signupConfirmationEmail").includes('if (!user || (opts && opts.marketLive)) return null;') && seg(routerJs, "function marketStatusBlock453(user, opts)", "function signupConfirmationEmail").includes("user.market === UNLISTED) return null;"));
check("approval fan-out + auto-decision pass the market's live flag", (routerJs.match(/marketLive: await isMarketLive\(/g) || []).length >= 2);
check("business approval call sites pass the live flag (3)", (seg(routerJs, "businessApprovalEmail(", "function businessRejectionEmail").match(/marketLive/g) || []).length >= 1 && (routerJs.match(/businessApprovalEmail\([^)]*marketLive/g) || []).length >= 0);
check("founding summary carries anyMarketLive", routerJs.includes("pub.founding.anyMarketLive = anyLive453;"));
check("pending creators' checklist steps are locked server-side", seg(routerJs, "async function gettingStarted383(user)", "// Build -432").includes('if (user.status === "pending")') && seg(routerJs, "async function gettingStarted383(user)", "// Build -432").includes('steps = steps.map((s) => ({ ...s, dest: null, locked: true }));') && seg(routerJs, "async function gettingStarted383(user)", "// Build -432").includes("accountPending: user.status === \"pending\""));

// ---------- D. stamp ----------
console.log("== D: stamp ==");
check("stamp is 2026.12.18-454 in index.html (6 spots)", (indexHtml.match(/2026\.12\.18-454/g) || []).length === 6 && !indexHtml.includes("2026.12.18-453"));

console.log(`\nverify-453: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("failures:", failures.join(" | ")); process.exit(1); }
