# Build -292 proof — partner console visual rebuild (GA style)

Stamp: 2026.12.09-292 · Base: f8ff204 (Build -291 tip) ·
Worktree: ~/workspace/signl-app-build292 (branch build-292).

## 1. What shipped, by priority

### P1 — GA-style visual system (Home, Wallet, Sales)
- New GA292 component layer in public/app.js + CSS in
  public/theme-v3.css (white cards, section headers with
  dividers, one type scale, Inter, blue to green gradient only
  for primary accents, chart fills and avatar rings).
- The six repeated territory lines in the Wallet deal panel are
  DELETED. One clean deal card (pt292DealCard) now renders on
  Home and Wallet: share % in the brand gradient, markets as
  chips, Live status, ONE sourced-only line, accrued / paid /
  outstanding when the basis is a deal. The run-on "Your deals"
  market string in ptStatsHtml (Performance head) is reduced to
  plain market (status) chips; "activation fee to be set" is
  gone from the file.
- Charts, all inline SVG, all computed in the client from the
  SAME partner summary payload the pages already load:
  (a) Revenue by market: horizontal gradient bars from
  marketMoney (fallback: businesses list grouped by market).
  Seeded values render exactly: Vancouver CA$10,893, Calgary
  6,214, Edmonton 4,468, Winnipeg 3,142, Victoria 1,884,
  Kelowna 2,305.
  (b) Revenue by channel: donut, Sellers CA$22,344 (77%) vs
  Inbound credited to you CA$6,562 (23%), derived from the
  businesses list channel stamps (sums to the same gross).
  (c) Plan mix donut from the businesses list plan names:
  51 Self-Service / 16 Growth / 7 Managed.
  (d) Trend: "New subscription revenue by week" area/line from
  the businesses' subscription start dates (subscription
  .createdAt, carried additively, see §4). Rendered because the
  series IS honestly derivable from dates the client receives;
  it is omitted automatically when fewer than two dated weekly
  buckets exist.
- Period control: the Week / Month / Year / All segmented
  control (GA-style) sits at the top of Home, Wallet and Sales
  with a plain date-range readout ("All time" or e.g. "Nov 10,
  2026 to Dec 9, 2026"). It drives the four headline stat cards
  on all three pages: the cohort is the payload's businesses
  whose subscription started in the period (paying count,
  their monthly revenue, share at the partner's %, creators
  signed up in the period from roster createdAt). Sub-lines say
  exactly that ("Started in this period"). At All, the cards
  read the seeded truth: 74 paying, CA$28,906.00/mo,
  CA$18,788.90/mo share, 143 creators. Panels the control does
  not drive (deal card, charts, seller books, month pack) sit
  in their own headed sections below it.
- Currency: one symbol helper (sym292) follows the earnings
  currency: CAD reads CA$ everywhere on Home, Wallet (headline
  band included) and Sales; the USD Demo Media Group still
  reads $ (walk proves $349 on its Home and Wallet).
- Stat cards assert clean in the walk: non-empty, and
  scrollWidth == clientWidth for every headline value at
  1280, 390 (360-class widths use the same 2-col grid and
  clamp() type; the walk ran 1280 + 390 per the brief).

### P2 — Business detail
- Businesses list rows and Sales book rows tap through to a
  detail view inside the Businesses tab (existing in-app
  navigation pattern, clean Back button): gradient cover with
  monogram (stored photo via the new photoUrl field when the
  record has one, logo via assetPacket logoUrl when present,
  never a broken img — the walk asserts every visible img
  loaded on every tab), name, category, market, plan + status
  chip, seller name or "Came in direct, credited to you",
  revenue/mo, your share/mo, subscribed since, plan history
  (from planHistory when present, else the started-plan line),
  campaigns (visits / posts / counted reach), and one plain
  ROI line comparing counted reach with plan cost.

### P3 — Sellers tab restyle
- Sales tab rebuilt: period bar + headline cards, a Rollup
  card, the same charts, then one card per market with seller
  cards (gradient initial avatar — no seller photos are stored
  on the seed records, so monograms are the honest fallback;
  a stored photo would ride the same avatar slot), name,
  market, Active status, signed / subscribed / revenue / mo /
  your share / mo / leads. Inbound bucket and market total
  rows kept per market. Tapping a seller opens their book of
  business (header stats + every business with plan + status
  chips, each row tappable into the P2 detail).

### P4 — Marketing
- New Marketing tab for partners, reachable from the Home
  entry card, the rail, the hamburger menu and the Everything
  panel (PARTNER_TABS + all three menu surfaces, so navparity
  sets stay consistent). Locked bottom bar untouched.
- Asset cards with designed gradient thumbnails: One-sheeter,
  Partner deck, Social posts — all Open to
  https://magpielocal.com/partners.html (no in-app files exist;
  linked, not faked) with Share actions (navigator.share,
  clipboard fallback).
