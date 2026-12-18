# Email-fix build — builder notes (NOT deployed)

Base: Build -431 tree (HEAD 27d133e, the post-review tidy commit).
Implements the full email-audit fix list Jeff ordered. Companion
verification: `node scripts/verify-emailfix.mjs` — 40 passed, 0 failed
(fake SMTP server captures the real wire bytes; no real mail sent).

## Fix 1 — rail fallback (netlify/functions/lib/notify.js)
- New `emailTransport()`: Resend/Postmark provider if a key is set,
  else "smtp" when the default SMTP sender profile (lib/email.js)
  is configured, else null. The email leg now sends through
  `sendEmail` (default profile, unchanged From identity) when no
  provider key exists, and the outbox records the TRUE outcome:
  sent / transmitted / provider "smtp", or failed + reason.
- Sandbox email rows remain only when NO transport is configured,
  and now carry reason "email_transport_not_configured".
- `providerStatus()` reports email "smtp" on the fallback, so the
  Connections board and Automations env notes stop claiming the
  rail is dark once it is live. Connections board Resend row and
  the rail envNote text updated to match (router.js).
- SMS leg finding: Twilio is the ONLY SMS transport in the
  codebase — there is no fallback path to send through. Its
  unconfigured rows were already honest (status "sandbox",
  transmitted: false, never counted as sent); they now also carry
  reason "sms_provider_not_configured". No SMS behaviour change.

## Fix 2a — outcome where the action happens
- POST /admin/managers and POST /admin/manager-applications/:id/review
  (approve AND reject) now return `emailSent` + `emailReason`
  (previously the flag existed only inside the event log).
  createManagerAccount380 returns emailReason too.
- applyReviewDecision243 captures the rejection email outcome and
  returns it as `emailOutcome` (approvals already returned
  `approvalEmail` — the UI ignored both).
- public/app.js: reviewApp, adminDeckDecide, adminCardApprove,
  adminCardConfirmReject, confirmRejectApp, the bulk-approve note,
  and reviewMgrApp380 now render the returned outcome (queued /
  re-send queued / suppressed-with-date for approvals; sent vs
  NOT sent + reason for rejections; truthful manager toasts).

## Fix 2b — critical failure visibility
- New `criticalEmailFailures()` (router.js): one bounded
  listEvents read; a failure is "resolved" when a newer *_email_sent
  for the same kind + person exists. Recipients surface as domain
  only, matching email-health's rule.
- GET /admin/email-health gains `criticalFailures` +
  `criticalFailureCount`. GET /admin/automations gains
  `criticalEmailAlert`; the Automations room renders a banner +
  per-failure list with Resend buttons (public/app.js,
  .a138-critfail in theme-v3.css).

## Fix 2c — "Last sent" contradiction
- Root cause: event records carry their timestamp in `ts`;
  automationLastSent138 read `hit.at || hit.createdAt` (fields no
  event has), so the hit was found but its time read null and the
  client's a138When(null) printed "never". Now reads `hit.ts`
  first — the same records the Event Log shows. Proven against
  seeded team_welcome / password_reset sends to
  jeff+manager@magpielocal.com (the Dec 16 case).

## Fix 3 — retry + manual resend
- deliverEmail: CRITICAL kinds (catalogue set) retry in-request,
  up to 3 attempts, 300ms / 900ms backoff, only on genuine
  transport failures (a "queued"/not-configured result does not
  retry). The approval fan-out preSendCheck re-runs before each
  retry. Exactly one outcome event per call, now carrying
  `attempts`. No store-backed sweep was added for the other
  critical kinds: they carry per-send secret links that must be
  re-minted by an explicit act — that is the manual resend.
  (Approval already had the fan-out job retry + reconcile.)
- POST /admin/email-health/resend { kind, userId } (gated on
  automations.manage or super): approval re-queues the fan-out;
  password_reset / signin_link / team_welcome are re-issued fresh
  through their own builders (fresh token, live link);
  recruiter_welcome / partner_welcome / account_deletion answer
  400 in plain words. Logs `email_resend_requested`. Point reads
  ride getMany (the -409 pattern): the router's store.get( count
  is unchanged from the base tree (625).

## Fix 4 — unsubscribe
- deliverEmail default: non-critical kinds carry List-Unsubscribe
  unless a call site explicitly overrides; critical kinds never
  do. profile_completion_reminder and roster_digest call sites
  also pass the flag explicitly. win_back rides the default on
  purpose: its exact call-site string is pinned by
  verify-build273-routerb, which stays green untouched.
- Wire-proven: a rejection email carries the header; a password
  reset email does not.

## Regression position
Every pre-existing suite run against this tree produces results
identical to the pristine Build -431 tree (same pass/fail counts
and, where diffed, identical failing-check lists): build46, 87,
132, 138, 239, 246, 249, 272, 273, 273-routerb, 284, 307, 308,
310, 317, 320, 380, 383, 384, 385, 409, 411, admin, autodecisions,
mailboxes, passwordreset, quickclaim, signupfixes. Several suites
fail in BOTH trees in this environment (pre-existing drift,
unrelated to this build). verify-emailfix: 40/40.

## Not done (per instructions / flagged)
- DKIM cleanup, DMARC rua repoint, Resend lane separation:
  Jeff-only/report items, untouched.
- BUILD_ID not bumped: Brenda assigns the build number at ship.
