# Build -293 proof — Pattison Media all-Canada demo partner

Stamp: 2026.12.09-293 · Base: 4ea4055 (origin/main, live stamp 2026.12.09-292) ·
Worktree: ~/workspace/signl-app-build293 (branch build293).

## 1. What was built

Server (netlify/functions/lib/router.js, additive):
- New DEMO_SCENARIOS entry, code "demo-pattison": partnerName
  "Pattison Media", contactName "Paul Kaye", login email
  pk@pattisonmedia.com, sharePct 65, currency CAD, country Canada,
  dealLabel "Pattison Media partner deal (sample)", accent #C8102E.
  Email note: Paul's address in his email header is
  PK@pattisonmedia.com; the app lowercases emails on create and
  handleLogin lowercases the lookup key, so the stored login email
  is the lowercase form, exactly like every other scenario email.
  The battery proves sign-in with the header-case spelling
  "PK@pattisonmedia.com" works through that lowercase lookup.
- PARTNER_DEMO_PATTISON_CODE / PARTNER_DEMO_PATTISON_EMAIL
  constants beside the demo-ca pair; ensureDemoPartnerPattison
  binds the scenario to the generic ensureDemoScenario seeder
  (tester fence + signupSource "partner-demo-pattison" on every
  seeded record, @sample.signl.demo emails, sample:true on
  offers/bookings/posts), so demo records stay out of
  /api/public/totals (fence asserted byte-identical pre/post).
- The sample deal is written by demoScenarioDeal, unchanged: the
  deal record's terms carry attributionScope "market_wide",
  partnerPct 65, currency CAD, all eight markets live. The battery
  reads the stored deal record and pins those terms, and the walk
  asserts the rendered deal card prints exactly: "Your share
  applies to every Magpie subscription in your markets, including
  businesses that sign up directly." on Home and Wallet.
- Route: POST /api/admin/partners/demo-pattison, mirroring
  demo-ca. Idempotent through the ensureDemoScenario backfill path
  (second seed: created:false, record counts stable, one deal).

Client (public/app.js):
- Admin → Partners: "Seed Pattison demo" button +
  seedDemoPartnerPattison() beside the Canada demo control, with a
  plain explainer (login email, Forgot password path, tester fence).
- The -292 nit fixed: the partner Home line "Platform wide, N
  creators have signed up with Magpie." now renders only when
  platformCreators > 0. Behaviour at a real value is unchanged
  (walk phase 2 proves the line returns, reading "Platform wide,
  1 creators have signed up with Magpie.", once one real creator
  exists in the fixture store).

## 2. The seeded math (asserted by the battery, not hardcoded)

- 135 paying businesses, CA$55,095 monthly gross, partner share
  65% = CA$35,811.75/mo, accrued to date CA$131,808.95 in the walk
  fixture (multi-month ramp; production value depends on seed
  date, same shape).
- Per-market monthly gross (share = 65% of gross):

  | Market | Paying | Gross/mo | Share/mo | Creators (approved + pending) | Sellers | Campaigns |
  |---|---|---|---|---|---|---|
  | Toronto | 36 | CA$14,944 | CA$9,713.60 | 72 + 5 | 4 | 6 |
  | Montreal | 25 | CA$11,245 | CA$7,309.25 | 55 + 4 | 3 | 4 |
  | Vancouver | 27 | CA$10,893 | CA$7,080.45 | 48 + 3 | 3 | 4 |
  | Calgary | 16 | CA$6,214 | CA$4,039.10 | 26 + 3 | 2 | 2 |
  | Edmonton | 12 | CA$4,468 | CA$2,904.20 | 21 + 2 | 2 | 2 |
  | Winnipeg | 8 | CA$3,142 | CA$2,042.30 | 14 + 2 | 2 | 2 |
  | Victoria | 6 | CA$1,884 | CA$1,224.60 | 12 + 1 | 1 | 1 |
  | Kelowna | 5 | CA$2,305 | CA$1,498.25 | 10 + 1 | 1 | 1 |
  | Total | 135 | CA$55,095 | CA$35,811.75 | 258 + 21 | 18 | 22 |

- Channels: sellers CA$43,155/mo, inbound/direct credited to the
  partner CA$11,940/mo (sum = gross). Every market carries its own
  inbound bucket. Plan mix: 87 Self-Service, 33 Growth, 15 Managed
  (CA$279 / CA$489 / CA$979 book).
- 153 businesses total (18 pipeline), 279 creators, 22 completed
  campaigns with counted reach, 10 plan upgrades with planHistory
  (Toronto x2, Montreal x2, plus the six mirrored demo-ca ones),
  one chain: True North Coffee Group across Toronto, Montreal and
  Vancouver (first seller business of each market).

## 3. Market-wide co-tenancy (read this before seeding production)

