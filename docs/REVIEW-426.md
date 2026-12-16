# Review — Build -426 (silent Reject + Restore on the admin Review screen)

Verdict: PASS

Independent review by a separate agent, not the builder. Every
builder claim in BUILD-426-RESULT.md was checked against the code,
re-run, or re-proven with the reviewer's own script. Nothing was
taken from the record's word.

## Diff audit (fc50dbe..3e9569c, plus record commit a4a9dbe)
- The change is exactly the claimed set: two new server routes
  (POST /admin/review/bulk-reject, POST /admin/review/restore,
  purely additive in router.js, +64/-0), the client additions
  (bulk-bar "Reject selected", per-row Reject in both -243
  renderers, the trailing Decision column, the Rejected block +
  Restore, the reject/restore client functions), stamps -424
  (build.js + all 6 spots in index.html), the new
  scripts/verify-build424.mjs, and its package.json wiring.
- Nothing extra: applyReviewDecision243, the bulk approve route,
  the emailed single-reject path, the card/deck flow (the card
  branch of adminAppSectionBody187 returns before the -424 split),
  and the Other accounts block are all untouched. No market or
  live flag, no data migration, no delete path (the only deletes
  are property deletes on the record being rejected/restored).

## Silence proof
- Code trace: the bulk-reject handler end to end calls only
  store.get/store.set per submitted id, perms138 scope checks,
  and logEvent. No deliverEmail, no approval fan-out, no manager
  notify, direct or indirect. logEvent (lib/events.js) is a pure
  store write plus two best-effort digest notes;
  application_rejected is not in its creator-action type set, and
  no email code is reachable from it.
- Behavior: verify-build424 re-run by the reviewer, 49 passed,
  0 failed. The suite genuinely asserts what it claims: its zero
  *_email_sent check runs against both rejected fixtures by
  subject id, its counts check compares the real GET
  /admin/applications summary payload before and after (pending
  -2, approved unchanged, realCreators -2), and it also proves
  the existing bulk approve still sends its approval email and
  the existing single reject still sends its rejection email, so
  the silence is specific to the new path.

## Guard proof (reviewer's own break-it script, 20/20)
Written fresh from the suite's harness pattern (local store,
SIGNL_MAIL_STUB), run against this tree, not committed:
1. Bulk-reject of an APPROVED creator: skipped; the stored record
   is byte-identical afterwards (status and reviewedAt included);
   no application_rejected event exists for it.
2. Restore aimed at an APPROVED record and at a PENDING record:
   both skipped, both records byte-identical, no
   application_restored events.
3. Bulk-reject with a duplicated id and a bogus id mixed with one
   real pending id: exactly one rejection (rejected=1, total=2
   after dedupe, one rejected + one skipped result, one
   application_rejected event, zero emails).
4. Full round trip reject, restore, reject again: final status
   rejected, exactly two application_rejected events and one
   application_restored, zero emails across the trip. (One first
   run read "rejected" for the mid-restore state because the
   local store returns live object references that the second
   reject then mutated; re-run with a serialized snapshot at the
   midpoint passes. Harness artifact, not a code defect.)
5. A rejected record does not appear in GET /admin/applications
   pending and does appear in decided with status "rejected".
The builder's suite additionally proves the tester-flagged
fixture rejects the same way, silently.

## Neighbor suites (reviewer re-ran both trees)
Pristine baseline is a scratch git worktree of fc50dbe
(Build -423), removed after use; the build-424 branch state was
never disturbed.
- verify-build424: 49 passed, 0 failed (new suite).
- verify-build243: 18 passed, 18 failed on BOTH trees, identical
  failure names (fixture claims 400 on the FTC field, stale stamp
  pin). Pre-existing at -423, not a -424 regression.
- verify-build422: pristine 29/1 (its own stamp pin); build tree
  28/2 (stamp pin + loader pin 619, now 621 by the documented
  +2). Supersession only.
- verify-build423: pristine 19/0; build tree 16/3 (two -423 stamp
  pins + the loader pin 619, now 621). Supersession only.
- verify-admin: 29 passed, 22 failed on BOTH trees, identical
  failure names. Pre-existing.
No failure on the build tree is anything other than pre-existing
or a stamp/loader pin supersession caused by the -424 bump.

## Loader rule
Recounted literally: router.js store.get( occurrences 619 on
fc50dbe, 621 on 3e9569c. The delta is exactly the two new point
gets, one per new route, inside the per-id loop. Neither new
route uses store.list or allUsers(); the tree-wide store.list(
count is unchanged at 174.

## Rendered QA (docs/qa-424/, read by the reviewer)
- 01: List view at 390px shows BOTH "Approve selected" and
  "Reject selected" in the bulk bar (both correctly disabled at
  0 selected) and a per-row Reject button on the pending row.
  Nothing clipped or overlapping.
- 02: Table view with the same bulk bar. The table scrolls
  sideways inside its wrap (the pre-existing pattern), so the
  Decision column sits off the right edge of this shot; the
  header set and the 2 per-row Reject buttons in the table are
  proven by the builder's DOM assertions and by the code, not by
  this frame alone.
- 03: "Decided (0) / None yet." then "Rejected (1)" with the
  fixture's name, @handle, market line, "Rejected Dec 16, 2026,
  3:56 PM", and a Restore button. Clean layout.
- 04: The per-row confirm sheet names the person ("Reject
  @qa424two?") and carries the exact no-email wording:
  "Rejecting sends no email to them. They leave the queue right
  away, and they can be brought back from the Rejected list in
  this section."
- 05: After the Restore click the section shows the record back
  under Pending, "Rejected (0)" and "No rejected applications."
No overflow, clipped buttons, or overlapping text in any frame.

## Not verified by this review
- Production behavior: nothing is deployed; live proof waits for
  the coordinator's deploy and re-probe.
- Market-scoped (non-super) admin skip behavior on the two new
  routes: source-pinned to the same perms138 check the decision
  core uses, not exercised behaviorally (the local harness has
  only the super admin). Same boundary the builder named.
- A full browser click-through of a multi-select bulk reject (the
  builder's QA exercised the per-row confirm and the API; the
  chunked bulk flow mirrors the proven bulk-approve structure and
  the route behavior is suite- and break-it-proven).

DELTA NOTE (coordinator, after the review): while this review ran, Build
-425 shipped from a parallel lane, so the reviewed commits were rebased
onto -425 and renumbered -426 (stamps, suite/doc names, internal via
tags, helper names; no behavior change). The rebase's index.html
auto-merge duplicated the stamp lines and was repaired to exactly the
-425 file with -426 stamps (6 spots, verified). On the final tree the
coordinator re-ran: verify-build426 49/0; verify-build425 80/3,
verify-build423 16/3, verify-build422 28/2 (stamp + loader-pin
supersession only); verify-build243 18/18 and verify-admin 29/22
(identical pre-existing sets). Loader count 623 (621 at -425 + 2).
The verdict above covers the shipped behavior unchanged.
