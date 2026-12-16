# REVIEW-421 — Independent review of Build -421 (live deploy)

Reviewer pass run after the deploy was confirmed live (-421 on both stamps), re-running the -421 suite on the committed tree (50 passed, 0 failed) and proving the required points against production at app.magpielocal.com on 2026-12-16 ~01:05–01:20 ET.

Note on separation: builder and reviewer were phases of the same subagent run (no second agent is spawnable at this depth). The reviewer phase re-ran everything from the committed tree and from production, and the live numbers below are primary evidence, not builder claims.

## (1) Salt Lake City is listed and choosable, with the standard US config — PASS

- GET /api/bootstrap (X-Signl-Build: 2026.12.16-421): markets array has **86** entries; the Salt Lake City entry reads exactly `{"id":"salt-lake-city","name":"Salt Lake City","label":"Salt Lake City, Utah","country":"United States","cities":[22 towns]}` with no currency fields.
- Unit level (committed tree): currencyForMarket → USD/$, paidFloorForMarket → 50, planBookFor("USD") → 199/349/699 — the standard US founding book, identical to Denver's resolution.

## (2) TRIPLE-ASK GUARDRAIL: nothing went live — PASS

- The same bootstrap payload's `launch.marketLive` map has 86 entries and **ZERO true values**; "Salt Lake City" is false. The build touched no flag code (the live-flag default lives in router.js; the diff is markets.js data + stamps + suites only). No market flipped, no business activation path was touched, no nudges exist in this diff. Zero live markets remains the state, as before the build.

## (3) The choice works end to end on production — PASS

Script: scripts/prove-market-choice-421.py; full output: docs/choice-proof-421/choice-proof.txt.

- Fixture A (@slc421proof, quick claim, market "Salt Lake City", city "Salt Lake City") → 201; /api/auth/me readback: market "Salt Lake City", country "United States", status pending, tester:true + testExcluded:true (born flagged under Build -420).
- Fixture B (@slc421aud, Denver signup) → PATCH /api/me/profile {audienceMarkets:[{market:"Salt Lake City",pct:25}]} → 200; readback carries the Salt Lake City audience entry; home market still Denver.
- Fixture C (@slc421move, Denver signup) → POST /api/me/market {market:"Salt Lake City", city:"Sandy"} → 200; readback: market "Salt Lake City", city "Sandy".
- A later login + /auth/me re-read of all three records returned the same filed state (the records persist; a second run of the proof script 409s on the duplicate emails, as expected).
- Public totals (GET /api/public/totals) immediately before and after the three signups: IDENTICAL (674 creators / 74,399,001 total followers / 23,415,806 local) — the tester fixtures counted nowhere.

## (4) Claim link renders the right market (Jeff's preflight rule) — PASS

- link-preflight.py on a one-link list (handle slc421proof, market string "Salt Lake City"): rendered at phone width through the Playwright relay chain; invite screen idline "@slc421proof · Salt Lake City, Utah"; facts-screen picker pre-picked to "Salt Lake City"; tool verdict: PREFLIGHT PASSED, exit 0 (docs/choice-proof-421/claim-preflight.txt).

## (5) Suites and loader rule — PASS

- verify-build421 on the committed tree: 50 passed, 0 failed.
- Router store.get( count 619 before and after (pinned inside the suite).
- Cross-suite deltas vs pristine -420 baselines are only stale pins of superseded builds (stamps, roster counts) plus one genuine FIX: verify-build364's coords failure (the eight -418 England markets missing MARKET_COORDS) is gone, 57/4 → 58/3. Detail in BUILD-421-RESULT.md.

## Open items (not defects in this build)

- The three proof fixtures sit pending in the admin queue, tester-flagged, on Jeff's removal list (named in BUILD-421-RESULT.md).
- verify-build364's roster pin (77) and verify-build418's roster pin (85) remain stale by design — each build's suite pins its own roster; -421's suite carries the current 86.
