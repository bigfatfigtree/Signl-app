# Build -430 — Result

**Sarasota stands as its own market (correction of Build -425).** Shipped
2026-12-16. App build commit `3a61f92e` on origin/main over Build -429
(`62b19df3`); site commit `872acdf3` on the signl site repo over `849ba8a7`.
This doc is the record commit on top of `3a61f92e`.

## Renumber (coordinator ruling)

The build was built and locally proven as -428 (commit `9b3d8081` on the
-427 base `ebc7aa53`). While it was in flight, Build -428 (Partner Viewer
registry, `2c9c5bab` + record `4d12dff3`) and Build -429 (`62b19df3`) landed
on origin/main, so it shipped as **-430**. The rename was mechanical, in the
build's own changes only:

- stamps `2026.12.16-428` → `2026.12.16-430` (lib/build.js BUILD_ID + all 6
  public/index.html spots);
- `scripts/verify-build428.mjs` → `scripts/verify-build430.mjs` (file name,
  internal references, fixture ids/handles);
- refile428 → **refile430**: `maybeRefileNewMarkets430` /
  `runRefileNewMarkets430`, keys `config:refile430` / `config:diag430`,
  `/api/verify/counts` diagnostic field `refile430`,
  `marketResolvedFrom` / event `via` = `refile_loader430`, diag `build: 430`;
- build-number comments in markets.js / router.js / verify-markets.mjs;
- package.json verify chain + script entry → `verify-build430`.

Rebase onto origin/main head `62b19df3` (live head at rebase time, re-fetched
2026-12-16). Conflicts were ONLY the expected classes: stamps (build.js,
index.html) and package.json (chain + script entries; resolved keeping
-428's and -429's entries and appending -430). markets.js merged clean;
router.js auto-merged — the -428/-429 Partner Viewer registry regions and
the refile430 regions are disjoint, both kept (registry rows for
ilovemanchester and themanc present alongside the refile430 pass). No
conflict touched the Sarasota / Tampa / refile logic.

Loader count re-measured on the new base: origin/main router `store.get(`
occurrences = **623**; with the refile430 pass = **625** (exactly the 2
sanctioned reads: the claim read + the checker-surface diagnostic read).
The verify-build430 pin is 625 as measured.

## What the build does (unchanged from the -428-proven design)

- markets.js: Tampa restored byte-identical to its pre--425 form (21 towns);
  new market **Sarasota** directly after Tampa, id `sarasota`, label
  "Sarasota, Florida", standard US shape, the exact 16 towns: Sarasota,
  Bradenton, Venice, North Port, Lakewood Ranch, Siesta Key, Longboat Key,
  Palmetto, Englewood, Osprey, Nokomis, Ellenton, Parrish, Anna Maria,
  Holmes Beach, Bradenton Beach. MARKET_STATES sarasota ["FL"];
  MARKET_COORDS "Sarasota" [27.3364, -82.5307]. Sarasota is LISTED, not live.
- router.js: flag-gated one-time refile430 pass (exact-shape sibling of
  refile425: claim-before-scan, fire-and-forget off the request path, one
  batched list read, writes for filed records only). It scans records whose
  market is "Tampa" OR the unlisted sentinel and files ONLY those whose
  typed city resolves uniquely to "Sarasota"; the diagnostic records each
  filing's from-market (filedFromTampa / filedFromUnlisted).
- Manila and every other market untouched. No market made live. No deletions.

## Suite results (on the rebased -430 tree)

- **verify-build430: 85 passed, 0 failed** (full run: stamps, roster shape,
  Tampa 21-town byte restoration, Sarasota 16-town exact list, resolver
  behavior incl. the Englewood FL/CO tie, refile430 behavior against seeded
  records — Tampa-filed Sarasota seed and unlisted Bradenton seed both filed
  to Sarasota with from-markets recorded; genuine Tampa, Manila and
  nowhere-city seeds left unfiled; counts rows for Sarasota/Manila/Tampa).
