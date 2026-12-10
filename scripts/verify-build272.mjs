#!/usr/bin/env node
// Build -272 fixture suite: the creator approval email,
// redesigned (Jeff, 2026-12-05). The wall of text is replaced
// by the visual design Jeff approved from a rendered mockup:
// dark shell, hero photo up top, one headline, one real button,
// three numbered perks, two link cards, short copy. The builder
// returns { subject, text, html }; deliverEmail sends the
// builder's html when one rides opts.html, and every other
// lifecycle email keeps the shared branded shell untouched.
// Pins: the -272 stamp; the new subject; the mockup copy in the
// text part; the email-safe html part (table layout, inline
// styles, hosted logo + hero, the CTA, the perks, both cards,
// the sign-off, the app badges); dynamic fields swapping
// (name, market, the Hampton Roads talk name, handle-less and
// Headliners variants, the unlisted-city variant); the send
// wiring (deliverEmail honors opts.html, both approval routes
// pass it); and the neighbours untouched (rejection, signup
// confirmation, business approval, the shared shell itself).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(ROOT, "package.json"));
let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) { pass++; console.log(`  PASS  ${name}`); } else { fail++; console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`); } };

const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");
const buildJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "public/index.html"), "utf8");

console.log("== stamp -272 ==");
check("BUILD_ID is 2026.12.09-289", buildJs.includes('exports.BUILD_ID = "2026.12.09-289"'));
check("shell stamp is 2026.12.09-289 x5", (indexHtml.match(/2026\.12\.09-289/g) || []).length >= 5);

const router = require(path.join(ROOT, "netlify/functions/lib/router.js"));
const emailLib = require(path.join(ROOT, "netlify/functions/lib/email.js"));

console.log("== approval email: the approved design ==");
const ana = { name: "Ana Troianovych", email: "ana@fixtures.dev", role: "creator", market: "New York City", city: "New York City", creator: { handle: "anahappymama", tierBand: "Locals" } };
const m = router.approvalEmail(ana, null);
check("subject is the -302 warmed subject", m.subject === "You're in, Ana. Welcome to the founding class of New York City.", m.subject);
check("text leads with the -302 warmed copy", m.text.includes("You did it. A real person reviewed your profile, and you are now a Founding Creator in New York City. That is not a waitlist spot.") && m.text.includes("Your booking page is already live and ready to share."), m.text.slice(0, 200));
check("text carries the one move + first pick", m.text.includes("One move and you're launch-ready.") && m.text.includes("when New York City launches you will be in front of local businesses with first pick of every offer."));
check("text carries the three perks", m.text.includes("1. Free for creators. Always. Businesses pay the platform. You never pay to join, to list, or to get booked.") && m.text.includes("2. Your rate, your rules. Set your own price and keep 97% of every paid booking.") && m.text.includes("3. Local is your superpower. Businesses see your local audience first, not your follower total."));
check("text carries profile link, booking page, invite, group", m.text.includes("Finish your profile: https://app.magpielocal.com/?open=profile") && m.text.includes("Your booking page: https://app.magpielocal.com/c/anahappymama") && m.text.includes("https://app.magpielocal.com/?ref=anahappymama") && m.text.includes("https://www.facebook.com/groups/1820148515703356"));
check("text signs as Jeff with the tagline", m.text.includes("National platforms sell reach. We sell regulars.") && m.text.includes("Jeff\nFounder, Magpie"));
check("text dropped the old bulk (no status link, no checklist, no Momentum gloss, no +3/+10)", !m.text.includes("?open=status") && !m.text.includes("Four basics make you visible") && !m.text.includes("Momentum is the priority score") && !m.text.includes("+3 when a creator joins") && !m.text.includes("brand new Facebook group"));
check("no em dashes in subject, text or html", !m.subject.includes("—") && !m.text.includes("—") && !m.html.includes("—"));
check("text is short (under 230 words)", m.text.split(/\s+/).length < 230, `${m.text.split(/\s+/).length} words`);

console.log("== the html part ==");
check("html part exists and is a full document", typeof m.html === "string" && m.html.startsWith("<!DOCTYPE html>") && m.html.includes("</html>"));
check("html is email-safe (tables, no flexbox, no gradient text)", m.html.includes('role="presentation"') && !m.html.includes("display:flex") && !m.html.includes("background-clip"));
check("html carries the hosted logo and hero", m.html.includes("https://app.magpielocal.com/assets/logo.png") && m.html.includes("https://magpielocal.com/assets/photos/creator-vlogging.jpg"));
check("html headline + kicker swap in the fixture values", m.html.includes("You're in, Ana.") && m.html.includes("FOUNDING CREATOR · NEW YORK CITY"));
check("html CTA is the profile link with the mockup label", m.html.includes('href="https://app.magpielocal.com/?open=profile"') && m.html.includes("Finish my profile"));
check("html booking line, invite card, flock card", m.html.includes("app.magpielocal.com/c/anahappymama") && m.html.includes("Bring your people") && m.html.includes("Meet the flock") && m.html.includes("https://www.facebook.com/groups/1820148515703356"));
check("html perks + sign-off + footer", m.html.includes("Free for creators. Always.") && m.html.includes("Your rate, your rules.") && m.html.includes("Local is your superpower.") && m.html.includes("National platforms sell reach.<br>We sell regulars.") && m.html.includes("get comped, get booked, get paid"));
check("html carries the app badges (Build -260 parity)", m.html.includes("https://magpielocal.com/assets/app-store-badge.png") && m.html.includes("https://magpielocal.com/assets/google-play-badge.png"));

console.log("== dynamic fields swap ==");
const maya = { name: "Maya Chen", email: "maya@fixtures.dev", role: "creator", market: "Nashville", city: "Nashville", creator: { handle: "mayacreates", tierBand: "Locals" } };
const m2 = router.approvalEmail(maya, null);
check("second fixture: name, market, handle all swap", m2.html.includes("You're in, Maya.") && m2.html.includes("FOUNDING CREATOR · NASHVILLE") && m2.text.includes("Founding Creator in Nashville") && m2.text.includes("/c/mayacreates") && !m2.text.includes("anahappymama") && !m2.html.includes("NEW YORK CITY"));
const vb = { name: "Sam Shore", email: "sam@fixtures.dev", role: "creator", market: "Virginia Beach", city: "Virginia Beach", creator: { handle: "samshore", tierBand: "Locals" } };
const m3 = router.approvalEmail(vb, null);
check("Virginia Beach: prose opens as Hampton Roads, founding line keeps the market", m3.text.includes("when Hampton Roads launches you will be in front of local businesses") && m3.text.includes("Founding Creator in Virginia Beach"));
const noHandle = { name: "Jo Plain", email: "jo@fixtures.dev", role: "creator", market: "Austin", city: "Austin", creator: { tierBand: "Locals" } };
const m4 = router.approvalEmail(noHandle, null);
check("no handle: no booking line, no invite card, no booking sentence", !m4.text.includes("Your booking page:") && !m4.html.includes("Your booking page:") && !m4.html.includes("Bring your people") && !m4.text.includes("already live and ready to share"));
const head = { name: "Big Star", email: "big@fixtures.dev", role: "creator", market: "Miami", city: "Miami", creator: { handle: "bigstar", tierBand: "Headliners" } };
const m5 = router.approvalEmail(head, null);
check("Headliners: the paid line rides both parts", m5.text.includes("you are also eligible for paid bookings") && m5.html.includes("you are also eligible for paid bookings"));
check("non-Headliners: no paid line", !m.text.includes("eligible for paid bookings") && !m.html.includes("eligible for paid bookings"));

console.log("== unlisted variant ==");
const tulsa = { name: "Tulsa Creator", email: "t@fixtures.dev", role: "creator", market: "Not listed yet", city: "Tulsa", creator: { handle: "tulsaeats", tierBand: "Locals" } };
const m6 = router.approvalEmail(tulsa, null);
check("unlisted subject still names the city", m6.subject === "You are approved: founding creator for Tulsa", m6.subject);
check("unlisted copy is honest (building, no date promised, founding first)", m6.text.includes("Founding Creator for Tulsa") && m6.text.includes("isn't a launch market yet") && m6.text.includes("No date promised") && m6.text.includes("the moment Tulsa opens, we email you again, founding creators first"));
check("unlisted html carries the design + city kicker", m6.html.includes("FOUNDING CREATOR · TULSA") && m6.html.includes("You're in, Tulsa.") && m6.html.includes("creator-vlogging.jpg"));

console.log("== send wiring ==");
check("deliverEmail honors a builder-supplied html part", routerJs.includes('typeof opts.html === "string" && opts.html ? opts.html : brandedEmailHtml(text)'));
check("both approval routes pass the builder html", (routerJs.match(/deliverEmail\("approval", [^)]*html/g) || []).length >= 1 && routerJs.includes("html: mail && mail.html") && routerJs.includes("{ html: mail.html }"));
check("the dedupe guard still wraps both approval sends", (routerJs.match(/await approvalEmailPlan284\(/g) || []).length >= 2 && routerJs.includes("plan.suppressed = !plan.resendPermitted")); // Build -284: both send sites consult approvalEmailPlan284, which subsumes approvalEmailAlreadySent239 (suppressed = sent && no resend permit)

console.log("== neighbours untouched ==");
check("rejection email unchanged", router.rejectionEmail(ana, "Other").subject === "Your founding application: not a fit for this round");
check("signup confirmation carries the -302 personal subject", router.signupConfirmationEmail(ana, null).subject === "Welcome to Magpie, Ana");
check("business approval email carries the designed html part (Build -273)", (() => { const m = router.__buildersForTest239.businessApprovalEmail({ name: "Biz Owner", email: "b@fixtures.dev", market: "Nashville", city: "Nashville", business: { businessName: "Sample Bakery" } }) || {}; return typeof m.html === "string" && m.html.includes("restaurant-night.jpg") && !m.html.includes("\u2014"); })());
check("the shared branded shell is unchanged (light shell, gradient band)", emailLib.brandedEmailHtml("Hello there").includes("#F4F7F4") && emailLib.brandedEmailHtml("Hello there").includes("https://app.magpielocal.com/assets/logo.png"));
check("email lib exports the badge urls for the dark footer", emailLib.EMAIL_BADGE_APPLE_URL === "https://magpielocal.com/assets/app-store-badge.png" && emailLib.EMAIL_BADGE_PLAY_URL === "https://magpielocal.com/assets/google-play-badge.png");

console.log(`\nBuild -272 verification: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
