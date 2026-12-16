# Build -431 — Instagram demographics sync + unified audience-data section (Jeff's order, 2026-12-16)

## What shipped

### Piece 1 — Instagram demographics sync (server)
1. `netlify/functions/lib/platform-connect.js`
   - `parseInstagramGenderAgeDemographics(data)` (pure, exported):
     reads a `follower_demographics` insights response. The
     `total_value.breakdowns[]` branch finds the breakdown whose
     `dimension_keys` include both "gender" and "age" (indexes
     mapped from `dimension_keys`, order never assumed); counts
     convert to percentage shares of the summed total, rounded
     to 1 decimal. "F" is women, "M" is men; any other gender
     key (e.g. "U") and any unknown age band count toward the
     denominator only. The legacy `values[0].value` object is
     read in its flat "F.18-24" and nested `{F:{"18-24":n}}`
     forms; null when the total is <= 0 or no usable rows land.
   - `fetchInstagramAudienceDemographics(conn)`: mirrors the
     city lane (refresh when expired, one refresh + retry
     surfacing the first error's graphError) against
     `insights?metric=follower_demographics&period=lifetime&metric_type=total_value&breakdown=gender_age&timeframe=this_month`.
     Returns `{status:"ok", ageBands, gender}` | `"no_data"` |
     `"error"`. It does NOT write `conn.lastSyncStatus /
     lastSyncAt / lastSyncError` (the city lane owns those) and
     does NOT run the reach probe.
2. `netlify/functions/lib/audience-demographics.js`
   - `applyConnectedDemographics431(user, read, opts)`: cleans
     via `cleanAgeBands350` / `cleanGender350`; writes nothing
     and returns null when neither has data. Otherwise writes
     ONLY `creator.audienceDemographics` with source/platform
     "instagram", `capturedAt` = `confirmedAt` = the sync stamp,
     `shotId: null`, and the previous record's peak windows
     preserved. `confirmedAt` is set because for the connect
     lane the provider's own measured numbers are the
     confirmation; it is the freshness stamp the 45-day
     staleness window reads, and `publicDemographics350` stays
     the only outward surface.
3. `netlify/functions/lib/router.js`
   - `syncInstagramForConnection` only: the below_100 branch is
     byte-identical (no insights calls at all), the geo "error"
     path is unchanged (early return). In BOTH the geo no_data
     and geo ok branches, after `applyAudienceVerification`
     completes, the router-local `syncInstagramDemographics431`
     helper runs the demographics step on the record
     `applyAudienceVerification` just re-read and saved (NO new
     `store.get` — the router count stays 625), persists on
     "ok" with a stamped `updatedAt`, and logs
     `audience_demographics_updated` with `source:
     "sync:instagram"`. The sync's returned object gains a
     `demographics` field ("ok" | "no_data" | "error"); a
     demographics failure never changes the sync outcome.
     City-verification outcomes are unchanged.

### Piece 2 — Unified audience-data section (client)
- Both Profile render sites now call `audienceDataSection431()`
  instead of `audienceShotPanel327() + audienceDemographicsPanel350()`.
  The section is one panel ("Your audience data") with a
  `wsTabs` toggle: "Connect my accounts" / "Report it myself"
  (`audDataSeg431Go`); the default side is "report" when any
  audience/demographic shot is pending_confirm, else the
  remembered side or "connect".
- Connect side: `#aud431-rows`, filled by
  `loadConnectedAccounts()` from the SAME GET /me/platforms
  payload (no second fetch), rows for Instagram, Facebook,
  TikTok in that order (`aud431RowHtml`): state badge, account
  label + last-checked date, the existing Sync now / Disconnect
  / Connect handlers, and a per-platform "what it brought"
  line — Instagram: the city verification line plus the
  measured age/gender line (or the not-measured-yet line, with
  the under-100 wording on `below_minimum`); Facebook: the
  city line when the verification record is Facebook-sourced,
  else the plain every-sync line, plus "Facebook does not
  bring age and gender through this connection."; TikTok: the
  honest count-only line. Gate states reuse `caRowHtml`'s
  honest copy.
- Report side: the two existing panels, unchanged, EXCEPT a
  measured side renders as a grey card (`.aud431-greyed`,
  opacity .55, one new CSS rule in theme-v3.css): cities when
  `audienceVerification` has no note and >= 1 perMarket key,
  demographics when the record is Instagram-sourced with a
  `confirmedAt`. Grey cards carry the measured summary and
  "Already measured from your Instagram/Facebook. It updates
  on its own when your account syncs, so no screenshot is
  needed." — no upload button, no file input. A pending_confirm
  shot always wins over the grey card.
- Stamps 2026.12.16-431 in lib/build.js and public/index.html
  (6 spots). `verify-build431` wired into package.json and the
  verify chain tail.

## Suites
- verify-build431: **30 passed, 0 failed.** (Parser units for
  both dimension orderings + U/unknown-band denominator-only +
  legacy flat shape; full connect + sync landing demographics
  at the stub counts converted to % — ageBands 25-34 40 /
  18-24 30 / 35-44 15 / 45-54 10, gender women 65 / men 25 —
  with city verification verified and stated shares unchanged;
  the publicDemographics350 projection on the admin creator
  card; below-100 with zero insights calls and no demographics
  written; gender_age no_data leaving a pre-seeded
  screenshot-sourced record byte-identical; static pins.)
- verify-build403: 26 passed, 1 failed — supersession only
  (its own -411 stamp pin).
- verify-build350 (verify-build350-demographics): 44 passed,
  2 failed — supersession only: the "panels mounted beside
  each other" pin (the exact call-site string -431 replaces
  by design) and its stamp pin. (Its em-dash check initially
  tripped on the new section's copy; the copy was reworded to
  plain sentences and the check passes again.)
