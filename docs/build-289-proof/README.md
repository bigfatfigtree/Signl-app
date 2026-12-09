# Build -289 proof — Review table readability (P1) + Markets card declutter (P2)

Stamp: 2026.12.09-289 · Base: c90692b (live stamp 2026.12.08-288) · Worktree:
~/workspace/signl-app-build289 (branch build-289). Scope: presentation only, exactly
the two punch items P1 and P2 from the independent -288 review
(docs/build-288-proof/REVIEW-288-RESULTS.md in the -288 tree). No data, decision, or
state writes; no server code touched at all.

## 1. Diagnosis — why the -288 table measured flat (root cause found)

The -288 reviewer measured every cell of the review tables at 14.4px / weight 400,
names included, even though the name cells already used `<strong>`. The cause is a
global reset in public/theme-v3.css (line ~2836):

    h1, h2, h3, h4, strong, b { font-weight: 400 !important; }

Every `<strong>` in the app is flattened to 400 by that rule. The -289 name class
(.t289-name) therefore carries `font-weight: 800 !important` — scoped to the new
class only; the global reset itself is untouched (it is load-bearing elsewhere).

The Decided table's "Founding priority #1" pill: in the 11%-wide Type column the
pill's text wrapped inside the pill (.apps-table .badge allows wrapping), making an
81px-tall blob pressed against the "creator" text (baseline render measured in this
build's QA: badge height 81px, 2px from the role text). Fix: the pill moves onto its
own block line (.t289-standing, margin-top 6px) and the Type column widens
11% → 14% (Details 31% → 28%). After: badge height 38px, 8px clear gap, bounding
boxes do not intersect.

## 2. What was built

### P1 — Admin review tables (creators + businesses, Pending -243 table, the
Decided table that shares the row builder, and the List view)

Client (public/app.js) + appended CSS block (public/theme-v3.css), all hooks
class-prefixed 289:

- Type hierarchy: name cells carry .t289-name (800 weight, 1.02rem) in BOTH row
  builders (adminAppNameCell243 for the -243 table/list, and the loadApplications
  row builder for the Decided table). Follower counts carry .t289-fol (800, 1.02rem).
  Dates (Claimed / Applied) carry .t289-date (0.8rem, #6b7280 gray).
- LOCAL %: adminAppLocalCell243 now renders .localchip289 — a pill with a
  blue-to-green gradient fill whose width is the share, with the % as bold text on
  top. Never a bare number. The List view shares this helper, so the chip appears
  there too (verified in the render). Businesses have no local % data; their cell
  is a quiet muted "n/a", not a number.
- City: adminAppCityCell243 splits the market label — lead part on
  .t289-city-main (block, nowrap, ellipsis), the parenthesized region and the typed
  city on .t289-city-sub (block, nowrap, ellipsis). "Virginia Beach (Hampton
  Roads)" = "Virginia Beach" / "Hampton Roads", one line each, 2 lines total
  (baseline: ~3.6 lines, 78px cell). The Decided table's Market cell uses the same
  helper with its state/country suffix folded into line two.
- Sticky header: both table wraps carry .apps-wrap289 — the wrap scrolls the long
  list (max-height 74vh, overflow-y auto) and `th { position: sticky; top: 0 }`.
  The pending table (.ct199) keeps its table shape at phone width, so its rule
  applies at all widths; the Decided table stacks into cards at ≤640px
  (pre-existing theme-v2 behavior), so its wrap rule applies from 641px up.
- Kept what passed: row breathing room — with the city at 2 compact lines the rows
  would have tightened from ~77px to ~59px, so the -243 table's cells carry the
  difference as vertical padding at ≥641px (measured back at 77.1px). The bulk
  select/approve bar is untouched.

### P2 — Admin market cards

