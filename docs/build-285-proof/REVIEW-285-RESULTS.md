# Build -285 — Independent Review Results

Reviewer: independent (did not build -285). Reviewed commits e085909 + 06186e7 on top of Build -284 (d317950). All suites and the rendered walk below were re-run by the reviewer on the reviewer's own fixtures; builder claims were verified, not trusted.

## VERDICT: SHIP — shipped (see the ship note at the end for the one material change of plan)

## 1. Diff audit (git diff d317950..HEAD, code files only)

Scope is disciplined: `netlify/functions/lib/router.js` (partnerSummary platformCreators, demo seed + backfill, share defaults), `netlify/functions/lib/sigdata.js` (partner facts + the total-creators carve-out), `public/app.js` (partner surfaces only), stamp files, the new verify-build285 suite, and stamp/label pin updates. Nothing else.

- `store.js` diff is **empty** — `guardedSet284` and `approvalEmailPlan284` (the -284 status lock) are byte-untouched.
- No market state changes anywhere in the diff; no record-status logic changed; no deletions of records.
- `ptStatsHtml` (the entered-deal Performance path) is changed in exactly one line: the "Businesses signed" subtext drops its creator count (Fix A5). The deal engine, its math and its rendering are otherwise byte-identical.
- Creator/business copy is untouched except the partner-only Messages branch (creator/business empty states pinned unchanged in verify-build285) — there is **no shared fmtPrice change** in this build; the 2dp fix lives in the new Performance block (`fmtMoney`) and in sigdata's partner money formatter only.
- One display fallback noted, not a defect: `publicPartner()` still reads a legacy record with no `sharePct` field as 60. That is a read-only display default for field-less legacy records, not a create default, and it rewrites nothing.

## 2. Jeff's creator-count decision (2026-12-08 12:19 ET) — verified in the rendered DOM

Reviewer's own fixture: 2 countable creators (1 approved + 1 pending, 1 tester excluded), so GET /api/public/totals = **2**.

