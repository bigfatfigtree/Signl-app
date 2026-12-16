# Review — Build -423 (Instagram connect launch)

Two independent reviews, neither by the builder. Both verdicts: SHIP.

## Review 1 — full review of the functional diff (as "-422", pre-renumber)
Reviewer audited the full diff against origin/main 024ee3b (Build
-421) and confirmed each claim against the code:
- Router connect item exactly as specified; `profileCompletionFor`
  computes completion from required items only, so the item cannot
  gate; item absent when the Meta env is unconfigured; no OAuth,
  signup, or login code touched.
- Both Profile render sites swapped to panel-before-editor; a grep
  confirmed those are the only two creatorProfileHtml render sites.
- Founding-home cr_connect_ig idea gated on oauthConfigured &&
  !platformSync.instagram; button scrolls to the panel's real id.
  (Noted difference from the live-home cr_instagram idea: no
  localAudiencePct precondition and a distinct idea id. Broader
  prompt, consistent with intent, not a defect.)
- earnActionFor "connect" case present and routed by earnGo.
- LOADER RULE: store.get( count 619 before and after.
- Copy: no em/en dashes in added lines; plain words; "Synced mark" /
  "Verified mark" are the terms the existing panel and live-home copy
  already use.
- Suites re-run by the reviewer: verify-build422 (as numbered then)
  19/19; -420 and -421 failures stamp pins only; verify-platformconnect
  40/5 in BOTH the build tree and a pristine origin/main checkout,
  identical failure set (pre-existing).
- Independent local walk (own script, throwaway DB, dummy Meta env):
  17/17 checks, including the connect item in /api/auth/me with
  complete still true, instagram state "available", and the start
  route 302 with the correct callback and both scopes.
- Both builder screenshots read and confirmed to show what was claimed.
- Minor observation (not a blocker): the founding idea's scroll uses
  a fixed 700 ms setTimeout where the checklist path uses the
  retrying earnScrollWhenReady; the Profile body renders
  synchronously on tab switch and the rendered QA lands correctly.

## Review 2 — delta review after the renumber to -423
A parallel build (Admin Stats fix) shipped as -422 while this build
waited, so the launch build was renumbered and re-applied on top of
3f60f43. A second independent reviewer confirmed:
- The diff against the new origin/main is exactly the four functional
  changes + stamps + package.json wiring + the new verify script;
  +35/-12 across 5 files.
- The -422 Admin Stats fix is fully intact and untouched
  (statsSummaryBusinessesOk422 in the router freshness skip and
  serve guard; the loadAdminOverview244 client mirror guard).
- verify-build423: 19 passed, 0 failed. verify-build422 on the -423
  tree: 29 passed, 1 failed (its own stamp pin, supersession only),
  all -422 behavioral checks green.
- store.get( count still 619. Git status exactly the intended set.

## Not verified by either review (by design)
Production behavior with real Meta credentials and a real creator
completing the OAuth round trip. The local walks prove the server
lane, gating, and redirect contract; the production start-route
probe (BUILD-423-RESULT.md) proves the live redirect. The first
real creator connect is the remaining proof, and it needs a person.
