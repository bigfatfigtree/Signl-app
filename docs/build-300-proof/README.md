# Build -300 proof — partner console as a CRM (Jeff's order 2026-12-09 19:04 ET)

Stamp: 2026.12.09-300 · Base: 982341e (origin/main, live stamp 2026.12.09-299) ·
Worktree: ~/workspace/signl-app-build300 (branch build300-partner-crm).

## Jeff's seven points, as built

1. **Maggie is one line.** Partner Home (and Help) render
   `partnerMaggieLine300Html`: a slim pill row — Maggie's orb,
   her name, her one sentence (the existing `partnerSigLine`,
   real counts only), a chevron into her tab. Ellipsized, never
   wraps, ≤60px tall at both widths (walk-asserted). The hero
   section (`sigHero137Html`) no longer renders on any partner
   surface; the function itself is untouched for creator and
   business homes.
2. **Home is a CRM.** Greeting, the one-line Maggie, the period
   stat cards (135 paying · CA$55,095/mo · CA$35,811.75/mo
   share · 279 creators), the deal card, a NEW **Launch
   progress** card (approved creators vs the 50-approved launch
   line, per market, from the summary's own per-market stages),
   the -292 charts (revenue by market, channel, plan mix,
   weekly trend), and a NEW **Markets at a glance** table
   (market · paying · revenue/mo · your share/mo · creators;
   rows open the market profile). The two big door cards
   ("Your markets" / "Marketing assets") are gone from Home;
   Marketing joined Next steps as a link row.
3. **Greeting.** Renders the signed-in partner's own name —
   "Hi, Pattison Media" (walk-asserted at both widths; no
   "Hi, Demo" anywhere). Under it, one quiet line: headquarters
   city · market count · share %.
4. **Headquarters city.** New `hqCity` field on the partner
   record, plumbed through `publicPartner`, the session
   payload, admin create + PATCH, the admin partner form
   (create + edit fields), and the demo-scenario seeder
   (create + idempotent backfill). Pattison's scenario carries
   `hqCity: "Kamloops, BC"`. The partner rail foot reads the
   HQ city — never a market (it read "Toronto, Canada" because
   it rendered the partner user's first market). No HQ on file:
   the line falls back to the role word, never a market name.
   The Account tab shows "Headquarters: Kamloops, BC".
   PRODUCTION NOTE: the already-seeded production Pattison
   record picks the field up on the next idempotent
   "Seed Pattison demo" admin click (the seeder backfill);
   until then its rail foot reads "Partner" — the wrong
   "Toronto, Canada" line dies with this deploy either way.
5. **Rail recategorized.** `railGroup189` partner map +
   `tabItemsFor` partner order now read: **Overview** (Home,
   Performance, Messages) · **Money** (Wallet, Sales) ·
   **Markets & creators** (Markets, Creators, Businesses) ·
   **Tools** (Links, Marketing, Team, Maggie) · **Account**
   (Account, Help). Maggie is under Tools — a tool, never a
   market. One subtlety the build had to solve: the rail and
   the phone bar are the same DOM, and the bar-float flex
   orders (primaries 10 / secondaries 30) tore every category
   apart on the desktop rail (that float is WHY the old groups
   looked random). The partner rail now carries a
   `.pt300-prail` class whose ≥768px rules stand the float
   down, so the rail reads in list order, header over its own
   pages. The phone bar's own `--bar-ord` sequencing
   (max-width 767.98px) is untouched: bar verified
   Home / Wallet / Maggie / Links / Menu at 390px.
   The phone hamburger menu and the Everything panel carry
   the same five categories for the partner (their "Your
   market" groups are gone too; walk-asserted at 390px,
   Maggie under Tools in both). The partner identity menu
   carries no groups (Account / Settings / Sign out).
6. **Full sweep.** Wallet: the duplicated black stat band is
   deleted — its two unique facts moved into the deal card
   ("Accrued this month" joins Accrued to date / Paid to date
   / Outstanding). Performance: rebuilt on the console's
   divided number sections (Delivered + Views over time).
   Creators and Businesses: summary stat strips on the same
   sections (Claimed/Approved/Complete; Businesses/Paying/
   Revenue/Share). Team: header joins the wsHead system.
   Markets, Sales, Marketing, Links, Sig: already on the -292
   system; re-walked and read.
7. **Team input.** Strategy, biz dev and UX lenses were
   convened before the build (see the coordinator's report for
   the full lists). What made the cut: money first with
   accrued/paid/outstanding on the surface (strategy #1, biz
   dev #1 — the deal card + stat band); attribution visible
   (channel donut + the market-wide sentence, biz dev #2);
   launch progress per market (biz dev #9, strategy); the
   single platform creator total, unlabeled (biz dev #10 —
   the existing "Platform wide" line, kept exactly as ruled);
   seller book one tap away (Sales under Money); sell kit one
   tap away (Marketing under Tools + a Next steps row). Left
   off Home, per the lenses and GA discipline: per-seller
   detail, pipeline stages, and asset galleries — they live on
   their own tabs.

## Numbers stay true

No counting code changed. `partnerSummary` is byte-identical;
the server diff is additive field plumbing (`hqCity`) only.
The walk re-derives everything from a fresh seed and asserts:
135 paying, CA$55,095/mo gross, CA$35,811.75/mo share, 279
creators, Toronto CA$14,944 / CA$9,713.60, the market-wide
deal sentence on Home and Wallet, and the glance table's
per-market rows.

## QA

`walk300.py` (this folder): fresh fixture store, real admin
seed route, real sign-in as Paul Kaye, every partner tab at
1280px and 390px (DPR 3 → 1170px-wide phone shots), content
assertions on every surface + no-overflow + no-page-error
checks. **120 passed, 0 failed** (builder run), and an
independent reviewer re-ran it 120/120 and diff-audited the
commit (verdict: SHIP WITH FIXES). The reviewer's two mobile
findings were fixed in the same build: the launch-progress
"Past the launch line" badge clipped off the card's right
edge at 390px (now drops to its own line under the bar), and
the glance-table headers "REVENUE / MO" and "CREATORS" ran
together at 390px (smaller wrapped headers + real text gap,
asserted by measuring header text ranges, gap ≥8px). The
menu regroup above landed in the same fix pass. Final walk
after all fixes: **149 passed, 0 failed** (the count grew
with the new badge/header/menu assertions and a per-shot
every-visible-image-loaded check). Before/after pairs in
`before/` (the -299 tree through the same harness) and
`shots/`.

Fence: /api/public/totals identical pre/post seed in the walk;
zero markets live in bootstrap; production totals captured
immediately before and after the deploy push (see the deploy
addendum below).

## Files

- public/app.js — partnerMaggieLine300Html,
  partnerLaunch300Html, partnerGlance300Html, partnerHomeHtml
  rebuild, railGroup189 partner map, tabItemsFor partner
  order, tabBarHtml rail foot + .pt300-prail class,
  partnerEarningsHtml band removal, pt292DealCard numbers,
  partnerPerformanceHtml, partnerCreatorsHtml,
  partnerBusinessesHtml, partnerAccountHtml, partnerHelpHtml,
  teamTabHtml, hamburger + Everything-panel partner groups,
  admin partner form HQ fields.
- public/theme-v3.css — .pt300-* (Maggie line, launch bars,
  glance table, rail order rules).
- netlify/functions/lib/router.js — hqCity plumbing
  (publicPartner, session payload, createPartnerUser, admin
  POST/PATCH, team-seat copy, demo scenario + backfill).
- public/index.html — stamp 2026.12.09-300.

## Deploy addendum

Pushed 2026-12-10 ~00:30 UTC: branch build300-partner-crm
(193afb9 + fix commit f9f2041) → main; Netlify deploy landed,
live stamp read **2026.12.09-300** at 00:31 UTC.

Fence: production /api/public/totals captured immediately
before the push {creators: 543, totalFollowers: 57,588,166,
localFollowers: 19,621,660} and immediately after the deploy
landed — **identical, field for field**. (The count had moved
542 → 543 on an organic signup in the hour before the push;
nothing moved across the push itself.) No market state was
touched: the diff contains no market or counting code (diff
audit, section above), and the walk's bootstrap assertion
confirms zero markets live on this code.

Production note (unchanged from section 4): Paul's
already-seeded production Pattison record picks up
`hqCity: "Kamloops, BC"` on the next idempotent Admin
"Seed Pattison demo" click; until then its rail foot reads
"Partner" instead of the old wrong "Toronto, Canada". A live
production sign-in as Paul was left to the coordinator.
