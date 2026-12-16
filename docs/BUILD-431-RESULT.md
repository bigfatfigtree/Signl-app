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

---

## Addition (Jeff, Dec 16 16:18 ET): weekly staggered re-sync

Ordered after the main build shipped its record: the daily
automatic pass no longer re-syncs every connected account
every day. It re-syncs each connection on a weekly cadence
anchored on that connection's own `lastSyncAt`.

### Mechanism

- `syncAllConnectedAudiences(opts)` in
  `netlify/functions/lib/router.js` now takes `{ force }`.
  A participating connection (youtube / instagram / tiktok /
  facebook platconn records only — self-reported numbers are
  never walked, unchanged) is DUE when it has no
  `conn.lastSyncAt`, when the stamp does not parse, or when
  `now - Date.parse(conn.lastSyncAt) >= 7 days`
  (`AUDIENCE_RESYNC_WEEK_MS`). Not-due connections are
  skipped with NO provider call. No new stored fields, and
  the pass still does its single existing
  `store.list("platconn:")` read (LOADER RULE held; the
  static pin on the router's `store.get(` count, 625, still
  passes).
- Because every lane stamps `lastSyncAt` on its attempts
  (audit below), each profile comes due about seven days
  after its last sync, and profiles spread across the week
  by their connect dates and manual syncs. Manual Sync now
  (POST /me/platforms/:platform/sync) is untouched and
  stamps `lastSyncAt`, so it resets the weekly clock.
- Cost story, also stated in the code comment at the change
  site: provider reads are free; the scarce resources are
  Meta/TikTok rate limits and our own function time, so at
  thousands of profiles the daily automatic traffic is
  roughly connections/7 per day, spread by anchor dates,
  instead of every profile every day.
- A failing or rate-limited connection is still counted in
  the per-connection try/catch and never throws out of the
  pass; nothing about the pass surfaces to the creator.

### Per-lane lastSyncAt stamping audit (load-bearing)

Verified by reading every sync path in
`netlify/functions/lib/platform-connect.js` and the router's
per-platform sync functions:

- **YouTube** — `fetchYouTubeSubscriberCount` stamps
  `lastSyncAt` (and saves the connection) on EVERY outcome:
  ok, hidden subscriber count, no channel returned (error),
  and the catch-all error path. No gap.
- **TikTok** — `fetchTikTokFollowerCount` stamps on every
  outcome: ok, missing/unparseable follower count (error),
  no user returned (error), and the catch-all error path.
  No gap.
- **Instagram** — the geography fetch
  `fetchInstagramAudienceCities` stamps on every outcome:
  ok, no_data, and error (including the reach-probe
  fallback, which stamps either no_data or error). The
  below-100 branch of `syncInstagramForConnection` stamps
  explicitly before saving. The demographics fetch
  (`fetchInstagramAudienceDemographics`, the -431 step)
  deliberately stamps NOTHING — the city lane owns those
  fields, and it always runs after the city lane in the
  same pass, so the stamp is already fresh. **GAP:** the
  router lane's early-error paths stamp nothing: when the
  profile fetch / token refresh throws, when the profile
  comes back null, or when the creator record is missing,
  `syncInstagramForConnection` returns
  `{ ok: false, status: "error" }` without touching
  `lastSyncAt`. Effect on rhythm: such a connection stays
  due and is retried on the NEXT daily pass (quietly, in
  the summary counts only) instead of deferring a week —
  a faster retry for a hard failure, never a blast, since
  it is one connection per day at most.
- **Facebook** — the geography fetch
  `fetchFacebookAudienceCities` stamps on every outcome
  (ok, no_data, error), and the below-100 branch of
  `syncFacebookForConnection` stamps explicitly. **GAP:**
  the router lane's early paths stamp nothing: no Page
  selected (`no_page`), the Page-list fetch / token
  refresh throwing (error), an empty Page list
  (`no_page`), or a missing creator record (error) all
  return without a stamp. Same rhythm effect as Instagram:
  the connection stays due and retries on the next daily
  pass, quietly.

### Summary shape change

Additive only. `runMetricsSync` passes the audience summary
through untouched (`out.audience`), and no other consumer
reads its fields, so the pass now returns
`{ providers, connections, due, synced, failed, deferred }`
— `connections`, `synced`, and `failed` keep their exact
prior meaning, `due` counts the connections attempted this
pass (`due === synced + failed`), and `deferred` counts
the participating connections skipped by the weekly check.

### Force escape hatch

POST /api/admin/metrics/sync with JSON body
`{"force": true}` syncs every connection regardless of
due-ness. Auth is unchanged (admin session or
x-signl-sweep-token). The handler parses the body with the
router's existing `parseBody` (missing/invalid body →
`{}`, so force stays false), and the scheduled function
`netlify/functions/metrics-sync.mjs` still posts `{}`, so
the daily clock stays due-filtered.

### New verify assertions

`scripts/verify-build431.mjs` gains a "Weekly staggered
re-sync (addition)" section (TikTok stub seam; connections
seeded directly as platconn records): (a) a connection
whose lastSyncAt is 1 day old is deferred — the stub
receives no call for it, the summary counts it deferred,
and its record is byte-untouched; (b) an 8-day-old
connection syncs and the fresh count lands; (c) a
lastSyncAt-null connection syncs; (d) `{"force": true}`
syncs the 1-day-old connection too, with deferred = 0;
(e) an erroring connection is counted failed while the
pass completes and the other connections still sync;
(f) a creator with no connections keeps a byte-identical
record across the pass. Whole suite: **38 passed, 0
failed** (30/0 before the addition, +8 new assertions).