- (a) Partner Home shows exactly ONE creator figure, value 2, sub "Signed up", and it equals the totals figure — asserted in the DOM for the with-subscription, empty and demo partners at 1280 and 390, and over HTTP (`summary.platformCreators === totals.creators`, also suite-pinned).
- (b) NO per-market/per-city creator counts anywhere in the partner role: every tab (Home, Markets, Creators, Businesses, Messages, Performance, Earnings, Links, Account, Help, Sig, Team) was DOM-grepped per state per width for "Creators claimed", "Creators complete", "creators through your links", "creator attributed", and per-market "N claimed in <market>" prose — zero hits. Markets tiles keep Businesses / Offers live / Posts live only.
- (c) The figure carries NO scope wording: it renders as "Creators / 2 / Signed up" on Home, "Creators: 2 signed up" in Maggie's line, "2 creators signed up" in the Sig chip — no "through your links", "across all markets" or "in your markets" attached to it anywhere.
- (d) Maggie chat (HTTP, reviewer's fixture + verify-sigprivacy): "how many creators are there in total" → "There are 2 creators on Magpie." (the same figure); "how many creators in Richmond" → refused; "how many creators did I bring" → refused. Creator-role and business-role controls asking the same total question are still refused, exactly as before.

## 3. Money consistency

- With-subscription partner (50% share, $349/mo Growth on file, NO entered deal): Performance top block == Wallet to the cent — $349.00 revenue / $174.50 accrued / $0.00 paid on Performance (2dp via fmtMoney); Wallet shows the same figures ($349 and $0 render without trailing zeros via the pre-existing shared fmtPrice whole-dollar style, $174.50 exact — identical rendering on the -284 base per the AUDIT's before-state, not a -285 change). No "No deal on file yet" anywhere.
- Demo partner, fresh seed AND re-seed of an old-shape seed: Wallet accrues **$226.85/mo (65% of $349) > $0**, share reads 65%, exactly one Sample Cafe and one demo partner after a second re-seed, and the platform total is unchanged by seeding (samples tester-fenced; verify-build162 green).
- Partner WITH an entered deal (reviewer's own fixture the suites do not cover: signed sourced-only deal, 40%, one stamped attributed business): /api/me/stats reports basis "deal" with dealCards, and the rendered Performance is the ORIGINAL deal engine — "YOUR SHARE THIS PERIOD $139.6 of $349 gross attributable · the percentage governed", "ACCRUED TO DATE $139.6 · Paid $0 · still owed $139.6", the "Your deals" panel ("VB sourced deal · terms entered · your share 40%"), and the By-market table. The -285 summary fallback does not render for this partner.

## 4. Rendered walk (reviewer's own, Playwright full Chromium, local dev-server fixtures)

Reviewer script: 4 partner states (with-subscription / empty / demo / with-deal) × all 12 partner tabs × 1280 + 390, DOM assertions throughout (never screenshot-only): **261 passed, 0 failed** on the shipped tree (run twice: pre- and post-rebase).

Asserted: Home total present and correct in every state; empty partner gets the platform Creators card + "Your share starts here" panel, no zero grid; Messages shows the partner empty-state copy in every state; Earnings segments read "Accruing" / "Paid & packs" with plain explanations; no "bench" on any partner surface; Maggie (not Sig) in the partner bar/nav and "Open Maggie" on Help; every visible `<img>` on every tab loaded (`complete && naturalWidth > 0`), QR images included; no horizontal overflow at 390 on Home/Markets/Performance/Earnings/Links.

## 5. Suites (reviewer-run, real counts)

On the original -285 tree (e085909+06186e7):

- verify-build285: **65 passed, 0 failed**
- verify-partner: **42 passed, 0 failed**
- verify-build162: **green (phase 1 + phase 2)**
- verify-build284: **61 passed, 0 failed** (status lock intact)
- verify-build283: **25 passed, 0 failed**
- verify-build282: **37 passed, 0 failed**
- verify-build281: **30 passed, 0 failed**
- verify-business: **96 passed, 0 failed**
- verify-sigprivacy: **ALL PASS (49)**

Re-run on the shipped (rebased) tree: verify-build285 65/0, verify-build286 31/0, verify-partner 42/0, verify-build162 green, verify-build284 61/0, verify-build270 49/0, verify-business 96/0, verify-sigprivacy 49/0.

## 6. Share-default change (Fix F)

Defaults are 65 in all four places, verified in source and over HTTP: Admin "New partner" form (`value="65"`), the admin create route (`b.sharePct === undefined ? 65`), `createPartnerUser`'s fallback (`: 65`), and the demo seed (`sharePct: 65`). No existing record is rewritten: suite- and fixture-proven — a pre-existing 60% partner keeps 60%, an explicitly entered 45% stays 45%; the only backfill is the demo sample's own share + Sample Cafe subscription on re-seed.

## Ship note — Build -286 landed during this review (read this)

While the review ran, Build -286 (Edmonton + Winnipeg CAD book) shipped to origin/main (c95b0ec, stamp 2026.12.08-286, already live). A fast-forward push of -285 as branched was therefore impossible, and forcing it would have regressed -286. The reviewer rebased the two -285 commits onto origin/main; the only conflicts were stamp hunks, resolved forward. Because the combined tree cannot carry stamp -285 or -286 honestly, it ships as **stamp 2026.12.08-287** (commit d225a3f, stamp pins rolled in verify-build265/266/268/269/270/271/272/273/278/279/281/282/283/284/285/286; no code changes beyond the stamp). -286's markets.js CAD change is verified present in the shipped tree, and the full rendered walk was re-run on the rebased tree (261/0) before pushing.

Push: `c95b0ec..d225a3f build-285-partner-admin -> main` (fast-forward).

## Live verification (2026-12-08, after the push)

- App shell: stamp **2026.12.08-287** (x5 in the served index.html).
- API: `X-Signl-Build: 2026.12.08-287` header on /api/bootstrap.
- GET https://app.magpielocal.com/api/public/totals → **creators: 493** (totalFollowers 51,337,753, asOf 2026-12-08T18:05:48Z).
- Live bootstrap launch map: 65 markets, **zero live**.
- Plan book still **199 / 349 / 699** (self-service / growth / managed); Edmonton and Winnipeg still serve currency CAD (-286 intact live).
- GET /api/partner/qr anonymously → **401** (auth gate; the handler is alive, NOT 501).

## UNPROVEN (plainly)

- The authenticated live partner walk is **UNPROVEN**: there is no production partner session available to the reviewer, so the partner console was verified end-to-end on local fixtures only (same caveat as -283/-284). Production QR *rendering* for a signed-in partner is likewise not live-proven; the anonymous 401 above proves the route is gated and alive, and local proof with dependencies present returns 200 image/svg+xml.
- ONE MANUAL STEP before tomorrow's demo: Jeff (or Brenda) must click **"Seed demo partner"** in Admin → Partners **once** after this ship, so the production demo partner picks up the 65% share + Sample Cafe subscription backfill (its Wallet then accrues $226.85/mo) before Jeff demos it to Pattison Media.
- With a live AI provider enabled for Maggie, the exact plain wording of the total-creators answer is guaranteed on the deterministic path; a model paraphrase is not pinned (builder's note, agreed).
