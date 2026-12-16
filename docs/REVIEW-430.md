# Build -430 — Independent Review

**Verdict: SHIP.**

Reviewer: independent agent (did not build -430). Reviewed 2026-12-16
against the shipped commits: app `3a61f92e` + record `c972675a` on
origin/main over -429 (`62b19df3`); site `872acdf3` over `849ba8a7`.
No code changed by this review.

## A. Diff audit — clean

App `git diff 62b19df3..3a61f92e`: exactly 7 files, +532/−26 —
`lib/build.js` (stamp -430), `lib/markets.js` (Tampa restoration,
Sarasota entry, MARKET_STATES, MARKET_COORDS, comments),
`lib/router.js` (refile430 pass + the `/api/verify/counts`
diagnostic read + export), `package.json` (verify chain +
`verify-build430` script entry), `public/index.html` (6 stamps),
`scripts/verify-build430.mjs` (new), `scripts/verify-markets.mjs`
(roster pin 87→88). NOTHING else: no Manila entry change (the only
"Manila" diff lines are comments stating it is untouched), no
live-flag change (no `marketLive`/live lines in the diff), no
unrelated edits.

Site `872acdf3` vs parent `849ba8a7`: exactly 4 files —
`markets/sarasota.html` (new), `cities.html` (Sarasota anchor +
card after Tampa), `sitemap.xml` (one entry, lastmod 2026-12-16),
`llms.txt` (one line). Nothing else.

## B. Suites the reviewer ran personally (shipped tree)

- **verify-build430: 85 passed, 0 failed** — matches the record.
- verify-build425: **62 passed, 21 failed** — identical count to the
  record; every failure is one of the documented supersessions
  (stamps, store.get pin 621→625, roster 87→88, Tampa 25→21 towns,
  resolver pins now resolving to Sarasota, the refile425 Sarasota
  seed now filing to Sarasota, bootstrap 87→88 pins).
- verify-markets: **34 passed, 1 failed** — the one failure
  ("admin roster counts group the legacy and canonical claims
  under Virginia Beach") is IDENTICAL on a pristine -429 base
  worktree run by this reviewer the same day (34/1 there too):
  pre-existing, not introduced by -430. The 88-market roster pin
  passes.
- verify-cityresolver: **39 passed, 5 failed** — IDENTICAL on the
  pristine -429 base worktree (39/5, same failures: Arlington
  ambiguity shape, legacy-suggestion pins). Pre-existing baseline,
  no new failures.

## C. Tampa byte-check — identical

Programmatic comparison of the shipped Tampa `cities` array
against `fc50dbe`'s (pre--425): **identical, 21 towns**, same order.
The four -425 towns (Sarasota, Bradenton, Venice, North Port) and
the -425 fold comment are gone. Sarasota's shipped list matches
the ordered exact 16 towns; entry shape is the standard US shape
(id `sarasota`, label "Sarasota, Florida", no currency fields);
MARKET_STATES sarasota `["FL"]`; MARKET_COORDS "Sarasota"
`[27.3364, -82.5307]`; roster 88.

## D. LOADER RULE — compliant

- The refile430 invocation sits inside `preamble202`
  (`const preamble202 = Promise.all([...])`, consumed only as
  `preamble202.catch(() => {})` at router.js:36313) as a
  fire-and-forget async IIFE — never awaited on the request path.
- The pass itself: claim-before-scan on `config:refile430`
  (10-minute crashed-claim takeover), ONE batched `allUsers()`
  list, writes only for filed records. No serial per-key scan.
- Router `store.get(` count: **623 on the -429 base → 625
  shipped** — exactly the two sanctioned reads (the refile430
  claim read + the checker-surface diagnostic read in
  `handleVerifyCounts`).

## E. Live state (production, reviewer's own reads, 2026-12-16)

- `GET https://app.magpielocal.com/api/bootstrap` (public): **88
  markets**; Tampa exactly the 21 pre--425 towns; Sarasota present
  immediately after Tampa with the exact 16 towns and label
  "Sarasota, Florida"; `launch.marketLive` **88 entries, ZERO
  true** — no market is live.
- `GET https://magpielocal.com/markets/sarasota.html`: **200**,
  LISTED framing only — "Founding sign-ups are open", FAQ "Is
  Magpie live in Sarasota yet?" answered pre-launch ("The market
  is pre-launch: offers begin when the market opens"). No
  live/launch claim for Sarasota.
- `GET /api/verify/counts` (token from
  `~/.config/signl-verify-token` as `x-signl-verify-token`):
  the builder had named this read unproven (no token in their
  workspace); with the token it reads 200 and CLOSES the item.
  First polls (~12:50 ET) showed `refile430: null` — the pass's
  claim/in-flight window. The diagnostic then landed:
  `refile430 = { ranAt: 2026-12-16T17:50:51.975Z, build: 430,
  scanned: 8, filed: 1, filedFromTampa: 1, filedFromUnlisted: 0,
  skippedOtherMarket: 7, records: [{ userId:
  08b4f171-6452-424c-a733-2ca731c28fbc, role: creator, city:
  Sarasota, market: Sarasota, from: Tampa }] }` — **Tylerkarol1
  filed Tampa → Sarasota on production.** Clean post-filing
  counts read: Sarasota creatorsApproved **1** / creatorsListed
  **1** (2,543 followers — Tylerkarol1 is an approved creator, so
  Sarasota creatorsPending is 0), Tampa creatorsApproved dropped
  **7 → 6** in step, **Manila creatorsPending still 1**
  (itscholotolentino / Pasig untouched), `agree: true`.

## F. Break-it attempts — all hold

Reviewer's own `resolveTypedCity` probes on the shipped code:

- `"Sarasota, TX"` → `status: "none"` (also bare `"Sarasota"` with
  a TX state hint → `"none"`): the state veto works; a Texas
  Sarasota can never file into the Florida market.
- Bare `"Englewood"` → `ambiguous` (Sarasota + Denver), as
  designed; `"Englewood, CO"` → unique Denver; `"Englewood, FL"`
  → unique Sarasota.
- A Tampa record typed "Tampa" can never be moved by the pass:
  the filter scans only records whose market is "Tampa" or the
  unlisted sentinel, then files ONLY when the typed city resolves
  uniquely to "Sarasota"; `"Tampa"` resolves uniquely to Tampa, so
  it lands in `skippedOtherMarket` and is never written. Proven in
  code and by the suite's seeded E2E (verify-build430 85/0: the
  genuine Tampa seed, the Manila seed and the nowhere-city seed
  are all left unfiled; the production pass's own diagnostic
  agrees — 7 of 8 scanned Tampa/unlisted records were
  skippedOtherMarket, only Tylerkarol1 moved).

## Defects

None found. One transient observation, not a defect: the
refile430 diagnostic read `null` during the pass's first
claim/in-flight window (~12:50 ET) and landed complete at
17:50:51Z with the filing recorded — the claim-before-scan design
working as intended.

**SHIP.**