### Regressions

- verify-build403: 26 passed / 1 failed — identical to the
  pristine e92bcfd baseline (the one failure is the stale
  build-stamp pin, supersession-only).
- verify-build350: 44 passed / 2 failed — identical to
  baseline (stale stamp pin + the -351 panel pin,
  supersession-only).
- verify-platformconnect: 36 passed / 9 failed, vs 40 / 5
  on the pristine baseline. The 5 baseline failures are
  unchanged. The 4 NEW failures are one cascade from the
  ordered behavior change itself: that suite's fixture
  manually syncs a YouTube connection (stamping lastSyncAt
  = now) and then expects the daily walk to re-sync it
  minutes later to a new stub count. Under the weekly
  cadence the walk correctly defers it, so "metrics sync
  ran the audience walk and synced the connection", "the
  daily walk moved the stack count to 6000", and the two
  downstream assertions built on that count ("a stale
  profile save cannot overwrite the synced count",
  "disconnect keeps the last synced count") fail. This is
  the blast pattern Jeff's order replaces, not a defect in
  the addition; the suite's walk section needs its fixture
  re-anchored (an old lastSyncAt, or a {"force": true}
  walk) when it is next touched. Flagged here rather than
  silently edited, since the brief scoped edits to
  verify-build431.

## Addition 2 (Jeff, Dec 16 ~16:40 ET, from the live Facebook connect diagnosis): Facebook scopes trimmed

Jeff's Meta portal shows pages_show_list and pages_read_engagement as "Ready for testing" for the Facebook app, but read_insights does not exist in the app's permission list at all. Requesting it made Facebook reject the whole OAuth dialog with "Invalid Scopes", blocking Facebook connect entirely (Jeff hit this live, after the earlier App Domains red herring was ruled out).

Change: FACEBOOK_SCOPES in netlify/functions/lib/platform-connect.js is now "pages_show_list,pages_read_engagement" (read_insights dropped), with the full story commented at the constant, plus a matching one-line correction in the router's Facebook lane comment. Nothing else changed: connect, the Page list, Page selection and follower counts all work on the two granted permissions. The read_insights-powered geography lane (fetchFacebookAudienceCities, page_follows_city) already degrades to its plain no_data/error states when insights cannot be read, so Facebook city verification simply stays dark until read_insights is added to the app in the portal; restoring the scope then is a one-line change.

Verify: verify-build404's two scope pins were updated to assert exactly the two granted scopes and the absence of read_insights (both pins, including the "exactly the three scopes" count pin, now assert the two-scope URL); the suite reads 28 passed / 2 failed, identical to its pristine-base result — the 2 failures are its pre-existing supersession pins (router store.get count from the -404 era, the -411 stamp pin). verify-build431 still 38/0; verify-platformconnect unchanged at 36/9 (same classified set as the addition-1 review).

## Addition 3 (Jeff, Dec 16 ~16:45 ET): Facebook connect gated to Jeff's test path

Jeff's ruling: the Facebook connect button showed as a working button on every creator's profile but fails for them (Meta Advanced Access for pages_show_list + pages_read_engagement not yet granted), and a button that fails is worse than one labeled honestly.

What shipped: one server-side gate in netlify/functions/lib/platform-connect.js, facebookConnectOpenFor(user, viewAs), driven by the flag FACEBOOK_CONNECT_PUBLIC (false). The gate is open only when the flag is on, when the session is the admin creator preview (viewAs marker), or when the account is Jeff's own (wjrimmer@gmail.com). The documented verify-only endpoint seams (FACEBOOK_AUTH_URL / FACEBOOK_GRAPH_BASE, unset in production) also open it, so the verify suites exercise the open path against their local stubs; production never sets them. THE FLIP: when Meta grants Advanced Access, set FACEBOOK_CONNECT_PUBLIC = true, one line, and every creator gets the live button.

Surfaces: publicStates now reports the Facebook row as "coming_soon" for a gated creator (configured but not connected; unconfigured still "in_review", connected still "connected"), and all three profile surfaces render that state with no button: the unified section row (badge "Coming soon" + plain note), the Connected accounts hub row, and the follower-count note. The start route enforces the same gate server-side: a gated creator hitting /api/me/platforms/facebook/start directly is bounced to ?fb=comingsoon (with a matching plain notice in fbNoticeHtml) and no OAuth state is minted.

Verify: verify-build431 extended with a behavioral section (suite now 44 passed / 0 failed): with Facebook creds present and no endpoint seams, a plain creator's payload state is coming_soon and their start bounces to ?fb=comingsoon with no Meta URL; Jeff's account gets state available and a start that lands on the real dialog carrying exactly the two granted scopes (addition 2 proven in the same assertion). Neighbors: verify-build404 holds its 28/2 baseline (its stub seams open the gate for its flow), verify-platformconnect unchanged (36/9, same classified set; its Facebook state check expects in_review with no FB creds configured, which the gate preserves), verify-build403 26/1, verify-build350 back to 44/2 after this commit also removed em dashes that additions 2 and 3 had introduced into code comments (the -350 suite's no-em-dash pin caught them; additions now add zero em dashes).
