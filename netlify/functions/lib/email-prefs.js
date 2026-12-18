// Email preference center (Build -451, Jeff's order 2026-12-18).
//
// One per-user record — user.emailPrefs — decides which CATEGORIES
// of Magpie email a creator or business receives. Every category
// defaults ON for everyone (a missing record, or a missing key,
// means ON: existing users are backfilled ON by construction, and
// the record materializes the first time the person saves a
// choice). The six switchable categories are:
//
//   booking       booking requests, acceptances, changes, post
//                 clocks and reminders, results, payout notices
//   opportunities creators: opportunities near you; businesses:
//                 new creators in your market
//   messages      you have a new message in the app (the email
//                 copy of a message alert; its own switch since
//                 2026-12-18 — Jeff: not buried inside Booking)
//   news          news and updates (the December-letter class)
//   tips          how-to and profile help
//   community     community and events (Magpie Awards, webinars)
//
// A sixth category, billing, is NOT a switch: receipts, invoices
// and account-critical mail (sign-up confirmation, approval,
// password reset, sign-in link, account deletion, team / partner /
// recruiter invites carrying secret links, account-status
// notices) always send while an account is active. In the maps
// below, billing is the always-on bucket those kinds live in.
//
// Jeff's rulings baked in here (2026-12-18):
//   - The unsubscribe link in an email does NOT kill everything.
//     The visible footer link opens the preferences section of
//     the person's own dashboard (tokenized deep link below).
//     The one-click List-Unsubscribe header POST flips off ONLY
//     the category of the email it arrived on.
//   - Written opt-outs ("unsubscribe" / "stop" replies) stay hard
//     never-contact in the campaign registries; nothing here
//     weakens that.
//   - Kayla Kleinman (kayla@kaylainthecity.com) unsubscribed
//     2026-12-18 under the old all-or-nothing rule and Jeff ruled
//     she stays FULLY off email. FORCED_OFF_EMAILS below is her
//     representation in this system: every switchable category
//     reads OFF for her no matter what her record says, until
//     Jeff lifts it by editing that one list. Her account,
//     profile and creator status are untouched — this is an
//     email-only state, exactly as he ruled.
//
// Enforcement points (all read through THIS module, so the check
// exists in exactly one place):
//   - router.js deliverEmail: every lifecycle send is gated by
//     its kind's category before it queues.
//   - router.js notifyEmailAllowed: milestone mail pre-gate.
//   - notify.js: the rail's EMAIL leg is gated by the event
//     type's category (the SMS leg keeps its own per-type
//     switches; texts are not email).
//   - router.js marketingSend138: in-app marketing campaigns to
//     signed-up users are gated by the news category.
//   - Campaign-side sends run OUTSIDE this codebase (the outreach
//     run): before sending to a signed-up user they must check
//     the same record — see docs/email-inventory-2026-12-18.md,
//     "Campaign-side check".
//
// The module is pure (no store require): callers pass the user
// record they already hold, so the send-time check costs no extra
// read. Token signing is stateless HMAC, so minting a per-email
// link costs no store write either.
const crypto = require("crypto");

const SWITCHABLE_CATEGORIES = ["booking", "opportunities", "messages", "news", "tips", "community"];
const ALWAYS_ON_CATEGORY = "billing";
const CATEGORIES = [...SWITCHABLE_CATEGORIES, ALWAYS_ON_CATEGORY];

const CATEGORY_LABELS = {
  creator: {
    booking: "Booking emails",
    opportunities: "Opportunities near you",
    messages: "Messages",
    news: "News and updates",
    tips: "Tips",
    community: "Community and events",
  },
  business: {
    booking: "Booking emails",
    opportunities: "New creators in your market",
    messages: "Messages",
    news: "News and updates",
    tips: "Tips",
    community: "Community and events",
  },
};
function labelsFor(role) {
  return CATEGORY_LABELS[role] || CATEGORY_LABELS.creator;
}

