#!/usr/bin/env node
// Build -273 fixture suite: ALL Magpie app emails rebuilt in the
// approved design system (Jeff, 2026-12-05: "make sure they are
// fixed and then make them live" + the completeness addendum
// "make sure all emails are done, even updates when someone books
// on both sides"). Covers: every exported email builder, all 19
// notification-rail kinds, the -272 approval email (unchanged),
// the milestone/inline wiring (source pins; those kinds are built
// at call sites by house design), the sweep additions
// (morning_after_note, the internal business-application notice),
// and the canon fixes: zero em dashes and zero British "licence"
// in ANY rendered email output, the business wave email's stale
// November line gone, license subjects in US spelling.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(ROOT, "package.json"));
let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) { pass++; console.log(`  PASS  ${name}`); } else { fail++; console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`); } };

const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const notifyJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/notify.js"), "utf8");
const emailJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/email.js"), "utf8");
const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");

console.log("== stamp -273 ==");
check("BUILD_ID is 2026.12.09-289", buildJs.includes('exports.BUILD_ID = "2026.12.09-289"'));
check("shell stamp is 2026.12.09-289 x5", (indexHtml.match(/2026\.12\.09-289/g) || []).length >= 5);

const router = require(path.join(ROOT, "netlify/functions/lib/router.js"));
const emailLib = require(path.join(ROOT, "netlify/functions/lib/email.js"));
const notifyLib = require(path.join(ROOT, "netlify/functions/lib/notify.js"));

const EM = "—";
const noHref = (h) => String(h || "").replace(/href="[^"]*"/g, 'href=""').replace(/https?:\/\/\S+/g, "");
const bad = (m) => !m || typeof m.subject !== "string" || typeof m.text !== "string" || typeof m.html !== "string"
  || m.subject.includes(EM) || m.text.includes(EM) || m.html.includes(EM)
  || /licence/i.test(m.subject) || /licence/i.test(m.text) || /licence/i.test(noHref(m.html))
  || !m.html.startsWith("<!DOCTYPE html>") || !m.html.includes("https://app.magpielocal.com/assets/logo.png")
  || !m.html.includes('role="presentation"') || m.html.includes("display:flex") || m.html.includes("background-clip");
const universal = (label, m, extra = "") => check(`${label}: designed {subject,text,html}, logo, email-safe, zero em dash, zero licence`, !bad(m), extra || (m && m.subject) || "no mail");

console.log("== shared builder ==");
check("email.js exports designedEmailHtml + escapeHtml", typeof emailLib.designedEmailHtml === "function" && typeof emailLib.escapeHtml === "function");
check("designedEmailHtml escapes plain slots", emailLib.designedEmailHtml({ headline: "<b>x</b>", paras: ["ok"], signoff: "team", footer: "f" }).includes("&lt;b&gt;x&lt;/b&gt;"));

console.log("== joining / decisions (router group A) ==");
const creator = { name: "Maya Torres", email: "maya@fixtures.dev", role: "creator", market: "Austin", city: "Austin", creator: { handle: "mayaeatstx", tierBand: "Headliners", hasPhoto: true } };
const bizUser = { name: "Dana Ruiz", email: "dana@fixtures.dev", role: "business", market: "Nashville", city: "Nashville", business: { businessName: "Ember & Oak" } };
let m;
m = router.signupConfirmationEmail(creator); universal("signup_confirmation", m);
check("signup_confirmation carries handle + market", m.html.includes("mayaeatstx") && m.text.includes("Austin"));
m = router.claimConfirmationEmail(creator); universal("claim_confirmation", m);
m = router.rejectionEmail(creator, "fit"); universal("rejection", m);
m = router.profileCompletionReminderEmail(creator); universal("profile_completion_reminder", m);
m = router.recruiterKitEmail(creator); universal("recruiter_kit", m);
m = router.silentRemovalEmail(creator); universal("silent_removal", m);
m = router.consumedCompEmail(creator, { businessName: "Ember & Oak" }); universal("consumed_comp_inactive", m);
m = router.lateStreakPauseEmail({ ...creator, lateStreakPauseUntil: "2026-12-20T00:00:00Z" }); universal("late_streak_pause", m);
check("late_streak_pause date is the big fact", m.html.includes("December 20, 2026"));
m = router.passwordResetEmail(creator, "https://app.magpielocal.com/reset?token=FIXTURE"); universal("password_reset", m);
check("password_reset text keeps the raw link (Template Studio token recovery)", m.text.includes("https://app.magpielocal.com/reset?token=FIXTURE"));
m = router.recruiterWelcomeEmail({ name: "Rae Kim", email: "rae@fixtures.dev" }); universal("recruiter_welcome", m);
m = router.partnerWelcomeEmail({ name: "Pat Lee", email: "pat@fixtures.dev" }); universal("partner_welcome", m);
m = router.teamWelcomeEmail({ name: "Sam Fox", email: "sam@fixtures.dev" }, "https://app.magpielocal.com/?signin=FIXTURE"); universal("team_welcome", m);
m = router.teamWelcomeEmail({ name: "Sam Fox", email: "sam@fixtures.dev" }, "https://app.magpielocal.com/?signin=FIXTURE", null, { partnerSeat: true }); universal("partner_seat_invite variant", m);
check("partner seat variant uses the partner hero", m.html.includes("cocktails-toast.jpg"));
m = router.accountDeletionEmail(creator); universal("account_deletion", m);
m = router.platformMessageEmail(creator, "Your founding spot is held while you finish your profile, and the first offers in Austin go to completed profiles first.", "Maggie Hart"); universal("platform_message", m);
check("platform message carries the preview, escaped", m.html.includes("founding spot is held"));
const B239 = router.__buildersForTest239;
m = B239.businessApplicationConfirmationEmail(bizUser); universal("business_signup_confirmation", m);
m = B239.businessWelcomeActiveEmail(bizUser); universal("business_welcome_active", m);
m = B239.businessApprovalEmail(bizUser); universal("business_approval", m);
m = B239.businessRejectionEmail(bizUser); universal("business_rejection", m);
m = router.approvalEmail({ name: "Ana Troianovych", email: "ana@fixtures.dev", role: "creator", market: "New York City", city: "New York City", creator: { handle: "anahappymama", tierBand: "Locals" } }, null);
check("approval email keeps the -272 design with the -302 warmed subject", m.subject === "You're in, Ana. Welcome to the founding class of New York City." && m.html.includes("creator-vlogging.jpg") && !bad(m));

console.log("== outreach / campaigns / visits (router group B) ==");
m = router.campaignEmail({ name: "Maya Torres", email: "maya@fixtures.dev", handle: "mayaeatstx", market: "Austin", opener: "your Austin eats reels" }); universal("campaign_wave", m);
m = router.businessWaveEmail({ greeting: "Dana", businessName: "Ember & Oak", category: "restaurant", neighborhood: "Ghent", market: "Norfolk" }); universal("business_wave", m);
check("business wave: stale November line gone from text + html", !/November/.test(m.text) && !/November/.test(m.html) && !/opening Hampton Roads in/.test(m.text));
m = router.winBackEmail(bizUser); universal("win_back", m);
m = router.postPerformanceEmail(creator, { businessName: "Ember & Oak", title: "Free entree for two" }); universal("post_performance_report", m);
m = router.postPerformanceUpdateEmail(creator, { businessName: "Ember & Oak", title: "Free entree for two" }); universal("post_performance_update", m);
for (const stage of [1, 2, 3]) { m = router.complianceReminderEmail(creator, { businessName: "Ember & Oak", title: "Free entree for two" }, stage); universal(`compliance_reminder stage ${stage}`, m); }
m = router.strikePauseEmail({ ...creator, noShowStrikes: 3 }); universal("strike_pause", m);

console.log("== notification rail (notify.js, all 19 kinds) ==");
const payload = { businessName: "Ember & Oak", offerTitle: "Taco Tuesday tasting", title: "Taco Tuesday tasting", feeText: "$150", detail: "The business accepted your terms.", endsOn: "January 14, 2027", creatorName: "Maya Torres", postTitle: "Taco Tuesday tasting", hoursLeft: 12, count: 3 };
const KINDS = ["creator_offer_new", "creator_early_access", "creator_booked", "post_clock_started", "post_clock_12h", "licence_waiting_creator", "business_applications_waiting", "business_licence_waiting", "licence_expiring", "roster_drop", "creator_deal_new", "creator_deal_countered", "business_deal_countered", "creator_deal_resolved", "business_deal_resolved", "creator_deal_expired", "business_deal_expired", "creator_match_alert", "creator_coupon_expired"];
for (const kind of KINDS) {
  const r = notifyLib.render(kind, payload);
  check(`rail ${kind}: {subject,sms,email,html}, zero em dash, zero licence`, !!r && typeof r.html === "string" && r.html.includes("https://app.magpielocal.com/assets/logo.png") && !r.subject.includes(EM) && !r.email.includes(EM) && !r.html.includes(EM) && !(r.sms || "").includes(EM) && !/licence/i.test(r.subject) && !/licence/i.test(noHref(r.email)) && !/licence/i.test(noHref(r.html)) && !/licence/i.test(noHref(r.sms || "")), r && r.subject);
}
check("rail license subjects use US spelling", notifyLib.render("licence_waiting_creator", payload).subject === "A license request is waiting on you" && notifyLib.render("business_licence_waiting", payload).subject === "Your license request moved" && notifyLib.render("licence_expiring", payload).subject.startsWith("A license ends"));
check("rail creator_booked carries the 48h post terms, no em dash", notifyLib.render("creator_booked", payload).email.includes("one post and one story within 48 hours"));
check("rail transmitEmail accepts html; override drops html", notifyJs.includes("transmitEmail(to, subject, text, html)") && notifyJs.includes("rendered.html") && notifyJs.includes("sms: body, email: body }"));

console.log("== milestones + inline kinds (source pins; call-site builders by house design) ==");
check("notifyMilestone gained the optional design param", routerJs.includes("data = {}, design") && routerJs.includes("designed273(design)"));
const msCalls = [...routerJs.matchAll(/notifyMilestone\(/g)].map((mm) => routerJs.slice(mm.index, mm.index + 2600));
for (const kind of ["clock_started", "proof_submitted", "post_verified", "rating_received", "performance_reported", "register_tally", "paid_booking_received", "payout_setup_needed", "booking_confirmed"]) {
  check(`milestone ${kind}: a design rides the call`, msCalls.some((c) => c.includes(`"${kind}"`) && (c.includes("hero273(") || c.includes("Design273("))));
}
check("clockStartedDesign273 carries a hero", /function clockStartedDesign273[\s\S]{0,900}?hero273\(/.test(routerJs));
check("sweep heroes wired: morning-after pair + internal notice + roster", routerJs.includes("cafe-tasting.jpg") && routerJs.includes("get-paid-post-cafe-phones.jpg") && routerJs.includes("legit-cafe-owners.jpg") && routerJs.includes("friends-restaurant.jpg"));
check("morning_after_note: both-side heroes + wiring", routerJs.includes('hero273(isBizSide ? "cafe-tasting.jpg" : "get-paid-post-cafe-phones.jpg")') && routerJs.includes('deliverEmail("morning_after_note"'));
check("internal business-application notice: designed, badges off", routerJs.includes('hero273("legit-cafe-owners.jpg")') && routerJs.includes("badges: false"));
check("team_invite builder + both sites wired", routerJs.includes("teamInviteEmail273") && (routerJs.match(/deliverEmail\("team_invite"/g) || []).length >= 2);
check("seat invite passes partnerSeat from org role", routerJs.includes('partnerSeat: !!(orgUser && orgUser.role === "partner")'));
check("pilots.js + recruiters.js pass html", fs.readFileSync(path.join(ROOT, "netlify/functions/lib/pilots.js"), "utf8").includes("html: mail.html") && fs.readFileSync(path.join(ROOT, "netlify/functions/lib/recruiters.js"), "utf8").includes("html: mail.html"));
check("campaign send path passes html", routerJs.includes("let mail = campaignEmailFor(cfg.id, recipient);") && routerJs.includes("html: mail.html"));

console.log("== canon fixes ==");
check("no 'We're opening Hampton Roads in November' anywhere in router.js", !routerJs.includes("opening Hampton Roads in November"));
check("email.js shared shell untouched for non-designed mail", emailJs.includes("function brandedEmailHtml"));

console.log(`\nBuild -273 verification: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