Both Canada demo deals are market_wide (the -292 deal standard:
a market_wide deal credits the partner on EVERY subscription in
its markets). demo-ca and demo-pattison share six markets, so
when BOTH are seeded in one store, each console also counts the
other scenario's businesses in the shared markets. The battery
pins the exact co-tenancy totals: demo-ca reads CA$57,812/mo
(its own 28,906 + Pattison's mirrored 28,906) and Pattison reads
CA$84,001/mo (its own 55,095 + demo-ca's 28,906). Toronto and
Montreal are Pattison-only markets and stay exact under
co-tenancy (asserted). In the real world one partner owns a
market exclusively, so whole-market crediting is the correct
engine behaviour; this only matters because two fictional Canada
partners overlap. If Jeff wants Paul's demo to read the clean
55,095 in production, demo-ca's shared-market records are the
overlap (removing any record is Jeff's call under the
no-deletion rule; nothing was removed here).

## 4. Battery results

- verify-build293 (new): 67 passed, 0 failed. Covers: source
  pins; counts fence (/api/public/totals and /api/verify/counts
  identical before/after the Pattison seed, after the original
  demo seed, and after the demo-ca seed); idempotency; stored
  deal terms (market_wide, 65%, CAD, 8 markets, sample label);
  no plaintext password field on the partner record;
  send-signin-link → reset → login loop at Paul's email
  (including the header-case spelling); the full seeded math of
  §2 (gross, share, per-market, channels, stages, campaigns,
  upgrades, chain, territory scope, platformCreators fence);
  original USD demo unchanged ($226.85 share-only); the §3
  co-tenancy pins; bootstrap has no live market.
- verify-build292: 52 passed, 2 failed — only its own -292 stamp
  pins (expected on any stamp bump).
- verify-build291: 47 passed, 3 failed — its own -291 stamp pins
  plus the sourced_only pin superseded by -292's market_wide
  correction. Pre-existing.
- verify-partner: 41 passed, 1 failed ("partner A QR for an
  assigned market returns 200") — identical on the -292 baseline
  tree (the QR endpoint cannot run in the local fixture, per the
  -292 README). Pre-existing.

## 5. Rendered QA (walk293.py, this proof's shots/)

Fixture walk as Paul Kaye through the real routes (seed →
sign-in link → reset → login): 98 passed, 0 failed
(walk-results.json). Home, Wallet, Sales, Markets, Businesses at
1280 and 390; Toronto market profile, seller book, business
detail and Marketing at 1280; phase 2 for the Platform wide line.
Every screenshot was read by the builder. Highlights: Home and
Wallet carry 135 paying / CA$55,095.00 / CA$35,811.75 / 279
creators with the deal card printing the all-revenue sentence and
no Platform wide line; Markets shows all eight cards with exact
figures; Toronto profile shows CA$14,944.00 revenue, CA$9,713.60
share, 36 paying, 6 campaign visits, 138.1k counted reach, 72
approved + 5 pending creators; the True North Coffee, Queen West
business detail shows its completed campaign and the ROI line
"Counted reach so far: 14.3k views on 1 post, against a plan cost
of CA$279 a month."; Sales at 390 walks all eight market teams
with inbound rows and reconciling totals. Every visible image
asserted loaded on every screen.

Thin spots, stated plainly:
- Toronto and Montreal market cards and the Toronto profile hero
  render the blue-to-green gradient fallback: the markets292
  photo pack shipped in -292 covers only the six demo-ca markets.
  It reads as a designed gradient, not a broken image (the walk's
  image assertions pass), but there is no Toronto or Montreal
  photo.
- The Marketing tab QR caption reads "Creator claim link for
  Vancouver" for this partner too: the -292 Marketing build
  generates the QR from the partner's Vancouver claim link by
  design, and that generic path was not changed here.

## 6. Production finish

Deploy is the push to origin main. Production seeding needs a
signed-in admin browser session (the -291 runbook path), so it is
NOT done by this build: Brenda runs Admin → Partners → "Seed
Pattison demo" once, then (to give Paul his login) Admin →
Partners → the Pattison Media card → send-signin-link; the
set-password link lands at pk@pattisonmedia.com and Paul signs in
with Forgot password semantics from there. No password was set or
exposed by the seeder (random temp hash only).

Pre-seed production fence values, captured by the builder via
curl on 2026-12-09 before the -293 deploy:
- /api/public/totals: {"creators":537,"totalFollowers":57346106,
  "localFollowers":19529717,"method":"per-platform",
  "asOf":"2026-12-09T21:24:07.444Z"}
- /api/bootstrap: 65 markets, zero live.
After Brenda seeds, the reviewer re-captures both: totals must be
identical (asOf aside, organic drift aside) and the bootstrap
must still show zero live markets. Read §3 first: if demo-ca is
already seeded in production, Paul's console will show the
co-tenancy totals in the six shared markets, with Toronto and
Montreal exact.
