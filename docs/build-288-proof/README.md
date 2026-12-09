# Build -288 proof — GA-style Admin Home + Markets + Review facelift

Stamp: 2026.12.08-288 · Base: origin/main @ 3d9537b (stamp 2026.12.08-287, verified in
netlify/functions/lib/build.js + public/index.html before any change) · Worktree:
~/workspace/signl-app-build288 (branch build-288). Jeff's order 2026-12-08 ~23:59 ET,
plus his 2026-12-09 00:03 ET rulings (separate creators/businesses numbers; Review
surfaces facelift, presentation only).

## 1. Diagnosis — the 94-vs-96 divergence (Jeff's hypothesis: CONFIRMED, with one addition)

Jeff believed 94 was creators-only and 96 was the total including businesses. The code
says he was right about the mechanism, and there was a second, smaller leak in the 96:

- Maggie's line (client `adminSigItems`, fed by the precomputed summary's `pending`
  slice) counted pending **creators only** → 94.
- Quick Highlights' "Waiting on your review" (client `adminSummaryCounts121`) counted
  the pending slice's **raw length** → 96. The slice is built in
  `refreshAdminHomeSummary212` as every non-admin user in the admin's market scope with
  status pending: creators **and businesses** (the +2), and **tester records were not
  excluded** (the slice's filter never applied `isTester`), so a pending tester would
  also have inflated the 96 while appearing in neither the 94 nor the Markets counts.
- The Markets page counted a third way: `adminMarketRows().creatorsPending` =
  role creator + status pending + **non-tester**, per home market.

Three predicates, three answers. The fix makes ONE predicate canonical (below).

## 2. The single-source fix + Jeff's separate-numbers ruling

Server (`netlify/functions/lib/router.js`, all inside the existing -212 background
refresh compute and the -213 fallback — never on a request path):

- `pendingReviewCount288(users)` — THE creator pending count: role=creator,
  status=pending, `!isTester(u)`. Exactly the `adminMarketRows` creatorsPending
  predicate, so the platform figure equals the sum of the Markets page's per-market
  pending counts over the same population (cross-checked in the suite).
- `reviewCounts288(users)` — one pass returning `{ creatorsPending, businessesPending,
  businessesSignedUp }` with the same predicate shape per kind.
- The summary record (per-admin slice) now carries: `pendingReviewCount`,
  `pendingBusinessCount`, `businessTotals { signedUp, pending }`, `signupsByDay`, and
  the shared markets projection additionally carries `creatorsApproved` +
  `creatorsPending` per market. `GET /admin/home-summary` passes them through.

### Where each Admin Home number comes from (traceability for the reviewer)

| Surface figure | Reads | Source aggregate |
|---|---|---|
| Creators card, big total | `summary.totals.creatorsSignedUp` | `platformTotals126(scoped)` (unchanged) |
| Creators card, pending | `summary.pendingReviewCount` | `pendingReviewCount288(queueUsers)` |
| Businesses card, big total | `summary.businessTotals.signedUp` | `reviewCounts288(queueUsers).businessesSignedUp` |
| Businesses card, pending | `summary.pendingBusinessCount` | `reviewCounts288(queueUsers).businessesPending` |
| Total followers | `summary.totals.totalFollowers` | `platformTotals126(scoped)` (unchanged) |
| Claims today | `adminSummaryCounts121.claimsToday` | pending+decided mini rows, creator + createdAt today (unchanged definition) |
| Maggie's line | `apps.pendingReviewCount` + `apps.pendingBusinessCount` | the same two server counts; the line states each kind separately ("4 creator applications and 2 business applications are waiting for a decision.") |
| Next Steps items | `adminSigItems` | prefers the same two server counts for its creator and business items |
| Review strip chips | `adminSummaryCounts121.waitingCreators / waitingBusinesses` | the same two counts; the old blended "applications waiting" chip is gone |
| Race to 50 | `summary.markets[].creatorsApproved` | `adminMarketRows()` (unchanged), top 8 markets with >0 approved |
| Signups chart + sparkline | `summary.signupsByDay` | `signupsByDay288(scoped)` (see §3) |
| Markets card Signed up / Approved / Pending | `m.creatorsApproved + m.creatorsPending` / `m.creatorsApproved` / `m.creatorsPending` | `GET /admin/markets` → `adminMarketRows()` (unchanged) |

Creators and businesses are never added together anywhere on Admin Home or the Review
strip. (`approvalQueue138`'s `queue.applications` still exists for the Next Steps
approval-queue rows — marketing drafts / social drafts / team invites are separate
items there, as before; the applications figure is no longer displayed as a blended
waiting count on Home.)

KNOWN, DOCUMENTED DIFFERENCE: the Review queue's own section toggle ("Creators · N
pending") counts the records in the queue itself (`GET /admin/applications`), which
includes tester-flagged pending records (they sit in the queue, badged Tester, until
decided). That is the queue's pre-existing definition and the scope addition forbade
changing what data the views show. In the fixture: Home creators pending = 4
(non-tester), queue toggle = 5 (incl. 1 tester). On Jeff's live data at screenshot
time the 94/96 gap was exactly the 2 pending businesses; no pending tester was in
either figure.

## 3. Signups-by-day + the LOADER RULE (production-latency reasoning)

`signupsByDay288(users, 14)` buckets the platformTotals126 population (creators,
approved or pending, testers excluded) by UTC createdAt day and returns
`[{ date, signups, total }]` with `total` the cumulative signed-up count at each day's
end (undated/older records count into the opening total, so the last day's total always
equals `totals.creatorsSignedUp` — asserted in the suite).

Latency reasoning: Netlify Blobs reads are per-get HTTPS round trips (the -173 outage
and the -212 measurements put a single get at ~35ms calibrated, worse live). A naive
"signups by day" on the request path would need either a full `user:` prefix scan
(hundreds of serial gets = seconds, the exact -173 failure shape) or a new per-day
counter family. This build does NEITHER:

- The series is computed ONLY inside `refreshAdminHomeSummary212` (background
  function, 15-minute budget, 5-minute schedule + throttled nudges) and inside
  `adminHomeFallback213` — both from the user array those functions ALREADY load via
  `allUsers()` (one bounded, memoized `store.list` pass). The helper itself performs
  ZERO store reads: no `store.` reference, no `await` (pinned statically in
  verify-build288).
- `GET /admin/home-summary` serves the stored slice; the suite pins that its handler
  slice contains no call to `signupsByDay288(`, `pendingReviewCount288(`,
  `reviewCounts288(` or `adminMarketRows(`.
- Marginal cost of the whole -288 server addition: a few in-memory passes over an
  array already in memory (sub-millisecond per hundred users), plus ~14 small objects
  and 4 numbers on a summary record that already exists. No new keys, no new reads on
  any path, no new serial prefix loop anywhere (the only `store.list` calls in the
  diff: none — `git diff` on router.js touches 5 hunks, all listed in §5).

## 4. What was built

- **Admin Home** (client `loadAdminHome137` paint path): slim Maggie card
  (`adminMaggieSlim288Html` — her line + the working Ask box + noticed chips, same
  machinery as before); the GA board (`adminHome288Html`): Creators card (big total,
  real sparkline from the series, "N new in the last 7 days" chip from the series,
  pending line + Review now), Businesses card (big total, pending line + Review now),
  Total followers (compact big number + full count chip), Claims today; Signups
  area chart (last 14 days, cumulative, real series, date axis, "N today" end label);
  Race to 50 (top 8 markets by approved creators, gradient bars, "Past the line");
  Next Steps unchanged in machinery, now fed by the single-source counts; the as-of
  freshness line stays under the board.
- **Admin Markets**: each card now leads with Signed up / Approved / Pending big
  numbers (`data-mkt288` hooks) and the to-50 progress bar + "N of 50 approved · X to
  go / Past the line" line, above the card's existing detail and controls (photo,
  reach, local numbers, Activate / bench / founding-business buttons — all unchanged).
  Derived signup-city rows badge "Signup city" instead of "Founding only".
