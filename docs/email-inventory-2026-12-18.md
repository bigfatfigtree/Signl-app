# Magpie email inventory and preference taxonomy

Build -451 (2026-12-18). This is the sending-side half of the
automated-email audit: every email the app itself sends, each
assigned exactly one preference category. The category map in
code is `netlify/functions/lib/email-prefs.js` (KIND_CATEGORY +
RAIL_CATEGORY); this doc is the human-readable record of the
same assignments. If the two ever disagree, the code governs
sends and this doc is wrong.

## The categories

Every category defaults ON for everyone. A missing preference
record reads as all ON, so every existing user is backfilled ON
by construction.

| Category | What it covers | Switch? |
| --- | --- | --- |
| booking | Booking requests, acceptances, changes, post clocks and reminders, results, payout notices | Yes. Turning it off warns: you will miss bookings |
| opportunities | Creators: opportunities near you. Businesses: new creators in your market | Yes |
| messages | You have a new message in the app (the email copy of a message alert). Its own switch since the ship-day addition (Jeff, 2026-12-18): not buried inside Booking | Yes |
| news | News and updates, including December-style platform letters | Yes |
| tips | How-to and profile help | Yes |
| community | Community and events (Magpie Awards, webinars, meetups) | Yes |
| billing | Receipts and invoices, plus account-critical mail (see below) | No. Always sends while the account is active |

The billing bucket is the always-on bucket. Card receipts are
issued by Stripe directly; inside the app, the bucket carries
the mail a person cannot use Magpie without: sign-up
confirmation, approval, application rejection, password reset,
sign-in link, account email-change notices, team / partner /
recruiter invites that carry secret links, and account-status
notices (pause, removal). None of it is marketing, and none of
it can be switched off. No marketing email is in this bucket.

Community currently has no automation assigned: the switch
ships now so the first community send (awards, webinars) is
born governed.

## How the choice is enforced

One module, `lib/email-prefs.js`, answers one question at send
time: `categoryAllowed(user, category)`. Enforcement points:

- `deliverEmail` (router.js): every lifecycle send is gated by
  its kind's category before it queues. A skipped send logs the
  kind's usual `*_email_not_sent` event with reason
  `pref_category_off` and the category named. It is a skip,
  never an error.
- `notifyEmailAllowed` (router.js): milestone mail pre-gate.
- The notification rail (notify.js): the EMAIL leg is gated by
  the event type's category; a skipped leg records an outbox row
  with status `suppressed_pref` and reason
  `pref_category_off:<category>`. The SMS leg is not email and
  keeps its own per-type switches.
- `marketingSend138` (router.js): in-app marketing campaigns to
  signed-up users are gated by the news category; excluded
  recipients are recorded on their recipient row with reason
  `pref_news_off`.

## Per-person tracking

Each person's current state lives on their own record
(`user.emailPrefs`, with `updatedAt`), and every change leaves
a trail on the same record (`user.emailPrefsLog`, newest last,
capped at 50): each entry carries the time, the source
(`settings` or `list_unsubscribe_oneclick`), and one
`{category, from, to}` per category that actually flipped. The
same changes ride the `email_prefs_saved` /
`email_pref_unsubscribed` events, so the Event Log agrees with
the record. `GET /me/email-prefs` returns the effective state,
the `forcedOff` list, `updatedAt`, and the history — an admin
can answer "what are this person's email settings and when did
they last change them" from the record alone. A forced-off hold
(Kayla) is NOT a log entry and never overwrites the person's
stored choices: it is named in `forcedOff`, so a held-off
category is always distinguishable from a self-chosen one.

Links (Jeff's ruling, 2026-12-18): the unsubscribe link does NOT
kill everything. App-sent mail in a switchable category carries
a footer line, "Choose which emails you get from Magpie",
linking to the Email preferences section of the person's own
dashboard through a signed token (`?open=emailprefs&ept=...`;
sign-in first if needed, then the section). The List-Unsubscribe
header on the same mail is the RFC 8058 one-click URL, and a
POST to it turns off ONLY that email's category
(`POST /api/email-prefs/unsubscribe`). Campaign sends to
prospects (no account) keep the mailto header, as before.

Written opt-outs are unchanged: a person who replies
"unsubscribe" or "stop" is hard never-contact in the campaign
registries. The preference center never weakens that.

### Kayla Kleinman

Kayla Kleinman (kayla@kaylainthecity.com, @kaylakleinman)
unsubscribed on 2026-12-18 under the old rule; Jeff ruled she
stays fully off email while her creator account, profile and
status stay untouched. In this system her state is the
FORCED_OFF_EMAILS entry in `lib/email-prefs.js`: every
switchable category reads OFF for her regardless of her stored
record, so the win-back nudge and every other automation skip
her from the day this build ships. Lifting it is a one-line
edit there, on Jeff's word only.

## Campaign-side check (for the outreach run)

Campaign sends run outside this codebase, so before any
campaign email to a SIGNED-UP user (the December-letter class),
the run must check the same record the app checks:

1. Read the user's `emailPrefs` (from the app's user record /
   signup register export). Missing record or missing key = ON.
2. The send's category is `news` for platform letters.
3. If `emailPrefs.news === false`, do not send. Also never send
   to anyone in FORCED_OFF_EMAILS (today: Kayla Kleinman, all
   categories off).
4. The campaign registries (never-contact, suppressed,
   do-not-contact) still apply first and unchanged.

## Inventory: lifecycle mail (deliverEmail kinds)

