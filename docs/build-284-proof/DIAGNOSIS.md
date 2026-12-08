# Build -284 — THE STATUS LOCK (Jeff's order, 2026-12-08: "Build the lock")

Worktree: ~/workspace/signl-app-build284, branch build-284-status-lock, base origin/main 1f50263
(Build -283 tip; live stamp 2026.12.08-283). Repro method: local dev server
(scripts/dev-server.mjs) + the real store exercised from child processes
(scripts/fixture284-stalewrite.mjs, scripts/fixture284-drain.mjs), mail stub on
(SIGNL_MAIL_STUB=1 — sends are asserted from the event log, never from a real mailbox).
Suite: scripts/verify-build284.mjs.

## The defect (from the Dec 8 investigation)

@raleighfamilyadventure was approved Dec 4 (approval email fired 10:53 ET) and was pending
again by the Dec 5 morning snapshot, with no human action. No code deliberately resets
approved → pending. The store is last-write-wins with no compare-and-swap, and many handlers
load the user record once and later write the WHOLE object back, with `status` riding along
from the initial read. Netlify Blobs is eventually consistent (~20s convergence), so a save
whose read predated an approval silently resurrects "pending". Second half of the incident:
her Dec 7 re-approval sent no email, because Build -239's approvalEmailAlreadySent239() guard
enforces one approval email per creator, ever.

## Checkpoint 1 — the write-path audit

- `netlify/functions/lib/store.js` is the ONLY @netlify/blobs consumer in the entire backend.
  Every read and write in every lib module passes through its exported `set()`. A guard inside
  `set()` is therefore a true single choke point — no handler can bypass it, including
  dynamic-key writes.
- 142 direct `store.set("user:…")` sites: router.js 126, bizdev.js 6, national.js 4,
  recruiters.js 3, pilots.js 2, auth.js 1. Full inventory (file:line + enclosing function) in
  write-path-inventory.txt.
- Dynamic-key user writes: none exist. The dynamic-key sets in router.js (~4534/4556/4588 in
  the -283 tree) write application:/vdeal:/aoffer:/acode: records, not user records. Every
  dynamic write of ANY key still passes through the same guarded `set()`.
- Only TWO paths write decision fields (status/reviewedBy/reviewedAt) onto an existing record:
  - `applyReviewDecision243` — the manual admin review (single + bulk routes both call it).
  - `applyAutoDecision` — early-returns unless the stored record is pending, so it can never
    carry "pending" onto a decided record.
  Every other status literal in the codebase is new-record creation (registration born-pending,
  business born-approved, auth.js sign-in-link account creation) — there is no stored record to
  protect, and the guard is inert for them by construction.
- Classification of the 142 sites:
  - A. Decision paths (2 functions above): write the decision itself; never carry "pending"
    onto a decided record. Untouched in kind.
  - B. New-record creation (registration, createPartnerUser, demo seeds, partner/staff
    invites): no stored record exists; the guard's stored-read finds nothing and the write
    proceeds unchanged.
  - C. Whole-record load-modify-save handlers — THE RISK CLASS (profile PATCH saves,
    stampLastSignIn, recordVisitRulesAttestation, refreshPointsLevel, audience sync, password
    handlers, the refile passes runRefile*207/265/268/270/271/282, backfills and repairs,
    the finish engine, sweeps, and the bizdev/national/pilots/recruiters writes): any of
    these can carry a stale "pending" over a fresh decision. ALL of them are covered by the
    store-level lock, with no per-handler changes needed.

## The lock (store.js)

`guardedSet284` wraps the exported `set()`. For `user:` keys whose incoming value carries
status "pending" (or no status at all), it reads the stored record first:

- Stored status is "approved" or "rejected" and differs → the write proceeds with the stored
  decision fields substituted (`status`, `reviewedBy`, `reviewedAt` preserved; every other
  field from the incoming object applies), and a `status_regression_blocked` event is appended
  to the record's event log: `{ attemptedStatus, preservedStatus, path }`, where `path` is the
  first stack frame outside store.js (the calling site, where identifiable). actorRole
  "system", subjectId = the user id, market from the stored record.
- Anything else (no stored record, stored record still pending, incoming status is itself a
  decision, non-user key) → the write proceeds exactly as before. Pending records pay one
  extra point read per save; decided records pay it only when a stale write actually attempts
  the regression. No prefix scans, no list calls — the LOADER RULE is untouched: the guard is
  two point reads/writes on the write path it already serves.
- Failure posture: a stored-read failure fails OPEN to the unguarded write (availability of
  the write wins; the regression watch cron is the second net); a failure to log the blocked
  event never fails the write. The events module is required lazily inside the guard to avoid
  a store↔events load cycle.

## Surfacing (brief item 2)

`status_regression_blocked` events are ordinary event-log records (`event:{yyyy-mm-dd}:{uuid}`,
subjectId = the user), so they appear in the record's event log and the Admin event/activity
surface that already reads it — no new page, no stats-payload change needed. The daily
status-regression watch (cron magpie-status-regression-watch, created Dec 8) reads dated
register snapshots independently and remains the out-of-band net.

## The companion email fix (router.js)

One helper, `approvalEmailPlan284(userId)`, walks the record's events once (bounded, newest
first, limit 100) and returns `{ alreadySentAt, regressionBlockedAt, resendPermitted,
suppressed }`; resendPermitted = a `status_regression_blocked` event exists NEWER than the
latest `approval_email_sent`. The full walk runs ONLY off the decision path: in the approval
fan-out drain, in applyAutoDecision, and in the queue's rare done+sent branch — never
per-approval on the decision path (the -243 cost failure mode).

