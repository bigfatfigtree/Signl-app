# Build -291 proof — Canada demo partner scenario (Demo Media Group — Canada)

Stamp: 2026.12.09-291 · Base: ae9f8ee (origin/main, live stamp 2026.12.09-290) ·
Worktree: ~/workspace/signl-app-build291 (branch build-291). Not merged, not
deployed — the coordinator ships after independent review.

## 1. Diagnosis (checkpoint 1, as reported before building)

- Earnings engine, two paths in partnerSummary: (a) deal path — when the
  partner has an accruing deal (status signed/live + terms), earnings come
  from dealBreakdown over subRevenueByBizMonth, which accrues Recorded
  revenue monthly at planPriceMonthly from the subscription start
  (subscription.createdAt/startedAt, else planSelectedAt/createdAt) through
  the current month; (b) share-only path — one month of planPriceMonthly
  summed over attributed businesses with subscription.status active. The
  original demo partner has no deal, so it sits on (b) ($349 × 65% =
  $226.85, proven unchanged below). A multi-month Wallet therefore
  REQUIRES the deal path: the Canada seed writes a sample deal.
- Territory trap found in diagnosis and designed around: a signed/live
  MARKET-WIDE deal territory-stamps real sign-ups in its markets to the
  partner (router, registration territory branch). The sample deal is
  attributionScope "sourced_only" (stamps nothing), exclusivity "none",
  and every seeded business carries partnerId = the demo partner (the
  sourced_only breakdown counts exactly those records). Real sign-up
  behavior is unchanged.
- Canadian book (markets.js CAD_PLANS): Self-Service CA$279, Growth
  CA$489, Managed CA$979. Top tier name is "Managed".
- Existing demo fence: seed users tester:true + signupSource
  partner-<code> + @sample.signl.demo emails + sample:true on
  offers/bookings/posts; the demo partner's own summary is the one
  surface that reads its testers. The Canada seed mirrors it exactly.
- Sign-in link flow (12:14 addition): POST /admin/users/:id/send-signin-link
  exists (Build -67) — it issues a password-reset token and emails the
  account's OWN address a ?reset= link (partner co-brand applied);
  POST /auth/reset sets the password; login then lands in the partner
  console. Requirements on the record: email index entry, a password
  hash (random temp is fine), not-deleted. The demo-ca seed writes all
  of these (email: index set beside the user record, exactly like the
  original demo). Proven end to end in verify-build291 (TEST_MODE
  devResetToken loop) — NO change to the machinery was needed.
  Production lookup key: the partner's email,
  jeff+partnerdemoca@magpielocal.com (or code "demo-ca" in the Admin
  partners list); the send route takes the user id.
- Victoria and Kelowna are NOT markets in markets.js (the app has 65).
  They ride the demo partner's record only (partner.markets + record
  market fields + deal terms markets are plain names; currency is
  stamped CAD on every seeded business record, which currencyOfBusiness
  honors first). They appear in every partner-console breakdown. They
  are not added to MARKETS, so the launch map stays 65 markets, zero
  live. Caveat: an Admin PATCH of this partner's markets through the
  standard editor would reject the two names (validPartnerMarkets);
  nobody needs to patch the demo record.
- Upgrade history (expansion item 3): displayable from seeded fields
  alone — business.startedPlanName + business.planHistory ride the
  record; partnerSummary's businesses list now carries startedPlanName
  (additive field), and the Businesses row renders "Started on
  Self-Service, now on Growth". No tier-mix fallback needed.
- previewTargets126 (Admin home preview tab) picks the earliest-created
  demo partner; in production that stays the original Demo Media Group
  (seeded October). The per-partner preview door works for demo-ca
  (proven in the battery).

## 2. What was built

Server (netlify/functions/lib/router.js, additive except one line, §4):
- DEMO_SCENARIOS: a declarative scenario config array (partner
  identity, per-market volumes: seller roster, seller/inbound tier
  mixes, pipeline, creators, campaigns; upgrades list; chain group)
  + DEMO_SCENARIO_PLANS (the CAD book). ensureDemoScenario(actorId,
  scenario) is the generic seeder; ensureDemoPartnerCanada binds the
  Canada config. A future variant is a new config entry + seed call.
- ensureDemoPartnerCanada: partner record (name "Demo Media Group —
  Canada", code demo-ca, email jeff+partnerdemoca@magpielocal.com,
  random temp password, markets [Vancouver, Calgary, Edmonton,
  Winnipeg, Victoria, Kelowna], sharePct 65, status active, brand
  accent #006AFC, partner.demo true) + a live sample deal (65%, CAD,
  sourced_only, markets live from the first of the month four months
  ago, activation waived) + idempotent backfill path (share, missing
  deal, partnerId and subscription-start repairs on its own records).
