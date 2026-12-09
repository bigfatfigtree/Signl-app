# Build -295 (claims fix) proof — the last unmigrated "Claims today" producer

Follow-up to Build -294 (Jeff's Claims & signups section). Found by
-294's independent reviewer, confirmed in the -294 screenshots:
Admin Home's NEXT STEPS list printed its own "Claims today: 4
(Virginia Beach (Hampton Roads) 4)." on the walk fixture while
the grid card and the Claims & signups section on the same page
said 1.

> **Stamp / base note (read first):** the brief named base
> 698d861 (Build -294) and stamp 2026.12.09-295. While this build
> ran, a parallel crew shipped a DIFFERENT Build -295 to main
> (partner "Set login password", commits cdb39ee / e56e5e6 /
> 6547f31) and took stamp 2026.12.09-295 live. This fix is
> therefore based on current main 6547f31 (which already carries
> the -295 stamp — no stamp change in this build), and its proof
> lives in this `claims-fix/` subfolder so the other crew's
> -295 proof files are untouched. Their battery still passes
> whole after this build (verify-build294pw: 33 passed, 0
> failed).

## The fix (exactly the brief, nothing more)

1. Client (`public/app.js`, `adminSigItems`): the Claims today
   line no longer recounts the pending+decided slice by
   browser-local `isToday()` (no ET day, no approved|pending
   gate, no tester fence). When the summary adapter's
   `apps.claims294` block is present, the line's count =
   `apps.claims294.claimsToday` and its per-market breakdown
   renders from `apps.claims294.claimsTodayByMarket` (same
   format: top markets in parentheses; empty map → just the
   count; count 0 → no line, as before). The old slice recount
   survives ONLY as the pre-294-payload fallback, in an `else`
   branch, mirroring `adminSummaryCounts121`.
2. Server (`netlify/functions/lib/router.js`,
   `claimsSignups294`): the block now also returns
   `claimsTodayByMarket` — a market→count map incremented in
   the SAME single pass, same population (role=creator,
   !isTester, status approved|pending), same ET day bounds.
   Its values sum to `claimsToday` by construction (asserted
   in both batteries and the walk).
3. Nothing else changed: the -294 definition, the section, the
   grid card, sigdata, claimsByDay, demo partners all exactly
   as shipped. Diff = app.js (one block in adminSigItems),
   router.js (one block in claimsSignups294), plus the new
   battery and this proof.

## Battery results

- verify-build295 (new, extends -294): **49 passed, 0 failed.**
  Includes: -295 source pins; the -294 ET-boundary/DST/tester/
  rejected cases; `claimsTodayByMarket` = {Unlisted:1} on the
  unit fixture and {Virginia Beach:1} on the server fixture,
  summing to claimsToday both times; a client-unit run of the
  extracted `adminSigItems` on the poison fixture (pending +
  rejected + tester + decided records all "today" by browser
  day — the old recount's 4) asserting the line reads exactly
  "Claims today: 1 (Virginia Beach (Hampton Roads) 1).", the
  empty-map line reads "Claims today: 1.", claimsToday 0
  prints no line, and a pre-294 payload still falls back to
  the recount; fixture /api/public/totals == block totals;
  zero live markets.
- verify-build294 re-run: **36 passed, 2 failed — only its own
  -294 stamp pins** (BUILD_ID and shell stamp, both now -295),
  the allowed failures.
- verify-build294pw (the parallel crew's -295): **33 passed,
  0 failed** — their build is intact under this fix.

## Rendered walk (walk295.py, local fixture, Playwright)

**21 passed, 0 failed** at 1280 and 390. Same fixture family
as -294 (1 valid pending claim today + 1 rejected today + 1
tester today + older records; the poison that produced "4").
Three-surface agreement, read off the screenshots by the
builder:

- Grid card "CLAIMS TODAY": **1**
- Claims & signups section "Claims today": **1** (Signups
  today 1, Total claims 28, Total signups 28, Total
  followers 1,750,700)
- NEXT STEPS line: **"Claims today: 1 (Virginia Beach
  (Hampton Roads) 1)."** — was "Claims today: 4 (…4)." in -294.

Shots: shots/admin-home-claims-{1280,390}.png (full page),
shots/claims-section-{1280,390}.png, shots/next-steps-{1280,390}.png
(the line close-up), walk-results.json alongside. All visible
images asserted loaded (complete && naturalWidth>0).

## Fence (production)

- /api/public/totals BEFORE this deploy (2026-12-09 22:32Z,
  stamp -295 already live from the parallel build):
  {creators: 540, totalFollowers: 57437730, localFollowers:
  19545260} — identical to the -294 after-deploy reading.
- AFTER: see the deploy addendum below (filled in post-push).
- Markets live: 0 before; re-checked after.
- Live stamp: 2026.12.09-295 (already the live stamp; this
  build's push keeps it and is verified by curl after deploy).

## Deploy addendum

- Pushed to main: 39a28ce (fix) + 59572d3 (proof), on top of
  6547f31. Netlify auto-deployed.
- Live verification (2026-12-09 22:35Z): the served
  /app.js?v=2026.12.09-295 contains `claimsTodayByMarket`
  (the new client code is live, not just the stamp);
  X-Signl-Build: 2026.12.09-295.
- /api/public/totals AFTER: {creators: 540, totalFollowers:
  57437730, localFollowers: 19545260} — identical to BEFORE,
  zero drift.
- Markets live after: 0 of 65.
- Not verified by the builder: the production Admin Home
  render itself (needs an admin session, same as -294); the
  stored summary gains claimsTodayByMarket at its next
  scheduled refresh, and until then a summary without the map
  renders the line as count-only — never a wrong count.
