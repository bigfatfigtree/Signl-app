# Build -283 — diagnosis (2026-12-08 platform health check fixes)

Worktree: ~/workspace/signl-app-build283, branch build-283-fixes, base origin/main 2f19bc8 (Build -282).
Repro method: local dev server (scripts/dev-server.mjs) with SIGNL_TEST_ALLOW_BUSINESS="" (markets
genuinely not live, as production), seeded fixtures: born-active business in Richmond (unlaunched),
legacy founding business (DB-edited accessState), approved creator, booking + post with engagement
(views 1200, likes 90, comments 12, shares 5, saves 7), stats summary computed via
runAdminStatsSummary244. Rendered walks: Playwright (~/workspace/xmedium-qa chain), content asserted,
never just screenshotted.

## Defect 1 — Business Visits blank
REPRODUCED. Born-active business, Richmond not live: GET /api/bookings -> 403 (market gate).
Client loadMyVisits: the -281 founding guard keys on isFoundingBusiness (accessState !== "active");
a born-active business (auto-approved since 2026-12-02) fails the guard, fires the fetch, and the
catch paints ONLY `<div class="error-box">…gate text…</div>` — no heading, no explained state.
Rendered walk (pre-fix): tab body was exactly the raw gate sentence. -281's QA seeded only a legacy
founding business ("Repro Bistro"), never the born-active shape — its own reviewer noted the exact
production blank was never reproduced locally.
FIX (public/app.js): businessPreLaunch(u) — business, non-national, own market not live per the
bootstrap launch map (state.boot.launch.marketLive[u.market], the signal loadCampaignSetup already
reads; business payloads carry no founding block — foundingSummary is creator-only server-side) —
joins the founding condition in loadMyVisits, its catch block, and renderBusinessDash routing.

## Defect 2 — Business Messages heading + blank body
REPRODUCED, same root cause: GET /api/messages -> 403; loadThreads catch paints
wsHead("Conversations") + the raw gate error. The founding explained state never renders.
FIX: same businessPreLaunch condition in loadThreads, its catch block, and the dash routing.

## Defect 3 — Admin Stats: Businesses "Approved" + Engagement "Saves" blank
Server compute (computeAdminStatsOverview244) and client render (adminOverviewHtml244:
astFull(b.approved || 0), astFull(e.saves || 0)) are both CORRECT for a well-formed summary —
proven locally: with a computed summary the cards render Approved 2, Saves 7.
The hole: GET /admin/stats-overview's serve guard checked only `rec.creators` + a parseable
computedAt. A partial stored record (missing businesses/engagement sections) therefore served
as "ready" forever, and exactly those sections' cards rendered as labels with no values.
FIX (router.js): the guard now requires the full section shape (businesses.approved and
engagement.saves numeric; activity and revenue objects present); a partial record counts as
absent → { preparing: true } + refresh kicked, and the background refresh rebuilds the record
whole. Client mirror (loadAdminOverview244): a "ready" payload missing those sections is
treated as preparing and retried (dIncomplete283).

## Defect 4 — Business Wallet header "Growth $599/mo" vs plan card $349/mo
REPRODUCED EXACTLY. planName/planPriceMonthly are baked into the business record at signup
(router.js register: planName = `${plan.name} ${symbol}${plan.priceMonthly}/mo`). A record
created under the retired $299/$599/$999 book stores "Growth $599/mo" / 599; renderPlanTab's
"Current plan" line prints the stored string while the plan cards render the current book
($349). Walked locally with a poisoned fixture record: header read "Current plan: Growth
$599/mo", Growth card $349/mo. The plan book itself is correct (verified in markets.js PLANS
and in the live bootstrap payload).
FIX (router.js publicUser): every business payload re-derives planName / planPriceMonthly /
planMinMonths from the current book via planInBook(plan id, record currency). The stored
record is NOT rewritten (suite asserts the stored string survives). National accounts (no
plan) are excluded. Note: the only other "599" on the Wallet tab is the Managed card's
legitimate first-month price ($699 − $100 founding credit), from the locked book — not the
defect and not retired pricing.

## Defect 5 — Admin Social: Facebook + LinkedIn follower counts "—"
DIAGNOSED, NO CODE CHANGE (honest-report item). GET /admin/social builds each channel's
follower series ONLY from `socialmetric:` store records; the client's latestFollowers138
reads the last series entry, else renders "—" with the explanation "no count on file yet —
counts come from the daily account check, typed in below". The only seed is a one-time
Instagram import (socialmetric:instagram:2026-11-06, 1,016 followers, in
socialEnsureSeeded138). There is NO automated follower source for any platform in the app —
Instagram's count is manual/import too. Facebook and LinkedIn simply have no record on file,
so there is nothing to wire them to. No number was invented. To put counts on file, an admin
types them in via the existing Admin Social form (POST /admin/social/metrics).

## Local proof (pre-deploy)
- scripts/verify-build283.mjs: 25/25 (gate unchanged 403s; payload plan re-derived 599→349,
  stored record untouched; partial stats summary → preparing, full summary → ready with
  numeric Approved/Saves; social series empty for FB/LI, present for IG import).
- Rendered walk (Playwright, fixed code, seeded fixtures): 21/21 content assertions —
  bizA Visits heading + "Visits open when Richmond opens", Messages heading + "Messages open
  with your first campaign", no raw gate text; Wallet "Current plan: Growth $349/mo", no
  "Growth $599", no "$599/mo"; bizB (legacy founding) unchanged; Admin Stats Approved 2 /
  Saves 7 rendered; Admin Social FB/LI dash + honest line, IG 1,016.
- Regressions: verify-build281 30/30, verify-build282 37/37, verify-business 96/96,
  verify-build244 31 passed / 1 failed — the one failure ("build stamp >= 2026.11.21-244…")
  also fails on pristine origin/main (pre-existing, not a -283 regression).

## Deploy + live verification (2026-12-08)
- Independent reviewer verdict: SHIP (see REVIEW-283-RESULTS.md).
- Commit c553b2e on main (Netlify auto-deploy from push; the Netlify deploy
  id is not retrievable — the account's Netlify API token is expired).
- Live stamp verified after deploy: shell __SIGNL_BUILD__ = 2026.12.08-283
  and API header X-Signl-Build: 2026.12.08-283.
- Live bootstrap: launch.marketLive shows ZERO markets live (no flip);
  plan book 199/349/699; served app.js?v=2026.12.08-283 contains the -283
  code (businessPreLaunch / launchMap283 / dIncomplete283).
- HONEST LABEL: the authenticated live walk (business preview Visits +
  Messages, Admin Stats, Business Wallet, Admin Social) was NOT re-walked
  live by the builder — no admin session is available outside Jeff's
  browser. Those surfaces are proven by the local rendered walk (21/21
  content assertions) on production-shaped fixtures (born-active business,
  unlaunched market, legacy $599 record, computed stats summary) plus the
  verify suites; the daily 08:50 platform health check re-walks the same
  surfaces live as admin and is the production confirmation.