- **Review surfaces** (presentation only): the Creators/Businesses toggle is a
  full-width segmented control, active side on the blue-to-green gradient, each button
  still carrying its own kind's pending count; sections are clean cards with a blue
  (creators) or green (businesses) top accent and big pending counts; the Card / List /
  Table toggle is a segmented pill; the Card (deck) view is a gradient-bordered
  decision card with bigger Approve/Reject buttons; the bulk bar is a tinted panel;
  table headers are calm banded labels with roomier rows. PLUS one presentation fix:
  at ≤640px the -243 List rows now wrap — at -287 they printed their facts over each
  other at phone width (side-by-side row crops in shots/, base vs -288; row height
  189px overlapping → 124px clean). No markup, handler, or data changes in the Review
  room beyond one added CSS class on the section element (`apps-sec288-<role>`).

## 5. What was NOT touched (diff audit)

`git diff --stat` vs origin/main: router.js (5 hunks: the -288 helpers block, the
refresh markets projection + per-admin fields, the fallback fields, the GET payload —
nothing else), public/app.js (adapters, adminSigItems/adminSummaryCounts121 sources,
the Home paint path, the new board builders, the Markets card head, one section class),
public/theme-v3.css (appended -288 blocks only), public/index.html + build.js (stamp),
package.json (one verify script line), the stamp pins in verify-build265…286 suites,
this proof folder, scripts/verify-build288.mjs.