- Drain (`runApprovalFanout246`): both -239 guard checks replaced with plan checks (before the
  send flow and re-planned after the "sending" transition). A permitted re-send sends and logs
  `approval_email_resent` { originalSentAt, regressionBlockedAt }; a suppression increments
  alreadySent and logs `approval_email_suppressed` { originalSentAt, guard, via }.
- Queue (`queueApprovalFanout246`): a done+sent job previously settled EVERY re-approval —
  including one carrying the re-send permit (and -246's settle logic would have starved it).
  Now: in-flight jobs still settle unconditionally; a done+sent job settles only after the
  plan says no re-send is permitted; with the permit, a fresh job flagged `resend284: true`
  is queued. Returns `{ queued, resend, originalSentAt }` (originalSentAt = the true first
  send's event timestamp when the plan ran).
- applyAutoDecision: the bare -239 check became the plan. A permitted re-send sends inline and
  logs `approval_email_resent`; after any inline send it leaves a done+sent ledger job ONLY
  if none exists, so a later manual re-approval settles against the record instead of
  re-emailing.
- Review response (`applyReviewDecision243`): every approval response now carries
  `approvalEmail` — `{ action: "queued" }`, `{ action: "resend_queued", originalSentAt, note }`
  ("One approval email re-send is queued: the original went out on <date>, and a blocked
  status regression was logged after it…"), or `{ action: "suppressed", originalSentAt, note }`
  ("Approval email not sent again: one was already sent on <date>. Magpie sends one approval
  email per record, so this approval stands on the record but no new email goes out."). A
  suppression is ALSO logged to the record's event log at review time
  (`approval_email_suppressed`, via "admin_review") so the daily checks see it even when no
  drain ever runs. Both the single and bulk review routes pass the field through.

## QA — scripts/verify-build284.mjs (61 checks, all passing)

- (a) Store level: a stale pending copy written over an APPROVED record leaves status
  approved, reviewedBy/reviewedAt preserved, the write's other fields applied, and a
  status_regression_blocked event with attempted/preserved/path. Same for a REJECTED record,
  and for a write whose status field is missing entirely (logged as "(missing)"). HTTP level:
  an approved creator's PATCH /api/me/profile applies the change and the status stays
  approved.
- (b) A pending creator's profile PATCH works unchanged (name applied, still pending) and
  logs no blocked event; same at store level.
- (c) Manual admin approve → approved (response approvalEmail.action "queued"); manual reject
  with reason → rejected, rejection_email_sent logged under the stub, no blocked event from a
  decision-path write.
- (d) Source pin: applyAutoDecision still early-returns unless pending. Behavioral: with the
  cleanup flag record deleted, a cleanup re-run (triggered by ordinary API calls) leaves the
  approved record untouched (no new application_approved event, no new email), and an
  evidence-less pending record stays pending.
- (e) Creator E: approve → drain → exactly 1 approval_email_sent. Stale write through the
  real store → blocked, status stays approved. Record returned to pending by direct edit
  (the pre-lock/Jeff-manual state). Re-approve → response action "resend_queued". Drain →
  approval_email_sent count 2, approval_email_resent logged against the first send's
  timestamp, job closed done+sent with resend284 flag.
- (f) Creator F (no blocked event): approve → drain → 1 send. Direct-edit to pending,
  re-approve → response action "suppressed" with the original send date in the note. Drain →
  count still 1; approval_email_suppressed logged with originalSentAt equal to the first
  send's event timestamp.

## Regression batteries (builder-run, 2026-12-08)

- verify-build284: 61 passed, 0 failed.
- verify-build283: 25/25. verify-build282: 37/37. verify-build281: 30/30.
  verify-build279: 58/58. verify-build278: 46/46. verify-build273: 81/81.
  verify-build272: 35/35 (after updating its one wiring pin: it counted direct
  approvalEmailAlreadySent239 call sites; both send sites now consult
  approvalEmailPlan284, which subsumes the -239 guard — the check now asserts
  exactly that). verify-build271: 39/39. verify-build270: 49/49.
  verify-build269: 65/65. verify-build268: 54/54. verify-build266: 37/37.
  verify-build265: 31/31. verify-business: 96/96.
- PRE-EXISTING failures, proven identical on a pristine origin/main (-283)
  worktree — not caused by this build and not fixed by it:
  verify-build246 (crashes in the suite itself, TypeError at its line 210),
  verify-build249 (46 passed / 18 failed on BOTH trees), verify-autodecisions
  (60/1 on both trees — its rule-A subject pin still expects the pre--272
  approval email subject "You are approved…"; the -272 redesigned subject is
  "You're in. Welcome to the founding class."). Same class as the known
  verify-build244 stamp-regex failure documented in -283's review.

## Deploy + live verification (2026-12-08)

- Independent reviewer verdict: SHIP (see REVIEW-284-RESULTS.md — all suites
  re-run independently, diff audited, adversarial fail-open probe 14/14, audit
  recount matches at 142).
- Commit c155e7b on main (Netlify auto-deploy from push; the Netlify deploy id
  is not retrievable — the account's Netlify API token is expired).
- Live stamp verified after deploy: shell __SIGNL_BUILD__ = 2026.12.08-284
  and API header X-Signl-Build: 2026.12.08-284 (app.magpielocal.com).
- Live bootstrap: launch.marketLive covers 65 markets with ZERO live (no
  flip); plan book 199/349/699.

## Honest labels

- UNPROVEN: the authenticated live admin walk of the shipped build (the Admin UI consuming
  the new approvalEmail field) — the response contract is fixture-proven; the live walk is
  the Dec 9 08:50 platform health check's job, same caveat as Builds -281/-283.
- No existing creator's record was modified by this build; no email was sent (all sends are
  stub-asserted from the event log). @raleighfamilyadventure's re-send remains Jeff's call.
- Zero markets live before and after; no record deletions anywhere in the diff.
