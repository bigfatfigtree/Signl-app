# Build -290 proof — Phase 2 role-dashboard cleanup (creator / business / partner)

Stamp: 2026.12.09-290 · Base: ffb6b72 (origin/main, live stamp 2026.12.09-289) ·
Worktree: ~/workspace/signl-app-build290 (branch build-290). Scope: presentation
and organization ONLY, per Jeff's locked pattern (2026-12-09) and the Phase 1
inventories at ~/workspace/role-dashboards-audit-2026-12-09/{creator,business,partner}/INVENTORY.md.
No functional, data, API/route, or market-state changes. No record writes.
store.js byte-identical (sha256 below); router.js untouched. Not merged, not
deployed — the coordinator ships after independent review.

## 1. Diagnosis notes (what the inventories got right, and one thing they got wrong)

- The duplication was structural, not cosmetic: the same money/count figures were
  rendered by separate builders per page (partner Home Sig line vs Quick
  Highlights vs Wallet vs Performance summary), so the fix was to pick ONE home
  per figure per role and delete or de-money the other renderers.
- Creator Profile's segment strip scrolled instead of tabbing because the
  scroll-spy owned the segments; the form is ONE form (doUpdateCreator) with
  per-section save buttons, so real tabbing = show one field group at a time and
  let the form's single save bar serve it. What saves where did not change.
- The TOP MATCH "clip" was two stacked defects: the tag sat at top:-10px inside
  .u226-card's overflow:hidden (top half cut), and once moved inside it landed
  under .u226-matchbadge (top:12px, left:12px, 54×54, z-index 6), which hid all
  but "TCH". Final position: top:74px, just below the badge, fully inside the
  card — proven by geometry in the walk (tag rect vs badge rect, no overlap)
  and by reading the Discover screenshot.
- The partner nav-highlight complaint did not reproduce as a wrong-tab bug in
  the -290 code: with Wallet in the bar, opening Wallet highlights Wallet,
  Performance highlights Performance (rail at 1280; on the 390 bar Performance
  has no slot, so nothing visible highlights while the DOM .on is Performance),
  Messages highlights Messages, Account highlights Account. The walk asserts
  all of these at both widths. In -288 the phone bar carried Performance but
  not Wallet, so a Wallet visit showed a bar whose only lit-or-nothing state
  read as lying; the bar change removes that shape.
- COUNTER PLACEHOLDER IS A VERIFIED NON-DEFECT (inventory error, do not "fix"):
  the business inventory asked for the "SGNL-XXXXXX" placeholder to be corrected
  to the Magpie code format. The app really generates booking codes as SGNL- +
  6 chars from ABCDEFGHJKMNPQRSTUVWXYZ23456789 (genCode, router.js:19408;
  `"SGNL-"` at router.js:19410), the client validates typed codes against
  /^SGNL-[A-Z0-9]{6}$/, and the house placeholder convention is PREFIX-XXXXXX
  (cf. AUD-XXXXXX, BACK-XXXXXX). SGNL is the code prefix, not the old brand.
  Changing the placeholder would make it NOT match real codes. Left as-is.

## 2. What was built

Shared (public/app.js + appended Build -290 block in public/theme-v3.css):

- ONE shared info popover: INFO290 dictionary + infoBtn290(key) + showInfo290 /
  closeInfo290 rendering into a lazily created #info-pop290 sheet overlay (the
  app's existing .sheet-overlay/.sheet pattern). 24 keys: counted, counting,
  tiers, localpct, match, share, accruing, licenses, counter, staffmode,
  staffpin, folders, payout, momentum, block, lineup, audienceoffers,
  reviewpages, ticket, codediscount, assetpacket, teamseats, agreement,
  impactscore, publicpage. Explanatory essays across all three roles now sit
  behind these (i) buttons; each surface keeps one short line.