- `netlify/functions/lib/store.js` is byte-identical to the -287 tree (sha256
  34ef76c3d7df914bd13a257621f8770c1ad9a7f25324499d185878a5e85c1f67) — the Build -284
  status lock (`guardedSet284`, wired as `store.set`) is untouched; verify-build284
  passes 61/61 and verify-build288 pins the hash.
- The review decision handlers (`POST /admin/review`, `/admin/review/bulk`,
  `applyReviewDecision243`) are not in the diff; verify-build288 pins their presence
  and proves one approve end-to-end on a TESTER-flagged fixture record in an isolated
  local DB (the record approves once, status lands approved, no regression).
- No market live state touched: no flags written anywhere; fixture Markets payload
  reads zero live, and the live bootstrap check is in the addendum.
- Creator/business/partner homes: no code path shared with them was modified
  (sigHero137Html itself is unchanged — Admin Home now calls the new slim builder;
  creator/business/partner homes still call sigHero137Html exactly as before).
  Partner console: untouched (verify-build285 passes 65/65).

## 6. Test-record approve path for the independent reviewer (live)

There is NO dedicated "test application" generator in the live admin. The safe live
options, in order: (1) the fixture proof in verify-build288 (isolated DB, tester
record, full decision path incl. the -284 lock) — already green; (2) on live, register
a throwaway creator through the normal claim flow, decide it, and have Jeff order its
deletion afterwards if he wants it gone (deletion is Jeff-only by standing rule, so do
not delete without his word). Do NOT approve/reject any real pending record for the
walk. The demo-showcase creators are tester-flagged but already approved, so they
cannot exercise a pending→approved decision.

## 7. Verification (builder side)

- verify-build288: **43 pass, 0 fail** (stamp; single-source statics; loader-rule
  statics; live fixture: all four figures from the fallback AND the stored summary,
  cross-checked against GET /admin/markets — pending sum 4 = Markets sum, Nashville
  2 approved / 3 pending, VB 1 / 1; zero markets live; approve on the tester record).
- Regression battery (this worktree): verify-build265 31/31, 266 37/37, 268 54/54,
  269 65/65, 270 49/49, 271 39/39, 272 35/35, 273 81/81, 278 46/46, 279 58/58,
  281 30/30, 282 37/37, 283 25/25, 284 61/61, 285 65/65, 286 31/31 — all green.
- Suites with failures IDENTICAL on the pristine -287 base (era/environment, not
  -288): verify-build212 (2 era stamp pins), verify-build213 (2 era stamp pins + 1
  fallback-paint check that fails the same at base), verify-build243 (17, incl. 404s
  in this sandbox at base too), verify-admin (era market-set expectations),
  verify-admintabs (1, events order), verify-build137 (era stamp pin 2026.11.06-140).
  Each was run on both trees; failure sets match.
- verify-build121's static pin on the old blended chip label ("applications waiting")
  is superseded by Jeff's 2026-12-09 separate-numbers ruling; the chip is now two
  chips ("creator applications waiting" / "business applications waiting").
- Rendered QA (Playwright, local fixture server, content assertions — not just
  captures): Admin Home 390px + desktop — all four figures asserted in the DOM
  (7 / 3 / 4 / 2, followers 33.5K, claims today 1), Maggie's line asserted
  separate-kinds, chart + Race asserted present, Review now asserted to land on the
  queue; Review toggle exercised, Card/List/Table views rendered for creators;
  Markets desktop asserted Nashville 5/2/3 on the first card and zero Live badges.
  Screenshots in shots/ were read by the builder (home 390, home desktop, markets
  desktop, review list 390, list-row base-vs-288 crops).

## 8. Live-verification addendum

Filled in after the push (below, appended at deploy time).

### Live verification (builder, 2026-12-09 ~00:2x ET, after push of 3ad40de)

- Live shell: `https://app.magpielocal.com/` serves `window.__SIGNL_BUILD__ =
  "2026.12.08-288"` (polled: -287 on first check, -288 on the second, ~30s later).
- Live API: `GET /api/bootstrap` response header `X-Signl-Build: 2026.12.08-288`.
- Zero markets live: the same bootstrap's launch map covers 65 markets and NONE is
  live — no market state was touched by this build.
- The authenticated live Admin walk (Home figures cross-checked against live admin
  data, Review toggle + all three view modes for both kinds, Markets cards) is the
  independent reviewer's pass, per the build order — not claimed here.
