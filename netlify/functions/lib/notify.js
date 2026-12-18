// Transactional notification rail (Build -87, Tier 1 item 1).
//
// One call the product uses for every clock event:
//   notify(userRecord, eventType, payload)
// It routes to SMS + transactional email per the recipient's
// per-type preferences (user.notifyPrefs, flat keys below,
// default ON for every clock-critical type).
//
// PROVIDER CONFIG IS ENV-ONLY, NEVER HARDCODED:
//   SMS (Twilio):  TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN /
//                  TWILIO_FROM_NUMBER
//   Email:         NOTIFY_EMAIL_PROVIDER = "resend" | "postmark"
//                  RESEND_API_KEY  or  POSTMARK_SERVER_TOKEN
//                  NOTIFY_EMAIL_FROM (optional; default
//                  "Magpie <hello@magpielocal.com>")
// When a channel's env is absent, that channel runs in SANDBOX
// mode: the send is recorded to the notifications outbox
// (store key notifyoutbox:{id}) with status "sandbox" instead of
// being transmitted, so the whole system verifies end-to-end
// with zero live sends. When env IS present, the send is
// attempted over the provider's HTTPS API (no SDK dependency)
// and the outbox records the outcome ("sent" / "failed").
//
// EMAIL FALLBACK (email-fix build): when NEITHER provider key is
// set but the app's own SMTP transport (lib/email.js, the default
// sender profile that carries every lifecycle email) IS
// configured, the email leg sends through that SMTP path instead
// of sandbox-recording. Production has no provider keys but does
// have the SMTP profile, so before this fix the rail was dark in
// production while lifecycle mail sent fine. The outbox records
// the TRUE outcome of the SMTP attempt ("sent" / "failed" with
// the reason, provider "smtp") — never a sandbox row dressed as
// a send. A provider key, when set later, still wins over the
// fallback. Sandbox recording remains only for an environment
// with no email transport configured at all, and those rows say
// so (reason "email_transport_not_configured").
// SMS has no fallback transport anywhere in the codebase (Twilio
// is the only SMS path), so an unconfigured SMS leg keeps its
// honestly-labelled sandbox row (transmitted: false) and now
// also carries reason "sms_provider_not_configured".
//
// Tester fencing (canon): a tester-flagged account NEVER receives
// a real notification. Its would-be sends are recorded with
// status "fenced_tester" and transmitted: false, and testers
// never appear in any count this rail reports.
//
// Outbox record shape:
//   { id, userId, role, eventType, prefKey, channel ("sms"|"email"),
//     to, subject (email only), text, status, sandbox, transmitted,
//     createdAt, providerRef? , reason? }
const crypto = require("crypto");
const store = require("./store");
const { logEvent } = require("./events");
const { designedEmailHtml, escapeHtml, sendEmail, senderProfile } = require("./email");
const emailPrefsLib = require("./email-prefs");

// Build -239: every email this rail sends links at the surface
// its own words name, through the app's ?open= deep-link stash
// (Builds -238/-239): a logged-out tap paints sign-in first
// (never the intro film), then lands on the named tab.
const APP_BASE = "https://app.magpielocal.com";
function openLink(target) { return `${APP_BASE}/?open=${target}`; }

// ---------- event catalog: clock events ONLY ----------
// prefKey is the notifyPrefs switch that governs the event.
const EVENT_TYPES = {
  // creator: a new offer landed / an early-access window opened
  creator_offer_new: { prefKey: "offers", role: "creator" },
  creator_early_access: { prefKey: "offers", role: "creator" },
  // creator: picked / booked
  creator_booked: { prefKey: "bookings", role: "creator" },
  // creator: the 48h post clock started / ~12h left on it
  post_clock_started: { prefKey: "postClock", role: "creator" },
  post_clock_12h: { prefKey: "postClock", role: "creator" },
  // creator: a licence request is waiting on them
  licence_waiting_creator: { prefKey: "licences", role: "creator" },
  // business: applications are waiting in the stack
  business_applications_waiting: { prefKey: "applications", role: "business" },
  // business: a licence state they were waiting on has moved
  business_licence_waiting: { prefKey: "licences", role: "business" },
  // business: new finished creators in their market/category
  // (Tier 1 item 6's hook: the event type + API live here; the
  // wishlist/roster lane calls notify() with it.)
  roster_drop: { prefKey: "roster", role: "business" },
  // business: a licence they hold is nearing its end date
  // (Build -95: fired by the licence-expiry sweep in the
  // router at 14 days and 1 day out, each threshold at most
  // once per licence). Its own switch: a business can silence
  // expiry nudges without silencing licence-request updates.
  licence_expiring: { prefKey: "licenceExpiry", role: "business" },
  // Build -132: the Offer Card (structured negotiation). A deal
  // landing, a counter landing, a deal resolving (accepted or
  // declined), and a deal expiring are clock events for both
  // sides: they carry deadlines, so they ride the offers switch.
  creator_deal_new: { prefKey: "offers", role: "creator" },
  creator_deal_countered: { prefKey: "offers", role: "creator" },
  creator_deal_resolved: { prefKey: "offers", role: "creator" },
  creator_deal_expired: { prefKey: "offers", role: "creator" },
  business_deal_countered: { prefKey: "offers", role: "business" },
  business_deal_resolved: { prefKey: "offers", role: "business" },
  business_deal_expired: { prefKey: "offers", role: "business" },
  // Build -132: creator match alerts (open offers that match a
  // creator's saved alert preferences). The matching pass only
  // ever calls this when something actually matches: silence
  // when nothing matches is the rule (Indeed pattern).
  creator_match_alert: { prefKey: "offers", role: "creator" },
  // Build -132: a coupon deal's coupon reached its expiry with
  // value unspent (creator side) — the honest close-out.
  creator_coupon_expired: { prefKey: "bookings", role: "creator" },
};
const PREF_KEYS = ["offers", "bookings", "postClock", "licences", "applications", "roster", "licenceExpiry"];