adminMarketCardHtml: the three printed paragraphs (.mkt-reach x2, .mkt-stats) are
gone. In their place, one .mkt289-nums grid of eight uniform number sections built
by mkt289Cell — the -288 cell style (big number + short caps label) at a slightly
smaller step (1.3rem): Combined followers, Local followers, Avg % local, Finished
profiles, Pending profiles, Businesses approved, Founding list, Active businesses.
Zero explanatory text or parentheticals print on the card face (asserted in the
render: none of the old sentences appear in the card's visible text). Each section
label carries a small ⓘ button (mkt289-info); tapping it opens that stat's
shortened plain-words definition in the card's single .mkt289-defpanel
(mktInfo289), tapping again (or another stat) swaps/closes it. The
listed-from-elsewhere sentence survives inside the Combined followers definition,
where it belongs. Untouched, as ordered: the top three number sections, the
"N of 50 approved · X to go / Past the line" line and progress bar, and every
control (Activate market / Activate founding businesses / bench keep their exact
handlers).

## 3. What was NOT touched (diff audit)

git diff --stat vs base c90692b: public/app.js (the cell helpers, the two row
builders, the table wraps, the market card + mkt289Cell/mktInfo289),
public/theme-v3.css (one appended -289 block), public/index.html +
netlify/functions/lib/build.js (stamp), package.json (one verify script line),
the stamp pins in verify-build265…288, scripts/verify-build289.mjs, this proof
folder. NOTHING else:

- netlify/functions/lib/router.js is not in the diff at all — the review decision
  handlers (POST /admin/review, /admin/review/bulk, applyReviewDecision243) are
  byte-for-byte the -288 code.
- netlify/functions/lib/store.js is byte-identical: sha256
  34ef76c3d7df914bd13a257621f8770c1ad9a7f25324499d185878a5e85c1f67 (verified by
  sha256sum on the final tree and pinned in verify-build289). guardedSet284
  untouched.
- No new store reads anywhere: the diff contains no server change of any kind, so
  the LOADER RULE has nothing to reason about — all changes are client-side
  rendering plus CSS.
- No market live state: no flags written anywhere; the fixture Markets payload
  reads zero live, and verify-build289 pins it.
- Card/List/Table views and the creators/businesses toggle keep their exact
  handlers and data; approve/reject/bulk flows untouched (the fixture approve in
  verify-build289 runs through the untouched decision path).

## 4. Verification (builder side)

- verify-build289: **30 pass, 0 fail** (stamp; store.js hash; decision handlers
  present; P1 hooks — name/follower/date classes in both builders, chip markup +
  fill width, city split, sticky wrap classes + CSS, standing pill; P2 — all
  eight number sections, info-tap wiring, absence of every old paragraph string
  from the card markup path, launch line/bar + controls unchanged; live fixture:
  -289 API header, zero markets live, markets payload carries every field the new
  sections read, approve on a TESTER-flagged record through the untouched path).
- Regression battery (this worktree): verify-build265 31/31, 268 54/54, 269 65/65,
  270 49/49, 271 39/39, 272 35/35, 273 81/81, 278 46/46, 279 58/58, 281 30/30,
  282 37/37, 283 25/25, 284 61/61, 286 31/31, 288 43/43 — all green.
- Pre-existing failures, matching the -288 baseline exactly: verify-build285
  64/1 (partner QR SVG, sandbox deps gap), verify-build213 37/3, verify-build137
  40/1 (era stamp pin) — identical counts to the -288 review.
- verify-build266 NOTE: in THIS sandbox session the suite fails on
  environment-dependent push/VAPID checks (5 FAILs: push.fcm / push.web /
  vapidPublicKey read unconfigured) and then crashes on a missing temp DB file.
  The identical run in the pristine -288 worktree produces the identical 5 FAIL
  lines and the identical crash (failure sets diffed byte-for-byte: identical).
  It is a sandbox-environment artifact (the suite's push env fixtures are absent
  here), not a -289 regression; the -288 builder's environment had it 37/37.

## 5. Rendered QA (Playwright, local fixture server, content assertions)

Fixture: admin + 19 pending creators (18 Nashville + 1 Virginia Beach, 40% local,
1.5k followers), decided creators incl. foundingPriority 1, pending/approved
businesses, Nashville + Virginia Beach market stats. Desktop 1280 + 390px;
screenshots in shots/ were read by the builder.

P1 measurements (desktop, pending creator table):
- Name: weight **800**, size **16.32px** vs metadata cells 400 / 14.4px. PASS.
- Followers: inner count weight **800** (was 400). PASS.
- Local %: cell contains .localchip289 with a 40%-width gradient fill; not bare
  text. List view rows contain the same chip. Business table: local cell is a
  muted "n/a", never a bare number. PASS.
- Dates: 12.8px, color rgb(107, 114, 128) — smaller and gray vs body ink. PASS.
- City (Virginia Beach row): main span 1 line ("Virginia Beach"), sub span 1 line
  ("Hampton Roads") = **2 lines** (baseline ~3.6 lines / 78px). Same at 390px. PASS.
- Sticky header: th computed position **sticky**; after scrolling the wrap 500px
  the header band sits 21px below the wrap's top edge (the panel's own padding)
  and remains visible while rows scroll under it (see
  shots/review-table-pending-desktop.png, captured mid-scroll). Same at 390px
  (16px offset). PASS.
