# Build -294 proof — Admin "Claims & signups" section + ONE claims definition

Stamp: 2026.12.09-294 · Commit: caa8de5 (on main) · Base: 2948f96
(Build -293, live stamp 2026.12.09-293) · Worktree:
~/workspace/signl-app-build294 (branch build294).

## 1. The corrected definition (Jeff's diagnostic, 2026-12-09)

There is NO separate claim object in this app. A claim that
passes validation creates the creator record in the same request
— **the claim IS the signup**. The phantom "57" came from
mismatched surfaces: server claims counts bucketed by UTC day
(rolls over 19:00 ET), and the Admin Home card recounting a
slice that was NOT tester-filtered by browser-local day.

THE one definition, now on every claims surface:

> **Claims = creators (tester records excluded) with status
> approved or pending — the /api/public/totals population.
> "Today" = the America/New_York calendar day, computed from
> real instants. Claims today and signups today are the same
> number by construction, and total claims = total signups.**

No counter is sourced from the event log.

## 2. What was built

Server (netlify/functions/lib/router.js):
- `claimsSignups294(users, nowMs)` + `etDayBounds294` /
  `etDateStr294` / `etMidnightUtc294`: ET day bounds from Intl
  (offset read at a guess, refined once — DST days measure 23h
  spring / 25h fall, asserted). One pass over the user list the
  summary already holds; totals come from
  `localFollowersByPlatform` verbatim — traced 2026-12-09: the
  GET /api/public/totals handler calls localFollowersByPlatform,
  NOT platformTotals126, so the block can never disagree with
  the public band.
- The block rides the Admin Home summary in BOTH compute paths:
  `refreshAdminHomeSummary212` (per-admin slice, scoped list)
  and the -213 cold-path fallback, and GET /admin/home-summary
  serves it as `claims294`. A pre-294 stored summary has no
  block; the client pings the refresh and re-checks on the
  preparing path's cadence until it lands (≤ one refresh cycle).
- Console grounding line (sparse admin facts): claimsToday now
  reads `claimsSignups294(all).claimsToday` (was: UTC string
  prefix, all statuses, no tester fence).
- Admin Stats `claimsByDay` (refreshAdminStatsSummary244):
  day keys are now the last 30 ET calendar dates and records
  bucket by `etDateStr294(createdAt)` over the ONE population
  (was: UTC date slice, all statuses). The series' today row
  now equals Claims today everywhere else. Approvals rows still
  read the day rollups by their date label (unchanged).

Server (netlify/functions/lib/sigdata.js):
- `buildAdminFacts` claimsToday adopts the same definition
  (ET-day bounds mirrored in sigdata, realCreators already
  carries the tester fence; approved|pending gate added). Sig /
  Maggie admin grounding, the facts lines and the Maggie
  `platform_overview` tool all read this field — one number.

Client (public/app.js, public/theme-v3.css):
- `adminHome288Html`: a "Claims & signups" section directly
  below the ah288 grid, in the ah288 card system (pure white,
  Inter). Five cells:
  - Claims today — "creators who claimed their spot today"
  - Signups today — "creators who signed up today"
  - Total claims — "spots claimed, all time"
  - Total signups — "creators signed up, all time"
  - Total followers — FULL number via toLocaleString("en-US")
    (the app's fmtNum compacts past 1,000 — 57.4M — so it is
    deliberately NOT used here), sub-line "N local followers"
    (also full).
  Section head note: "Claiming a spot is signing up, so claims
  and signups are the same count."
- The grid's existing "Claims today" card now reads the same
  block: `adminSummaryCounts121` prefers `apps.claims294`
  (ridden through `homeSummaryAdapters212`); the old slice
  recount survives only for pre-294 payloads.

## 3. Battery results

- verify-build294 (new): **38 passed, 0 failed.** Source pins;
  ET bounds (Dec 9 ET = 05:00Z→05:00Z); the brief's boundary
  cases (2026-12-09T00:30Z = Dec 8 19:30 ET — not today;
  04:30Z = Dec 8 23:30 ET — not today; 05:30Z = Dec 9 00:30 ET
  — today); the UTC≠ET fixture (02:00Z = 21:00 ET previous day
  counts as ET-yesterday); a rejected record today counts
  NOWHERE; a tester record today is excluded everywhere;
  claimsToday === signupsToday and totalClaims === totalSignups
  by construction; DST 23h/25h days; **sigdata claimsToday ===
  claimsSignups294 claimsToday === the home-summary block on
  the same fixture** (unit + live fixture server); fixture
  /api/public/totals === block totals exactly; bootstrap has
  zero live markets.
- verify-build293: 65 passed, 2 failed — only its own -293
  stamp pins (expected on any stamp bump). The demo partners
  (demo-ca, demo-pattison, Demo Media Group) are untouched:
  no seeding code changed and their battery passes whole.
- verify-sig: crashes identically on the -293 baseline tree
  (pre-existing `sigNextStepsText218` harness issue) — not a
  -294 regression.

## 4. Fence proof (production)

- /api/public/totals BEFORE deploy (17:07 ET):
  {creators: 540, totalFollowers: 57437730, localFollowers:
  19545260, method: "per-platform"}.
- /api/public/totals AFTER deploy (17:16 ET): identical —
  {540, 57437730, 19545260}. Zero drift, no step-change.
- Markets live: 0 before and after (65 markets listed, none
  live), read from /api/bootstrap both times.
- Live stamp after deploy: X-Signl-Build: 2026.12.09-294
  (curl header on /api/bootstrap).

## 5. Rendered QA (route taken, stated plainly)

Production admin auth is not available to the builder, so QA
took the brief's second route: the LOCAL fixture build with
realistic data (walk294.py, Playwright, channel="chromium",
direct to the local dev server — the relay chain is only
needed for production egress), plus the live payload checks in
§4. **18 passed, 0 failed** at 1280 and 390:
- The section renders directly below the grid; all five cells
  equal the /api/admin/home-summary claims294 block exactly,
  and the grid's Claims today card equals the section's.
- Fixture numbers as rendered: Claims today **1**, Signups
  today **1**, Total claims **28**, Total signups **28**,
  Total followers **1,750,700** (sub-line "625,250 local
  followers") — over a fixture of 28 signed-up creators
  (25 older + 3 recent), 1 rejected-today and 1 tester-today
  record correctly invisible.
- Cells non-empty, no overflow, visible images loaded.
- Shots: shots/admin-home-claims-{1280,390}.png (full page),
  shots/claims-section-{1280,390}.png (section close-up),
  walk-results.json alongside.

NOT verified by the builder: the production Admin Home render
itself and the production claims294 values (need an admin
session). Production expectation on the corrected definition,
from Jeff's diagnostic: ~25 claims today (Dec 9 ET) against the
live total of 540 signups — the reviewer / Brenda can read the
exact five on the live Admin Home once the stored summary's
next refresh lands (≤5 min after deploy).

## 6. Follow-ups / residuals

- sigdata's `signups7d` and `bizToday` still use their old
  bases (7-day rolling window / UTC-day businesses) — they are
  not claims-today surfaces and were left surgical per the
  corrected brief.
- signupsByDay288 (the Home chart series) still buckets by UTC
  day over the signed-up population; it is a cumulative totals
  chart, not a claims surface — untouched.
- The stored Admin Home summary gains claims294 at its next
  scheduled refresh; until then the fallback path and the
  client's re-check loop cover it.
