# Magpie push notification inventory and preference taxonomy

Build -452 (2026-12-18). The push sibling of
docs/email-inventory-2026-12-18.md: every push notification
the app itself sends, each assigned exactly one preference
category. The category map in code is
`netlify/functions/lib/push-prefs.js` (KIND_CATEGORY); this
doc is the human-readable record of the same assignments. If
the two ever disagree, the code governs sends and this doc is
wrong.

## How push actually flows in this app

There is exactly ONE push sender. `notifyUser` (router.js)
writes the in-app notification record, then calls
`dispatchPush` in `lib/push.js`, which fans out to the
person's registered devices on two transports: FCM (native
app, Android + iOS via APNs) and Web Push (browser/PWA
subscriptions). Nothing else in the codebase sends push;
every sweep, milestone and bilingual note helper writes
through `notifyUser`.

Consequences worth stating plainly:

- The in-app inbox is NOT a preference. The note record
  always lands, whatever the switches say. The switches
  govern the push ALERT only.
- The notification rail (`lib/notify.js`) has SMS and email
  legs only. It has NO push leg of its own. Three of its
  events are bridged from `notifyUser` (offer_received,
  application_selected, application_received) and the
  post-clock sweep's notes are written through `notifyUser`
  too, so rail-adjacent pushes ride the same funnel and the
  same gate as everything else.
- Email kinds with no note kind send no push at all. The
  December-letter class (platform_message), the win-back
  nudge (win_back), welcome follow-ups, the profile
  completion reminder and every other lifecycle email have
  NO push counterpart today. Nothing in this build invents
  one.

## The categories

Every category defaults ON for everyone. A missing preference
record reads as all ON, so every existing user is backfilled
ON by construction. Push preferences live on their own record
(user.pushPrefs), SEPARATE from email preferences
(user.emailPrefs): the channels are independent, and a person
can silence email News while keeping push News, or the
reverse.

