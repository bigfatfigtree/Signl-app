# Build -426 Result: Silent Reject + Restore on the admin Review screen

Status: built and verified as Build -424 on the -423 base, independently
reviewed PASS (docs/REVIEW-426.md), then RENUMBERED to -426 and rebased
onto Build -425 (which shipped from a parallel lane while this build
was in review: Sarasota into Tampa + Manila listed). The renumber is
stamps, suite/doc names, and internal via tags only; the shipped code
is byte-identical in behavior to the reviewed -424 diff. After the
rebase: verify-build426 re-run 49/0 on the final tree; verify-build425
80/3, verify-build423 16/3, verify-build422 28/2 (their own stamp pins
plus the loader pin, supersession only); verify-build243 18/18 and
verify-admin 29/22, the identical pre-existing failure sets. Loader
count on the final tree: 623 (621 at -425 + the same 2 point gets).
One rebase casualty was caught and repaired before shipping: the
auto-merge had duplicated public/index.html's stamp lines (both
builds' blocks, with conflict markers); index.html is now exactly
the -425 file with the six stamps read 2026.12.16-426.

## What shipped

Jeff's Review queue had two ways to reject, and both sent the
applicant a rejection email: the single card reject through
applyReviewDecision243, and nothing at all in bulk (the -243 bulk
route is approve only, on purpose). There was also no way to undo
a rejection from the queue. Build -426 adds a third, silent path
plus its undo, without touching the emailed paths.

### Server (netlify/functions/lib/router.js, after the -243 bulk route)

- POST /admin/review/bulk-reject, body {userIds: [...]}. Ids are
  deduped; empty answers 400 "No applications were selected." and
  over 100 answers 400 "Reject at most 100 at a time." Per record,
  in order: a missing record or an admin record is skipped; a
  record outside the caller's market scope is skipped with the
  decision core's own message; and a HARD status guard means only
  a record whose status is "pending" may move. Any other status,
  approved above all, is skipped and the record is untouched. On a
  reject the record becomes rejected with reviewedAt/reviewedBy
  stamped, any rejectionReason deleted, and one
  application_rejected event logged carrying
  data {applicantRole, email, silent: true, via:
  "review_reject_426"}. The handler contains no deliverEmail call
  at all: no rejection email, no approval fan-out, no manager
  notify. One summary event applications_bulk_rejected
  {requested, rejected, skipped} is written inside try/catch,
  exactly like the -246 bulk-approve summary, so a failed summary
  write can never fail the batch. Response {results, rejected,
  total}.
- POST /admin/review/restore, body {userId} or {userIds: [...]}.
  Same skip rules (missing/admin, market scope). Only a record
  whose status is "rejected" restores: status back to pending,
  reviewedAt/reviewedBy/rejectionReason deleted, updatedAt
  stamped, one application_restored event logged with via
  "review_restore_426". Approved or pending records are skipped
  untouched. No email. Response {results, restored, total}.
- Untouched, as ordered: applyReviewDecision243, the single
  emailed reject, the bulk approve route, the card/deck flow,
  and the "Other accounts" block.

### Client (public/app.js)

- The bulk bar (adminAppBulkBar243) gains a "Reject selected"
  button (class "btn small-btn danger", the house Reject style)
  next to "Approve selected"; adminAppSelRefresh243 toggles both.
- adminAppRejectSelected243 mirrors the bulk approve flow:
  confirm sheet first, then chunked POSTs of 10 to
  /admin/review/bulk-reject with a 60 second deadline, progress
  on the button, timeout note handling, and a bulk note at the
  end ("Rejected N of M. No email was sent." plus a skipped line
  naming that they are no longer pending), finishing with
  loadApplications(). The confirm copy says in plain words that
  rejecting sends no email to anyone, they leave the queue right
  away, and any of them can be brought back from the Rejected
  list in this section. No em dashes in any new copy.
