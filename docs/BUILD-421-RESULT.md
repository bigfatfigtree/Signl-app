# Build -421 Result — Salt Lake City listed (app side of the three consistency fixes)

Jeff approved all three fixes as recommended 2026-12-16 00:57 ET. This build is the APP side: Salt Lake City joins the roster as a LISTED market. LISTED ONLY under Jeff's triple-ask ruling — a listing fix, not a launch. The site side (Singapore market page, Salt Lake City market page, cities/sitemap/llms wiring, terms.html deadline rewrite) shipped as site commit bd9f8b03 on signl origin/main; its record is in the SEO lane workspace (goal hidden_files: build-421-site-record-2026-12-16.md).

Base: production at Build -420 (origin/main c45ab5b + record commit).

## Commit / deploy

App commit: **57d15a4** on origin/main. Netlify deploy confirmed live: `X-Signl-Build: 2026.12.16-421` on /api/bootstrap and the shell stamp 2026.12.16-421 in all 6 spots on the served app root.

Stamps: `netlify/functions/lib/build.js` and `public/index.html` (all 6 spots) → 2026.12.16-421.

## Diff summary (5 files)

- `netlify/functions/lib/markets.js`:
  - New roster entry after Denver, standard US shape exactly (Denver/Honolulu pattern): id `salt-lake-city`, name "Salt Lake City", label "Salt Lake City, Utah", country "United States", NO currency/currencySymbol/paidFloor fields → USD founding book $199/$349/$699 and the $50 paid floor apply.
  - City list (22, genuine metro): Salt Lake City, West Valley City, West Jordan, South Jordan, Sandy, Draper, Riverton, Herriman, Murray, Taylorsville, Midvale, South Salt Lake, Cottonwood Heights, Holladay, Millcreek, Bountiful, North Salt Lake, Centerville, Farmington, Kaysville, Layton, Tooele. Ogden and Provo deliberately NOT included (their own metros). Bare "Salt Lake" deliberately NOT included (the Build -345 Honolulu-note ambiguity exclusion stands).
  - Shared-name discipline run programmatically (case-insensitive, against every other market's name AND city list): ZERO overlap.
  - `MARKET_STATES`: `"salt-lake-city": ["UT"]` after denver.
  - `MARKET_COORDS`: `"Salt Lake City": [40.76, -111.89]` after Denver, PLUS backfill of the eight Build -418 England points that shipped without them (Leeds [53.8, -1.55], Liverpool [53.41, -2.98], Bristol [51.45, -2.59], Sheffield [53.38, -1.47], Newcastle [54.98, -1.61], Brighton [50.82, -0.14], Nottingham [52.95, -1.15], Oxford [51.75, -1.26]) — the Build -364 invariant (every market carries its point) now holds for all 86.
  - Header note recording the build, Jeff's order, and the current truth: roster 86, NO market live (the -418-era header line "Singapore stays the only live market" was already stale history after -419; the -421 note states the present state without rewriting the older notes).
- `scripts/verify-markets.mjs`: roster pin 85 → 86 with the -421 parenthetical (the -418 pattern).
- `scripts/verify-build421.mjs` (new): 50 checks.
- `scripts/prove-market-choice-421.py` (new): the production choice proof (see REVIEW-421).
- Stamps in build.js + index.html.

## LOADER RULE

Router `store.get(` count: **619 before, 619 after** (markets.js is pure data; zero new store reads; the verify-build421 suite pins the 619).

## Suite results

- verify-build421 (new): **50 passed, 0 failed** — roster 86 / 21 countries / 39 US; entry shape (no currency fields); 22-city list with zero overlap; Ogden/Provo not absorbed; USD/floor 50; USD book 199/349/699; MARKET_STATES UT; resolver outcomes (anchor, "Salt Lake City, UT", "Salt Lake City, Utah", Sandy/Draper/Bountiful/West Valley City/Murray/Layton/Tooele unique; bare "Salt Lake", Provo, Ogden resolve nowhere by design); pinned legacy outcomes unchanged (bare "London" tie, Portsmouth → Virginia Beach, Bath → Bristol); coords complete for all 86 incl. the England backfill; both stamps; loader 619.
- Baselines measured on the pristine -420 tree BEFORE the edits, then after:
  - verify-markets: 34/1 before and after (the 1 failure is the known designed -420 fixtures.dev collateral; the roster check itself now passes at 86).
  - verify-build364: 57/4 before → **58/3 after**. The one real defect in its baseline failures — the eight England markets missing MARKET_COORDS — is FIXED by this build. Remaining 3: its -364 stamp pins (×2) and its roster pin at 77 (now 86).
  - verify-build418: 93/0 before → 92/1 after; the 1 is its own roster pin (85 → 86, the intended change).
  - verify-build419: 43/2 before and after (stamp pins only).
  - verify-build420: 38/0 before → 36/2 after (its stamp pins only — BUILD_ID and shell stamp now read -421).
  - No other suite moved. Every delta is a stale pin for a superseded build or the fixed coords defect; no regressions.

## Live verification (detail in REVIEW-421)

- GET /api/bootstrap on Build -421: **86 markets**, the Salt Lake City entry exact; `launch.marketLive` has 86 entries with **ZERO true values**; "Salt Lake City": false. Zero live markets remains the state.
- Claim-link preflight (Jeff's 2026-11-09 rule): the Salt Lake City claim link RENDERED at phone width — invite screen reads "@slc421proof · Salt Lake City, Utah", facts picker pre-picked to "Salt Lake City". PREFLIGHT PASSED (docs/choice-proof-421/claim-preflight.txt).
- Choice proof end to end on production (docs/choice-proof-421/choice-proof.txt): signup choosing Salt Lake City files market/country/status correctly; a Denver creator adds Salt Lake City as an audience market and reads it back; a Denver creator moves its home market to Salt Lake City (city Sandy) and reads it back. All three fixtures are @mailinator.com, born tester-flagged under Build -420, and the public totals were IDENTICAL before and after (674 creators / 74,399,001 / 23,415,806).

## Fixtures for Jeff's removal list (all tester-flagged, counting nowhere)

- @slc421proof — 60e0d873-5a17-4972-bcb7-3deb6488842a (pending, Salt Lake City)
- @slc421aud — 46b6aeb3-562e-4d7f-a1dc-b1051cefc955 (pending, Denver + Salt Lake City audience)
- @slc421move — 07d20442-79d5-486a-8c5f-ce40f5694c25 (pending, Salt Lake City / Sandy)
