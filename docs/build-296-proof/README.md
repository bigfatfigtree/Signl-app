# Build -298 proof — "Claims & signups" section removed from Admin Home

Stamp: 2026.12.09-298 · Commit: 0226ff0 on origin/main · Worktree: ~/workspace/signl-app-build296 (branch build296).
Conceived as Build -296; Build -297 (any-platform signup fix) shipped to main first, so this rebased onto 7923a21 and took the next free stamp, -298. The functional diff the independent reviewer approved (SHIP) is byte-identical to what shipped; the battery and walk were re-run green on the rebased tree.

## What changed (Jeff's order, 2026-12-09 17:47 ET: "Remove that whole section")

- public/app.js, adminHome288Html only: the entire Build -294 "Claims & signups" section — the `<h3>` title, the explainer line ("Claiming a spot is signing up, so claims and signups are the same count."), and all five cards (Claims today · Signups today · Total claims · Total signups · Total followers) — is deleted. The return is now `cards + chart + race;`. A -298 comment marks the spot.
- Stamp: netlify/functions/lib/build.js + public/index.html, 2026.12.09-297 → -298.
- NOT touched: the shared claims definition and every surviving surface. router.js claimsSignups294, the home-summary claims294 block, sigdata/Maggie claimsToday, the stat grid's own Claims today card, the Next Steps Claims today line, and Admin Stats claimsByDay all keep the -294 definition (ET day, tester-filtered, approved|pending). The ah294 CSS in theme-v3.css is now unreferenced and was left in place (dead styles, zero render effect).

## Verification

- scripts/verify-build296.mjs: **26 passed, 0 failed** — section markup absent (no title, no ah294 grid/cells, no claimsSection), grid card / Next Steps / adapter / server block pins intact, unit definition unchanged (claimsToday 1, totalClaims = totalSignups = 5, followers 500/250 on the boundary fixture), fixture home-summary claims294 totals exactly equal /api/public/totals, bootstrap zero live markets.
- docs/build-296-proof/walk296.py: **25 passed, 0 failed** — fixture Admin Home at 1280 + 390: no "Claims & signups" text anywhere, zero [data-ah294] nodes, the signups chart section directly follows the grid (no orphan gap), grid Claims today == API (1), Next Steps line intact ("Claims today: 1 (Virginia Beach (Hampton Roads) 1)."), images loaded. Shots read by the builder and the independent reviewer: shots/admin-home-1280.png, shots/admin-home-390.png.
- Independent reviewer (separate agent): **SHIP** — re-ran both batteries from scratch (26/26, 25/25), read the full diff (functional change confined to the section removal + stamp; router.js/sigdata.js untouched), read both screenshots.
- Note: on the walk fixture the Race to 50 section never renders (its market rows come from the stored refreshed summary the fixture fallback doesn't produce) — identical on the -295 build's own walk; not a -298 effect.

## Live (2026-12-09 ~17:56 ET)

- X-Signl-Build: **2026.12.09-298**.
- Live app.js: 0 hits for "Claims &amp; signups" and "claimsSection"; the grid's Claims today card copy intact.
- Fence identical pre/post: /api/public/totals **540 creators · 57,437,730 totalFollowers · 19,545,260 localFollowers** (pre-deploy reading 22:52Z, post-deploy 22:56Z — zero drift).
- Bootstrap: 65 markets, **zero live**.
