# Build -289 — INDEPENDENT REVIEW (reviewer did not build it)

Date: 2026-12-09 ~00:43–01:20 ET. Verdict: **SHIP**.

## What the reviewer personally ran
- Full diff audit vs base c90692b (commits 4ca1e38 + 6103c47): 34 files.
  Client changes are confined to public/app.js (the review cell helpers,
  the two row builders, the two table wraps, adminMarketCardHtml +
  mkt289Cell/mktInfo289) and one appended block in public/theme-v3.css,
  plus stamp files (build.js, index.html), package.json (one verify
  script line), stamp pins in verify-build265…288, the new
  scripts/verify-build289.mjs, and this proof folder. No other surfaces.
- netlify/functions/lib/router.js is NOT in the diff (0 diff lines), so
  the review decision handlers (POST /admin/review, /admin/review/bulk,
  applyReviewDecision243) and guardedSet284 are byte-for-byte the -288
  code. netlify/functions/lib/store.js sha256 computed by this reviewer:
  34ef76c3d7df914bd13a257621f8770c1ad9a7f25324499d185878a5e85c1f67 —
  matches the required hash exactly.
- LOADER RULE: the diff contains no server change of any kind and no
  store read anywhere (the only store references in the diff are the
  verify scripts' hash pins and the proof README). Nothing to reason
  about; the rule is satisfied trivially.
- Batteries re-run in the -289 worktree: verify-build289 30/0,
  verify-build288 43/0, verify-build284 61/0, verify-build286 31/0,
  verify-build283 25/0. Pre-existing failures CONFIRMED identical on
  this tree and the pristine -288 tree: verify-build285 64/1 (partner
  QR SVG, sandbox deps gap), verify-build213 37/3, verify-build137 40/1.
  No new failure found.
  - Note on verify-build284: in one back-to-back batch run it printed
    52/9; run isolated it is 61/0 on BOTH trees. Batch interference
    between suites, not a -289 regression.
  - Note on verify-build266: the builder reported 5 environment FAILs
    plus a temp-DB crash in their sandbox session. In this reviewer's
    session the suite passes 37/37 on BOTH the -289 and pristine -288
    trees, with identical (empty) failure sets. The builder's claim was
    not reproduced, but the outcome is the same either way: identical
    behavior on both trees, no -289 regression.
- Rendered walk of the exact -289 code on the reviewer's own fixture
  server (Playwright, desktop 1280 + 390px, screenshots READ): admin +
  19 pending creators (18 Nashville + 1 Virginia Beach, 40% local, 1.5k
  followers), a decided creator with foundingPriority 1, pending and
  approved businesses. Card, List and Table views exercised for both
  kinds; the Creators/Businesses toggle exercised at both widths.

## P1 — measured (Admin review tables)
- Type hierarchy: name cells computed **800 / 16.32px** vs metadata
  cells 400 / 14.4px. PASS. (Root cause confirmed in source: the global
  `strong { font-weight: 400 !important }` reset; .t289-name carries
  800 !important, scoped to the new class only.)
- Follower counts: .t289-fol computed **800 / 16.32px**. PASS.
- Dates: 12.8px, rgb(107, 114, 128) — smaller and gray. PASS.
- LOCAL %: creator cell contains .localchip289 with gradient fill
  width = the share (measured fill "40%", text "40%") in Table AND
  List views; never bare text. Business table local cell is a muted
  "n/a" span, never a bare number, no chip. PASS.
- City: "Virginia Beach (Hampton Roads)" renders as two one-line
  spans — main "Virginia Beach" (21.6px tall) + sub "Hampton Roads"
  (19.2px) = **2 lines** at desktop, and main 19.7px + sub 19.2px =
  2 lines at 390px. PASS (was 3 lines at -288).
- Sticky header: th computed position **sticky**; after scrolling the
  wrap 500px the header band sits 21px below the wrap's top edge at
  desktop and 16px at 390px, still visible while rows scroll under
  it. PASS at both widths.
- Row breathing room: **77.1px** rows at desktop (creators and
  businesses), 80.6px at 390px. PASS. The select/approve bar renders
  clean ("Select all · 0 selected · Approve selected"), seen in the
  read screenshot.
- Decided table: "Founding priority #1" pill height **38.4px** (was
  81px at -288), **8.6px clear gap** below the "creator" TYPE text,
  bounding boxes **do not intersect**; decided names also measure
  800. PASS.
- Approve end-to-end via the real UI on fixture records, status
  verified via /api/admin/applications after each: from TABLE view,
  vpend1 pending → approved (checkbox → "Approve selected" → the
  "Approve 1" confirm sheet); from LIST view, npend2 pending →
  approved through the same flow. PASS.
- DISCLOSURE: during the reviewer's early exploratory runs (before
  the flow was fully mapped), fixture records vpend1 and npend2 were
  also approved and the fixture DB was re-seeded several times.
  Fixture DB only, zero live impact.

## P2 — measured (Admin market cards)
- 11 uniform number sections on the Nashville card (top 3 + 8
  converted), every one a .mkt288-cell (big number + short caps
  label): Signed up, Approved, Pending, Combined followers, Local
  followers, Avg % local, Finished profiles, Pending profiles,
  Businesses approved, Founding list, Active businesses. PASS.
- ZERO explanatory sentences or parentheticals on the card face:
  checked the rendered card text against every old string quoted in
  the -288 punch list P2 ("as reported by creators", "the part of
  that audience", "average share of a listed", "launch count",
  "of them with finished profiles", "to go to launch") — all absent;
  the definition panel is hidden by default. PASS.
- Info taps: each of the 8 converted sections carries its ⓘ; tapping
  opens that stat's correct plain-words definition in the card's
  single definition panel (verified for Combined followers, Local
  followers, Avg % local and Finished profiles at desktop — each
  definition text matched its stat, including the listed-from-
  elsewhere sentence inside Combined followers — and Avg % local at
  390px). PASS.
- Controls unchanged and present: Activate market, Activate founding
  businesses (1), Open bench; the "2 of 50 approved · 48 to go" line
  and progress bar unchanged. Fixture Markets payload: 65 markets,
  **ZERO live**. PASS.

## UNPROVEN (blocked, stated plainly)
The authenticated LIVE walk (live Admin Review tables + Markets cards
on real data) could NOT be run by this reviewer: Jeff's admin password
exists only in the Secure Vault, which releases credentials only to
the live-browser login agent; no tool available to a subagent can read
it back for the Playwright chain, and the branch is not merged yet in
any case. The reviewer did NOT attempt to log in to the live admin.
Post-merge checks for the coordinator (not this reviewer): live shell
stamp 2026.12.09-289, X-Signl-Build header, bootstrap zero-live,
/api/public/totals, and the authenticated live Admin walk. Everything
functionally testable about -289 was proven on the identical code +
fixture locally.

## Punch list
None. P1 and P2 from the -288 review are both closed with measured
evidence; no new defects found.
