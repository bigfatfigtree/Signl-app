# Build -435 hotfix — Discounts entry missing from the admin drawer (2026-12-17)

## Symptom
Jeff, on his phone, opened the admin hamburger drawer (18:53 ET
screenshot) and there was no Discounts entry anywhere: groups
"Review & people / Partners & programs / Watch" down to
Compliance, no Discounts. Build -435 (production 8fc9fc5) was
live and verified, and the crew had reported the Discounts room
in the admin nav.

## Root cause (proven, not guessed)
The shipped client has THREE admin nav builders, and the -435
follow-up added the Discounts entry to only one of them:

1. `railItems()` (the desktop slim icon rail) — Discounts WAS
   added (public/app.js, section "b", second-to-last in its
   group, after Outcomes).
2. `hamburgerGroups137()` — the phone drawer Jeff actually
   uses; its groups match his screenshot exactly (including
   "Biz Dev home — Seat holders"). It contained NO Discounts
   row at all (zero occurrences in the admin branch).
3. `everythingGroups125()` — the Everything panel. Also no
   Discounts row.

The -435 rendered QA asserted the rail entry and the room
itself (navigated to programmatically); it never opened the
drawer, so the omission passed every check.

Ruled out:
- Gate mismatch: the client filter `adminTabsAllowed138()`
  returns null (no filtering) unless the session carries an
  adminPerms snapshot with super falsy. Jeff's account is the
  primary admin: a record with no adminPerms is legacy-super in
  `permsOf`, and the router migration (Build -138) stamps
  `{super: true}` onto any admin record lacking adminPerms —
  the code comment names it "in practice Jeff's own account".
  Teammates are always created WITH a snapshot stamped
  super:false. In either of Jeff's possible states the filter
  is null for him, so every row that EXISTS in a builder
  renders for him. Server side agrees: `roomAllowed("Discounts")`
  passes for super via hasPerm.
- Stale cache: the push crew proved the live-served app.js is
  md5-identical to the shipped tree, and Jeff's screenshot
  shows the current drawer (recent rows present). His client
  was running this exact code; the code had no row to show.
- Below the fold: true only of the desktop rail placement
  (end of group b). The drawer Jeff used has no fold issue —
  the row simply was not in the builder.

Live-record note: an attempt to read Jeff's raw user record
from the Netlify Blobs store ("signl-data") through the
custom.netlify API helper returned an empty blob list and the
direct key GET errored (non-JSON/redirect refused), so the
record itself was not readable through the available
connector. The gate analysis above rests on the shipped
server + client code paths and on Jeff's own live screenshot,
which shows his real session rendering the drawer's full row
set — every row the filter would have stripped for a
non-super teammate is present.

## Fix (branch build-435-hotfix-discounts-nav, on 8fc9fc5)
- `hamburgerGroups137()`: Discounts row added in "Review &
  people", directly under "Review" — visible in the drawer at
  phone height without scrolling.
- `everythingGroups125()`: same row, right after Applications.
- `railItems()`: the entry moved from the end of group "b" to
  group "a", directly after Applications.
- The Jeff-only restriction is unchanged in substance: both
  ROOM_FLAGS maps still carry `"Discounts": ["__jeff_only__"]`,
  which no teammate flag satisfies; the drawer/Everything/rail
  filters strip the row for any non-super adminPerms session,
  and the API gate still denies the area to non-super admins.
- `scripts/verify-build435-discounts.mjs`: the two static
  checks that pinned the old placement were updated in place
  (same check count): the rail check now asserts the group-"a"
  placement, and the uniqueness check now also requires a
  Discounts row in each admin menu builder, so this exact
  omission fails the suite from now on.

## Verification
- verify-build435: 55 passed, 0 failed.
- verify-build435-discounts: 76 passed, 0 failed.
- verify-billing: 26 passed, 3 failed — known baseline.
- verify-admin: 29 passed, 22 failed — known baseline.
- Spot suites (build125 107/15, build189 92/11, build193 24/1,
  admintabs 19/1, build137 crash) — byte-identical results on
  a pristine 8fc9fc5 tree and on this branch: all pre-existing,
  none touched by this change.
- Rendered QA (scripts/qa-build435-hotfix-nav.py): 8 passed,
  0 failed. Boots the real app with a primary-admin session
  (Jeff's account shape), taps the real hamburger control at
  390x844, and asserts from the rendered page: the Discounts
  row exists, sits directly under Review, is inside the first
  viewport with the panel unscrolled, and tapping it opens the
  Discounts room with terms listed. A teammate-shaped session
  (adminPerms super:false, no flags) re-render does NOT show
  the row. Desktop rail order asserted: group a, Discounts
  directly after Applications.
  Renders: docs/qa-435-hotfix/drawer-390.png (READ — Discounts
  directly under Review), docs/qa-435-hotfix/room-from-drawer-390.png
  (READ — the room, Mission chain in plain words).

NOT pushed. Awaits Jeff's tap.
