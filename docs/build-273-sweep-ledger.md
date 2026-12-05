# Build -273 — completeness sweep ledger (coordinator, 2026-12-05)

Base: origin/main 63e939f (Build -272). Integration worktree: ~/workspace/signl-app-build273 (branch build-273-email-redesign).

## Send-path enumeration (grep over netlify/functions, all lib files)

Email leaves the app through exactly three transports:
1. `deliverEmail(kind, user, subject, text, band, opts)` (router.js) — SMTP via lib/email.js sendEmail; html = opts.html or brandedEmailHtml(text).
2. Direct `sendEmail({...})` call sites (router.js): campaign sweep (~18165), internal business-application notice (~23094), applicant confirmation via safety-net form (~23137), marketingSend138 (~28953), Template Studio test sends (~33073, ~33174).
3. Notify rail (lib/notify.js): render(eventType) → transmitEmail via Resend/Postmark (text-only before this build).

## The 68 (mockup inventory) — all mapped to code

Joining/decisions: signupConfirmationEmail, claimConfirmationEmail, approvalEmail (DONE -272), rejectionEmail, businessApplicationConfirmationEmail, businessWelcomeActiveEmail, businessApprovalEmail, businessRejectionEmail, recruiterKitEmail, profileCompletionReminderEmail.
Outreach: campaignEmail, crossoverEmail, businessWaveEmail, internal notice (direct sendEmail ~23094), bizdev scripts257 intro/followup (lib/bizdev.js).
Account: winBackEmail, passwordResetEmail, recruiterWelcomeEmail, partnerWelcomeEmail, teamWelcomeEmail, sendSeatInviteEmail (partner seat), signinLinkEmail, accountDeletionEmail, team invite (inline ~33602), platformMessageEmail.
Visits/posts: complianceReminderEmail stages 1-3, postPerformanceEmail, postPerformanceUpdateEmail, offer_nudge (inline ~16767), staffNoticeEmail, roster_digest (inline ~19517), wishlistAlertEmail (ready/claimed).
Trouble: silentRemovalEmail, consumedCompEmail, strikePauseEmail, lateStreakPauseEmail.
Milestones (notifyMilestone, inline copy): clock_started (x2 sites), proof_submitted, post_verified, rating_received, performance_reported, register_tally, paid_booking_received, payout_setup_needed (x2), booking_confirmed.
Rail (notify.js render): creator_offer_new, creator_early_access, creator_booked, post_clock_started (KNOWN DUPLICATE of milestone clock_started — ship both, flag for Jeff), post_clock_12h, licence_waiting_creator, business_applications_waiting, business_licence_waiting, licence_expiring, roster_drop, creator_deal_new, creator_deal_countered, creator_deal_resolved, creator_deal_expired, business_deal_countered, business_deal_resolved, business_deal_expired, creator_match_alert, creator_coupon_expired.

## Sweep additions (found by the sweep, NOT in the 68)

1. **morning_after_note** (Build -154, runMorningAfterSweep ~32720): both sides of a visit get an email the morning after the creator's post, with counted-follower truth. Real email via deliverEmail. → Group B redesigns both sides.
2. (pending Group B confirmation) any further sites found in its areas.

## Excluded (not email, with evidence)

- notifyBilingual226 kinds (blue_check_earned, post_confirmation_needed, post_auto_confirmed): notifyBilingual226 → notifyUser only (in-app note). No email leg.
- Booking cancelled / rescheduled: cancelBooking226 + counterpart note at ~4566 use notifyUser (in-app) + logEvent only. No email send site exists.
- Offer/application declines (offer_declined, creator_declined, application_decline path ~39889): logEvent/notifyUser only.
- notifyUser note kinds generally: in-app + push only, except the three RAIL_KIND maps (offer_received→creator_offer_new, application_selected→creator_booked, application_received→business_applications_waiting), which ARE rail emails in the 68.
- marketingSend138 (~28953): admin-composed free-form campaign text (Template Studio tokens); no fixed template/copy to redesign; rides the shared branded shell, which this build does not change. Flagged for Jeff: if he wants campaigns in the new design too, that is a shell change, separate decision.
- Template Studio [TEST] sends (~33073, ~33174): admin test tooling rendering arbitrary text to admin inboxes only; not a lifecycle email.
- deliverTeamMessage152 (Maggie in-app thread messages, e.g. morning-after in-app copy): in-app only, not email.

## Fixes ledger

- licence → license: notify.js render strings (subjects, email, sms). automations-catalog.js display strings (group label + entry names/triggers) — internal id/kind/templateRef/prefKey keys UNCHANGED (stored-data keys). router.js email copy contains no "licence" in email builders (remaining hits are internal identifiers, comments, and Sig deal text at ~4077 — not email).
- Em dash: creator_booked rail email body — removed per mockup. Gate: zero em dashes in ALL rendered email outputs (suite-checked).
- Stale line: businessWaveEmail "We're opening Hampton Roads in November" — removed, undated founding framing per mockup.
- Duplicate pair: milestone clock_started (#41) vs rail post_clock_started (#53) — both shipped in new style, NOT consolidated; flagged for Jeff.