// ---------- the kind -> category maps (the taxonomy) ----------
// Every deliverEmail kind in the app, exactly one category each.
// The full inventory with triggers lives in
// docs/email-inventory-2026-12-18.md; the automations catalogue
// (automations-catalog.js) is the entry list this map covers.
const KIND_CATEGORY = {
  // Booking: the working mail of a booking's life.
  clock_started: "booking",
  proof_submitted: "booking",
  post_verified: "booking",
  rating_received: "booking",
  review_invite: "booking",
  review_reminder: "booking",
  performance_reported: "booking",
  register_tally: "booking",
  paid_booking_received: "booking",
  payout_setup_needed: "booking",
  booking_confirmed: "booking",
  morning_after_note: "booking",
  post_reminder_1: "booking",
  post_reminder_2: "booking",
  post_reminder_3: "booking",
  post_performance: "booking",
  post_performance_update: "booking",
  offer_nudge: "booking",
  staff_notice: "booking",
  offer_deadline: "booking",
  performance_ask: "booking",
  performance_update_ask: "booking",
  // Messages: the email copy of a "you have a new message"
  // alert. Its own category (Jeff, 2026-12-18) — a person can
  // silence message alerts without touching booking mail.
  message_received: "messages",
  // Opportunities: someone new to act on.
  roster_digest: "opportunities",
  wishlist_ready: "opportunities",
  wishlist_claimed: "opportunities",
  // News and updates: platform letters and announcements.
  win_back: "news",
  platform_message: "news",
  // Tips: getting set up and getting booked more.
  profile_completion_reminder: "tips",
  welcome_followup_creator: "tips",
  welcome_followup_business: "tips",
  recruiter_kit: "tips",
  // Billing bucket (always on): account-critical and
  // account-outcome mail. None of it is marketing; none of it
  // can be switched off while the account is active.
  signup_confirmation: "billing",
  approval: "billing",
  rejection: "billing",
  password_reset: "billing",
  signin_link: "billing",
  recruiter_welcome: "billing",
  partner_welcome: "billing",
  team_welcome: "billing",
  team_invite: "billing",
  partner_seat_invite: "billing",
  account_deletion: "billing",
  email_change_confirm: "billing",
  email_change_done: "billing",
  email_change_notice: "billing",
  manager_application_rejection: "billing",
  manager_handoff: "billing",
  page_signup_welcome: "billing",
  silent_removal: "billing",
  consumed_comp_inactive: "billing",
  strike_pause: "billing",
  late_streak_pause: "billing",
};

// Every notify.js rail event type, exactly one category each.
// (The rail also sends SMS; this map gates its EMAIL leg only.)
const RAIL_CATEGORY = {
  creator_offer_new: "opportunities",
  creator_early_access: "opportunities",
  creator_match_alert: "opportunities",
  roster_drop: "opportunities",
  creator_booked: "booking",
  post_clock_started: "booking",
  post_clock_12h: "booking",
  licence_waiting_creator: "booking",
  business_applications_waiting: "booking",
  business_licence_waiting: "booking",
  licence_expiring: "booking",
  creator_deal_new: "booking",
  creator_deal_countered: "booking",
  creator_deal_resolved: "booking",
  creator_deal_expired: "booking",
  business_deal_countered: "booking",
  business_deal_resolved: "booking",
  business_deal_expired: "booking",
  creator_coupon_expired: "booking",
};

function kindCategory(kind) {
  return KIND_CATEGORY[String(kind || "")] || null;
}
function railCategory(eventType) {
  return RAIL_CATEGORY[String(eventType || "")] || null;
}

// ---------- forced-off records (Jeff's rulings, email only) ----------
// Lowercased email -> the switchable categories held OFF for that
// person regardless of their stored record. Lifting a hold is a
// one-line edit here, on Jeff's word only.
const FORCED_OFF_EMAILS = {
  // Kayla Kleinman, @kaylakleinman: one-click unsubscribe on the
  // December 2026 creator letter, 2026-12-18 13:47 ET. Jeff's
  // ruling the same day: she stays fully off email; her creator
  // account and profile stay exactly as they are.
  "kayla@kaylainthecity.com": ["booking", "opportunities", "messages", "news", "tips", "community"],
};
function forcedOffCategories(user) {
  const email = String((user && user.email) || "").trim().toLowerCase();
  return FORCED_OFF_EMAILS[email] || [];
}

// ---------- reading preferences ----------
// The effective preferences for a user: stored choices merged
// over the all-ON default, with any forced-off hold applied
// last. Absent record = every category ON (the backfill).
function prefsOf(user) {
  const stored = (user && user.emailPrefs) || {};
  const out = {};
  for (const c of SWITCHABLE_CATEGORIES) out[c] = stored[c] !== false;
  for (const c of forcedOffCategories(user)) out[c] = false;
  return out;
}

// The one send-time question: may this user receive this
// category of email right now? Billing (and any unmapped
// category, which cannot happen for a mapped kind) always sends.
function categoryAllowed(user, category) {
  if (!category || category === ALWAYS_ON_CATEGORY) return true;
  if (!SWITCHABLE_CATEGORIES.includes(category)) return true;
  return prefsOf(user)[category] !== false;
}
function kindAllowed(user, kind) {
  return categoryAllowed(user, kindCategory(kind));
}
function railAllowed(user, eventType) {
  return categoryAllowed(user, railCategory(eventType));
}