- Bottom bars matched to daily jobs (PRIMARY_TABS_125 + primaryTabs125):
  creator = Home / Find / Maggie / My offers / Menu (Stats out of the bar;
  NAV_LABEL_125 maps Offers → "My offers"); partner = Home / Wallet / Maggie /
  Links / Menu (Businesses and Performance out); business = Counter takes the
  Stats slot while (state.waitCounts).bizVisits > 0 (a visit is upcoming) for
  non-national businesses, mirrored in the rail item list with the visit-count
  badge. One name per thing across bar, rail, menu, and page title.
- Messages folder explainer → infoBtn290("folders") on the shared strip (all
  roles).

Creator:

- Visits text defects dead at BOTH render sites (creator card and the business
  preview card): hoursAfterText290(post, booking) computes the hours from
  submittedAt − redeemedAt when the stored hoursAfterRedeem is missing and
  omits the clause when it cannot be known; redeemedLine290(b, methodLabel)
  prints the "Post deadline:" clause only when b.postDeadline exists. The
  seeded fixture reproduces the exact -288 defect shape (completed booking with
  no postDeadline + post with no hoursAfterRedeem); the walk asserts neither
  "Post deadline: ." nor "undefined" renders at either width.
- Stats mobile: .lb-row wraps at ≤640px, .lb-num takes its own full-width line
  (theme-v3 -290 block); the walk asserts no name/number bounding-box overlap.
- My offers desktop: no horizontal overflow (walk asserts document + element
  widths at 1280).
- Profile: the Your-account block (accountHtml) is REMOVED from
  creatorProfileHtml — Settings keeps it, and the password change path was
  exercised there in the walk. Real tabbing: PROFILE_SEG_GROUPS290 +
  profileSegApply290() shows exactly one of basics/about/links/audience/create
  per segment, hides the per-section save buttons so the form's one save bar
  serves the visible section, and disables the scroll-spy on the edit surface.
  Same single form, same fields, same save handler — what saves where is
  unchanged (save-path proven in the walk). Score explainer and public-profile
  paragraphs → one line + (i) each (impactscore, publicpage).

Business:

- Counter: the "Camera first…" wall is behind infoBtn290("counter") on the
  Counter check-in heading; the staff-mode line is short + infoBtn290(
  "staffmode"). Placeholder unchanged (see §1, verified non-defect).
- Book the Block: the dangling "@" is fixed in btbRowHtml213 — the handle span
  renders only when m.handle is non-empty (walk asserts no .btb-name ending
  in "@").
- Find creators: the shell break is fixed — render() now applies the
  shop-takeover body class ONLY for the creator's Find Offers, so business
  Discover keeps its rail at desktop (walk asserts no takeover + reads the
  screenshot). TOP MATCH tag: see §1.
- Posts & licenses legal wall → one line + infoBtn290("licenses").
- Settings: staff PIN wall → heading + infoBtn290("staffpin") + one line;
  audience code-discount paragraphs → one line + infoBtn290("codediscount");
  review-pages paragraph → one line + infoBtn290("reviewpages").
- Profile: City pre-fills from the market lead name when u.city is empty
  (walk asserts); the plan name no longer prints on the creator-facing
  business profile card; asset-packet paragraph → one line +
  infoBtn290("assetpacket").

Partner (Home keeps Build -285's structure — Maggie + Quick Highlights +
Next Steps, in that order — cleaned, not redesigned):

- Home de-triplicated: the greeting lede is gone; partnerSigLine now leads
  with the first real action headline + "Ask me anything about your markets."
  instead of restating the counts Quick Highlights shows. Next-steps link
  buttons honor their labels ("Get links" / "Performance"). Wallet highlight
  row formats with fmtMoney.
- Wallet is the ONE money home: tiles and deal figures use fmtMoney (cents —
  $349.00 / $226.85 / $0.00 in the fixture render, read in the screenshot);
  the "Accrued, not yet paid" panel body is one line + infoBtn290("accruing").
