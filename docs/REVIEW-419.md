# Review -419 — Singapore back to LISTED (independent reviewer)

Reviewer run 2026-12-15 ~22:11-22:20 ET, read-only against production except the one authorized fixture signup (point 5). Nothing sent, flipped, or approved.

## 1. LIVE STAMP — PASS
- `GET https://app.magpielocal.com/api/bootstrap` response header: `X-Signl-Build: 2026.12.15-419`.
- Shell at `https://app.magpielocal.com/` contains `2026.12.15-419` in 6 spots: `window.__SIGNL_BUILD__ = "2026.12.15-419"`, `/app.js?v=2026.12.15-419`, and the four stylesheet `?v=` strings (`styles.css`, `theme-v2.css`, `theme-v3.css`, `profile356.css`). Both stamps, not one.

## 2. ZERO LIVE MARKETS — PASS
- Bootstrap payload `launch.marketLive`: 85 markets total, 0 read live. Singapore: `false`. No market name reads true.

## 3. SINGAPORE INTACT AS LISTED — PASS
- Bootstrap markets entry, read verbatim: `{"id":"singapore","name":"Singapore","label":"Singapore","country":"Singapore","currency":"SGD","currencySymbol":"S$","paidFloor":65,"cities":["Singapore"]}` — matches every expected value.
- Founding plans: the bootstrap `plans` array is the global USD book only; per-market books are served from `PLAN_BOOK` in `netlify/functions/lib/markets.js`. Its SGD book (`SGD_PLANS`, unchanged, see point 8) reads: Self-Service S$250/mo (5 visits, founding credit S$100, first month S$150), Growth S$450/mo (10 visits, first month S$350), Managed S$900/mo (20 visits, first month S$800), 3-month minimum. That is the SGD book Jeff set (S$250 / S$450 / S$900).

## 4. FLAG READ-BACK — PASS
Dry-runs via the sweep-token surrogate pattern (`add_surrogate_to_request`, `custom.magpie-app`, host `app.magpielocal.com`; credential never read):
- `POST /api/admin/markets/launch {market:"Singapore", dryRun:true}` → 200 `{"ok":true,"dryRun":true,"market":"Singapore","label":"Singapore","live":false,"wouldActivateBusinesses":0,"flags":{}}` — live:false, flags empty object, as required.
- `POST /api/admin/markets/unlaunch {market:"Singapore", dryRun:true}` → 200 `{"ok":true,"dryRun":true,"market":"Singapore","label":"Singapore","live":false,"flags":{},"wouldDeactivate":[],"otherActiveBusinesses":[],"nationalGate":{"storedOn":true,"anyMarketLive":false,"effectiveOn":true},"nationalCampaigns":{"total":0,"open":0,"awaiting_release":0,"byStatus":{}}}` — every expected field matches, nationalCampaigns total 0.

## 5. FIXTURE SIGNUP PROOF — PASS
- Registered one fixture creator on production following the -418 proof pattern (quickClaim register, market chosen at signup). Response: **201**.
- Read back via `/api/auth/me`: market `Singapore`, country `Singapore`, status `pending`. Not approved.
- Fixture for Jeff's removal list:
  - Handle: `@sg419proof` (stored as `creator.handle: "sg419proof"`)
  - Email: `sg419proof@mailinator.com`
  - Record id: `31f58227-dc30-4b3f-a2fa-9109b964ab4f`
  - Name on record: "Singapore419 Proof", created 2026-12-16T03:11:46.297Z.

## 6. CLAIM LINK PROOF — PASS
- Rendered `https://app.magpielocal.com/claim?handle=sg419proof&market=Singapore&src=email` with the house preflight (`~/workspace/signl-campaign-run/link-preflight.py`, Playwright QA chain via the local relay): **PASS** — invite line reads `@sg419proof · Singapore`, facts-screen market picker pre-picked to `Singapore`.
- Full rendered invite text read separately: the market label shown is exactly **Singapore** (in the invite line `@sg419proof · Singapore`). No copy on the page claims Singapore is live or launched. The only "live" word on the page is the verb in "800 followers who live here" (residence, not market status). Remaining copy is founding/invite language ("You're invited", "Claim my page", "Free for creators") — correct launching-soon/founding framing.

## 7. SITE — PASS
- Fetched live `https://magpielocal.com/llms.txt` (1,925 lines).
- Line 3 reads verbatim: "...to a 48-hour standard. Founding creators and founding businesses are forming in markets around the world, Singapore included. Anyone, in any city, can sign up as a founding creator." — no live claim.
- The string `Singapore is live now` appears **nowhere** in the fetched file (grep: no match).
- Every Singapore hit in the file (grep -i "singapore"): line 3 (above, "Singapore included", forming/founding language), line 1559 ("...Australia, Singapore, the United Arab Emirates..." in the founding-rosters-forming passage; the former "Singapore is live now." sentence is gone), line 1807 (market-page slug list containing `singapore`). None of the three lines contains the word "live" at all, and no other line pairs "live" with Singapore. All other "live" hits in the file are unrelated (live music venues, posts going live, Storytime comparison, etc.).

## 8. DIFF AUDIT — PASS
- `git show 71f802b` (app): 6 files, +286/-15 — `netlify/functions/lib/build.js` (stamp), `netlify/functions/lib/router.js` (+30/-3), `package.json` (verify-build419 wiring: new script entry + appended to the verify chain), `public/index.html` (stamps, 6 spots), `scripts/unlaunch-market-2026-12-07.py`, `scripts/verify-build419.mjs` (new). Record commit `962418a` adds only `docs/BUILD-419-RESULT.md`.
- Router change confirmed as the ONLY functional change: the Build -279 unlaunch route only — header comment extended with the Build -419 amendment, `if (!hasIds)` 400 unchanged for missing/non-array, new `flagOnly` guard (empty array proceeds only when `allActiveInMarket` is empty, else the original 400), `flagOnly:true` added to the two success responses only on the empty-array path. Dry-run path untouched.
- `markets.js` UNTOUCHED in 71f802b: `git diff 71f802b^ 71f802b -- netlify/functions/lib/markets.js` is empty (0 lines); Singapore's SGD entry is byte-identical to -418.
- Site commit `93b0b9dc` (in `~/workspace/signl-site-build419`, origin/main): only `llms.txt`, 2 lines changed, exactly the two strings the builder described.
- Ran `scripts/verify-build419.mjs` myself: **45 passed, 0 failed** — matches the builder's claim.
- Loader point-get count: reproduced by the prior reviews' method (occurrence count, `(routerJs.match(/store\.get\(/g)||[]).length`, the same expression the verify script pins): **619** on the -419 router and **619** on its parent (-418). (A line count `grep -c` gives 616 because three lines carry two calls each; occurrences are the pinned metric.)

## 9. NO COLLATERAL — PASS
- Flags now read `{}` on both dry-run read-backs (point 4) and bootstrap shows 0 of 85 markets live (point 2). The builder's recorded before-state was exactly `{"Singapore": true}` (pre-flight dry-runs in BUILD-419-RESULT.md), so the only flag change is Singapore true → removed. No other market's status differs: every other market was false before (Singapore was the only live flag) and is false now. The -419 diff touches no other market's data (markets.js untouched), and the reversal deactivated zero businesses (`deactivatedBusinessIds: []`, `flagOnly: true` in the recorded real run).

## Verdict
All nine points PASS. No findings.