- QR code: generated CLIENT-SIDE from this partner's own
  Vancouver creator claim link (the Links tab data; Victoria
  and Kelowna links are never used). The server QR endpoint
  cannot run in the local fixture (qrcode-generator is a
  production-only dependency here), so the same library
  (qrcode-generator 1.4.4, MIT) is embedded minified in app.js
  and renders the QR as inline SVG on the Marketing tab. The
  walk asserts the rendered SVG is present and non-zero, and
  the 390 screenshot shows a real scannable-looking code.
  For the USD partner (no Vancouver link) the card falls back
  to that partner's first link.

## 2. Data and diff audit

git diff --stat against f8ff204:

    netlify/functions/lib/build.js  |   2 +-  (stamp)
    netlify/functions/lib/router.js |  20 +-  (additive only, below)
    public/app.js                   | ~430 +- (GA292 components,
                                      Home/Wallet/Sales/Businesses
                                      rebuild, Marketing tab + menus,
                                      embedded QR library ~20 KB min)
    public/index.html               |  10 +-  (stamp x5)
    public/theme-v3.css             |  74 ++  (GA292 styles, appended)
    scripts/verify-build292.mjs     | new
    docs/build-292-proof/           | new (this proof + walk + shots)

store.js sha256: 34ef76c3d7df914bd13a257621f8770c1ad9a7f25324499d185878a5e85c1f67
— byte-identical to the -290/-291 baseline.

router.js change, flagged loudly per instructions: ONE additive
read-only block in partnerSummary's businesses list. Each entry
gains: id, planPriceMonthly, subscriptionStartedAt,
planHistory, logoUrl, photoUrl, campaigns {visits, posts,
reach} — all read from records the summary already loads (the
business record, its bookings, its posts). No seed change, no
earnings math change, no attribution change. verify-build292
proves the additive prices sum to the same CA$28,906 and the
campaign posts sum to the same 12.

## 3. Battery results (vs -291 baselines)

- verify-build292 (new): 54 passed, 0 failed. Covers the -291
  set (source pins, counts fence identical pre/post both demo
  seeds, idempotency, seeded math exact, original demo intact
  at $226.85, sign-in loop, zero live markets) plus -292 pins
  (GA components present, repeated territory line gone) and the
  additive-field sums.
- verify-build291: 48 pass, 2 fail — only its own -291 stamp
  pins (superseded by the -292 stamp; every content check
  passes, and verify-build292 is its successor).
- verify-build285: 57 pass, 8 fail. The -291 worktree itself
  measures 58/7 on this suite today; the ONE new failure is
  "A2: Home keeps Businesses joined + Wallet, fourth cell is
  Your markets" — the -285 highlights grid that Jeff's -292
  order replaced with the GA stat cards (the same figures are
  on Home: paying businesses, revenue, share, creators). The
  other 7 are the baseline set (2 stamp pins, A4, B, E x2,
  E/QR 501 local-deps).
- verify-build288: 40 pass, 3 fail — baseline (stamp pins).
- verify-build289: 27 pass, 3 fail — baseline (stamp pins).
- verify-build290: 26 pass, 2 fail — baseline (stamp pins).
- verify-build213: 37 passed, 3 failed — baseline.
- verify-build137: 40 passed, 1 failed — baseline.
- verify-partner: 41 passed, 1 failed — identical to the -291
  worktree locally; the one failure is the server QR endpoint
  returning 501 in this fixture because node_modules is absent
  locally (it passed 42/0 in the -291 proof environment where
  deps were present; -292's Marketing QR no longer depends on
  that endpoint at all).
- verify-navparity: 30 passed, 4 failed — identical failure set
  to baseline (Marketing was added to rail, hamburger and
  Everything together).
- verify-shell: 80 passed, 1 failed — baseline.

## 4. Rendered QA (walk292.py, this proof's shots/)