| Category | What it covers | Switch? |
| --- | --- | --- |
| booking | Booking requests, acceptances, changes, post clocks and reminders, results, payout notices | Yes. Turning it off warns: you will miss booking alerts |
| opportunities | Creators: opportunities near you. Businesses: new creators in your market | Yes |
| messages | The push alert about a new in-app message (and a manager's direct nudge). The messages themselves always arrive in the app | Yes |
| news | News and updates | Yes |
| tips | How-to and getting-started help | Yes |
| community | Community and events (Magpie Awards, webinars, meetups) and recognition | Yes |
| account | Account-critical pushes: account status (pause, strikes, inactivity close), team seat administration, staff code changes | No. Always sends while the account is active. The push mirror of email's billing bucket |

Kinds that mirror an email kind keep that kind's -451
category, with ONE deliberate exception: message_received is
Messages here (it is the alert about a message), while its
milestone email copy rides the older per-type email switches.

## How the choice is enforced

One module, `lib/push-prefs.js`, answers one question at send
time: `kindAllowed(user, kind)`. The single enforcement point
is `dispatchPush` in `lib/push.js` — the funnel every push
passes:

- Before any device send, the recipient's record is read and
  the note kind's category is checked. Category off: nothing
  is sent to any device, and the skip is logged as a
  `push_not_sent` event with reason `pref_category_off` and
  the category and kind named — a skip, never an error, the
  same shape as -451's email skips.
- The account bucket always sends.
- The in-app note is written by the caller BEFORE the funnel
  runs and is never gated.

Changes are tracked per person, the -451 rule: both PATCH
saves (and the email one-click) append to the shared
`user.prefChangeLog` — one entry per category actually
flipped, `{ channel, category, from, to, at, by }` — and each
save also writes its `push_prefs_saved` / `email_prefs_saved`
event. An admin reading a person's record can answer what
their settings are and when they last changed them, per
channel.

## OS permission honesty

A preference record cannot send anything if the person has
push permission off at the phone or browser level. The
settings panel reads the OS state on the client (the same
detection chain the push reminder cards use: native bridge,
then Capacitor, then the web Notification API) and:

- Permission denied: the panel says so in plain words
  ("Notifications are off in your phone settings") with the
  exact taps to fix it, and the switches render disabled and
  dimmed — shown as ineffective, because they are, until the
  OS state changes. Their saved states still display.
- Permission not yet asked: the panel says notifications are
  not turned on for Magpie on this device yet and offers the
  Turn on notifications button (the existing request flow).
- The web layer cannot deep-link to OS settings, so the
  panel names the taps instead of linking.

## Settings surface

Both dashboards (creator and business) carry a
"Notifications" section in Settings, directly under Email
preferences, with the six switches, plain labels (businesses
read "New creators in your market" for opportunities),
everything on by default, and the booking warning ("you will
miss booking alerts") shown when Booking notifications are
off. The switches are the shared -451 toggle design (gradient
on, grey off). API: `GET /me/push-prefs`,
`PATCH /me/push-prefs`.

## Inventory: every push kind (all ride notifyUser → dispatchPush)

### Booking (60)

| Kind | Push |
| --- | --- |
| application_received | A creator applied to your offer (rail-bridged) |
| application_released | An application was released |
| application_selected | You were picked for a visit (rail-bridged) |
| backfill_filled | A backfill spot was filled |
| booking_cancelled | A booking was cancelled |
| booking_confirmed | Booking confirmed |
| clock_started | Your 48-hour post clock started |
| collab_booked | A collab visit was booked |
| collab_pair_declined | A collab pair declined |
| collab_plusone_added | A plus-one was added to a collab |
| collab_plusone_cancelled | A collab plus-one was cancelled |
| collab_plusone_skipped | A collab plus-one was skipped |
| coupon_expired | A coupon reached its expiry |
| coupon_spent | A coupon was spent |
| creator_declined | A creator declined |
| deal_accepted / deal_countered / deal_declined / deal_expired / deal_received / deal_withdrawn | Deal answered, countered, declined, expired, received, withdrawn |
| dispute_opened / dispute_resolved | A dispute opened or resolved on a booking |
| licence_expiring | A license is ending soon |
| license_counter_accepted / license_counter_declined | A license counter was accepted or declined |
| national_campaign_closed / national_campaign_released / national_campaign_sent_back | A national campaign closed, released, or was sent back |
| national_not_picked / national_picked | National campaign selection outcomes |
| offer_deadline | An offer deadline is near |
| offer_declined | An offer was declined |
| offer_manager_approved / offer_manager_declined | A manager approved or declined an offer |
| offer_nudge | No applications yet on your offer |
| offer_window_unfilled | An offer window closed unfilled |
| paid_booking_received | You got a paid booking |
| payout_setup_needed | Set up payouts to get paid |
| performance_ask / performance_reported / performance_update_ask / performance_updated | Post-numbers asks and reports |
| post_auto_confirmed | A post was confirmed automatically |
| post_clock_12h | About 12 hours left on your post clock |
| post_confirmation_needed | A post needs confirmation |
| post_late | A post is late |
| post_verified | Your post was counted |
| proof_submitted | Proof sent, visit marked done |
| rating_received | You got a rating |
| register_tally | A visit was counted at the register |
| reschedule_accepted / reschedule_declined / reschedule_proposed | A reschedule was answered or proposed |
| story_confirmed | A story was confirmed |
| street_bundle_booked / street_bundle_tour | Street bundle booking and tour itinerary |
| visit_cancelled_by_business / visit_expired / visit_moved | A visit was cancelled, expired, or moved |

### Opportunities (23)

| Kind | Push |
| --- | --- |
| affiliate_accepted | A creator accepted your affiliate offer |
| backfill_offered | You were offered a backfill spot |
| maggie_pitch | A pairing pitch for you |
| manager_applied | A manager application arrived |
| manager_fullrun_declined / manager_fullrun_granted / manager_fullrun_request / manager_fullrun_takenback | Manager full-run request lifecycle |
| manager_link_confirmed / manager_link_declined / manager_link_request | Manager link lifecycle |
| manager_profile_updated | Your manager updated your profile |
| manager_unlinked | A manager was unlinked |
| match_alert | An open offer matches your alerts |
| national_invite_accepted | Your national team invite was accepted |
| national_invited | You were invited to a national campaign |
| national_seat_invite / national_seat_joined | National team seat invite and join |
| offer_received | A new offer landed (rail-bridged) |
| roster_digest | New creators in your market, weekly |
| roster_seat_claimed | A creator claimed their roster seat |
| wishlist_claimed / wishlist_ready | Wishlist movement |

### Messages (2)

| Kind | Push |
| --- | --- |
| message_received | A new in-app message arrived |
| manager_nudge | Your manager is nudging you |

### News and updates (2)

| Kind | Push |
| --- | --- |
| partner_share_landed | A partner revenue share landed |
| review_still_on_it | Your review is still being worked on |

### Tips (2)

| Kind | Push |
| --- | --- |
| getting_started_step | A getting-started step landed |
| getting_started_complete | Getting started is complete |

### Community and events (1)

| Kind | Push |
| --- | --- |
| blue_check_earned | You earned your blue check |

### Account (always on, 8)

| Kind | Push |
| --- | --- |
| account_inactive | Account no longer active |
| account_paused_strikes | Account paused for review |
| business_seat_invite / business_seat_joined | Business team seat invite and join |
| code_regenerated / code_revoked | Staff code regenerated or revoked |
| late_streak_pause | New offers paused for two weeks |
| silent_strike | A silent strike was recorded |