- Per-row Reject in both pending renderers:
  adminAppListPending243 rows end with a Reject button, and
  adminAppTablePending243 gains a trailing Decision column
  (header appended AFTER Claimed, so the six review columns
  still match as one contiguous string; the colgroup gains one
  column). adminAppRejectOne243 confirms for the single record
  (named: @handle for creators, else the name; same no-email,
  restorable copy), posts the one id, sets the bulk note from
  the outcome, and reloads.
- The Rejected block: adminAppSectionBody187 (List and Table
  views only; the card view keeps its existing note) splits the
  search-filtered decided list into decOnly (status not
  rejected, passed to adminAppDecidedHtml187 as before) and the
  rejected set, rendered by the new adminAppRejectedHtml426:
  heading "Rejected (N)", and per row the name cell, the
  market/city line, the rejected date from reviewedAt, and a
  Restore button. When empty it renders the heading plus
  "No rejected applications." adminAppRestore426 posts to
  /admin/review/restore and reloads, so the record reappears
  under Pending. No confirm on restore (restoring is itself
  undone by rejecting again).

### Stamps

2026.12.16-426 in netlify/functions/lib/build.js (BUILD_ID) and
in all 6 spots in public/index.html.

## Loader rule

No new store.list or prefix scans anywhere. The router's
store.get( occurrence count goes from 619 (Build -423) to 621:
+2, one point get per submitted id inside each new route's loop,
the same pattern the bulk approve route uses through the
decision core. Reported as a delta, not hidden: the -422 and
-423 suites pin the old count of 619 and now fail that one pin
(see Suites).

## Suites

- verify-build426 (new, wired into package.json as
  "verify-build426" and appended to the "verify" chain):
  49 passed, 0 failed. It proves the source pins (both routes,
  the pending-only guard, the restore rejected-only guard, NO
  deliverEmail in the bulk-reject handler slice, the client
  pins, the stamps, the 621 count) and the behavior: bulk-reject
  of 2 pending creators rejects both with one silent
  application_rejected event each and ZERO *_email_sent events;
  headline counts from GET /admin/applications drop by exactly 2
  pending with approved unchanged and realCreators down exactly
  2; bulk-reject aimed at an APPROVED creator is skipped, still
  approved, no event, no email; a tester-flagged pending record
  rejects the same way; restore returns a rejected record to
  pending with stamps cleared and an application_restored
  event, and the record is back in the pending list; restore
  aimed at an approved record is skipped untouched; empty and
  101-id bulks are 400; non-admin callers are refused on both
  routes; the existing bulk approve still approves with its
  email and the existing single reject still rejects with its
  rejection email. One harness note: Build -420 stamps
  @fixtures.dev signups tester at birth, so the suite's
  real-people fixtures clear that stamp on the stored record
  after registering, and the dedicated tester fixture puts it
  back.
- verify-build243: 18 passed, 18 failed, IDENTICAL failure set
  on a pristine Build -423 checkout and on this tree. The suite
  is already broken at -423 (its fixture registrations predate
  the FTC-disclosure agreement field registration now requires,
  so its creator claims answer 400, and its stamp pin predates
  the December stamp format). Not a -426 regression; nothing in
  the failure set touches the new routes or renderers.
- verify-build422: 28 passed, 2 failed (pristine -423 baseline:
  29 passed, 1 failed). Both failures are expected pins: its own
  -422 stamp pin (superseded twice over) and its loader pin of
  619, which now reads 621 by the documented +2 above.
- verify-build423: 16 passed, 3 failed (pristine baseline 19/0).
  All three are the supersession pattern: the two -423 stamp
  pins and the loader pin of 619, now 621.
- verify-admin: 29 passed, 22 failed, IDENTICAL failure set on
  the pristine -423 checkout and on this tree (pre-existing).

## Rendered QA (local, Playwright full Chromium, 390px)

Seeded local store (3 Nashville fixture creators, tester stamps
cleared, one rejected through the new API route), served by
scripts/dev-server.mjs on 127.0.0.1:8424 with a local admin
session, driven at 390x844. Screenshots in docs/qa-426/, all
read by the builder:

- 00-landing.png: admin Home shows "2 creator applications are
  waiting" and CREATORS SIGNED UP 2: the silently rejected third
  fixture is already out of the headline counts.
- 01-review-list-bulkbar.png: List view bulk bar carries BOTH
  "Approve selected" and "Reject selected" (both correctly
  disabled at 0 selected), and the first pending row carries
  its per-row Reject button.
- 02-review-table.png: Table view with the same bulk bar; DOM
  assertions read the header row as ["", "Name / handle",
  "City", "Followers", "Local %", "Profile complete",
  "Claimed", "Decision"] and 2 per-row Reject buttons in the
  table. The table itself scrolls sideways inside its wrap at
  390px, the pre-existing pattern for this table; the page does
  not overflow (scrollWidth 390).
- 03-review-rejected-block.png: "Decided (0) / None yet." then
  "Rejected (1)" with the rejected fixture's name, @handle,
  market line, "Rejected Dec 16, 2026, 3:56 PM", and a Restore
  button.
- 04-reject-confirm-sheet.png: tapping a per-row Reject opens
  the confirm sheet naming the person ("Reject @qa424two?")
  with the exact copy "Rejecting sends no email to them. They
  leave the queue right away, and they can be brought back from
  the Rejected list in this section." (cancelled, not sent).
- 05-after-restore-click.png: after tapping Restore on the
  rejected row, the section shows Pending (3), "Rejected (0)"
  and "No rejected applications."
- DOM checks on the List view: both bulk buttons present, 2
  row Reject buttons, the Rejected block and a Restore control
  in the section body, every visible image loaded (complete &&
  naturalWidth > 0, per the workspace QA image rule), and no
  page errors.
- Button styling note: the "danger" class in this app's CSS is
  the blue-to-green gradient fill (styles.css and theme-v3.css
  both define .btn.danger that way, the same rendering as the
  existing Delete account danger button), so the new Reject
  buttons match the house danger rendering exactly.

## Unproven

- Nothing here is deployed or live; production behavior is
  unproven until the coordinator deploys and re-probes.
- A market-scoped (non-super) admin's skip behavior on the two
  new routes is pinned by source (the same perms138 check the
  decision core uses) but not exercised behaviorally; the local
  harness has only the super admin.
- The bulk Reject selected flow was exercised in the browser
  only up to its per-row sibling's confirm sheet and through
  the API in the suite; the full click-through of a multi-select
  bulk reject in the browser was not run (the chunked flow is
  the bulk approve's proven structure, and the route behavior is
  suite-proven).

## Live proof (coordinator, after deploy)

Pushed to origin/main as 389bfdf (code) + 4346115 (record) + f71a927
(review) on top of -425's a78cca9. Netlify deployed; verified live:
all 6 shell stamps on https://app.magpielocal.com/ read
2026.12.16-426; the API answers X-Signl-Build: 2026.12.16-426;
the production /app.js?v=2026.12.16-426 carries the new client code
(adminAppRejectedHtml426, adminAppRestore426, bulk-reject); both new
routes answer 401 unauthenticated (they exist and are gated, not
404). Production fixtures created through the public signup:
@musiccitymia (df955130-77c6-4c40-a96e-9b410e2f964a,
musiccitymia@brightlanternmail.com, Nashville, 2,500 followers)
landed pending with tester:false, so it sits in Jeff's Review queue
right now, ready for him to reject with the new button (it adds +1
pending creator and +2,500 followers to the public totals until he
does; same standing pattern as @b420realproof). A first attempt,
@qa426proof (a7a8592f-1f83-4ad8-be40-f2bf323d38d4), was stamped
tester:true by the -420 classifier (the qa-prefixed handle), so it
is excluded from the queue and the counts; it is named here for
Jeff's removal list alongside @musiccitymia. UNPROVEN, stated
plainly: the production end-to-end reject tap itself, because the
production admin session is Jeff's alone; the local harness proved
the full flow (reject, silence, counts, restore) and the production
routes are live and gated.
