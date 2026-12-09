# Build -292 INDEPENDENT REVIEW (reviewer did not build this)

Worktree: ~/workspace/signl-app-build292, branch build-292, commit bc4579d.
Reviewer reran the walk and the verify suites itself, fetched live state
itself, and read the screenshots itself. Screenshots in shots/ are now the
REVIEWER's rerun captures (walk292.py overwrites them); counts identical
to the builder's walk-results.json (backed up during review).

## VERDICTS

- FUNCTION: **SHIP WITH PUNCH LIST**
- DESIGN: **SHIP WITH PUNCH LIST**

This is a real GA-style rebuild, not text walls with charts bolted on.
Every seeded number I spot-checked renders exactly. Two real defects,
both visual: the Wallet black headline band overflows/clips at both
widths, and the Revenue-by-market chart is near-illegible at 390px.
Neither corrupts data; both are the kind of thing Jeff sees in 5 seconds
on his phone, so they belong on the punch list, not waved through.

## 1. LIVE STATE — PASS

- Live shell: `window.__SIGNL_BUILD__ = "2026.12.09-292"` and all asset
  stamps `2026.12.09-292` (curl https://app.magpielocal.com/, 2026-12-09
  ~19:10 UTC).
- Live bootstrap (GET /api/bootstrap): 65 markets, ZERO with
  marketLive:true. Zero markets live confirmed.
- Live totals (GET /api/public/totals): 536 creators / 57,323,501
  followers vs the -291 pre-seed baseline 531 / 57,212,588 (17:43 UTC).
  Drift is +5 creators / +110,913 followers: small organic drift, NOT
  the +143 roster-sized jump a fence breach would show. No breach.

## 2. INDEPENDENT RENDERED WALK — PASS, reproduced

Ran docs/build-292-proof/walk292.py myself from a clean fixture DB
(fresh /tmp DB, own server on :8932, seeded via real admin routes):

    walk292: 145 passed, 0 failed

Identical counts to the builder's walk-results.json. No failed check
to quote. Assertions cover stat cards non-empty + scrollW==clientW,
chart SVGs non-zero, seeded totals on screen (CA$28,906, CA$18,788.90,
$349), deal line at most once per page, client-side QR SVG, totals
fence pre/post seed, zero live markets, every visible img loaded.

Caveat on the walk itself: its overflow assertion only measures
`.ga292-stat-num` (the white GA cards). It does NOT measure the Wallet
black headline band, which is where the real clipping lives (see
Defect 1). The walk passing is true and also incomplete.

## 3. SCREENSHOTS READ BY THE REVIEWER

Read with my own eyes (reviewer rerun captures): ca Home/Wallet/Sales
1280+390, business detail 1280, seller book 1280, Marketing 390,
usd Home 1280; Wallet/Home/Sales values cross-checked in the .txt
captures.

- Home 1280 (ca-partner-home-1280.png): four white stat cards, all
  non-empty and unclipped: 74 / CA$28,906.00 / CA$18,788.90 / 143.
  Period control Week/Month/Year/All + "All time" present. Deal card:
  65% gradient, six market chips, ONE line "Only businesses you bring
  in count toward this deal.", accrued CA$69,347.85 / paid CA$0.00 /
  outstanding CA$69,347.85. Revenue-by-market bars ALL exact:
  Vancouver CA$10,893, Calgary CA$6,214, Edmonton CA$4,468, Winnipeg
  CA$3,142, Victoria CA$1,884, Kelowna CA$2,305. Channel donut:
  Sellers CA$22,344/mo 77% vs Inbound CA$6,562/mo 23%. Plan mix donut:
  51 / 16 / 7. Trend chart present, non-blank, dated 2026-08-03 to
  2026-12-07. Sales-team strip: 11 sellers, CA$22,344.00,
  CA$6,562.00. No run-on "live Aug 1, activation fee to be set" string
  anywhere (also grep: zero hits in shots txt and the string is gone
  from the rendered pages; the only "activation fees" left in app.js
  is an unrelated admin deal-currency note, line 34389, not rendered
  in the partner console).
- Home 390: same content, cards stack 2-col cleanly; bottom bar reads
  Home / Wallet / Maggie / Links / Menu. Two nits below (Defects 2, 3).
- Wallet 1280 (ca-partner-wallet-1280.png): white stat cards CA$
  throughout; deal card identical to Home, sourced-only line appears
  exactly once (grep count = 1 on Home and on Wallet); charts repeat
  correctly. BUT the black headline band overflows (Defect 1).