- Performance is activity-only: ptStatsSummaryHtml renders Businesses joined /
  Offers live / Visits booked / Posts live; ptStatsHtml's duplicated money
  tiles (share this period, accrued to date) and the greater-of panel are
  removed (greaterOf remains as an empty string in the return), Businesses
  signed + Deals finished tiles and the per-market table stay, and the page
  points at the Wallet ("Your share totals and payouts live in your Wallet.").
  The "same figures your Wallet shows" sentence is deleted everywhere.
- Creators: the tier paragraph is one line + infoBtn290("tiers"); the real
  bands (Neighbors 500 to 2,000, Locals 2,000 to 15,000, Headliners 15,000
  and up) live in the popover copy, unchanged.
- Links: the Copy button style is unified with the page's other copy buttons;
  "How your share works" → one line + infoBtn290("share").
- Account: the agreement essay is a status row ("Agreement: Not signed yet")
  + infoBtn290("agreement") + the email next-step line.
- Team: header/footer paragraphs → short line + infoBtn290("teamseats").

## 3. Diff audit

git diff --stat against ffb6b72:

    netlify/functions/lib/build.js |   2 +-   (stamp)
    public/app.js                  | 291 +++--- (pattern, bars, popover, fixes)
    public/index.html              |  10 +-   (stamp x5 spots)
    public/theme-v3.css            |  21 +++   (appended -290 block only)
    scripts/verify-build290.mjs    | new
    docs/build-290-proof/          | new (this proof)

store.js sha256: 34ef76c3d7df914bd13a257621f8770c1ad9a7f25324499d185878a5e85c1f67
— byte-identical to the -289 baseline (the Build -284 status lock untouched).
router.js untouched. No API/route changes, no new per-request serial scans, no
market-state changes (no market code or data touched at all; the fixture
bootstrap was read in every walk run).

## 4. Battery results (baselines measured on the pristine -289 tree, ffb6b72)

- verify-build290 (new): 28 pass, 0 fail.
- verify-build285: 59 passed, 6 failed (baseline 64/1). Delta fully explained:
  (a) 2 stamp pins — the suite was updated in -289 to pin the -289 stamp and
  fails on any successor build, the same class as verify-build137's known
  stamp failure; (b) 4 content pins superseded by Jeff's Phase 2 pattern —
  A4 (Sig line must restate the platform total: the de-triplication Jeff
  ordered), B (Performance summary must print the Wallet figures: the
  duplication Jeff ordered removed), E greeting (pins the removed lede line
  "Your markets, your creators, your share"), E Creators legend (pins the
  tier bands printing on the page face; the pattern moves them behind the
  (i), where they still live verbatim in INFO290.tiers). The baseline's one
  failure (E/QR, missing deps in the -289 worktree) PASSES here — deps are
  present. New unexplained failures: 0.
- verify-build289: 27 pass, 3 fail — all 3 are its own -289 stamp pins.
- verify-build288: 40 pass, 3 fail — all 3 are stamp pins.
- verify-build213: 37 passed, 3 failed — identical to the task baseline.
- verify-build137: 40 passed, 1 failed — identical to the task baseline
  (its own stamp pin).
- verify-partner: 42 passed, 0 failed.
- verify-navparity: 30 passed, 4 failed (baseline 32/2). The 2 baseline
  failures are unchanged ("Admin section bar composes from railItems…" and
  "creator: hamburger carries the full rail set" — both pre-existing on
  -289). The 2 new failures are the bar pins Jeff's pattern supersedes:
  "creator mobile bar is Home · Find · Maggie · Stats · Menu (Build -230
  locked bar)" and "partner mobile bar stays as held (Home · Business ·
  Sig · Stats · Menu)".
- verify-shell: 80 passed, 1 failed — identical on the -289 tree
  (pre-existing "cut objects" source check).

## 5. Editor save-path verification (every form whose layout changed)

Exercised live in the walk against the fixture server, values re-read after
a full reload:

- Creator Profile (layout changed — tabbing): TikTok stack 8800, #p-tiktok
  handle, and bio text all persist after reload. PASS.
