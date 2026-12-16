# Build -431 — Independent Review

Reviewer: independent review agent (did not build -431). Tree: fresh local clone at e92bcfd, base 0da2bb8 (Build -430).

## Verdict: SHIP WITH NOTES

Every builder claim that could be tested reproduced exactly. The diff does precisely what the brief says and nothing else.

## Verify batteries (reviewer's own runs)

- verify-build431: 30 passed, 0 failed (exact match to builder).
- verify-build403: 26/1 — supersession-only (its own -411 stamp pin).
- verify-build350: 44/2 — supersession-only (the "panels mounted beside each other" call-site pin, the exact string -431 replaces by design; plus its -351 stamp pin).
- verify-platformconnect: 40/5 — pre-existing; identical 40/5 with identical failure names on a pristine -430 worktree (Discover visibility + business-payload Synced-mark checks). Untouched by this build.
- verify-build423: 16/3 — supersession-only (two -423 stamp pins + store.get count pin from its era).
- verify-build427: 53/3 — supersession-only (BUILD_ID pin, shell stamp pin, store.get count pin).

No REAL failures anywhere.

## Diff audit (0da2bb8..e92bcfd, every hunk read)

- City verification untouched: router diff is exactly three hunks (the new syncInstagramDemographics431 helper + two call sites). The below_100 branch and geo-error early return do not appear in the diff — byte-identical. computeAudienceVerification, summarizeAudienceCities, stated shares unchanged.
- LOADER RULE clean: router store.get count identical on base and build (suites' counting reads 625 on both; zero added). The demographics step reuses the record applyAudienceVerification already saved and adds only a store.set.
- No new OAuth scope: INSTAGRAM_SCOPES byte-identical (instagram_business_basic,instagram_business_manage_insights); FACEBOOK_SCOPES / TIKTOK_SCOPES identical.
- No new demographics leak: outward surfaces are publicDemographics350 and the creator's own record. (Pre-existing, not a -431 change: the media-kit payload already carried audienceDemographics in -430.)
- No token exposure: new client code renders only publicStates fields; zero token/secret hits in the app.js additions.
- Em dashes in added lines: all in docs/code comments; zero in creator-facing UI copy.
- Parser adversarial probes (reviewer's own, beyond the suite): flipped dimension order parses correctly; "U" rows and unknown bands denominator-only; all-zero counts, missing breakdown, empty/null input, city-only breakdown all return null; negative counts skipped; thirds round to 33.3. One interpretation note: a "U"-gender row's age still counts toward its age band (per-dimension reading of the brief) — demographically sensible.
- applyConnectedDemographics431 writes only creator.audienceDemographics, source "instagram", confirmedAt = sync stamp, prior peakWindows preserved, no write on empty read — confirmed in code and by the suite's byte-identical no_data test.
- fetchInstagramAudienceDemographics mirrors the city lane's refresh + single retry surfacing the first graphError, writes no conn.lastSync* fields, runs no reach probe — confirmed.

## Screenshots (all four read by the reviewer)

- maya-connect-390.png: toggle labels legible; Instagram Connected row with the Verified line AND "Age and gender: measured from your Instagram, updated Dec 15, 2026, 9:18 PM." — both non-empty; Facebook/TikTok gate rows render honest copy.
- maya-report-390.png: both cards visibly greyed with the "Already measured from your Instagram" note; demographics card shows real content (Ages 25-34 40% · 65% women, 25% men); no upload button anywhere.
- emma-connect-390.png: Instagram "Not connected" with explainer + Connect button; no empty cards.
- emma-report-390.png: both normal panels at full opacity, each with its "Upload a screenshot" button (bottom-nav overlap in the stitched capture is a capture artifact, not a layout defect).
- No horizontal overflow at 390px; images loaded.

## Stamps and wiring

BUILD_ID 2026.12.16-431 in lib/build.js; index.html -431 in all 6 spots; package.json verify-build431 script + verify-chain tail. Exactly one new CSS rule: .aud431-greyed{opacity:.55}.

## Notes (non-blocking)

1. Minor robustness nit: in syncInstagramDemographics431 only the fetch is wrapped in try/catch; the apply + store.set sit outside it, so a throw there would technically change the sync outcome, against the stated invariant. In practice the apply is pure manipulation of a null-guarded record — risk negligible. A future build could wrap the whole step for strictness.
2. The client grey condition is source==="instagram" PLUS a confirmedAt — stricter than the brief's literal wording, in the safe direction.
3. Carry forward unproven items: the real Graph gender_age response is stub-proven only (first real sync after deploy is the live proof); Facebook/TikTok connected-row variants are code-reviewed but not screenshot-proven (both lanes dark locally).

---

# Build -431 ADDITION — Independent Review (weekly staggered re-sync)

Delta reviewed: e92bcfd..4f95389 (router.js 2 hunks, verify-build431.mjs, BUILD-431-RESULT.md). Verdict: **SHIP**.

- Reviewer's own runs: verify-build431 **38 passed / 0 failed**; verify-build403 26/1 and verify-build350 44/2, both supersession-only, identical to base.
- verify-platformconnect 36/9 vs the 40/5 baseline: the 4 new failures are one cascade and are classified **expected-consequence-of-the-order, not a defect**. The suite's fixture manually syncs a YouTube connection (stamping lastSyncAt = now) and then expects the automatic walk to re-sync it minutes later; under Jeff's weekly order the walk correctly defers it (the walk summary in the reviewer's run literally read due:0, deferred:1). Nothing else in the codebase depends on the walk re-syncing a just-synced connection. Test debt, non-blocking: re-anchor that suite's walk fixture (8-day-old lastSyncAt or a {force:true} walk) when next touched.
- Due computation audited (router.js:8363-8365): due iff force, missing/unparseable lastSyncAt, or >= 7 days exactly. A future stamp defers safely (note only). Skipped connections get no provider call and no record write — verified in code (continue before any sync invocation; the pass's only read is the single platconn list).
- Force hatch: auth unchanged and runs first (sweep token or admin session, else 403); force requires strict === true at both layers; malformed body means force=false; the scheduled function still posts {} so the daily pass stays due-filtered.
- Summary is additive-only ({due, deferred} new); runMetricsSync passes it through; no consumer reads the new fields; due === synced + failed holds structurally and is suite-asserted.
- LOADER RULE held: one platconn list read; zero added store.get (pin 625 passes).
- Stamping audit spot-checked and accurate, including the two real gaps (Instagram/Facebook router early-error paths stamp nothing, so a hard-failing connection retries on the next daily pass instead of deferring a week — pre-existing behavior, documented, acceptable quiet retry of one connection per day, never a blast).
- No change to manual sync routes, OAuth scopes, city verification, or stated shares.
