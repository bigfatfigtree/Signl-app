// Push notification preference center (Build -452, Jeff's order
// 2026-12-18: push gets the same treatment email got in -451).
//
// One per-user record — user.pushPrefs — decides which
// CATEGORIES of Magpie PUSH notifications a creator or business
// receives. It is a SEPARATE record from user.emailPrefs: email
// and push are independent channels, separately saved and
// separately tracked (both write the shared per-person change
// trail, user.prefChangeLog, through lib/email-prefs.js's
// recordPrefChanges). Every category defaults ON for everyone
// (a missing record, or a missing key, means ON: existing users
// are backfilled ON by construction, and the record materializes
// the first time the person saves a choice). The six switchable
// categories are the email five plus Messages:
//
//   booking       booking requests, acceptances, changes, post
//                 clocks and reminders, results, payout notices
//   opportunities creators: opportunities near you; businesses:
//                 new creators in your market
//   messages      the push ALERT about a new in-app message.
//                 The in-app inbox itself is NOT a preference:
//                 messages always arrive in the app; this switch
//                 governs only the alert, exactly as the older
//                 emailMessages switch governs the alert email.
//   news          news and updates
//   tips          how-to and getting-started help
//   community     community and events (Magpie Awards, webinars)
//
// A seventh bucket, account, is NOT a switch: account-critical
// pushes (account paused, strike notices, team seat and staff
// code administration) always send while an account is active —
// the push mirror of email's billing bucket.
//
// HOW PUSH ACTUALLY FLOWS (the enforcement shape): every push
// in the app fans out of ONE funnel — notifyUser in router.js
// writes the in-app note, then lib/push.js's dispatchPush sends
// to the person's devices (FCM + web push). The notify rail
// (lib/notify.js) has SMS and email legs only; it has no push
// leg of its own. The three rail events bridged from notifyUser
// (offer_received, application_selected, application_received)
// and every sweep-written note ride the same funnel, so the
// gate lives in dispatchPush, the one place every push passes:
//   - the in-app note ALWAYS lands (the inbox is not a
//     preference and is never gated);
//   - a push whose kind's category the person turned off is
//     skipped and logged (event "push_not_sent", reason
//     "pref_category_off", the category and kind named).
//
// OS PERMISSION IS NOT THIS RECORD: if the person has push
// permission off at the phone/OS level, no switch here can send
// anything. The settings panel reads the OS state on the client
// and says so plainly instead of pretending a switch works.
//
// The module is pure (no store require), same as email-prefs:
// callers pass the user record they already hold.
const SWITCHABLE_CATEGORIES = ["booking", "opportunities", "messages", "news", "tips", "community"];
const ALWAYS_ON_CATEGORY = "account";
const CATEGORIES = [...SWITCHABLE_CATEGORIES, ALWAYS_ON_CATEGORY];

