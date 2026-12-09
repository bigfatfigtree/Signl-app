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
