# Build -434 — Admin geography row, pinned top header, Stats table tester fix, Map followers toggle

Jeff's orders, 2026-12-16 22:00–22:07 ET. Stacked on Build -433
(commit e0628cf). NOT deployed; ships on Jeff's word after -433.

## 1. Admin Home geography row (Jeff 22:00 ET)
A row directly under the Admin home stat cards: **Total cities**
and **Total countries** with creators, cumulative. Same card
style as the grid above (`.ah288-card` in an `.ah288-grid`
variant pinned two-across at every width).

Server: `platformTotals126` extended in its own pass — no
second counting path, no extra store reads. Population is
unchanged (creator, approved + pending, Build -420 tester
stamp out). Place resolution mirrors `creatorMapAggregate364`
exactly: the creator's home market (`u.market`, normalized)
resolves to a roster market → that market's name + the market's
country from MARKETS; otherwise the creator's own typed
`u.city` / `u.country`. Every counted creator contributes to at
most one city key (city|country) and one country. Records with
no usable city/country are never estimated — the payload
carries `creatorsWithCity / creatorsWithoutCity /
creatorsWithCountry / creatorsWithoutCountry`, and
with + without === creatorsSignedUp always. The client row
waits (renders nothing) on a pre-434 stored summary rather
than painting zeros; the background refresh fills it in.

## 2. Pinned top header, all roles (Jeff 22:01 ET)
Jeff's screenshot: Admin home scrolled down, bottom bar
present, top header gone. Cause: the admin shell's header
(`#toprow`) had no sticky/fixed positioning anywhere. The v3
shells' header (`#topbar2`: creator, business, manager,
partner) already carried `position: sticky` in theme-v2.css —
proven working in rendered QA for every v3 role. Fix: one
rule in theme-v3.css — `body.rail-on #toprow { position:
sticky; top: 0; z-index: 95; background: var(--paper); }`.
Sticky (not fixed) keeps the row in flow, so nothing hides
under it at scroll 0 and no offset is needed; z-index 95 sits
above content and below every menu/drawer/sheet overlay
(130+), so the hamburger menu opens over it and stays
tappable while scrolled. Look and contents unchanged; no
backing plate behind the logo.

## 3. Admin Stats per-market table: tester/demo businesses out (Jeff 22:07 ET)
`adminMarketRows()` counted businesses with NO isTester
check while its creator counts had one — so the seeded
Canada partner-demo sample businesses (~238 tester-flagged
@sample.signl.demo records) read as Toronto 40 / Vancouver
60 against 27 real businesses platform-wide. The three
business filters (approved / founding / active) and their
derived-row copies now carry the same `!isTester(u)`
exclusion. Both surfaces that project adminMarketRows pick
it up: the Stats per-market table (GET /admin/stats) and the
Markets surface (GET /admin/markets).

**Counting/display only, per Jeff's hard condition:** no demo
data or machinery touched — the router diff contains zero
hunks in DEMO_SCENARIOS, ensureDemoScenario(),
ensureDemoPartnerPattison() or the demo routes (the only
"sample.signl.demo" string in the diff is inside a comment).
verify-build434 proves the Pattison demo route still seeds,
the seeded records exist in the store afterwards, and the
table still reads Toronto/Vancouver 0 with them present.

## 4. Admin Stats Map: followers toggle (Jeff 22:07 ET)
The standalone shareable map's Dec 13 Creators | Total
followers toggle (~/workspace/creator-map-2026-12-13/
FOLLOWERS.md), ported into Admin → Stats → Map (Build -364).
Server: `creatorMapAggregate364` accumulates per-city
follower sums (`audienceTotalOf`, each creator's full
stacked total) inside the existing aggregate over the same
single allUsers() read — no new store reads. The population
fences (approved + pending, banned out,
isCreatorMapFixture364 out) run before the sum, so a
tester/demo creator's followers never enter it. Payload
gains per-city `followers` and `totals.followers`.
Client: segmented toggle above the map; followers mode
re-sizes pins (26 + sqrt(f/MAXF)·54, the standalone scale),
labels switch to compact follower numbers, permanent
tooltips for the top 24 cities by followers, the ranked
list re-sorts by followers under "Every city, ranked by
followers" with a Followers column, the headline band leads
with Total followers, and popups in BOTH modes now show
the follower total + creator count + approved/pending
split. Creators mode is otherwise the previous behavior.

## Verification
- `scripts/verify-build434.mjs`: **35/35** — geo totals from
  fixtures (tester + rejected out; reconciliation exact;
  totalFollowers unchanged by the extension), req 3 on both
  surfaces, demo-route seeding + records-present-but-
  uncounted, map follower sums hand-computed (Nashville
  4,000 / London 700 / Unknown 300 / total 5,000; the tester
  creator's 999,999 and the fixtures.dev creator's 888,888
  never enter), static pins (stamps, CSS, wiring, all six
  filters, demo machinery present).
- `scripts/qa-build434.py` (rendered, Chromium, 1170px
  phone + desktop): **35/35** — geo row reads 5 / 3 on the
  QA population with the Creators card unchanged at 7;
  header pinned after deep scroll for admin, creator,
  creator-pending, business, manager, partner + admin
  desktop; hamburger opens its menu while scrolled (admin +
  creator); map toggle flips modes (Nashville first by
  creators, London first by followers at 9,000); no broken
  images, no horizontal overflow anywhere. Screenshots in
  docs/qa-434/, all read by eye.
- Regressions: verify-build433 35/36 and verify-build432
  28/29 — each fails only its own superseded stamp pin (the
  pattern -433's own commit recorded). verify-build126
  42/6, verify-build364 58/3, verify-build422 28/2 —
  failure counts IDENTICAL on the pristine e0628cf tree
  (stale stamp/market-count/store.get pins from older
  builds); zero -434 regressions. The router diff adds zero
  store.get calls (LOADER RULE clean).

## Production gap note
The payload's gap counters (creatorsWithoutCity /
creatorsWithoutCountry) state plainly how many live records
lack a usable city/country; the fixture gap is 1 of 7. The
production figure reads off the same fields the first time
the refreshed summary lands after this ships.

## RECONCILE NOTE — Facebook scope restore already LIVE via hotfix (2026-12-17)

Jeff ordered the read_insights scope restore (bundle commit
e6a3f30c on this branch) pushed on its own the same day
(2026-12-17 14:21 ET: "Push the one-line Facebook fix live
now"). It shipped as a hotfix cherry-picked onto production:
branch `hotfix-fb-read-insights-2026-12-17`, commit fe65698
on top of production f02e7d2, pushed to origin/main, Netlify
production deploy 6b2436b4eb30748e229248b5 (ready, published
2026-12-17 19:23:59 UTC). Production therefore ALREADY
carries e6a3f30c's change to
netlify/functions/lib/platform-connect.js (FACEBOOK_SCOPES =
"pages_show_list,pages_read_engagement,read_insights").

When this bundle is eventually merged/pushed to main, the
platform-connect.js scope change will arrive as already
present: reconcile, do NOT double-apply and do NOT let a
merge revert FACEBOOK_SCOPES back to the two-scope line.
Also note: scripts/verify-build431.mjs check (d) pins the old
two-scope decision and fails by design against the restored
three-scope URL (Jeff-ordered); its assertion needs updating
to the three-scope URL as part of the bundle's final battery.
