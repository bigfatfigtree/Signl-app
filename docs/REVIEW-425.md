# REVIEW — Build -425 (independent reviewer, not the builder)

Commit reviewed: `60eee0e` on top of `fc50dbe` (Build -423), branch main.
Tree: `~/workspace/signl-app-build425`. No code was edited by the reviewer; nothing committed.

## VERDICT: SHIP

Every claim checks out against the code and against independently re-run suites and
my own programmatic probes. The two observations at the bottom are non-blocking
(both fail safe). No market goes live, no pricing or copy changes ride along.

## Diff audit (line by line, `git diff fc50dbe..60eee0e`, 7 files)

Exactly the claimed changes, nothing extra:

- **netlify/functions/lib/build.js** — 1 line: `BUILD_ID` `2026.12.16-423` → `2026.12.16-425`.
- **public/index.html** — only the 6 stamp spots move to `2026.12.16-425`
  (styles.css, theme-v2.css, theme-v3.css, profile356.css, `window.__SIGNL_BUILD__`,
  app.js). Verified: 6 occurrences of `-425`, 0 of `-423`. No copy changes.
- **package.json** — only wiring: `verify-build425` script added and appended to the
  `verify` chain. No dependency or other script changes.
- **scripts/verify-markets.mjs** — 1 line: the roster pin 86 → 87 with the count trail
  extended ("Manila added in Build -425").
- **scripts/verify-build425.mjs** — new file (349 lines), the build's own suite.
- **netlify/functions/lib/markets.js** — code lines (comments aside) are exactly:
  Tampa `cities:` line extended; the Manila market entry; `philippines:` / `ph:`
  COUNTRY_ALIASES lines; `"Manila": [14.5995, 120.9842]` in MARKET_COORDS.
  No other market, pricing, or resolver logic touched.
- **netlify/functions/lib/router.js** — exactly: the refile425 block (claim key
  `config:refile425`, diag key `config:diag425`, `REFILE425_MARKETS = ["Tampa", "Manila"]`),
  one fire-and-forget preamble entry in the same array/shape as the six predecessors,
  the `refile425` diagnostic read + field on `GET /api/verify/counts`, and the
  `maybeRefileNewMarkets425` export. No other route, copy, or logic changes.