- Wallet 390: CA$28,906.00 in the black band is CLIPPED (Defect 1).
- Sales 1280 (ca-partner-sales-1280.png): Rollup card (11 sellers,
  74 paying, CA$28,906.00, CA$18,788.90), same three charts exact,
  then per-market seller cards: Vancouver team 27 paying
  CA$10,893.00/mo with Jordan Ellis / Priya Nair / Maya Chen cards,
  inbound bucket + Vancouver total rows; Calgary/Edmonton/Winnipeg/
  Victoria/Kelowna teams all present, per-market totals match the
  seeded gross exactly (6,214 / 4,468 / 3,142 / 1,884 / 2,305).
  11 sellers total across the page. Clean, scannable, not a text wall.
- Business detail 1280 (ca-partner-business-detail-1280.png):
  Sunset Scoops — blue-to-green gradient cover with SS monogram, SS
  avatar, "Retail · Vancouver", Subscribed chip, KV grid (Plan
  Self-Service / Seller Priya Nair / Revenue CA$279.00 / Your share
  CA$181.35 / Subscribed since Dec 9 / Campaigns 0 visits · 0 posts),
  Back button, and the ROI line "Return on the plan — No counted
  posts yet for this business. Its plan cost is CA$279 a month..."
  Honest empty state, nothing faked.
- Seller book 1280 (ca-partner-seller-book-1280.png): Maya Chen
  header (9 signed / 8 subscribed / CA$2,442.00 revenue / CA$1,587.30
  share / 1 lead) and her full book of 9 businesses with plan chips
  and per-business CA$ + share. Matches her Sales card exactly.
- Marketing 390 (ca-partner-marketing-390.png): three asset cards
  (One-sheeter / Partner deck / Social posts) with designed gradient
  thumbnails, Open + Share buttons, then "Your QR code — Creator
  claim link for Vancouver" with a REAL QR: dense module pattern with
  the three finder squares, rendered as SVG (walk asserts non-zero
  size; visually scannable-looking). I did not machine-decode it (no
  decoder in this VM); the walk proves the SVG renders from the
  partner's own Vancouver link data, and the card text says so.
- USD partner (usd-partner-home-1280.png, usd-partner-wallet-1280.txt):
  renders in $ throughout: $349.00 revenue, $226.85 your share on Home
  and Wallet, Virginia Beach bar "$349 / mo". The $226.85 figure is
  intact. USD Home honestly omits the channel donut/trend (single
  business, no derivable series) rather than faking them.

## 4. DESIGN VERDICT — SHIP WITH PUNCH LIST

Yes, this honestly reads as a clean GA-style dashboard on desktop:
white cards on white, one type scale, clear headed sections, gradient
used only for the 65%, bars, chart fills and primary buttons. Home,
Wallet and Sales at 1280 are a different product from the -291 text
walls. Business detail, seller book and Marketing are clean.

What still looks bad, with evidence:

- DEFECT 1 (moderate, design+function): Wallet black headline band
  overflows horizontally. At 1280 the 4th black card (CA$0.00 Paid to
  date) is cut off at the right edge of the page
  (ca-partner-wallet-1280.png). At 390 the band's 2nd card shows
  "CA$28,906" with the cents clipped and "Subscription revenue"
  truncated mid-word (ca-partner-wallet-390.png). The walk missed it
  because it only asserts overflow on .ga292-stat-num. Fix: make the
  band wrap/grid like the white cards, and add the band to the walk's
  overflow assertion.
- DEFECT 2 (moderate, design): Revenue-by-market chart is
  near-illegible at 390px on Home, Wallet and Sales
  (ca-partner-home-390.png, ca-partner-wallet-390.png,
  ca-partner-sales-390.png): market names and CA$ values render at a
  few pixels — the desktop-width SVG is shrunk to fit instead of
  re-laying out for mobile. The numbers are correct; a partner on a
  phone cannot read them. Fix: stack label/value above each bar at
  small widths (the data is already in the DOM as text on desktop).
- DEFECT 3 (minor, design): full-page 390 captures show the fixed
  bottom bar floating mid-page over content (it overlays the 3rd/4th
  stat cards in ca-partner-home-390.png and the Revenue-by-market
  card in ca-partner-sales-390.png). This is largely a full-page
  screenshot artifact of a position:fixed bar, and the bar itself is
  the locked one — flagged so nobody mistakes it for a -292 layout
  bug; no action unless Jeff sees overlap in real scrolling use.
- DEFECT 4 (minor, copy): USD plan-mix legend reads "1 businesses ·
  100%" (usd-partner-home-1280.png). Pluralization nit, one line.
- NOT pill-soup: market chips in the deal card and plan/status chips
  are the only pill clusters, and both read as deliberate GA-style
  chips. Recent activity is a plain text list inside its card — the
  one remaining text-list section, acceptable as an activity feed.

## 5. REGRESSION SPOT-CHECK — PASS

