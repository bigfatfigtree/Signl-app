# Build -422 — Admin Stats blank cards fix (RESULT)

Jeff's order 2026-12-16 ("Admin stats - yes build it"), on the
2026-12-16 platform health check: Admin Stats > Overview >
Businesses "Signed up" card BLANK (Dec 15 + 16) and "Founding"
card BLANK (Dec 16; read 31 on Dec 15); Engagement "Saves" card
BLANK, recurring since 2026-12-12.

## Root cause

The Overview paints ONE stored summary record
(config:adminStatsSummary) served by GET /admin/stats-overview,
gated by a server completeness guard mirrored in the client
(loadAdminOverview244). Build -283 required creators +
businesses.approved; Build -340 completed the ENGAGEMENT
section (every field numeric). The rest of the BUSINESSES
section — signedUp, founding, active — was never required by
either guard, and the background refresh's 4-minute freshness
skip accepted the same partial record as fresh. A record
partial on exactly those fields was therefore certified
"ready" forever and never rebuilt: the flagged Businesses
cards are precisely the unguarded fields.

Second, values: Founding/Active were summed from the
adminMarketRows projection, whose per-market business counts
carry no tester exclusion — the band read 31 founding + 201
active against 27 real businesses on 2026-12-15 (tester and
fixture businesses counted). The cards could not show the
real counts Jeff's counts ruling requires.

## What changed (commit 203b139)

- router.js: new predicate statsSummaryBusinessesOk422
  (signedUp/approved/founding/active all finite numbers),
  required by BOTH the stats-overview serve guard and
  runAdminStatsSummary244's freshness skip. A partial record
  now counts as absent everywhere: the endpoint answers the
  honest preparing state and kicks a rebuild; the refresh
  rebuilds instead of skipping.
- router.js: the compute (refreshAdminStatsSummary244)
  coerces every Businesses and Engagement field to a finite
  number at write time — the stored record is always
  complete-shape.
- router.js: Founding/Active are counted in the compute's
  own user pass (business, approved, testers out, split by
  businessAccessState), the same pass as Signed up/Approved.
  founding + active == approved now holds by construction.
  The per-market table projection is untouched.
- public/app.js: the client mirror guard requires all four
  Businesses fields numeric before painting (the -340
  engagement literals intact on both sides).
- scripts/verify-build422.mjs: 30 checks, wired into
  package.json (script entry + verify chain).
- Stamps 2026.12.16-422 in lib/build.js and public/index.html
  (all 6 spots). LOADER RULE: router store.get( count
  unchanged at 619. No market flips, no copy changes, no
  other surfaces, no data changes.

## Suite counts (vs pristine -421 baselines)

- verify-build422: 30 passed / 0 failed (guard pins;
  behavioral counts incl. tester exclusion; partial-record
  refusal + rebuild proof; verbatim serve proof;
  extracted-renderer proof that Signed up / Founding / Saves
  paint non-empty values for healthy, live-shape and
  adversarial payloads).
- verify-build244 29/3, verify-build283 22/3,
  verify-build340 29/1, verify-build385 20/1,
  verify-build364 58/3 — all identical to pristine baselines
  (same failure names; stamp pins and pre-existing items).
- verify-build421 48/2 — the 2 failures are exactly its -421
  stamp pins, the standard supersession.

## Independent review

Separate reviewer agent: PASS. Diff audit clean (exactly the
five items above, nothing extra), guard logic audited (no
bypass serve path for the record), recount proven consistent,
all suites re-run on both trees with matching numbers,
break-it attempts (missing business sub-object, weird
status/accessState, NaN yields) all land safe. See
REVIEW-422.md.

## Live deploy proof

- Pushed 024ee3b..203b139 to origin/main; Netlify deployed.
- Production shell stamp: window.__SIGNL_BUILD__ =
  "2026.12.16-422"; API x-signl-build header =
  "2026.12.16-422" (both read live via headless Chromium
  through the QA relay, 2026-12-16 ~10:24 ET).
- The live client's loadAdminOverview244 source carries the
  -422 all-four-fields Businesses guard (read from the
  production page itself).
- The live -422 renderer, exercised in the production page
  with test payloads, paints Businesses Signed up, Founding
  and Engagement Saves with non-empty values in every case
  (Saves paints an explicit "0" when no tracked post carries
  a saves figure — the honest live state, matching the sum
  Campaign Reports implies).

## Still unproven (needs Jeff's admin session)

The one check no agent here can run: opening Admin Stats >
Overview in Jeff's signed-in admin session and reading the
three cards against the real production payload. The stored
record is rewritten by the background refresh on its */5
schedule with the -422 compute, so Founding/Active take
their real (tester-free) values on the first refresh after
deploy; if a load ever catches a partial record it now shows
the preparing state and self-heals instead of painting
blank cards. Tomorrow's 08:50 ET platform health walk (or a
manual look by Jeff) is the confirming read.