// Normalize an incoming save (the settings PATCH / token claim):
// only the six switchable keys are taken, each coerced to a
// strict boolean; anything else in the payload is ignored, so a
// save can never invent a category or touch billing.
function normalizePrefsInput(input) {
  const out = {};
  if (!input || typeof input !== "object") return out;
  for (const c of SWITCHABLE_CATEGORIES) {
    if (typeof input[c] === "boolean") out[c] = input[c];
  }
  return out;
}

// ---------- the per-person change trail ----------
// Every change to a person's choices leaves an entry on their
// own record (user.emailPrefsLog), so an admin can answer, for
// any person: what are their email settings, and when did they
// last change them? Each entry names the source and carries one
// {category, from, to} per category that actually flipped —
// a save that changes nothing writes no entry. The log is
// capped at the newest 50 entries. Forced-off holds (above)
// never write here: they are Jeff's rulings in code, not the
// person's choices, and the GET response names them separately
// (forcedOff), so a held-off category is always distinguishable
// from a self-chosen one.
const PREFS_LOG_CAP = 50;
function recordPrefsChange(user, source, changes, atIso) {
  if (!user || !Array.isArray(changes) || !changes.length) return null;
  const entry = { at: String(atIso || ""), source: String(source || "settings"), changes };
  const prior = Array.isArray(user.emailPrefsLog) ? user.emailPrefsLog : [];
  user.emailPrefsLog = [...prior, entry].slice(-PREFS_LOG_CAP);
  return entry;
}
// The stored value a category currently holds for change
// purposes: what the person's own record says (absent = ON).
// Forced-off holds are NOT folded in — the trail records the
// person's choices, and the hold rides on top at read time.
function storedCategoryValue(user, category) {
  const stored = (user && user.emailPrefs) || {};
  return stored[category] !== false;
}

// ---------- tokenized links ----------
// A prefs token names ONE user and ONE category and expires.
// It is the credential for two things: the footer link (the app
// claims it after sign-in and lands on the preferences section)
// and the one-click List-Unsubscribe POST (no session: the token
// itself is the proof, the same trust shape as a password-reset
// link). HMAC-signed, stateless: verification costs no store
// read until the user record itself is loaded.
const TOKEN_TTL_MS = 180 * 24 * 3600 * 1000;
function prefsSecret() {
  return process.env.SIGNL_PREFS_SECRET || process.env.SIGNL_TOKEN_ENC_KEY || process.env.SIGNL_SMTP_PASS || "magpie-email-prefs-local-dev";
}
function signPrefsToken(userId, category) {
  const payload = Buffer.from(JSON.stringify({ u: String(userId), c: String(category), e: Date.now() + TOKEN_TTL_MS })).toString("base64url");
  const sig = crypto.createHmac("sha256", prefsSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}
function verifyPrefsToken(token) {
  const t = String(token || "");
  const dot = t.lastIndexOf(".");
  if (dot < 1) return null;
  const payload = t.slice(0, dot);
  const sig = t.slice(dot + 1);
  const expected = crypto.createHmac("sha256", prefsSecret()).update(payload).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let data = null;
  try { data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")); } catch (e) { return null; }
  if (!data || !data.u || !SWITCHABLE_CATEGORIES.includes(data.c)) return null;
  if (!data.e || Date.now() > data.e) return null;
  return { userId: String(data.u), category: data.c };
}

function appBase() {
  return String(process.env.APP_URL || "https://app.magpielocal.com").replace(/\/+$/, "");
}
// The visible footer link: lands on the app's preferences
// section (sign-in first if needed, via the ?open= stash).
function prefsPageUrl(user, category) {
  return `${appBase()}/?open=emailprefs&ept=${signPrefsToken(user.id, category)}`;
}
// The List-Unsubscribe header target: a POST here (RFC 8058
// one-click) flips off ONLY this email's category.
function unsubscribeUrl(user, category) {
  return `${appBase()}/api/email-prefs/unsubscribe?t=${signPrefsToken(user.id, category)}`;
}
// The line appended to the plain-text part of app-sent mail in
// a switchable category (deliverEmail applies it at send time).
function manageLine(user, category) {
  return `Choose which emails you get from Magpie: ${prefsPageUrl(user, category)}`;
}

module.exports = {
  SWITCHABLE_CATEGORIES,
  ALWAYS_ON_CATEGORY,
  CATEGORIES,
  CATEGORY_LABELS,
  labelsFor,
  KIND_CATEGORY,
  RAIL_CATEGORY,
  kindCategory,
  railCategory,
  FORCED_OFF_EMAILS,
  forcedOffCategories,
  prefsOf,
  categoryAllowed,
  kindAllowed,
  railAllowed,
  normalizePrefsInput,
  recordPrefsChange,
  storedCategoryValue,
  PREFS_LOG_CAP,
  signPrefsToken,
  verifyPrefsToken,
  prefsPageUrl,
  unsubscribeUrl,
  manageLine,
};
