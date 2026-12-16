# Build -419 Result — Singapore back to LISTED

Jeff's direct correction, 2026-12-15 21:57 ET: "Singapore isn't live. Sorry. I meant make it live on our sites as an option." Singapore is now a listed/choosable market like every other listed market. NO market is live.

Base state re-confirmed at run time: app local main == origin/main at 7a4b13b (Build -418); site origin/main at a6522f0b.

## Part 1 — App build -419

App commit: **71f802b71569b5eb9afc1ce07241f3f57c5fe86d** on origin/main (one commit, both stamps).

### Diff summary (6 files, +286 / -15)
- `netlify/functions/lib/router.js` (+30 / -3): ONLY the Build -279 unlaunch route changed.
  - Header comment extended with a Build -419 amendment note stating Jeff's 2026-12-15 correction and the exact safety property (an empty list can only ever proceed when there is nothing active it could skip).
  - Guard amended: `if (!hasIds)` → 400 as before. New: `const flagOnly = businessIds.length === 0;` and `if (flagOnly && allActiveInMarket.length > 0)` → 400 with the original message. So: missing/non-array businessIds → 400 (unchanged); empty array + any active business in market → 400 (unchanged); empty array + zero active businesses → proceeds through the existing flow (flag removed via setMarketLive(name,false), one market_deactivated event, nothing deactivated).
  - `flagOnly: true` added to both success responses (real run and alreadyReversed) only when the run proceeded on an empty array. Named-id path byte-identical. dryRun untouched.
- `scripts/unlaunch-market-2026-12-07.py`: `--business-ids ""` now passes an explicit empty array through (tracked via `ids_given`); omitting the flag on a real run still refuses locally. Its existing read-back assertions fit unchanged.
- `scripts/verify-build419.mjs` (new, 244 lines) wired into package.json (`verify-build419` script + appended to the verify chain).
- Stamps: `netlify/functions/lib/build.js` and `public/index.html` (all 6 spots: window.__SIGNL_BUILD__, /app.js?v=, four stylesheet ?v=) → 2026.12.15-419. No prior suite pinned the -418 stamp as current (each recent suite pins its own build's stamp), so no prior stamp pins needed sweeping.

### LOADER RULE
Router `store.get(` count: **619 before, 619 after** (zero new store reads; allActiveInMarket derives from the allUsers() read the route already makes).

### Suite results
- verify-build419 (new): **45 passed, 0 failed** — proves (a) flag set + zero businesses + businessIds [] → 200 flagOnly:true, flag gone, exactly one market_deactivated event; (b) flag set + one ACTIVE business + empty array → 400, flag and business untouched; (c) named-id path unchanged (200, no flagOnly, business back to founding shape with accessState/activatedAt/activatedBy deleted); (d) businessIds missing → 400, non-array → 400; (e) re-run → alreadyReversed:true, no second event; (f) dryRun with empty array writes nothing.
- Required regressions, against pristine -418 baselines measured before the change:
  - verify-build279: 56 passed / 2 failed — identical to baseline (both failures are its stale -289 stamp pins).
  - verify-build400: 28 passed / 7 failed — identical failure set to baseline (stale -411 stamp pins + roster 77 vs 85 drift; the only text difference is the printed current stamp, -418 → -419).
  - verify-build401: 31 passed / 6 failed — identical to baseline, same note.
  - verify-markets: 35 passed / 0 failed — identical to baseline.
  - verify-build418: 93 passed / 0 failed — identical to baseline.
  - verify-build417: 21 passed / 1 failed — the one failure is its own -417 stamp pin (fails on any later build).
- Broader slice (verify-build395/396/397/398/399/403/410/412/413/414/415/416, verify-shell): every failure is a pre-existing stale stamp pin, stale Partner Viewer registry count (201 pinned vs 236 live), or retired-Sig nav pins in verify-shell. Zero loader-rule, unlaunch, or flagOnly failures anywhere; all 619 point-get pins pass.

### Deploy / stamp proof
Pushed to origin/main; Netlify deploy confirmed live: `X-Signl-Build: 2026.12.15-419` response header on /api/bootstrap AND `window.__SIGNL_BUILD__ = "2026.12.15-419"` in the served shell (first poll still showed -418, second poll showed -419 on both).

## Part 2 — Production reversal (after -419 was live)

Pre-flight dry-runs (state matched the required gate exactly, so the run proceeded):
- Launch dryRun: `{"ok": true, "dryRun": true, "market": "Singapore", "label": "Singapore", "live": true, "wouldActivateBusinesses": 0, "flags": {"Singapore": true}}`
- Unlaunch dryRun: `{"ok": true, "dryRun": true, "market": "Singapore", "label": "Singapore", "live": true, "flags": {"Singapore": true}, "wouldDeactivate": [], "otherActiveBusinesses": [], "nationalGate": {"storedOn": true, "anyMarketLive": true, "effectiveOn": false}, "nationalCampaigns": {"total": 0, "open": 0, "awaiting_release": 0, "byStatus": {}}}`

Real run — `POST /api/admin/markets/unlaunch {"market": "Singapore", "businessIds": []}` via scripts/unlaunch-market-2026-12-07.py --market Singapore --business-ids "" (sweep-token surrogate, custom.magpie-app):
`{"ok": true, "dryRun": false, "market": "Singapore", "label": "Singapore", "live": false, "alreadyReversed": false, "deactivatedBusinessIds": [], "flagOnly": true, "flags": {}, "nationalGate": {"storedOn": true, "anyMarketLive": false, "effectiveOn": true}}`

Read-backs after:
- Unlaunch dryRun: live:false, flags:{}, wouldDeactivate:[], otherActiveBusinesses:[], nationalGate {storedOn:true, anyMarketLive:false, effectiveOn:true}, nationalCampaigns total 0.
- Launch dryRun: `{"live": false, "wouldActivateBusinesses": 0, "flags": {}}`.
- Public bootstrap: marketLive.Singapore = false; no market anywhere reads live.

Nothing else was touched: no other market, no business activation or deactivation, no nudges (the unlaunch route fires none by design), no emails, no messages.

## Part 3 — Site fix

Site commit: **93b0b9dc75731ead5f8943b47835de3fc48988ac** on origin/main. Only `llms.txt` changed (2 lines).

String 1 (line 3):
- Before: "...to a 48-hour standard. Singapore is live now, and founding creators and founding businesses are forming in markets around the world. Anyone, in any city, can sign up as a founding creator."
- After: "...to a 48-hour standard. Founding creators and founding businesses are forming in markets around the world, Singapore included. Anyone, in any city, can sign up as a founding creator."

String 2 (line 1559):
- Before: "...Denmark and Mexico. Singapore is live now. Founding sign-ups are open in every market, and markets open in waves as each founding roster completes; every market carries the same founding status."
- After: "...Denmark and Mexico. Founding sign-ups are open in every market, and markets open in waves as each founding roster completes; every market carries the same founding status."

Whole-tree re-grep for any remaining Singapore live claim ("Singapore is live", "live now" tied to Singapore, "first live market", "only live market"): **zero**. Singapore appears on the site only in for/honeycombers.html, for/tsl.html, for/music-cross-ratio-ta14vupig9b8.html (no live claims, untouched) and llms.txt (fixed). The "48-hour standard" phrase was not touched.

Live verification: https://magpielocal.com/llms.txt serves the corrected text (line 3 reads "Singapore included", no "Singapore is live" anywhere).
