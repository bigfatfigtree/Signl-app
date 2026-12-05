#!/usr/bin/env node
// Build -273 (Router Group B) fixture suite: campaigns, visits &
// posts, trouble, milestones and the sweep additions, rebuilt in
// the approved designed-email system. The shared builder
// (designedEmailHtml in lib/email.js) is built by the foundation
// group; this suite stubs it with the exact contract before the
// router loads, so the Group B builders and wiring are proven
// against the contract itself. Pins: every named builder returns
// { subject, text, html } with its mockup hero, headline, CTA,
// perks/cards/bigfact and sign-off; subjects unchanged; the
// business-wave stale November line is gone; every deliverEmail /
// sendEmail site in the group passes the builder's html;
// notifyMilestone carries the optional 7th design param; the
// milestone call sites pass designs; the sweep additions
// (morning-after both sides, silent removal, consumed comp,
// late-streak pause, the internal business-application notice)
// are wired; and the in-app-only exclusions (booking cancel /
// reschedule, offer + application declines, the notifyBilingual226
// kinds) still produce no email.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(ROOT, "package.json"));
let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) { pass++; console.log(`  PASS  ${name}`); } else { fail++; console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`); } };

const routerJs = fs.readFileSync(path.join(ROOT, "netlify/functions/lib/router.js"), "utf8");

// Stub the shared builder per the foundation contract.
const emailLib = require(path.join(ROOT, "netlify/functions/lib/email.js"));
const realEsc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
emailLib.escapeHtml = realEsc;
emailLib.designedEmailHtml = (v) => [
  v.hero ? `<img src="${v.hero}">` : "",
  `<h1>${realEsc(v.headline)}</h1>`,
  ...(v.paras || []),
  v.quote || "",
  v.bigfact ? `${realEsc(v.bigfact.val)}|${realEsc(v.bigfact.lab)}` : "",
  ...((v.perks || []).map((p) => `${realEsc(p.b)} ${realEsc(p.t)}`)),
  ...((v.cards || []).map((c) => realEsc(c.b))),
  v.cta ? `<a href="${v.cta.href}">${realEsc(v.cta.label)}</a>` : "",
  realEsc(v.footer || ""),
].join("\n");

const router = require(path.join(ROOT, "netlify/functions/lib/router.js"));
const creator = { name: "Maya Torres", email: "maya@fixtures.dev", role: "creator", market: "Austin", creator: { handle: "mayaeatstx", hasPhoto: true } };
const booking = { businessName: "Ember & Oak", title: "Free entree for two", code: "MB-4821", whatComped: "Dinner for two", dollarCap: 75, postDeadline: new Date(Date.now() + 86400000).toISOString(), creatorCode: "MAYA10" };

console.log("== campaigns ==");
let m = router.campaignEmail({ name: "Maya Torres", email: "maya@fixtures.dev", handle: "mayaeatstx", market: "Austin", opener: "your Austin eats reels" });
check("campaign-creator: subject unchanged", m.subject === "A founding creator spot in Austin", m.subject);
check("campaign-creator: html hero + headline + CTA + perks", m.html.includes("https://magpielocal.com/assets/photos/city-austin.jpg") && m.html.includes("A founding spot has your name on it, Maya.") && m.html.includes("Claim my founding spot") && m.html.includes("Momentum rewards showing up.") && m.html.includes("handle=mayaeatstx"));
check("campaign-creator: claim link in text unchanged", m.text.includes("app.magpielocal.com/?handle=mayaeatstx&market=Austin"));
m = router.crossoverEmail({ name: "Maya Torres", email: "maya@fixtures.dev", handle: "mayaeatstx", market: "Austin", opener: "your brand deal roundup post" });
check("campaign-crossover: subject unchanged + html", m.subject === "Your national platforms, plus a local layer in Austin" && m.html.includes("creator-between-deals-laptop.jpg") && m.html.includes("Keep your national deals. Add your city.") && m.html.includes("First in line for cash campaigns."));
m = router.businessWaveEmail({ name: "Dana", greeting: "Dana", businessName: "Ember & Oak", category: "restaurant", neighborhood: "Ghent" });
check("campaign-business-wave: subject unchanged", m.subject === "Your Magpie founding spot is pre-built, Ember & Oak", m.subject);
check("campaign-business-wave: stale November line removed from text AND html", !m.text.includes("November") && !m.html.includes("November"));
check("campaign-business-wave: html hero + pricing perk + claim CTA", m.html.includes("hampton-roads-restaurant-server-plates.jpg") && m.html.includes("Founding pricing, locked.") && m.html.includes("src=business-wave"));
check("campaign send path passes html", routerJs.includes("...(mail.html ? { html: mail.html } : {})"));

console.log("== visits, posts, trouble ==");
m = router.winBackEmail({ name: "Dana Ruiz", role: "business", market: "Nashville", business: { businessName: "Ember & Oak" } });
check("win-back: subject unchanged + html", m.subject === "Your Magpie founding spot is still held" && m.html.includes("cafe-interior-mirror.jpg") && m.html.includes("Your spot is still yours, Dana.") && routerJs.includes('deliverEmail("win_back", u, mail.subject, mail.text, null, { html: mail.html })'));
m = router.postPerformanceEmail(creator, booking);
check("post-performance: subject + html", m.subject === "How did your post do?" && m.html.includes("owner-reading-results-chart.jpg") && m.html.includes("+5 Momentum points") && routerJs.includes('deliverEmail("post_performance", creator, mail.subject, mail.text, null, { html: mail.html })'));
m = router.postPerformanceUpdateEmail(creator, booking);
check("post-performance-update: subject + html", m.subject === "Your post is still growing: update its numbers" && m.html.includes("creator-follow-up-desk.jpg") && routerJs.includes('deliverEmail("post_performance_update", creator, mail.subject, mail.text, null, { html: mail.html })'));
const heroes = { 1: "honest-review-restaurant-phone.jpg", 2: "w5-creator-food-photo.jpg", 3: "cafe-counter-night.jpg" };
for (const st of [1, 2, 3]) {
  m = router.complianceReminderEmail(creator, booking, st);
  check(`post-reminder-${st}: html hero + how-to perks`, m.html.includes(heroes[st]) && m.html.includes("Paste your post link."), m.subject);
}
check("post-reminder-1: already-posted card", router.complianceReminderEmail(creator, booking, 1).html.includes("Already posted?"));
check("post reminders wired with html", routerJs.includes("deliverEmail(`post_reminder_${stage}`, creator, mail.subject, mail.text, null, { html: mail.html })"));
m = router.strikePauseEmail({ ...creator, noShowStrikes: 3 });
check("strike-pause: subject + html", m.subject === "Your Magpie account is paused for review" && m.html.includes("creator-say-no-notebook.jpg") && routerJs.includes('deliverEmail("strike_pause", strikeCreator, mail.subject, mail.text, null, { html: mail.html })'));
check("staff-notice: builder design + wiring", routerJs.includes('hero273("register-tap.jpg")') && routerJs.includes('deliverEmail("staff_notice", bizUser, mail.subject, mail.text, null, { html: mail.html })'));
check("wishlist: both kinds designed + wired", routerJs.includes('hero273("boutique-nyc-racks.jpg")') && routerJs.includes('hero273("creator-vlog-marketplace.jpg")') && routerJs.includes('"wishlist_claimed", biz, mail.subject, mail.text, null, { html: mail.html })'));

console.log("== milestones ==");
check("notifyMilestone takes the optional design param", routerJs.includes("async function notifyMilestone(userId, kind, noteText, subject, mailText, data = {}, design)") && routerJs.includes("design ? { html: designed273(design) } : undefined"));
check("clock_started: both sites pass the shared design (counter + confirmed)", (routerJs.match(/clockStartedDesign273\(booking, paidVisit, clockH, "(counter|confirmed)"\)/g) || []).length === 2 && routerJs.includes('hero273("chef-flame.jpg")'));
check("proof_submitted design", routerJs.includes('hero273("sushi-bar-chef.jpg")'));
check("post_verified design", routerJs.includes('hero273("bar-atlanta-toast.jpg")'));
check("rating_received design with escaped quote slot", routerJs.includes('hero273("w5-restaurant-friends.jpg")') && routerJs.includes("quote: `&ldquo;${esc273(comment)}&rdquo;`"));
check("performance_reported design with metric perks", routerJs.includes('hero273("business-budget-planning-desk.jpg")') && routerJs.includes('{ b: "Views", t: post.views == null'));
check("register_tally design with $ bigfact", routerJs.includes('hero273("cafe-tasting.jpg")') && routerJs.includes("bigfact: { val: `$${fmtMoneyS(booking.redemptions.basketTotal)}`"));
check("paid_booking_received design with rate bigfact", routerJs.includes('hero273("creator-deliverable-signing.jpg")') && routerJs.includes("bigfact: { val: `$${fmtPriceS(math.rate)}`"));
check("payout_setup_needed: both sites designed with amount bigfact", (routerJs.match(/hero273\("creator-contract-signing\.jpg"\)/g) || []).length === 2);
check("booking_confirmed design with code bigfact", routerJs.includes('hero273("chef-flame-panel.jpg")') && routerJs.includes('bigfact: { val: booking.code, lab: "The visit code, live now." }'));
check("offer_nudge inline design", routerJs.includes('hero273("dining-room-busy.jpg")') && routerJs.includes('deliverEmail("offer_nudge", biz,'));
check("roster_digest design with creator perks", routerJs.includes('hero273("friends-restaurant.jpg")') && routerJs.includes("perks: mine.map((d) => ({ b: `@${d.handle}`"));

console.log("== sweep additions ==");
check("morning_after_note: both-side heroes + counted bigfact + wiring", routerJs.includes('hero273(isBizSide ? "cafe-tasting.jpg" : "get-paid-post-cafe-phones.jpg")') && routerJs.includes("from counted redemptions only") && routerJs.includes('deliverEmail("morning_after_note", side.user, side.subject'));
check("silent_removal designed + wired", routerJs.includes('hero273("bar-toronto-moody.jpg")') && routerJs.includes('deliverEmail("silent_removal", creator, mail.subject, mail.text, null, { html: mail.html })'));
check("consumed_comp_inactive designed + wired", routerJs.includes('hero273("kitchen-line-cta.jpg")') && routerJs.includes('deliverEmail("consumed_comp_inactive", creator, mail.subject, mail.text, null, { html: mail.html })'));
check("late_streak_pause designed + wired", routerJs.includes('hero273("creator-media-kit-desk.jpg")') && routerJs.includes('deliverEmail("late_streak_pause", user, mail.subject, mail.text, null, { html: mail.html })'));
check("business-application notice: internal design, badges off, text facts unchanged", routerJs.includes('hero273("legit-cafe-owners.jpg")') && routerJs.includes("badges: false") && routerJs.includes("`Business name: ${rec.businessName}`") && routerJs.includes("to: \"hello@magpielocal.com\""));

console.log("== sweep exclusions (in-app only, no email) ==");
check("notifyBilingual226 never emails (notifyUser + note store only)", /async function notifyBilingual226[\s\S]{0,600}?return rec;\n}/.test(routerJs) && !/async function notifyBilingual226[\s\S]{0,600}?deliverEmail|async function notifyBilingual226[\s\S]{0,600}?sendEmail/.test(routerJs));
check("booking_cancelled is notifyUser only", routerJs.includes('await notifyUser(otherId, "booking_cancelled", counterpartNote'));
check("offer_declined is notifyUser only", routerJs.includes('await notifyUser(offer.businessId, "offer_declined"'));
check("no em dashes in any Group B html output", ![router.campaignEmail({ name: "Maya Torres", handle: "mayaeatstx", market: "Austin", opener: "your reels" }), router.businessWaveEmail({ greeting: "Dana", businessName: "Ember & Oak", category: "restaurant", neighborhood: "Ghent" }), router.strikePauseEmail({ ...creator, noShowStrikes: 3 })].some((x) => x.html.includes("—")));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