function defaultPrefs() {
  const out = {};
  for (const k of PREF_KEYS) out[k] = true;
  return out;
}

// The recipient's clock prefs, defaults ON, merged over whatever
// is stored. The older Build -47 email switches (emailActivity /
// emailMessages / emailReminders) live on the same record and are
// untouched by this rail.
function clockPrefsOf(user) {
  const prefs = (user && user.notifyPrefs) || {};
  const out = defaultPrefs();
  for (const k of PREF_KEYS) if (typeof prefs[k] === "boolean") out[k] = prefs[k];
  return out;
}

function prefEnabled(user, eventType) {
  const def = EVENT_TYPES[eventType];
  if (!def) return false;
  return clockPrefsOf(user)[def.prefKey] !== false;
}

function isTester(user) {
  return !!(user && user.tester);
}

function phoneOf(user) {
  if (!user) return "";
  const p = user.phone || (user.creator && user.creator.phone) || (user.business && user.business.phone) || "";
  return String(p || "").trim();
}

// ---------- rendering ----------
// Plain words, no insider terms unexplained, short enough for an
// SMS. payload may carry: businessName, offerTitle, title,
// creatorName, deadlineText, feeText, count, market, category,
// endsOn, postTitle, amountText, expiresText, detail, text,
// unspentText.
//
// Build -273: every known kind also returns `html`, built with
// the shared designedEmailHtml builder (email.js) from the
// approved mockup copy (kicker / headline / tightened paras / one
// CTA, signoff "team", the rail footer for the recipient's role).
// The plain `email` part carries the same tightened copy in plain
// form. US spelling throughout: "license", never "licence", in
// copy (the event-type keys and prefKeys below keep their stored
// spellings — they are data keys, not copy). No em dashes in any
// rendered email output.
const RAIL_HERO_BASE = "https://magpielocal.com/assets/photos/";
const RAIL_FOOTER_CREATOR = "You're receiving this because you have a Magpie creator account. Manage these notifications in Settings in the app.";
const RAIL_FOOTER_BIZ = "You're receiving this because you have a Magpie business account. Manage these notifications in Settings in the app.";
const railStrong = (s) => `<strong style="color:#FFFFFF;">${escapeHtml(s)}</strong>`;
const railQuoted = (s) => railStrong(`“${s}”`);
function railHtml({ hero, heroAlt, kicker, headline, paras, cta, business }) {
  return designedEmailHtml({
    hero: RAIL_HERO_BASE + hero,
    heroAlt,
    kicker,
    headline,
    paras,
    quote: null,
    cta,
    ctaSub: null,
    bigfact: null,
    perks: null,
    cards: null,
    signoff: "team",
    footer: business ? RAIL_FOOTER_BIZ : RAIL_FOOTER_CREATOR,
    badges: true,
  });
}