Fixture walk through the real routes (seed both demo partners
via the admin routes → sign-in link → reset → login), every
partner tab for BOTH partners at 1280px and 390px, plus the
business detail, seller book and Marketing views for demo-ca:
145/145 checks passed (walk-results.json). Assertions include:
stat cards present, non-empty and scrollW == clientW; chart
SVGs present with non-zero rendered size on Home, Wallet and
Sales; seeded totals on screen (CA$28,906 / CA$18,788.90 for
demo-ca, $349 for the USD partner); the sourced-only deal line
appears at most once per page; the client-side QR SVG renders;
public totals fence identical pre/post seed; zero markets
live in bootstrap; every visible image loaded on every tab.
Screenshots were READ: Home (cards, deal card, market bars,
both donuts, trend), Wallet (CA$ headline band, deal card,
charts), Sales 390 (seller cards, inbound + total buckets),
Marketing (asset cards + a real rendered QR), business detail
(cover, KV grid, ROI line), seller book.

Screenshot index (docs/build-292-proof/shots/):
ca-partner-{home,wallet,sales,business-detail,seller-book,
marketing,businesses,links,account}-{1280,390}.png and the
same home/wallet/marketing/links/account set for usd-.

## 5. Omissions and notes, plainly

1. Period control drives the headline stat cards only, by
   design and labeled as such; the trend chart is all-time
   (its own headed section). Deal accrued totals are all-time
   figures from the deal engine and are not period-filtered —
   the payload carries no honest per-period accrued series.
2. The Maggie "noticed" chip on Home can still print a bare $
   amount for a CAD partner; that chip text comes from the
   server-side Sig nudge feed (pre-existing, outside the
   partner console renderers this build was scoped to).
3. Seller avatars are gradient monograms: the seed records
   store no seller photos. Business covers are the designed
   gradient + monogram unless a record carries a photo/logo,
   in which case the stored field renders.
4. 360px was not separately walked; the layout grid and type
   clamp are shared with the 390px walk, which passes the
   no-overflow assertions.

## 6. Coordinator fix round (2026-12-09, after Jeff review)

Two fixes on top of bc4579d, plus two Jeff corrections that
arrived with them (14:13 ET). Nothing else touched: no seed
numbers, no earnings math, locked partner bottom bar unchanged.

### Fix 1 — deal scope line: replaced, root cause fixed

The deal card printed "Only businesses you bring in count
toward this deal." on partner Home and Wallet. That was false
for the Canada demo: its earnings credit inbound / direct
businesses (the channel donut's "Inbound, credited to you"
bucket, CA$6,562/mo). Root cause: the demo scenario deal in
router.js (demoScenarioDeal, used by the demo-ca seed) carried
attributionScope "sourced_only", and the deal card copy follows
the scope while the earnings math credits inbound.