- Seed volumes (all tester:true, signupSource partner-demo-ca):
  85 businesses — 74 subscribed (seller-attributed 56, inbound 18),
  11 pipeline; 143 creators — 131 approved, 12 pending; 12 completed
  campaigns with posts (views/likes/comments/shares + snapshots), at
  least one per market; 6 plan upgrades with planHistory; one chain
  (Northlight Coffee Group) buying in Vancouver, Calgary, Edmonton.
  Subscription starts staggered across the past 4 months (dates
  clamped to today), so Recorded revenue ramps month by month.
- partnerSummary additions, demo-gated (null/absent for real
  partners): sales (per-market seller buckets + inbound bucket +
  totals, computed from the records' demoSeller/demoChannel stamps
  and the partner's own share), activity (kind-balanced recent feed
  from the attributed records), marketMoney (per-market current-month
  gross/share + accrued, read off the partner's own deal breakdown).
  businesses.list gains seller/channel/groupName/startedPlanName
  (absent on real records).
- Route: POST /admin/partners/demo-ca, mirroring /admin/partners/demo.

Client (public/app.js):
- Admin → Partners: "Seed Canada demo" button + seedDemoPartnerCanada()
  beside the existing demo control (backstop path; the primary
  production path is seed once, then send-signin-link).
- New Sales tab (partnerSalesHtml): GA-style stat band (paying
  businesses, revenue/mo, share/mo, sellers), then one card per
  market team — seller rows (signed, subscribed, revenue/mo,
  share/mo, leads in progress), the "Inbound / direct, credited to
  you" row, and a market-total row. Reachable in one tap from the
  Home sales card ("Open the sales view"), from the rail (demo
  partners), and from the Menu ("Sales team"). The locked partner
  bottom bar is untouched (Home / Wallet / Maggie / Links / Menu).
- Home: sales team card + Recent activity panel (signings, approvals,
  completions, upgrades) when the payload carries them.
- Wallet: "By market" rows + "By channel" split (seller vs inbound,
  existing .lbar119 gradient bars) when the payload carries them.
- Markets tiles: per-market subscription + share line. Businesses
  rows: upgrade line, group line, seller / inbound line.
- Three new keys in the shared -290 info system (sales291,
  channels291, upgrades291); detail lives behind the (i) popovers.

## 3. The seeded math (asserted by the battery, not hardcoded)

- Monthly gross CA$28,906 across 74 paying businesses; partner share
  65% = CA$18,788.90/mo; accrued total CA$69,347.85 in the walk
  fixture (multi-month ramp; production value depends on seed date,
  same shape).
- Per-market monthly gross: Vancouver 10,893 · Calgary 6,214 ·
  Edmonton 4,468 · Winnipeg 3,142 · Victoria 1,884 · Kelowna 2,305.
- Channels: sellers CA$22,344/mo · inbound CA$6,562/mo (sum = gross).
- Current tier mix: 51 Self-Service, 16 Growth, 7 Managed (six
  businesses started on Self-Service and upgraded into those tiers).

## 4. Diff audit

git diff --stat against ae9f8ee:

    netlify/functions/lib/build.js  |   2 +-  (stamp)
    netlify/functions/lib/router.js | 412 ++++- (scenario config +
                                      seeder + summary read models +
                                      one-line fix below)
    public/app.js                   | 112 ++++- (Sales view, Home /
                                      Wallet / Markets / Businesses
                                      additions, Admin seed button,
                                      3 info keys, nav entries)
    public/index.html               |  10 +-  (stamp x5 spots)
    scripts/verify-build291.mjs     | new
    docs/build-291-proof/           | new (this proof)

store.js sha256: 34ef76c3d7df914bd13a257621f8770c1ad9a7f25324499d185878a5e85c1f67
— byte-identical to the -290 baseline.

ONE non-additive line, flagged loudly per instructions:
ensureDemoPartner's existing-partner lookup now also requires
partner.code === PARTNER_DEMO_CODE. Without it, once ANY second demo
partner exists, the original seed route returns the wrong partner and
the original Demo Media Group can never seed (the battery caught
exactly this: POST /admin/partners/demo returned demo-ca). With the
original demo alone (today's production state) the lookup matches
the identical record as before; behavior for the existing demo is
unchanged, and the battery proves it seeds and earns exactly as
before ($226.85 share-only).

No other real-partner logic touched: partner creation, earnings for
non-demo partners, and counts are byte-identical paths; the new
summary fields are computed only for partner.demo records carrying
the seed stamps.

## 5. Battery results

- verify-build291 (new): 50 passed, 0 failed. Covers: source pins;
  counts fence — /api/public/totals and /api/verify/counts identical
  before/after demo-ca seed AND after the original demo seed (asOf
  timestamp aside); idempotency (second seed: created:false, record
  counts stable, exactly one deal); partners list shows demo-ca;
  preview door + view session reads the demo-ca summary;
  send-signin-link → reset → login → summary loop; the full seeded
  math of §3 (gross, share, per-market, channels, stages, campaigns,
  upgrades, chain); original demo intact; bootstrap has no live
  market.
- verify-build285: 59 passed, 6 failed — identical to the -290
  baseline failure set (2 stamp pins + 4 content pins superseded by
  Jeff's -290 Phase 2 pattern).
- verify-build289: 27 pass, 3 fail — its own -289 stamp pins (baseline).
- verify-build288: 40 pass, 3 fail — stamp pins (baseline).
- verify-build290: 26 pass, 2 fail — its own -290 stamp pins only.
- verify-build213: 37 passed, 3 failed — identical to baseline.
- verify-build137: 40 passed, 1 failed — identical to baseline.
- verify-partner: 42 passed, 0 failed.
- verify-navparity: 30 passed, 4 failed — identical to baseline
  (the Sales destination is carried in rail, hamburger, and
  PARTNER_TABS consistently).
- verify-shell: 80 passed, 1 failed — identical to baseline.

## 6. Rendered QA (walk291.py, this proof's shots/)

Fixture walk through the real routes (seed → sign-in link → reset →
login), every partner tab at 390px and 1280px: 83/83 checks passed
(walk-results.json). Every visible <img> asserted loaded on every
tab. Screenshots were READ: Sales (stat band + six market teams,
seller / inbound / total rows, all figures matching §3), Home
(sales card, kind-balanced activity feed, no future dates), Wallet
(65% band, deal panel with CA$69,347.85 accrued to date, By market,
By channel with gradient split bars), Markets (six markets with
money lines), Businesses (upgrade + chain lines after Show all),
Performance (12 offers / 12 visits / 12 posts, 195.2k day-7 views).
Home "Creators 0" in the fixture is honest (the fixture store holds
no real creators; production reads the real platform total).

## 7. Production finish (for the coordinator / reviewer)

1. Deploy, then POST /admin/partners/demo-ca once (Admin → Partners
   "Seed Canada demo" button is the same call).
2. POST /admin/users/<demo-ca-user-id>/send-signin-link — find the
   id by email jeff+partnerdemoca@magpielocal.com in the Admin
   partners list response (code "demo-ca"). The set-password link
   lands in Jeff's Gmail; after he sets a password, the account
   signs into the partner console directly (no preview door needed).
3. Post-seed production checks for the reviewer: /api/public/totals
   and /api/verify/counts identical to pre-seed values; bootstrap
   launch map 65 markets, zero live.

## 8. Punch list

1. Victoria / Kelowna are demo-record market names, not app markets
   (see §1 caveat). Making them real markets is a separate founder
   call; the demo does not need it.
2. Performance's /me/stats block counts "deals finished" by its own
   engine rules (7 in the fixture) while the summary performance
   block counts 12 completed visits; both are pre-existing engine
   surfaces reading the same records, unchanged by this build.
3. The Wallet headline band prints "$" for CAD (the app's standing
   symbol rule: only GBP gets its own symbol). The -291 panels label
   amounts CA$ explicitly. A currency-symbol pass for CAD/NZD is a
   separate cosmetic call for Jeff.

## Live addendum (2026-12-09, coordinator, post-deploy)
- Deploy: main fast-forwarded ae9f8ee -> c8ede23 (git push origin build-291:main). Live shell stamp confirmed **2026.12.09-291** on app.magpielocal.com (poll: -290 at first check, -291 on the next).
- Live bootstrap: **65 markets, zero live.**
- PRE-SEED production baselines (2026-12-09 17:43 UTC, before any production demo-ca seed):
  - /api/public/totals: creators 531, totalFollowers 57,212,588, localFollowers 19,445,087.
  - /api/verify/counts totals: creatorsSignedUp 531, totalFollowers 57,212,588, localFollowers 19,444,909 (the two endpoints have always differed slightly on localFollowers; compare like-for-like after seeding, and attribute any small delta to organic signups, which were moving 530 -> 531 during this window; a jump on the order of the demo roster would be the fence-failure tell).
- PRODUCTION FINISH STILL OWED (needs the signed-in admin session; admin POST routes accept no token): (1) POST /api/admin/partners/demo-ca to seed in production; (2) POST /api/admin/users/<demo-ca user id>/send-signin-link (lookup by email jeff+partnerdemoca@magpielocal.com) so Jeff gets the set-password email; (3) re-check both totals endpoints against the baselines above.