- verify-markets: **34 passed, 1 failed** — the 1 failure ("admin roster
  counts group the legacy and canonical claims under Virginia Beach") is
  IDENTICAL on the pristine origin/main (-429) base run the same day
  (34/1 there too): pre-existing, not introduced by this build. The updated
  88-market roster pin passes.
- Regression spot-runs — every failure is a documented supersession
  (changed-content pins of older suites), recorded exactly:
  - verify-build425: **62 passed, 21 failed** — all 21 are the intended
    reversal of -425's Sarasota content + renumber pins: BUILD_ID stamp,
    shell stamp, store.get pin (621 → 625), roster 87 → 88, US markets
    39 → 40, Tampa "25 towns" pin (now 21), Tampa-overlap pin, 7 resolver
    pins (Sarasota / Sarasota, FL / Sarasota, Florida / Bradenton / Venice /
    North Port now resolve uniquely to Sarasota, not Tampa), the
    refile-diagnostic key-list pin, bootstrap 87-markets pin, bootstrap
    Tampa-city-list pin, marketLive 87-entries pin, the refile425 seeded
    filing (its Sarasota seed now files to Sarasota, not Tampa), the Tampa
    counts-row pin, and the typed-city-signup-to-Tampa pin.
  - verify-build426: **46/3** — 2 stamp pins + store.get pin (623 → 625).
  - verify-build427: **53/3** — 2 stamp pins + store.get pin (623 → 625).
  - verify-build428 (Partner Viewer): **9/6** — 2 stamp pins, store.get pin,
    and 3 registry pins superseded by Build -429 itself (237 → 238 entries,
    Partners 170 → 171, registry hash) plus the -430 loader delta.
  - verify-build429: **12/3** — 2 stamp pins + store.get pin (623 → 625).

## Site

Commit `872acdf3` "Build -430 (site): Sarasota market page + wiring,
following the Build -425 Manila pattern", rebased clean onto site origin
head `849ba8a7` and pushed (verified by re-fetch: origin/main =
`872acdf3`). Contents: `markets/sarasota.html` (from the manila.html
template, LISTED framing only, FAQ schema == visible FAQ, claim links
src=markets-sarasota, hero miami-beach-palms-towers.jpg), cities.html
Sarasota card after Tampa + anchor link, sitemap.xml entry (lastmod
2026-12-16), llms.txt line. Rendered QA passed pre-ship by the previous
builder (390px + desktop, screenshots read, 0 errors;
~/workspace/b428-scratch/).

## Live proof (production, 2026-12-16, after Netlify deploy)

- App shell: all **6 stamps read `2026.12.16-430`**, no other build stamp
  present (~/workspace/b430-proof/shell-live.html).
- API: `X-Signl-Build: 2026.12.16-430` response header.
- GET /api/bootstrap (~/workspace/b430-proof/bootstrap-live.json):
  **88 markets**; Tampa present with exactly the **21 pre--425 towns**;
  Sarasota present immediately after Tampa, label "Sarasota, Florida",
  exactly the **16 towns** in order; `launch.marketLive` carries **88
  entries with ZERO true** — no market is live.
- Claim-link preflight: rendered
  `https://app.magpielocal.com/claim?handle=preflight430&market=Sarasota`
  at 390px through the Playwright relay chain and READ the invite screen:
  it shows **"@preflight430 · Sarasota, Florida"** (screenshot:
  ~/workspace/b430-proof/claim-sarasota-390.png). Nothing was submitted;
  no fixture was created.
- Site: `https://magpielocal.com/markets/sarasota.html` returns **200**;
  `https://magpielocal.com/cities.html` carries the Sarasota card
  (7 Sarasota mentions incl. the card + anchor).

## Unproven (stated plainly)

- **Production /api/verify/counts refile430 diagnostic read.** The endpoint
  is gated by the SIGNL_VERIFY_TOKEN env secret, which is not present in
  this workspace (unauthenticated read returns 401 — the same boundary the
  -426 and -427 records named). So the production confirmation that the
  refile430 pass ran and filed Tylerkarol1 (userId
  `08b4f171-6452-424c-a733-2ca731c28fbc`, typed Sarasota, filed to Tampa by
  refile425) from Tampa to Sarasota, and the counts cross-check (Sarasota
  creatorsPending ≥ 1; Manila creatorsPending still 1 for
  itscholotolentino), are **UNPROVEN from here**. The pass's behavior on
  exactly this record shape is proven locally by verify-build430 (85/0,
  seeded Tampa/Sarasota and unlisted/Bradenton records filed with
  from-markets recorded; Manila seed untouched), and the production market
  it files into is proven live above. Route to close this out: read the
  token from the app site's Netlify env (connector) or read the counts /
  Review list in Jeff's admin session, then confirm the `refile430`
  diagnostic's records entry for that userId with from-market Tampa.

## Review

_(Left open — an independent reviewer follows.)_