- Creator Settings (account block's remaining home): password change works
  (acct-ok confirmation; new password fixture-pass-456 signs in). PASS.
- Business Profile (layout changed): #bp-neighborhood "Oceanfront 290"
  persists after reload. PASS.
- Business Settings (layout changed): staff PIN set to 2901 → "Staff PIN is
  set" badge persists. PASS.
- Partner Account: it has no editable form of its own besides Team invite
  and the shared account block's password path, which is the same
  accountHtml exercised under Creator Settings above. No layout change was
  made to any partner form field.

## 6. Rendered QA (fixture walk, walk285 pattern)

docs/build-290-proof/walk290.py — seeds a 34-record fixture DB in /tmp
(creator with the exact Visits defect shape, a business with a visit TODAY
to trigger Counter-in-bar, a partner with an attributed $349 business so
Wallet math is real), serves this worktree locally, and walks all three
roles at 390px and 1280px. Final run: **57/57 checks passed**
(walk-results.json). Every page's visible <img> elements were asserted
loaded (complete && naturalWidth > 0) per role and width. Screenshots are
in ./shots and were READ, not just captured — including partner Wallet
(cents tiles, one-line Accrued panel + (i), Wallet lit in the bar),
business Counter (SGNL-XXXXXX placeholder, walls behind (i), Counter in
the bar with its badge), partner Performance (four activity tiles, Wallet
pointer line, no money tiles), and business Discover at 1280 (rail intact,
TOP MATCH pill fully readable below the 72 match badge).

## 7. Punch list (not done, and why)

1. Partner Creators follower counts — the roster payload (router.js, the
   partner creators list builder) carries NO follower-count field, so the
   page cannot print real counts. Adding one is an API/payload change,
   outside this build's hard limits. Needs a server change order.
2. Partner Businesses per-business earnings line — businesses.list carries
   planName but no price, and partner earnings exist only as totals, so a
   per-business earnings figure cannot be printed truthfully. Same class:
   payload change, out of scope.
3. Creator Profile "top posts asked 3×" — NOT the same field three times:
   the three editors write three different fields through three paths
   (lane-feat-* → c.featuredPosts via laneFeaturedSave; p-work-* →
   c.bestWork via doUpdateCreator; j226-show-* → c.showcase via
   PUT /me/showcase). Deleting two editors would orphan stored fields and
   change what saves where, violating this build's hard limits. Left in
   place; each editor's helper text already names its surface. Needs a
   data-consolidation decision from Jeff before it can be one editor.
4. Not attempted from the inventories' lower ranks (time-boxed out, no
   defect involved): creator Sig brochure trim, business Stats single
   period control, Campaign Setup one-builder merge, Bench roster list
   view, Momentum referral-economy merge. Each is a restructure with its
   own save-path surface; they should ride their own build, not be folded
   into this one silently.
5. verify-build285 / verify-navparity pins listed in §4 still assert the
   pre-cleanup layout. They were left untouched (suites are evidence, not
   things to edit into agreement); the reviewer should treat the four
   -285 content pins and two navparity bar pins as superseded by Jeff's
   Phase 2 pattern, or retire them in a follow-up.

## Live-verification addendum (coordinator, post-ship)

- Merged to main as a fast-forward (ffb6b72..10687b4) and pushed 2026-12-09 ~06:59 UTC;
  independent reviewer verdict: SHIP WITH PUNCH LIST (REVIEW-290-RESULTS.md).
- Live shell at app.magpielocal.com serves stamp 2026.12.09-290 (confirmed 07:00:36 UTC,
  one poll after -289 at 06:59:50 UTC); `X-Signl-Build: 2026.12.09-290` on /api/bootstrap
  and /api/public/totals.
- Live bootstrap launch map: 65 markets, `launch.marketLive` all false — zero markets live.
- Live /api/public/totals at verification: 516 creators, 53,582,453 total followers.