- router.js: demoScenarioDeal's attributionScope is now
  "market_wide" (the codebase's all-revenue scope value), and
  the scenario header comment is corrected to match. No other
  scenario value changed; no earnings math changed.
- public/app.js pt292DealCard: a market-wide deal's scope line
  now reads "Your share applies to every Magpie subscription
  in your markets, including businesses that sign up
  directly." It renders on Home and Wallet (same shared card),
  proven in the re-shot screenshots and walk text dumps. The
  old sentence no longer exists anywhere in public/app.js,
  router.js, sigdata.js or the verify script (grep: zero hits
  outside the walk's own zero-count assertion patterns). A
  genuinely sourced-only deal (a different deal type) now falls
  to the links line, "Businesses that join through your links
  count toward your share."
- PRODUCTION FLAG (one-record fix for Brenda, NOT done here,
  no production re-seed): the production demo-ca deal record
  for partner "Demo Media Group — Canada" needs its terms'
  attributionScope corrected from "sourced_only" to
  "market_wide", the same one-field change made in
  demoScenarioDeal above. Until that record is corrected,
  production will keep rendering the old scope behavior for
  that partner even though the shipped code is fixed.

### Sweep — other sourced-only phrasing in the partner console

Fixed (count or share context; the underlying count,
businessesAttributed, includes inbound businesses credited
via territory, so "through your links" mislabeled it):
- sigdata.js Maggie chip: "85 businesses through your links"
  now "85 businesses credited to you".
- app.js Performance "License view" line: "businesses
  through your links" now "businesses credited to you".
- app.js Businesses tab sub: "Businesses that joined through
  your links, and where they stand." now "Businesses credited
  to you, and where they stand." (the list includes direct
  businesses, e.g. "Came in direct, credited to you" rows).
- app.js Links tab "How your share works" panel: "businesses
  in your markets that joined through your links" now
  "businesses in your markets that are credited to you"
  (true for both deal types).
- app.js INFO290 "share" info body: same correction, "from
  businesses in your markets that are credited to you".

Left, with the call recorded:
- pt292Cards Creators card sublines "Through your links, all
  time" / "Through your links in this period": KEPT. The
  creator roster is claim-link attribution; creators do sign
  up through the partner's links, so the wording is genuinely
  about link signups, not revenue scope.
- sigdata.js no-territory Sig answer ("sign-ups count toward
  you only when they arrive through your links"): KEPT. It
  renders only for a partner with no signed deal territory,
  where it is true.
- Zero-state empty panels (Home "Your share starts here",
  Sales/Home "Nothing has come through your links yet",
  sigdata funnel-empty line): KEPT. They render only when a
  partner has zero attributed creators and businesses, so no
  all-revenue deal's earnings are described; not changed in
  this round.
- app.js creator-console tile "through your links"
  (cc-tile, Businesses signed) and creator invite copy:
  outside the partner console, untouched.

### Chip currency fix (sigdata.js)

The partner Maggie money chip built its symbol as GBP ? £ :
"$", ignoring CAD, so the Canada Home chip printed a bare
"$69,347.85 accrued and owed to you". It now follows
f.earnings.currency: GBP → £, CAD → CA$, otherwise $. One
expression changed, no other behavior change. Walk asserts
"CA$69,347.85 accrued and owed to you" on Canada Home at both
widths.

### Fix 2 — Wallet black stat band overflow: REAL, fixed

Probe (Playwright, local fixture, demo-ca Wallet) before the
fix, band = .stat-band.home-metrics in partnerEarningsHtml:
- 1280px: band scrollWidth 1034 vs clientWidth 992; grid
  tracks resolved to min-content widths (125 / 334 / 315 /
  223px); the 4th tile ran to x=1298, past the content
  column's right edge (1256) and past the viewport;
  body scrollWidth 1298 > 1280. overflow-x: visible, so not
  an intentional scroller.
- 390px: band scrollWidth 445 vs clientWidth 366; second
  column tiles ended at x=457; body scrollWidth 457 > 390.
Cause: .stat-band tracks are 1fr but cells default to
min-width auto, so tracks sized to the big numbers'
min-content (stat-num up to 2.6rem, nowrap by content).
Fix, scoped to this band only (new class pt292-band on the
Wallet band div + rules appended to theme-v3.css): tracks
repeat(4, minmax(0,1fr)) at ≥920px and repeat(2, minmax(0,1fr))
below, cells min-width 0, stat-num nowrap with font-size
clamp(1.4rem, 2vw, 1.75rem) (clamp(1.15rem, 5.2vw, 1.5rem)
below 920px). Numbers and band content unchanged; the other
.stat-band users (creator home, business views, admin) are
not affected. After the fix, same probe: 1280px scrollWidth
992 = clientWidth 992, 4th tile right edge 1256 = content
column edge, body scrollWidth 1280; 390px scrollWidth 366 =
clientWidth 366, body scrollWidth 390. The re-shot Wallet
screenshots show all four tiles inside the column at both
widths.

### Battery after the fix round

- walk292.py: 151 passed, 0 failed (145 baseline + 6 new:
  corrected scope line on Home and Wallet at both widths for
  demo-ca, CA$ Maggie chip on Home at both widths; the old
  line is asserted ZERO times on Home and Wallet for both
  partners at both widths). All screenshots re-shot,
  including ca-partner-home and ca-partner-wallet at 1280
  and 390.
- verify-build292: 54 passed, 0 failed. Two pins updated to
  encode Jeff's correction, disclosed here: the demo-deal pin
  now asserts attributionScope "market_wide" (was
  "sourced_only"), and the deal-line pin now asserts the old
  sentence occurs 0 times in app.js (was exactly 1).
- store.js untouched in this round; router.js change is the
  one-field demo scenario scope above plus its comment.

## 7. Phase 2 Markets (Jeff, 2026-12-09 14:16 ET)

Markets rebuilt as a visual destination in the GA292 system.
The tab, rail and menu entries already existed (PARTNER_TABS,
rail, hamburger, Everything); the old -47 funnel tiles with
per-market next-step paragraphs are replaced. Locked partner
bottom bar untouched. A "Your markets" entry card joins Home
next to the Marketing entry card. No router change: every
figure below is derived client-side from the partner summary
payload the console already loads (marketMoney, businesses
list, sales.byMarket, creators roster).

- Markets list: one card per market with the real 960px city
  hero photo (public/assets/markets292/, committed with this
  phase; markets without a prepped photo fall back to the
  brand gradient with the name, never a broken image), the
  market name over the photo, then uniform divided number
  sections (paying businesses, revenue / mo, your share / mo,
  creators). No tables, no paragraphs.
- Market profile (tap a card, state.ptMarket292, clean Back
  to markets): city hero at top, then headed sections:
  Sales (revenue / mo, your share / mo, paying businesses,
  plus the market's weekly trend chart, same subscription
  start-date derivation as Home, filtered to the market);
  Businesses (businesses / subscribed / upgrades counts, the
  market's plan-mix donut, top 5 businesses by revenue,
  tappable into the existing business detail);
  Performance (campaign visits, posts, counted reach summed
  from the summary's per-business campaigns data);
  Sales team (the market's sellers with monogram avatars and
  their numbers in the Sales components' style, tappable into
  their Sales book, plus the inbound bucket line and the
  market total row); Creators (approved / pending / total
  from the summary roster's per-market entries: Vancouver
  48 / 3 / 51).
- Reconciliation (walk-asserted): Vancouver revenue
  CA$10,893 and share CA$7,080.45; Winnipeg CA$3,142 and
  CA$2,042.30; the profile's Vancouver total row reads the
  same CA$10,893 / CA$7,080.45 as Wallet and Sales.
- Every figure was derivable from the existing payload; no
  figure was invented and no summary enrichment was needed.

Battery: walk292.py 183 passed, 0 failed (151 fix-round
checks + 32 Markets checks: 6 cards and 6 loaded hero images
at both widths, no clipped card or profile values, all five
profile section headers, both markets' revenue and share
figures, back navigation). verify-build292: 54 passed, 0
failed, no pin changes needed (Markets was already in
PARTNER_TABS and every nav surface).

Screenshots: shots/ca-partner-markets-{1280,390}.png and
shots/ca-partner-market-profile-{1280,390}.png (Vancouver),
read before commit: real photos on all six cards, divided
sections clean, profile sections in order with the trend
chart, plan donut, seller cards and bucket rows rendering.

## 8. Phase 2 Marketing gallery (Jeff, 2026-12-09 14:14 ET; built after Markets per the 14:16 reprioritization)

The Marketing tab is now an in-page visual gallery of the
real assets, replacing the bc4579d text link cards (no
duplication). Assets and manifest committed with this phase
at public/assets/marketing292/ (coordinator-prepped from the
approved sources named in manifest.json).

- "Sell with it": (a) One-sheeter: no image file exists, so
  the card is a DESIGNED in-app preview, labeled "One-sheeter
  preview": gradient header "The partner deal, on one page"
  plus the four deal points in plain words (partner pays
  nothing; the partner's own share % to the partner; your
  market, exclusively; Magpie runs it), with Open to
  https://magpielocal.com/partners.html. It does not fake a
  screenshot. (b) Partner deck: the six real rendered pages
  of the Pattison deck v4 as a labeled thumbnail grid (Cover
  / Page 2 / Page 3 / Page 6 / Page 9 / Page 12) with Open
  to the partners page.
- "Post it": the eight real approved social graphics (edgy
  poster set + retro set, 480w) as a visible thumbnail grid,
  each with its manifest title and one-line use note, a Share
  action (navigator.share / clipboard via pt292Share, sharing
  the image URL) and a Download link to the same file. No
  bare text rows.
- "Share it": the existing in-app QR (the partner's own
  Vancouver creator claim link only), now rendered big
  (216px, via a data-size attribute honored by
  pt292RenderQr; other callers keep 132px), with its label
  and Copy link + Share actions.
- Titles and descriptions in the renderer mirror
  manifest.json exactly.

Battery: walk292.py 199 passed, 0 failed. Marketing
assertions now include, for both partners at 1280 and 390:
the three section headers present, exactly 14 marketing292
thumbnails in the tab all with naturalWidth > 0, zero broken
visible images on the tab, and the QR SVG rendered non-zero.
verify-build292: 54 passed, 0 failed, no pin changes.

Screenshots: shots/ca-partner-marketing-{1280,390}.png,
re-shot and READ: real deck pages and posters render in the
page at both widths, the one-sheeter preview reads as a
designed card (not a screenshot), the QR is large and
scannable-looking, and the locked bottom bar is unchanged
at 390.

Still thin (judged, not changed in this phase, per the
phase scope): the Links tab is text rows of links with
small QR boxes and no visual treatment; the Account tab is
plain form rows; the Creators tab is plain text cards with
no imagery; the Performance tab still mixes the GA292
sections with older text-led stat blocks below them. Home
keeps its charts + Recent activity as ordered.