- Row height: **77.1px** (the -288 breathing room kept). PASS.
- Decided table: "Founding priority #1" pill height 38px (was 81px), 8px clear
  gap below the "creator" text, bounding boxes **do not intersect**; decided
  names also measure 800, dates quiet. PASS.

P2 measurements (market card, Nashville first card):
- 11 number sections total (top 3 + 8 converted), every converted stat in the
  same .mkt288-cell style; the 8 converted labels read: Combined followers 3k,
  Local followers 1.2k, Avg % local 40%, Finished profiles 2, Pending profiles
  18, Businesses approved 1, Founding list 1, Active businesses 0. PASS.
- No old paragraph text visible on the card (checked against the card's rendered
  text: "as reported by creators", "the part of that audience", "average share of
  a listed", "launch count", "of them with finished profiles" — all absent);
  definition panel hidden by default. PASS.
- Info taps: each of the 8 sections has its ⓘ; tapping Combined followers opens
  its definition, tapping Local followers swaps the panel text to that stat's
  definition; at 390px the Avg % local tap opens its definition. PASS.
- Launch line unchanged ("2 of 50 approved · 48 to go" + bar), Activate market /
  Activate founding businesses / Open bench controls present and unchanged. PASS.

Shots: review-table-desktop.png, review-table-pending-desktop.png (mid-scroll,
sticky header), review-table-vb-row-desktop.png, review-table-decided-desktop.png
(pill on its own line), review-list-desktop.png, review-business-table-desktop.png,
review-table-390.png, review-table-pending-390.png, markets-desktop.png (definition
panel open), markets-390.png (definition panel open).

## 6. Live-verification addendum

Filled in after the merge (coordinator, 2026-12-09 ~01:06 ET, after the
fast-forward push of f20234d to main):

- Live shell: `https://app.magpielocal.com/` serves
  `window.__SIGNL_BUILD__ = "2026.12.09-289"` (polled: -288 on first check,
  -289 on the second, ~25s later).
- Live API: `GET /api/bootstrap` response header
  `X-Signl-Build: 2026.12.09-289`.
- Zero markets live: the same bootstrap's launch map covers 65 markets and
  NONE is live — no market state was touched by this build.
- Public totals at check time: 516 creators (one new signup since the
  pre-merge walk figure of 515 — ordinary overnight growth, not a build
  effect).
- The authenticated live Admin walk (live Review tables + Markets cards
  figures) remains UNPROVEN for the same reason as -288: Jeff's admin
  password exists only in the Secure Vault, which no subagent can read back.
  Everything functionally testable about -289 was proven on the identical
  code + fixture by the independent reviewer (REVIEW-289-RESULTS.md, verdict
  SHIP, no punch items); the live shell/stamp/zero-live/totals above were
  proven unauthenticated.