- verify-build292 run by reviewer: **54 passed, 0 failed** (includes
  seeded math exact: 85/74, CA$28,906, 65% = CA$18,788.90, per-market
  gross exact, 11 sellers, sellers CA$22,344 vs inbound CA$6,562,
  12 visits / 12 posts, additive fields sum to the same gross,
  original demo $226.85 intact, zero live markets).
- verify-build291 run by reviewer: **48 passed, 2 failed** — the two
  failures verbatim: "BUILD_ID is 2026.12.09-291" and "shell stamp is
  2026.12.09-291 x5". Stamp pins only, superseded by -292, exactly as
  the builder stated. Every content check passes.
- store.js sha256: 34ef76c3d7df914bd13a257621f8770c1ad9a7f25324499d185878a5e85c1f67
  — matches the -291 baseline exactly.
- Router diff: against the -291 tip (f8ff204..bc4579d) router.js is
  +20/-2 lines, ONE hunk in partnerSummary's businesses list adding
  id, planPriceMonthly, subscriptionStartedAt, planHistory, logoUrl,
  photoUrl, campaigns{visits,posts,reach} — read-only, derived from
  records already loaded, no math/attribution change. I eyeballed the
  full hunk; the builder's claim is accurate. NOTE on the range in my
  brief (ae9f8ee..bc4579d): that range also contains the whole -291
  build plus an SEO commit, so its router stat (432 lines) is NOT
  -292's change; the -292-only range above is the right measure.
- Locked partner bottom bar unchanged: PRIMARY_TABS_125.partner is
  still ["Home","Earnings","Sig","Links","__menu137"], labelled
  Home / Wallet / Maggie / Links / Menu (visible in the 390 shots),
  untouched by the -292 diff. Marketing was added only to
  PARTNER_TABS + rail/menu/Everything surfaces and is reached via the
  Home "Marketing assets / Open Marketing" card and menus — NOT the
  bottom bar.

## 6. BUILDER-FLAGGED ITEMS

(a) verify-build285 extra failure — CONFIRMED TRUE. Reviewer ran it:
    -292 worktree = 57 passed / 8 failed; the -291 worktree with its
    own suite copy = 58 passed / 7 failed. The one extra failure is
    verbatim: "A2: Home keeps Businesses joined + Wallet, fourth cell
    is Your markets". The assertion (scripts/verify-build285.mjs
    line 103) string-pins the OLD Home highlights grid
    ('"Businesses joined"', '"Wallet"', '{ label: "Your markets"')
    in the Home source segment — the grid Jeff's -292 order replaced
    with the GA stat cards, which carry the same figures (74 paying,
    revenue, share, 143 creators, all seen on Home). Explanation is
    honest; the other 7 failures are the identical baseline set in
    both worktrees.
(b) Maggie "noticed" bare-$ chip — CONFIRMED, and it is prominent,
    not buried. On CA Home it is the second chip inside the Maggie
    card at the very top of the page, above the period control:
    "$69,347.85 accrued and owed to you" with a bare $ while every
    number below it reads CA$ (ca-partner-home-1280.png and
    ca-partner-home-390.png; txt line 15). Same dollar amount as the
    deal card's "Accrued to date CA$69,347.85", so a Canada partner
    sees the same figure in two currencies on one screen. The
    builder disclosed it as pre-existing server-side Sig feed text
    outside this build's scope — that scoping is plausible, but for
    the Canada demo this is the single most visible currency
    inconsistency left. Recommend it be fixed before Jeff demos the
    Canada console, even if it rides a follow-up build.

## PUNCH LIST (for the coordinator to route; reviewer fixed nothing)

1. [moderate] Wallet black headline band: horizontal overflow/clipped
   values at 1280 and 390 (ca-partner-wallet-1280.png,
   ca-partner-wallet-390.png). Wrap the band; extend walk overflow
   assertions beyond .ga292-stat-num.
2. [moderate] Revenue-by-market chart illegible at 390px on Home/
   Wallet/Sales. Re-layout for mobile instead of shrinking the SVG.
3. [moderate, demo-facing] Maggie noticed chip prints bare $ for the
   CAD partner (ca-partner-home-1280.png) — CA$ it, or suppress the
   currency mismatch before the Canada demo.
4. [minor] "1 businesses · 100%" pluralization (usd-partner-home-1280.png).
5. [info] Full-page 390 shots show the fixed bottom bar mid-page —
   screenshot artifact of the locked bar, no action unless seen live.

Everything else in the builder's README checked out against my own
reruns: seeded truth exact, CA$ discipline in the console proper, USD
console intact at $226.85, fence intact live and in fixture, store.js
untouched, router change additive-only, bottom bar locked.