- verify-platformconnect: 40 passed, 5 failed — the IDENTICAL
  pre-existing failure set documented at Build -423 (Discover
  visibility + business-payload Synced-mark checks), untouched
  by this build.
- verify-build423: 16 passed, 3 failed — supersession only
  (two -423 stamp pins; the store.get count pin reads 619
  from its era — the count was already 625 on the -430 base
  and -431 adds zero).
- verify-build427: 53 passed, 3 failed — supersession only
  (two -427 stamp pins; the same store.get count pin, 623 in
  its era vs 625 pre-existing).

## Local rendered QA (Playwright, xmedium-qa chain, 390px)
`scripts/qa-build431.py` + `scripts/qa-build431-seed.mjs`:
**23 passed, 0 failed.** Screenshots in docs/qa-431/:
- maya-connect-390.png — Maya (Instagram connected, cities
  verified, demographics measured): toggle labels visible,
  Instagram row Connected with Sync now / Disconnect, the
  "Verified from Instagram in Virginia Beach" line and "Age
  and gender: measured from your Instagram, updated ..." line;
  Facebook "In review with Meta" and TikTok "Being prepared"
  gate badges.
- maya-report-390.png — both cards greyed (computed opacity
  .55 read back), measured summaries and "Already measured
  from your Instagram" notes, NO upload button anywhere in
  the section.
- emma-connect-390.png / emma-report-390.png — Emma (nothing
  connected or measured): Instagram available with a Connect
  button, honest gate badges; Report side renders both
  screenshot panels normally with their Upload buttons,
  nothing greyed.
- Every shot: broken-image sweep clean (every <img> complete
  && naturalWidth > 0) and no horizontal overflow at 390px.
  All four screenshots were read by the builder, not just
  asserted.

## Fixtures (all local-only, in throwaway file DBs; nothing on production)
- verify-build431: cr-431a (cr-431a@b431.dev, @demofixture431,
  1,200 followers), cr-431b (cr-431b@b431.dev,
  @smallfixture431, 50 followers), cr-431c (cr-431c@b431.dev,
  @nodatafixture431, pre-seeded screenshot demographics).
- QA seed: creator-431a (maya431@proof.test, @mayabites757,
  connected + measured), creator-431b (emma431@proof.test,
  @emmacoleeats, nothing).

## Unproven, honestly
- The real Meta Graph `gender_age` response is proven only
  against the local stub, whose shape mirrors the city lane's
  production-proven `total_value.breakdowns` shape. No real
  creator has connected and synced since this build, so the
  live response's exact dimension ordering is unverified
  (the parser is ordering-agnostic by construction and both
  orderings are unit-proven).
- The `demographics` field rides `syncInstagramForConnection`'s
  returned object, as specced; the POST
  /me/platforms/instagram/sync HTTP response does not forward
  it (that route's shape is unchanged), and the client's
  `igSyncNow` does not consume it.
- The Facebook-connected and TikTok-connected row variants of
  `aud431RowHtml` are code-reviewed but not screenshot-proven:
  both connect lanes are dark in the local QA environment
  (Facebook in review, TikTok unconfigured), so only their
  gate states rendered. The Instagram connected row and all
  gate rows are screenshot-proven.
- Not deployed, not pushed: local commit on branch build431
  only, per the brief.
