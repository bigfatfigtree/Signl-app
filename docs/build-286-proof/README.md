# Build -286 — Edmonton + Winnipeg to the CAD book (tracker row 102)

Jeff's order 2026-12-08 ("fix both", with the CASL row 101), ahead of the
Pattison Media call Wed 2026-12-09 15:30 ET.

## What was broken

Build -270 added Edmonton and Winnipeg with NO currency override, so they
priced from the default USD book (US$199/349/699 tiers, $50 paid floor),
while the other four Canadian markets (Vancouver, Calgary, Toronto,
Montreal) carry the CAD override from Build -118 (CA$279/489/979 tiers,
CA$70 floor, CAD_PLANS). The -270 market comments stated this was
deliberate "until Jeff rules otherwise"; the Pattison prep flagged it as
an internal inconsistency and Jeff ruled on 2026-12-08.

## The fix

`netlify/functions/lib/markets.js` only: the `edmonton` and `winnipeg`
market records gain the identical CAD override the other Canadian
markets carry — `currency: "CAD"`, `currencySymbol: "$"`,
`paidFloor: 70`. Plan selection is by currency (`planBookFor`), so both
markets now resolve to CAD_PLANS (Self-Service CA$279, Growth CA$489,
Managed CA$979; first months CA$139/349/839; founding credit CA$140)
with no other code change. Market ids, labels, city lists, resolver
behavior and live flags are untouched. No market was made live; no
record's status was changed; the Build -284 status lock is untouched
(its suite passes 61/61 below).

Site check: the canonical marketing site (~/workspace/signl-site) has no
Edmonton or Winnipeg pages and no per-market pricing surface for them
(only Toronto/Montreal city pages exist, and global pricing.html is the
USD book for every market) — the app is the only place these two markets
price, so no site change was needed.

## Stamps and pins

Stamp 2026.12.08-284 → 2026.12.08-286 in build.js + public/index.html
(x5). Current-state stamp pins updated in verify-build265/266/268/269/
270/271/272/273/278/279/281/282/283/284 per the standing pattern.
verify-build270's money pin updated: its "both price from the default
book (USD)" assertion now asserts the CAD book and records that -286
superseded the -270 default.

## Verification (builder-run, 2026-12-08)

- verify-build286.mjs (new): 31 pass, 0 fail — all six Canadian markets
  on CAD + CA$70 floor + CAD_PLANS 279/489/979; Edmonton/Winnipeg records
  otherwise unchanged; Nashville/London/Paris/Sydney/Budapest/Myrtle
  Beach spot checks unchanged; no non-Canadian market carries CAD;
  roster still 65.
- verify-build270.mjs: 49 passed, 0 failed.
- verify-build284.mjs (status lock): 61 passed, 0 failed.
- verify-build282.mjs: 37 passed, 0 failed. verify-build283.mjs: 25/25.
- verify-markets.mjs: 23 passed, 11 failed — IDENTICAL failures on the
  pristine Build -284 tree (fixture store pollution: "An account with
  this email already exists" on the shared fixture), pre-existing and
  unrelated to this build.

## Deploy

Pushed to main; Netlify production deploy + live stamp / pricing
verification recorded in the addendum below once observed.