**Nothing goes live:** the diff contains no change to `getMarketFlags` / `isMarketLive` /
`setMarketLive` and no live-flag writes (the only `marketLive` mention is inside the new
verify script's bootstrap check). No other surfaces touched.

## Claim-by-claim verification (independent, not the builder's script)

My own probe against `markets.js` exports:

- **Roster:** 87 markets, 22 countries, 39 US markets — all match.
- **Tampa:** 25 cities. The original 21 are byte-identical (same order, same strings)
  and exactly `["Sarasota", "Bradenton", "Venice", "North Port"]` are appended.
  Programmatic overlap scan: each of the 4 new towns appears in **zero** other markets'
  name or city list. (Pre-existing duplicates elsewhere in the roster, e.g. Spring Hill
  in Nashville+Tampa, are untouched and not among the new towns.)
- **Manila:** entry is exactly `{id: "manila", name: "Manila", label: "Manila, Philippines",
  country: "Philippines", cities: [...]}` — **no** `currency`, `currencySymbol`, or
  `paidFloor` keys. Derived values confirm the claimed book: `currencyForMarket` →
  USD/$ with $50 paid floor; `planBookFor` → 199/349/699 founding tiers.
  Town set matches the claimed 17 **exactly** (set comparison: no missing, no extra).
  Note: the code stores them anchor-first then alphabetically (Manila, Quezon City,
  Caloocan, Las Piñas, …) rather than in the brief's listing order — set-identical,
  no functional effect (resolver matches by lookup). Non-blocking.
- **Coords:** `MARKET_COORDS["Manila"]` = `[14.5995, 120.9842]` exactly.
- **Aliases:** `philippines` and `ph` both map to `"Philippines"`.

## LOADER RULE / store.get count

- `store.get(` count in router.js: **619 (fc50dbe) → 621 (HEAD)**, verified by direct count.
- The two new reads are exactly the sanctioned ones: the refile claim read
  (`store.get(REFILE425_KEY)`) and the verify/counts diagnostic read
  (`store.get(REFILE425_DIAG_KEY)`). No other new store reads in the diff.
- The pass itself: claim-before-scan with 10-minute stale-claim takeover, in-flight +
  done guards, **one batched `allUsers()` list**, writes only for filed records — no
  awaited per-request prefix scan, no serial per-key loop. Invoked fire-and-forget from
  the router preamble, identical in shape to -207/-265/-268/-270/-271/-282.

## Suite results (re-run by the reviewer)

| Suite | Observed | Expected | Match |
|---|---|---|---|
| verify-build425 | **83 passed / 0 failed** | 83/0 | ✓ |
| verify-markets | **34 / 1** | 34/1 baseline | ✓ — the single FAIL is the same pre-existing "admin roster counts group the legacy and canonical claims under Virginia Beach (3 pending)" check; the updated 87-roster pin **passes** |
| verify-build421 | **45 / 5** | 48/2 baseline + 3 supersessions | ✓ — the 5 fails are the 2 baseline stamp pins plus exactly the 3 predicted supersessions: roster-86 pin (now 87), country-21 pin (now 22), store.get 619 pin (now 621) |
| verify-build422 | **28 / 2** | 29/1 + 1 | ✓ — new fail is only the store.get 619 pin; the other is the baseline stamp pin |
| verify-build423 | **16 / 3** | 19/0 + 3 | ✓ — exactly the two stamp pins + the store.get 619 pin |
| verify-cityresolver | **39 / 5** | 39/5 identical | ✓ — same 5 fails (Arlington 3-way ambiguity + 4 legacy-suggestion fails) |
| verify-build364 | **58 / 3** | 58/3 identical | ✓ — same 3 fails (2 stamp pins + the 77-market pin, now n=87) |

No suite regressed beyond the predicted supersession pins.

## Break-it attempts (reviewer's own resolver probes)

- **"San Juan" bare** → `ambiguous` over [San Juan, Manila]. Designed tie holds; never auto-files.
- **"San Juan" + country "Philippines"** → unique **Manila**. **+ "ph"** → unique **Manila**.
  **+ country "Puerto Rico"** → unique **San Juan**. The hint breaks the tie both ways. ✓
- **"San Juan" + country "pr"** → stays `ambiguous`. `pr` is not a COUNTRY_ALIASES key
  (only `philippines`/`ph` were added, and no `pr` alias pre-exists), so the hint is
  ignored and the record fails safe to ambiguous — never misfiled. Non-blocking observation.
- **"Sarasota, TX"** (and Sarasota with state hint TX) → `status: "none"`, NOT Tampa.
  Read the resolver, not assumed: Sarasota's candidate pool narrows to Tampa alone; the
  lenient state filter can't empty the pool, but the **Build -52 veto** then fires — an
  explicit state (TX) that the sole surviving market does not sit in (Tampa's states = FL)
  vetoes the match and returns `none`. The record stays unlisted rather than being
  auto-filed into the wrong metro. Bare "Sarasota" and "Sarasota, FL" → unique Tampa. ✓
- **Refile narrowing:** a town unique to another market (probed "Norfolk" → unique
  Virginia Beach) cannot be filed by refile425: the loop checks
  `REFILE425_MARKETS.includes(res.market)` and counts anything else as
  `skippedOtherMarket` with no write. ✓
- **Admin / non-unlisted skip:** the loop's first line is
  `if (!target || target.role === "admin" || target.market !== UNLISTED) continue;` —
  admin records and any record not exactly "Not listed yet" are skipped before scanning.
  Ambiguous resolutions are counted (`skippedAmbiguous`) and never touched. ✓
- Spot checks: "Pasig" → unique Manila; "Venice" / "Bradenton" / "North Port" → unique Tampa.

## Blockers

None. Ship it.

Non-blocking notes for the record: (1) Manila's city array order differs from the brief's
listing order (set is exact); (2) a "pr" country hint does not break the San Juan tie —
it fails safe to ambiguous, so no wrong filing is possible from it.