| Kind | Email | Category |
| --- | --- | --- |
| signup_confirmation | Sign-up confirmation (plain + claim variant) | billing |
| approval | You are approved | billing |
| rejection | Application not a fit for this round | billing |
| password_reset | Reset your password | billing |
| signin_link | Sign-in link | billing |
| recruiter_welcome | Recruiter welcome (secret link) | billing |
| partner_welcome | Partner welcome (secret link) | billing |
| team_welcome | Team seat welcome (secret link) | billing |
| team_invite | Team invite, set your password | billing |
| partner_seat_invite | Partner team seat invite (rides password_reset) | billing |
| account_deletion | Account deleted, goodbye email | billing |
| email_change_confirm | Confirm your new email address | billing |
| email_change_notice | Your account email was changed (notice to the old address) | billing |
| email_change_done | Email change complete | billing |
| manager_application_rejection | Manager application outcome | billing |
| manager_handoff | Manager handoff notice | billing |
| page_signup_welcome | Page sign-up welcome | billing |
| silent_removal | Account removed after missed visits | billing |
| consumed_comp_inactive | Account no longer active, comp used and no post | billing |
| strike_pause | Account paused for review | billing |
| late_streak_pause | New offers paused for two weeks | billing |
| clock_started | Your 48-hour post clock started | booking |
| proof_submitted | Proof sent, visit marked done | booking |
| post_verified | Your post was counted | booking |
| rating_received | You got a rating | booking |
| review_invite | Review invite after a completed visit | booking |
| review_reminder | Review reminder after a completed visit | booking |
| performance_reported | Post numbers were reported | booking |
| register_tally | A visit was counted at the register | booking |
| paid_booking_received | You got a paid booking | booking |
| payout_setup_needed | Set up payouts to get paid | booking |
| booking_confirmed | Booking confirmed | booking |
| morning_after_note | Morning-after note on a booking | booking |
| post_reminder_1 / _2 / _3 | Post due reminders and final warning | booking |
| post_performance | How did your post do? | booking |
| post_performance_update | Your post is still growing, update its numbers | booking |
| offer_nudge | No applications yet on your offer | booking |
| staff_notice | Creator checked in at your business | booking |
| offer_deadline | Offer deadline (email copy) | booking |
| performance_ask / performance_update_ask | Post-numbers asks (email copies) | booking |
| message_received | New message (email copy of a milestone note) | messages |
| roster_digest | New creators in your market, weekly | opportunities |
| wishlist_ready | Someone on your wishlist is ready to invite | opportunities |
| wishlist_claimed | Someone on your wishlist claimed their spot | opportunities |
| win_back | Win-back nudge (dormant about 14 days) | news |
| platform_message | Message from the Magpie team (incl. Finish Engine sends and creator win-back) | news |
| profile_completion_reminder | Finish your profile reminder | tips |
| welcome_followup_creator | Welcome follow-up, creator | tips |
| welcome_followup_business | Welcome follow-up, business | tips |
| recruiter_kit | Recruiter kit | tips |

## Inventory: notification rail (notify.js event types, email leg)

| Event type | Email | Category |
| --- | --- | --- |
| creator_offer_new | New offer for you | opportunities |
| creator_early_access | Early access to an offer | opportunities |
| creator_match_alert | An open offer matches your alerts | opportunities |
| roster_drop | New creators finished in your market | opportunities |
| creator_booked | You were picked for a visit | booking |
| post_clock_started | Post clock started | booking |
| post_clock_12h | About 12 hours left on your post clock | booking |
| licence_waiting_creator | A license request is waiting on you | booking |
| business_applications_waiting | Applications are waiting | booking |
| business_licence_waiting | Your license request moved | booking |
| licence_expiring | A license is ending | booking |
| creator_deal_new / _countered / _resolved / _expired | Deal waiting, countered, answered, expired (creator) | booking |
| business_deal_countered / _resolved / _expired | Deal countered, answered, expired (business) | booking |
| creator_coupon_expired | A coupon reached its expiry | booking |

The rail carries no message-type event today: in-app message
alerts ride the milestone path above (kind `message_received`),
whose pre-gate (`notifyEmailAllowed`) and funnel gate both read
the messages category. If a message event is ever added to the
rail, it maps to messages in RAIL_CATEGORY the same way.

## Inventory: direct sends (sendEmail call sites)

| Send | Recipient | Category / enforcement |
| --- | --- | --- |
| Founding creator outreach (campaign_creator, campaign_crossover) | Creator prospects, no account | news class; no in-app record to check. Campaign registries govern |
| Founding business outreach (campaign_business_wave) | Business prospects, no account | news class; campaign registries govern |
| In-app marketing campaigns (marketingSend138) | Signed-up users | news; gated in the sender (see above) |
| Business application notice | Magpie team inbox (internal) | billing bucket; internal, no recipient preference applies |
| Founding application safety net: team notice + applicant confirmation | Team inbox; the applicant | billing bucket (application outcome) |
| AI visibility audit pipes (audit-api, biz-audit-api, audit-pipe, biz-audit-pipe) | Audit requesters and the team inbox | news class; requesters are not account holders, no in-app record to check |
| Template Studio test sends | Admin-chosen test address | Not a product send; ungoverned |

## Settings surface

Both dashboards (creator and business) carry an "Email
preferences" section in Settings with the six switches, plain
labels (businesses read "New creators in your market" for
opportunities), everything on by default, and the booking
warning ("you will miss bookings") shown when Booking emails
are off. API: `GET /me/email-prefs`, `PATCH /me/email-prefs`,
`POST /me/email-prefs/claim` (footer-token claim), plus the
public one-click `POST /api/email-prefs/unsubscribe`.