const CATEGORY_LABELS = {
  creator: {
    booking: "Booking notifications",
    opportunities: "Opportunities near you",
    messages: "Messages",
    news: "News and updates",
    tips: "Tips",
    community: "Community and events",
  },
  business: {
    booking: "Booking notifications",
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

// ---------- the kind -> category map (the taxonomy) ----------
// Every notifyUser note kind in the app, exactly one category
// each. The full inventory with triggers lives in
// docs/notifications-inventory-2026-12-18.md. Kinds that mirror
// an email kind keep that kind's -451 category, with ONE
// deliberate exception: message_received is Messages here (the
// push alert about a message), while its milestone email copy
// rides the older per-type email switches.
const KIND_CATEGORY = {
  // Booking: the working life of a booking, offer, deal,
  // license, visit and payout.
  application_received: "booking",
  application_released: "booking",
  application_selected: "booking",
  backfill_filled: "booking",
  booking_cancelled: "booking",
  booking_confirmed: "booking",
  clock_started: "booking",
  collab_booked: "booking",
  collab_pair_declined: "booking",
  collab_plusone_added: "booking",
  collab_plusone_cancelled: "booking",
  collab_plusone_skipped: "booking",
  coupon_expired: "booking",
  coupon_spent: "booking",
  creator_declined: "booking",
  deal_accepted: "booking",
  deal_countered: "booking",
  deal_declined: "booking",
  deal_expired: "booking",
  deal_received: "booking",
  deal_withdrawn: "booking",
  dispute_opened: "booking",
  dispute_resolved: "booking",
  licence_expiring: "booking",
  license_counter_accepted: "booking",
  license_counter_declined: "booking",
  national_campaign_closed: "booking",
  national_campaign_released: "booking",
  national_campaign_sent_back: "booking",
  national_not_picked: "booking",
  national_picked: "booking",
  offer_deadline: "booking",
  offer_declined: "booking",
  offer_manager_approved: "booking",
  offer_manager_declined: "booking",
  offer_nudge: "booking",
  offer_window_unfilled: "booking",
  paid_booking_received: "booking",
  payout_setup_needed: "booking",
  performance_ask: "booking",
  performance_reported: "booking",
  performance_update_ask: "booking",
  performance_updated: "booking",
  post_auto_confirmed: "booking",
  post_clock_12h: "booking",
  post_confirmation_needed: "booking",
  post_late: "booking",
  post_verified: "booking",
  proof_submitted: "booking",
  rating_received: "booking",
  register_tally: "booking",
  reschedule_accepted: "booking",
  reschedule_declined: "booking",
  reschedule_proposed: "booking",
  story_confirmed: "booking",
  street_bundle_booked: "booking",
  street_bundle_tour: "booking",
  visit_cancelled_by_business: "booking",
  visit_expired: "booking",
  visit_moved: "booking",
  // Opportunities: someone or something new to act on — new
  // offers and matches, wishlist and roster movement, manager
  // and roster relationship updates, national team invites.
  affiliate_accepted: "opportunities",
  backfill_offered: "opportunities",
  maggie_pitch: "opportunities",
  manager_applied: "opportunities",
  manager_fullrun_declined: "opportunities",
  manager_fullrun_granted: "opportunities",
  manager_fullrun_request: "opportunities",
  manager_fullrun_takenback: "opportunities",
  manager_link_confirmed: "opportunities",
  manager_link_declined: "opportunities",
  manager_link_request: "opportunities",
  manager_profile_updated: "opportunities",
  manager_unlinked: "opportunities",
  match_alert: "opportunities",
  national_invite_accepted: "opportunities",
  national_invited: "opportunities",
  national_seat_invite: "opportunities",
  national_seat_joined: "opportunities",
  offer_received: "opportunities",
  roster_digest: "opportunities",
  roster_seat_claimed: "opportunities",
  wishlist_claimed: "opportunities",
  wishlist_ready: "opportunities",
  // Messages: the alert about a new in-app message, and a
  // manager's direct nudge. The messages themselves always
  // arrive in the app either way.
  manager_nudge: "messages",
  message_received: "messages",
  // News and updates: platform updates addressed to the person.
  partner_share_landed: "news",
  review_still_on_it: "news",
  // Tips: getting set up and getting going.
  getting_started_complete: "tips",
  getting_started_step: "tips",
  // Community and events: recognition and belonging.
  blue_check_earned: "community",
  // Account bucket (always on): account status and account
  // administration a person cannot use Magpie without.
  account_inactive: "account",
  account_paused_strikes: "account",
  business_seat_invite: "account",
  business_seat_joined: "account",
  code_regenerated: "account",
  code_revoked: "account",
  late_streak_pause: "account",
  silent_strike: "account",
};

function kindCategory(kind) {
  return KIND_CATEGORY[String(kind || "")] || null;
}

// ---------- reading preferences ----------
// The effective push preferences for a user: stored choices
// merged over the all-ON default. Absent record = every
// category ON (the backfill).
function prefsOf(user) {
  const stored = (user && user.pushPrefs) || {};
  const out = {};
  for (const c of SWITCHABLE_CATEGORIES) out[c] = stored[c] !== false;
  return out;
}

// The one send-time question: may this user receive this
// category of push right now? The account bucket (and any
// unmapped category, which cannot happen for a mapped kind)
// always sends.
function categoryAllowed(user, category) {
  if (!category || category === ALWAYS_ON_CATEGORY) return true;
  if (!SWITCHABLE_CATEGORIES.includes(category)) return true;
  return prefsOf(user)[category] !== false;
}
function kindAllowed(user, kind) {
  return categoryAllowed(user, kindCategory(kind));
}

// Normalize an incoming save (the settings PATCH): only the
// six switchable keys are taken, each coerced to a strict
// boolean; anything else in the payload is ignored, so a save
// can never invent a category or touch the account bucket.
function normalizePrefsInput(input) {
  const out = {};
  if (!input || typeof input !== "object") return out;
  for (const c of SWITCHABLE_CATEGORIES) {
    if (typeof input[c] === "boolean") out[c] = input[c];
  }
  return out;
}

module.exports = {
  SWITCHABLE_CATEGORIES,
  ALWAYS_ON_CATEGORY,
  CATEGORIES,
  CATEGORY_LABELS,
  labelsFor,
  KIND_CATEGORY,
  kindCategory,
  prefsOf,
  categoryAllowed,
  kindAllowed,
  normalizePrefsInput,
};