function render(eventType, payload = {}) {
  const biz = payload.businessName || "A local business";
  const title = payload.offerTitle || payload.title || "an offer";
  const deadline = payload.deadlineText ? ` Post by ${payload.deadlineText}.` : "";
  const deadlineHtml = payload.deadlineText ? ` <strong style="color:#FFFFFF;">Post by ${escapeHtml(payload.deadlineText)}.</strong>` : "";
  const creator = payload.creatorName || "A creator";
  const amount = payload.amountText ? ` at ${payload.amountText}` : "";
  const amountHtml = payload.amountText ? ` at ${escapeHtml(payload.amountText)}` : "";
  const emailExpires = payload.expiresText || "in 48 hours";
  switch (eventType) {
    case "creator_offer_new":
      return { subject: `New Magpie offer: ${title}`, sms: `Magpie: New offer from ${biz}: "${title}". Open Magpie to see it and apply.`, email: `${biz} posted: "${title}".\n\nOpen Magpie to see what is included and apply: ${openLink("offers")}`, html: railHtml({ hero: "hampton-roads-restaurant-server-plates.jpg", heroAlt: "A server bringing plates out at a local restaurant", kicker: `New Offer · ${biz}`, headline: "New offer for you.", paras: [`${railStrong(biz)} posted: ${railQuoted(title)}.`, "Open Magpie to see what is included and apply."], cta: { label: "See the offer", href: openLink("offers") } }) };
    case "creator_early_access":
      return { subject: `Early access is open: ${title}`, sms: `Magpie: Your early-access window is open for "${title}" at ${biz}. Apply before it opens to everyone.`, email: `Your early-access window just opened on Magpie.\n\n"${title}" at ${biz} is open to you before it opens to everyone else.\n\nOpen Magpie to apply: ${openLink("offers")}`, html: railHtml({ hero: "band-live-room.jpg", heroAlt: "A live band in a small room", kicker: `Early Access · ${biz}`, headline: "You're in early.", paras: [`Your early-access window just opened. ${railQuoted(title)} at ${railStrong(biz)} is open to you before it opens to everyone else.`], cta: { label: "Apply before everyone else", href: openLink("offers") } }) };
    case "creator_booked":
      return { subject: `You were picked: ${title}`, sms: `Magpie: You were picked for "${title}" at ${biz}. Your visit code is in My Visits in Magpie.`, email: `You were picked on Magpie.\n\n"${title}" at ${biz} is booked for you.\n\nYour visit code is in My Visits. Redeem it at the visit and post by the terms on the booking: on a comped visit, one post and one story within 48 hours.\n\nOpen Magpie: ${openLink("visits")}`, html: railHtml({ hero: "gelato-display-case.jpg", heroAlt: "A gelato display case", kicker: `You Were Picked · ${biz}`, headline: "You were picked.", paras: [`${railQuoted(title)} at ${railStrong(biz)} is booked for you.`, "Your visit code is in My Visits. Redeem it at the visit and post by the terms on the booking: on a comped visit, one post and one story within 48 hours."], cta: { label: "Open My Visits", href: openLink("visits") } }) };
    case "post_clock_started":
      return { subject: `Your 48-hour post clock is running: ${biz}`, sms: `Magpie: Your visit to ${biz} is redeemed and your post clock is running.${deadline} Paste your post link in Magpie when it is up.`, email: `Your visit to ${biz} was redeemed, so your post clock is running.${deadline}\n\nPost honestly, disclose the comp, then paste the post link in Magpie under My Visits.\n\nOpen Magpie: ${openLink("visits")}`, html: railHtml({ hero: "creator-filming-home.jpg", heroAlt: "A creator filming at home", kicker: "Post Clock · Running", headline: "Clock's running.", paras: [`Your visit to ${railStrong(biz)} was redeemed, so your post clock is running.${deadlineHtml}`, "Post honestly, disclose the comp, then paste the post link in Magpie under My Visits."], cta: { label: "Open My Visits", href: openLink("visits") } }) };
    case "post_clock_12h":
      return { subject: `About 12 hours left on your post clock: ${biz}`, sms: `Magpie: About 12 hours left to post about ${biz}.${deadline} Paste the link in Magpie as soon as it is up.`, email: `About 12 hours are left on your post clock for ${biz}.${deadline}\n\nA post inside the week still counts, but on time is what builds your track record. Paste the link in Magpie under My Visits.\n\nOpen Magpie: ${openLink("visits")}`, html: railHtml({ hero: "watch-food-tacos.jpg", heroAlt: "Tacos on a table", kicker: "Post Clock · 12 Hours Left", headline: "About 12 hours left.", paras: [`About 12 hours are left on your post clock for ${railStrong(biz)}.${deadlineHtml}`, "A post inside the week still counts, but on time is what builds your track record. Paste the link in Magpie under My Visits as soon as it is up."], cta: { label: "Open My Visits", href: openLink("visits") } }) };
    case "licence_waiting_creator":
      return { subject: `A license request is waiting on you`, sms: `Magpie: ${biz} wants to license your post for 90 days of repost and ad use${payload.feeText ? ` at your ${payload.feeText} fee` : ""}. It is waiting on your yes or no in Magpie.`, email: `A license request is waiting on you in Magpie.\n\n${biz} wants to license your post from your visit for 90 days of reposting and ad use${payload.feeText ? `, at your ${payload.feeText} licensing fee (you keep 97%)` : ""}.\n\nNothing is licensed unless you approve it. It is waiting on your yes or no in Magpie.\n\nDecide in Magpie: ${openLink("licences")}`, html: railHtml({ hero: "creator-cocktail-photo.jpg", heroAlt: "Photographing a cocktail", kicker: `License Request · ${biz}`, headline: "A license request is waiting.", paras: [`${railStrong(biz)} wants to license your post from your visit for ${railStrong("90 days")} of reposting and ad use${payload.feeText ? `, at your ${escapeHtml(payload.feeText)} licensing fee. You keep 97%` : ""}.`, `${railStrong("Nothing is licensed unless you approve it.")} It is waiting on your yes or no in Magpie.`], cta: { label: "Decide in Magpie", href: openLink("licences") } }) };
    case "business_applications_waiting":
      return { subject: `Applications are waiting: ${title}`, sms: `Magpie: ${payload.creatorName || "A creator"} applied to "${title}". Applications are waiting in your stack in Magpie.`, email: `Applications are waiting on Magpie.\n\n${creator} applied to "${title}".\n\nPicking inside the window keeps things moving. Nobody should be left waiting without an answer.\n\nOpen your stack in Magpie: ${openLink("applications")}`, html: railHtml({ hero: "salon-nashville-mirror.jpg", heroAlt: "A salon mirror in Nashville", kicker: "Applications · Your Offer", headline: "Applications are waiting.", paras: [`${railStrong(creator)} applied to ${railQuoted(title)}.`, "Picking inside the window keeps things moving. Nobody should be left waiting without an answer."], cta: { label: "Open my stack", href: openLink("applications") }, business: true }) };
    case "business_licence_waiting":
      return { subject: `Your license request moved`, sms: `Magpie: The license state you were waiting on has moved. Open Magpie to see where it stands.`, email: `The license request you were waiting on has moved in Magpie.\n\n${payload.detail || "Open Magpie to see the current state."}\n\nOpen Magpie: ${openLink("licences")}`, html: railHtml({ hero: "watch-style.jpg", heroAlt: "A styled flat lay", kicker: "License · Update", headline: "Your license request moved.", paras: [payload.detail ? escapeHtml(payload.detail) : "The license request you were waiting on has moved in Magpie. Open it to see where it stands."], cta: { label: "Open Magpie", href: openLink("licences") }, business: true }) };
    case "licence_expiring":
      return { subject: `A license ends ${payload.endsOn || "soon"}: ${payload.creatorName || "a creator"}'s post`, sms: `Magpie: Your license on ${payload.creatorName || "a creator"}'s post ends ${payload.endsOn || "soon"}. Ask to renew in Magpie: the creator approves a fresh 90 days at their listed fee. Nothing renews on its own.`, email: `A license you hold is ending.\n\nYour license on ${payload.creatorName || "a creator"}'s post (${payload.postTitle || "a visit post"}) ends ${payload.endsOn || "soon"}. After that day you can no longer repost it or run it as an ad.\n\nTo keep using it, ask to renew in Magpie: the request goes to the creator at their listed fee, and a fresh 90 days starts only if they approve. Nothing renews on its own, and no license ever runs longer than 90 days.\n\nOpen Magpie: ${openLink("licences")}`, html: railHtml({ hero: "watch-weddings-candles.jpg", heroAlt: "Candles at an event", kicker: "License · Ending Soon", headline: "A license is ending.", paras: [`Your license on ${railStrong(`${payload.creatorName || "a creator"}'s`)} post (${railQuoted(payload.postTitle || "a visit post")}) ends ${railStrong(payload.endsOn || "soon")}. After that day you can no longer repost it or run it as an ad.`, "To keep using it, ask to renew in Magpie: the request goes to the creator at their listed fee, and a fresh 90 days starts only if they approve. Nothing renews on its own, and no license ever runs longer than 90 days."], cta: { label: "Ask to renew", href: openLink("licences") }, business: true }) };
    case "roster_drop":
      return { subject: `New creators finished in your market`, sms: `Magpie: ${payload.count ? `${payload.count} new creator${payload.count === 1 ? "" : "s"}` : "New creators"} finished their profiles${payload.market ? ` in ${payload.market}` : ""}. See them in Magpie.`, email: `New creators finished on Magpie.\n\n${payload.count ? `${payload.count} new creator${payload.count === 1 ? "" : "s"}` : "New creators"} finished their profiles${payload.market ? ` in ${payload.market}` : ""}${payload.category ? ` (${payload.category})` : ""}. They are ranked by local audience, not follower count.\n\nSee them in Magpie: ${openLink("discover")}`, html: railHtml({ hero: "w4-nashville-food-creator.jpg", heroAlt: "A Nashville food creator", kicker: payload.market ? `New Creators · ${payload.market}` : "New Creators", headline: "New creators just finished.", paras: [`${railStrong(payload.count ? `${payload.count} new creator${payload.count === 1 ? "" : "s"}` : "New creators")} finished their profiles${payload.market ? ` in ${railStrong(payload.market)}` : ""}${payload.category ? ` (${escapeHtml(payload.category)})` : ""}. They are ranked by local audience, not follower count.`], cta: { label: "See them in Magpie", href: openLink("discover") }, business: true }) };
    case "creator_deal_new":
      return { subject: `A deal is waiting on you: ${title}`, sms: `Magpie: ${biz} sent you a deal: "${title}"${amount}. It expires ${payload.expiresText || "soon"}. Open Magpie to accept, counter, or decline.`, email: `${biz} sent: "${title}"${amount}. It expires ${emailExpires}, and expiring costs you nothing.\n\nNo messages needed: accept it, counter it once, or decline with a tap.\n\nOpen Magpie: ${openLink("deals")}`, html: railHtml({ hero: "bar-nashville-live.jpg", heroAlt: "Live music at a Nashville bar", kicker: `New Deal · ${biz}`, headline: "A deal is waiting.", paras: [`${railStrong(biz)} sent: ${railQuoted(title)}${amountHtml}. It expires ${escapeHtml(emailExpires)}, and expiring costs you nothing.`, "No messages needed: accept it, counter it once, or decline with a tap."], cta: { label: "Answer the deal", href: openLink("deals") } }) };
    case "creator_deal_countered":
      return { subject: `A counter is waiting on you: ${title}`, sms: `Magpie: ${biz} countered your deal: "${title}"${amount}. It expires ${payload.expiresText || "soon"}. Open Magpie to answer.`, email: `${biz} countered your deal: "${title}"${payload.amountText ? ` now stands at ${payload.amountText}` : ""}. It expires ${emailExpires}.\n\nAccept it, counter back once, or decline with a tap.\n\nOpen Magpie: ${openLink("deals")}`, html: railHtml({ hero: "creator-rate-raise-desk.jpg", heroAlt: "A creator at her desk working on rates", kicker: `Counter · ${biz}`, headline: "A counter is waiting.", paras: [`${railStrong(biz)} countered your deal. ${railQuoted(title)}${payload.amountText ? ` now stands at ${escapeHtml(payload.amountText)}` : ""}. It expires ${escapeHtml(emailExpires)}.`, "Accept it, counter back once, or decline with a tap."], cta: { label: "Answer the counter", href: openLink("deals") } }) };
    case "business_deal_countered":
      return { subject: `A counter is waiting on you: ${title}`, sms: `Magpie: ${payload.creatorName || "The creator"} countered your deal: "${title}"${amount}. It expires ${payload.expiresText || "soon"}. Open Magpie to answer.`, email: `${payload.creatorName || "The creator"} countered your deal: "${title}"${payload.amountText ? ` now stands at ${payload.amountText}` : ""}. It expires ${emailExpires}.\n\nAccept it, counter back once, or decline with a tap.\n\nOpen Magpie: ${openLink("deals")}`, html: railHtml({ hero: "watch-lifestyle-cafe.jpg", heroAlt: "A lifestyle cafe scene", kicker: `Counter · ${payload.creatorName || "Creator"}`, headline: payload.creatorName ? `${payload.creatorName} countered.` : "A counter is waiting.", paras: [`${railStrong(payload.creatorName || "The creator")} countered your deal. ${railQuoted(title)}${payload.amountText ? ` now stands at ${escapeHtml(payload.amountText)}` : ""}. It expires ${escapeHtml(emailExpires)}.`, "Accept it, counter back once, or decline with a tap."], cta: { label: "Answer the counter", href: openLink("deals") }, business: true }) };
    case "creator_deal_resolved":
      return { subject: `Your deal moved: ${title}`, sms: `Magpie: ${payload.text || `Your deal "${title}" with ${biz} moved.`} Open Magpie to see where it stands.`, email: `${payload.text || `Your deal "${title}" with ${biz} moved.`}\n\nOpen Magpie: ${openLink("deals")}`, html: railHtml({ hero: "bar-la-sleek.jpg", heroAlt: "A sleek bar interior", kicker: "Deal · Answered", headline: "Your deal moved.", paras: [escapeHtml(payload.text || `Your deal "${title}" with ${biz} moved.`), "Open Magpie to see where it stands and what happens next."], cta: { label: "Open Magpie", href: openLink("deals") } }) };
    case "business_deal_resolved":
      return { subject: `Your deal moved: ${title}`, sms: `Magpie: ${payload.text || `Your deal "${title}" moved.`} Open Magpie to see where it stands.`, email: `${payload.text || `Your deal "${title}" moved.`}\n\nOpen Magpie: ${openLink("deals")}`, html: railHtml({ hero: "cafe-la-table.jpg", heroAlt: "A cafe table in Los Angeles", kicker: "Deal · Answered", headline: "Your deal moved.", paras: [escapeHtml(payload.text || `Your deal "${title}" moved.`), "Open Magpie to see where it stands and what happens next."], cta: { label: "Open Magpie", href: openLink("deals") }, business: true }) };
    case "creator_deal_expired":
      return { subject: `A deal expired: ${title}`, sms: `Magpie: The deal "${title}" from ${biz} expired unanswered. Nothing is owed either way; their listed-rate booking is still there if you want it.`, email: `A deal expired on Magpie.\n\nThe deal "${title}" from ${biz} reached its deadline unanswered and closed on its own.\n\nNothing is owed either way. Their listed-rate booking is still there if you want it.\n\nOpen Magpie: ${openLink("deals")}`, html: railHtml({ hero: "street-dining-night.jpg", heroAlt: "Street dining at night", kicker: "Deal · Expired", headline: "That deal expired.", paras: [`The deal ${railQuoted(title)} from ${railStrong(biz)} reached its deadline unanswered and closed on its own.`, `${railStrong("Nothing is owed either way.")} Their listed-rate booking is still there if you want it.`], cta: { label: "Open Magpie", href: openLink("deals") } }) };
    case "business_deal_expired":
      return { subject: `A deal expired: ${title}`, sms: `Magpie: Your deal "${title}" expired unanswered and closed on its own. Nothing is owed either way.`, email: `A deal expired on Magpie.\n\nYour deal "${title}" reached its deadline unanswered and closed on its own. Nothing is owed either way; you can send a fresh deal or book at the listed rate any time.\n\nOpen Magpie: ${openLink("deals")}`, html: railHtml({ hero: "cafe-miami-alley.jpg", heroAlt: "A Miami alley cafe", kicker: "Deal · Expired", headline: "Your deal expired.", paras: [`Your deal ${railQuoted(title)} reached its deadline unanswered and closed on its own.`, `${railStrong("Nothing is owed either way.")} You can send a fresh deal or book at the listed rate any time.`], cta: { label: "Open Magpie", href: openLink("deals") }, business: true }) };
    case "creator_match_alert":
      return { subject: `An open offer matches your alerts: ${title}`, sms: `Magpie: An open offer matches your alerts: "${title}" at ${biz}. Open Magpie to see it and apply.`, email: `An open offer matches the alerts you set.\n\n${biz} posted: "${title}". It matches your saved alert preferences: category, value, or rate.\n\nOpen Magpie to see it and apply: ${openLink("offers")}`, html: railHtml({ hero: "w2-austin-restaurants.jpg", heroAlt: "An Austin restaurant", kicker: `Match Alert · ${biz}`, headline: "This one matches you.", paras: [`An open offer matches the alerts you set. ${railStrong(biz)} posted: ${railQuoted(title)}.`, "It matches your saved alert preferences: category, value, or rate."], cta: { label: "See it and apply", href: openLink("offers") } }) };
    case "creator_coupon_expired":
      return { subject: `A coupon reached its expiry: ${biz}`, sms: `Magpie: The coupon from ${biz} reached its expiry${payload.unspentText ? ` with ${payload.unspentText} unspent` : ""}. What you already spent stands; the rest is closed.`, email: `A coupon deal reached its expiry.\n\nThe coupon from ${biz} expired${payload.unspentText ? ` with ${payload.unspentText} of its value unspent` : ""}. Whatever you already spent stands; the unspent rest is closed, and both sides' wallets show exactly that.\n\nOpen Magpie: ${openLink("visits")}`, html: railHtml({ hero: "food-truck-gathering.jpg", heroAlt: "A food truck gathering", kicker: "Coupon · Expired", headline: "That coupon expired.", paras: [`The coupon from ${railStrong(biz)} expired${payload.unspentText ? ` with ${railStrong(`${payload.unspentText} of its value unspent`)}` : ""}.`, "Whatever you already spent stands; the unspent rest is closed, and both sides' wallets show exactly that."], cta: { label: "Open My Visits", href: openLink("visits") } }) };
    default:
      return { subject: "Magpie update", sms: `Magpie: ${payload.text || "You have an update in Magpie."}`, email: payload.text || "You have an update in Magpie." };
  }
}

// ---------- provider config (env-only) ----------
function smsConfigured() {
  return !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER);
}
function emailProvider() {
  const sel = String(process.env.NOTIFY_EMAIL_PROVIDER || "").toLowerCase();
  if (sel === "postmark" && process.env.POSTMARK_SERVER_TOKEN) return "postmark";
  if (sel === "resend" && process.env.RESEND_API_KEY) return "resend";
  // Build -132: Resend is the DEFAULT email provider (Jeff's
  // P0-1 pick): a RESEND_API_KEY alone turns the email leg live,
  // no selector needed, so the rail flips by env alone once the
  // accounts exist. An explicit NOTIFY_EMAIL_PROVIDER=postmark
  // still wins when its token is set (handled above).
  if (process.env.RESEND_API_KEY) return "resend";
  if (process.env.POSTMARK_SERVER_TOKEN) return "postmark";
  return null; // no dedicated provider: the SMTP fallback decides
}
// The email-fix fallback: the app's own SMTP transport (the
// default sender profile in lib/email.js) is a real, configured
// email path. Availability is env-based, read at call time
// exactly like senderProfile itself, so an environment with no
// SMTP credentials (the verify suites, a fresh dev box) keeps
// the sandbox behaviour below and production — which has the
// profile — sends.
function smtpFallbackAvailable() {
  try { const p = senderProfile("default"); return !!(p && p.available); } catch (e) { return false; }
}
// The transport the email leg will actually use: a configured
// provider wins; otherwise the SMTP fallback; otherwise null
// (no transport at all — sandbox recording, honestly labelled).
function emailTransport() {
  return emailProvider() || (smtpFallbackAvailable() ? "smtp" : null);
}
function providerStatus() {
  return {
    sms: smsConfigured() ? "twilio" : "sandbox",
    email: emailTransport() || "sandbox",
    sandbox: !smsConfigured() && !emailTransport(),
  };
}

async function transmitSms(to, text) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const body = new URLSearchParams({ To: to, From: process.env.TWILIO_FROM_NUMBER, Body: text });
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: "Basic " + Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`twilio_${res.status}:${(data && data.message) || ""}`.slice(0, 200));
  return data.sid || null;
}

async function transmitEmail(to, subject, text, html) {
  const provider = emailProvider();
  const from = process.env.NOTIFY_EMAIL_FROM || "Magpie <hello@magpielocal.com>";
  if (provider === "resend") {
    const fromAddr = (from.match(/<([^>]+)>/) || [null, from])[1];
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: from.includes("<") ? from : `Magpie <${fromAddr}>`, to: [to], subject, text, ...(html ? { html } : {}) }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`resend_${res.status}`.slice(0, 200));
    return data.id || null;
  }
  // postmark
  const fromAddr = (from.match(/<([^>]+)>/) || [null, from])[1];
  const res = await fetch("https://api.postmarkapp.com/email", {
    method: "POST",
    headers: { "X-Postmark-Server-Token": process.env.POSTMARK_SERVER_TOKEN, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ From: fromAddr, To: to, Subject: subject, TextBody: text, ...(html ? { HtmlBody: html } : {}) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`postmark_${res.status}:${(data && data.Message) || ""}`.slice(0, 200));
  return data.MessageID || null;
}

// The SMTP fallback transmit: the same sendEmail call lifecycle
// mail uses (default profile, From Magpie <hello@magpielocal.com>
// unless SIGNL_MAIL_FROM says otherwise — the rail does NOT
// change sender identities). sendEmail reports outcomes instead
// of throwing, so a non-send becomes an Error here and the
// caller's catch records it as a failed outbox row with the
// reason attached. A "queued" result means the transport was
// not configured after all; that is a failure to transmit, and
// the row says so.
async function transmitEmailSmtp(to, subject, text, html) {
  const result = await sendEmail({ to, subject, text, html });
  if (!result || !result.sent) throw new Error((result && result.reason) || "smtp_send_failed");
  return null; // SMTP hands back no provider reference
}

// ---------- the one call ----------
async function recordOutbox(entry) {
  await store.set(`notifyoutbox:${entry.id}`, entry);
  return entry;
}

async function notify(user, eventType, payload = {}) {
  const def = EVENT_TYPES[eventType];
  if (!user || !user.id) return { ok: false, reason: "no_recipient", entries: [] };
  if (!def) return { ok: false, reason: "unknown_event", entries: [] };
  let rendered = render(eventType, payload);
  const base = {
    userId: user.id, role: user.role || null, eventType, prefKey: def.prefKey,
    createdAt: new Date().toISOString(),
  };
  const entries = [];
  const mk = (channel, to, extra) => ({ id: crypto.randomUUID(), ...base, channel, to: to || null, ...extra });

  // Tester fence first: never transmitted, whatever the prefs say.
  if (isTester(user)) {
    entries.push(await recordOutbox(mk("sms", phoneOf(user) || null, { text: rendered.sms, status: "fenced_tester", sandbox: !smsConfigured(), transmitted: false, reason: "tester_account" })));
    entries.push(await recordOutbox(mk("email", user.email || null, { subject: rendered.subject, text: rendered.email, status: "fenced_tester", sandbox: !emailTransport(), transmitted: false, reason: "tester_account" })));
    return { ok: true, fenced: true, entries };
  }
  // Per-type preference: OFF suppresses this type only.
  if (!prefEnabled(user, eventType)) {
    entries.push(await recordOutbox(mk("sms", phoneOf(user) || null, { text: rendered.sms, status: "suppressed_pref", sandbox: !smsConfigured(), transmitted: false, reason: `pref_${def.prefKey}_off` })));
    entries.push(await recordOutbox(mk("email", user.email || null, { subject: rendered.subject, text: rendered.email, status: "suppressed_pref", sandbox: !emailTransport(), transmitted: false, reason: `pref_${def.prefKey}_off` })));
    return { ok: true, suppressed: true, entries };
  }

  // Build -138: the Automations room's off switch + Template
  // Studio override for this rail type, enforced here at the rail
  // funnel the same way the router enforces them at deliverEmail —
  // and AFTER the tester fence and the recipient's own preference
  // above, so those two keep their exact meanings. A disabled
  // type writes its outbox rows as "suppressed_admin" (reason
  // "automation_disabled") and transmits nothing. An override
  // replaces BOTH channels' wording from its one text. Lazy
  // requires keep this module's load order untouched; any failure
  // in the studio layer leaves the rail exactly as it was — the
  // rail never breaks because an admin surface did.
  try {
    const catalog = require("./automations-catalog");
    const templates = require("./templates");
    const entry = catalog.entryForRail(eventType);
    if (entry && !entry.critical) {
      if ((await templates.disabledEntryIds()).has(entry.id)) {
        entries.push(await recordOutbox(mk("sms", phoneOf(user) || null, { text: rendered.sms, status: "suppressed_admin", sandbox: !smsConfigured(), transmitted: false, reason: "automation_disabled" })));
        entries.push(await recordOutbox(mk("email", user.email || null, { subject: rendered.subject, text: rendered.email, status: "suppressed_admin", sandbox: !emailTransport(), transmitted: false, reason: "automation_disabled" })));
        return { ok: true, suppressed: true, suppressedAdmin: true, entries };
      }
      const ov = await templates.currentOverride(entry.templateRef);
      if (ov && ov.text) {
        const values = {
          firstName: String((user && user.name) || "").trim().split(/\s+/)[0] || "there",
          businessName: payload.businessName || "",
          market: payload.market || (user && user.market) || "",
        };
        const body = templates.substitute(ov.text, values);
        // Build -273: the override replaces the rendered wording
        // wholesale, so the designed html is DROPPED with it (no
        // `html` key on the replacement): an overridden send goes
        // out as the admin's chosen text only, never dressed in
        // the designed shell.
        rendered = { subject: ov.subject ? templates.substitute(ov.subject, values) : rendered.subject, sms: body, email: body };
      }
    }
  } catch (e) { /* the studio layer is advisory; the rail sends its built wording */ }

  // SMS leg.
  const phone = phoneOf(user);
  if (!phone) {
    entries.push(await recordOutbox(mk("sms", null, { text: rendered.sms, status: "no_phone", sandbox: !smsConfigured(), transmitted: false, reason: "no_phone_on_record" })));
  } else if (!smsConfigured()) {
    // No SMS fallback exists anywhere in the codebase, so this
    // stays a sandbox record — labelled, never transmitted, and
    // now carrying the plain reason instead of silence.
    entries.push(await recordOutbox(mk("sms", phone, { text: rendered.sms, status: "sandbox", sandbox: true, transmitted: false, reason: "sms_provider_not_configured" })));
  } else {
    try {
      const ref = await transmitSms(phone, rendered.sms);
      entries.push(await recordOutbox(mk("sms", phone, { text: rendered.sms, status: "sent", sandbox: false, transmitted: true, providerRef: ref })));
    } catch (e) {
      entries.push(await recordOutbox(mk("sms", phone, { text: rendered.sms, status: "failed", sandbox: false, transmitted: false, reason: String(e && e.message || e).slice(0, 200) })));
    }
  }
  // Transactional email leg.
  // Build -451: the email preference center gates this leg by
  // the event type's category (lib/email-prefs.js). The SMS leg
  // above keeps its own per-type switches — a text is not an
  // email. A category-off recipient gets the suppressed row
  // (reason pref_category_off:<category>) and nothing transmits.
  const emailCategory451 = emailPrefsLib.railCategory(eventType);
  const emailCategoryOff451 = !!emailCategory451 && !emailPrefsLib.categoryAllowed(user, emailCategory451);
  if (emailCategoryOff451) {
    entries.push(await recordOutbox(mk("email", user.email || null, { subject: rendered.subject, text: rendered.email, status: "suppressed_pref", sandbox: !emailTransport(), transmitted: false, reason: `pref_category_off:${emailCategory451}` })));
  } else if (!user.email) {
    entries.push(await recordOutbox(mk("email", null, { subject: rendered.subject, text: rendered.email, status: "no_email", sandbox: !emailTransport(), transmitted: false, reason: "no_email_on_record" })));
  } else if (!emailTransport()) {
    // No provider key AND no SMTP profile: nothing can transmit,
    // so the row is a sandbox record that says exactly that.
    entries.push(await recordOutbox(mk("email", user.email, { subject: rendered.subject, text: rendered.email, status: "sandbox", sandbox: true, transmitted: false, reason: "email_transport_not_configured" })));
  } else if (!emailProvider()) {
    // Email-fix fallback: no Resend/Postmark key, but the app's
    // own SMTP transport is configured — send through it and
    // record the true outcome, provider "smtp".
    try {
      await transmitEmailSmtp(user.email, rendered.subject, rendered.email, rendered.html);
      entries.push(await recordOutbox(mk("email", user.email, { subject: rendered.subject, text: rendered.email, status: "sent", sandbox: false, transmitted: true, provider: "smtp", providerRef: null })));
    } catch (e) {
      entries.push(await recordOutbox(mk("email", user.email, { subject: rendered.subject, text: rendered.email, status: "failed", sandbox: false, transmitted: false, provider: "smtp", reason: String(e && e.message || e).slice(0, 200) })));
    }
  } else {
    try {
      const ref = await transmitEmail(user.email, rendered.subject, rendered.email, rendered.html);
      entries.push(await recordOutbox(mk("email", user.email, { subject: rendered.subject, text: rendered.email, status: "sent", sandbox: false, transmitted: true, provider: emailProvider(), providerRef: ref })));
    } catch (e) {
      entries.push(await recordOutbox(mk("email", user.email, { subject: rendered.subject, text: rendered.email, status: "failed", sandbox: false, transmitted: false, provider: emailProvider(), reason: String(e && e.message || e).slice(0, 200) })));
    }
  }
  try {
    await logEvent({ type: "notify_dispatched", actorId: null, actorRole: "system", subjectId: user.id, market: user.market || null, data: { eventType, prefKey: def.prefKey, channels: entries.map((e) => `${e.channel}:${e.status}`) } });
  } catch (e) { /* the outbox is the record; the event is a bonus */ }
  return { ok: true, entries };
}

// Convenience for callers that hold only an id (the router's
// milestone sites): loads the record, then the one call above.
async function notifyById(userId, eventType, payload = {}) {
  const user = await store.get(`user:${userId}`);
  if (!user) return { ok: false, reason: "no_recipient", entries: [] };
  return notify(user, eventType, payload);
}

// ---------- the ~12h post-clock sweep ----------
// Post deadlines live on the booking: redeemedAt starts the
// clock, postDeadline is when the 48h window ends. A booking
// with no post whose deadline is within the next 12 hours (and
// not yet past) gets exactly one post_clock_12h alert: the
// booking is stamped (notify12hAt) BEFORE the send completes,
// so a re-run — or a crash mid-run — never double-fires.
const TWELVE_HOURS_MS = 12 * 3600 * 1000;
async function runPostClockSweep(opts = {}) {
  const now = opts.now ? new Date(opts.now).getTime() : Date.now();
  const summary = { checked: 0, fired: 0, alreadyStamped: 0, fenced: 0, suppressed: 0, firedNotes: [] };
  const bookings = (await store.list("booking:")).map((r) => r.value).filter(Boolean);
  const posts = (await store.list("post:")).map((r) => r.value).filter(Boolean);
  const postByBooking = new Set(posts.map((p) => p.bookingId));
  for (const booking of bookings) {
    if (!booking.redeemedAt || !booking.postDeadline) continue;
    if (booking.status === "completed" || booking.honorReportedAt) continue;
    if (postByBooking.has(booking.id)) continue;
    const deadlineMs = Date.parse(booking.postDeadline);
    if (Number.isNaN(deadlineMs)) continue;
    summary.checked += 1;
    if (booking.notify12hAt) { summary.alreadyStamped += 1; continue; }
    const remaining = deadlineMs - now;
    if (remaining <= 0 || remaining > TWELVE_HOURS_MS) continue;
    booking.notify12hAt = new Date(now).toISOString();
    await store.set(`booking:${booking.id}`, booking);
    const creator = await store.get(`user:${booking.creatorId}`);
    if (!creator) continue;
    const result = await notify(creator, "post_clock_12h", {
      businessName: booking.businessName || "the business",
      deadlineText: new Date(deadlineMs).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" }) + " ET",
    });
    // Build -383: the in-app notification record is written by
    // the caller (the router sweep endpoint) through the
    // onFiredNote callback, awaited immediately below, one tick
    // after the stamp above lands, so a fired moment and its
    // in-app note land together. Whatever the rail decided
    // (fenced or preference-suppressed mail never erases the
    // in-app fact), the moment is owed exactly one note.
    summary.firedNotes.push({ creatorId: booking.creatorId, businessId: booking.businessId || null, businessName: booking.businessName || "the business", bookingId: booking.id, deadlineText: new Date(deadlineMs).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" }) + " ET" });
    if (typeof opts.onFiredNote === "function") { try { await opts.onFiredNote(summary.firedNotes[summary.firedNotes.length - 1]); } catch (e) { /* the note never blocks the sweep */ } }
    if (result.fenced) summary.fenced += 1;
    else if (result.suppressed) summary.suppressed += 1;
    else summary.fired += 1;
  }
  return summary;
}

async function listOutbox(limit = 200) {
  const rows = (await store.list("notifyoutbox:")).map((r) => r.value).filter(Boolean);
  rows.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  return rows.slice(0, Math.max(1, Math.min(1000, limit)));
}

module.exports = { notify, notifyById, render, clockPrefsOf, prefEnabled, defaultPrefs, EVENT_TYPES, PREF_KEYS, providerStatus, smsConfigured, emailProvider, emailTransport, smtpFallbackAvailable, runPostClockSweep, listOutbox, phoneOf };
