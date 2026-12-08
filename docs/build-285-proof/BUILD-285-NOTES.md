# Build -285 — Partner admin polish fixes (builder notes)

Stamp: 2026.12.08-285 (build.js + shell x5). Branch: build-285-partner-admin, off Build -284. Built against docs/build-285-proof/AUDIT.md. No market flipped live, no record's status changed, Build -284 status-lock logic (guardedSet284, approvalEmailPlan284) untouched, no deletions, no deal math changed for partners with entered deals, demo samples stay tester-fenced (verify-build162 green).

## ⚠ F — SHARE STANDARD 65 (Jeff's decision, 2026-12-08) — read first

65/35 partner/Magpie is now the standard for every media partner. Changed: the Admin "New partner" form default (60 → 65), the admin create route's omitted-share default (60 → 65), createPartnerUser's fallback default (60 → 65), and the DEMO partner seed's sharePct (60 → 65, with the re-seed backfill moving an existing demo partner to 65). **No existing real partner record's share was rewritten** — proven in verify-build285: a pre-existing 60% partner keeps 60%, and an explicitly entered 45% stays 45%.

## What changed, per fix letter

**A. Creator counts (Jeff, 2026-12-08 12:19 ET).**
- A1 (router.js, partnerSummary): the summary payload now carries `platformCreators` = `platformTotals126(users).creatorsSignedUp` over the user list the summary already loads — zero extra scans (LOADER RULE), same population as GET /api/public/totals' `creators` (approved+pending, tester-excluded), so the figures always match. Suite-asserted equal over HTTP.
- A2 (app.js, partnerHomeHtml): "Creators claimed" + "Creators complete" highlights replaced by ONE "Creators" cell (value = platform total, sub "Signed up"); Businesses joined and Wallet kept; fourth cell is "Your markets" (assigned-market count).
- A3 (partnerMarketsHtml): per-market Creators claimed / Complete stats removed from tiles (Businesses / Offers live / Posts live kept); nextFor copy reworded so it never prints per-market creator numbers (logic still computes internally) and drops "bench".
- A4 (app.js partnerSigLine + partnerScopesCardHtml + partnerSigActions; sigdata.js buildPartnerFacts / factsLines / answerPartner / buildHomeState chips): every scoped creator count a partner sees is gone; where Maggie states a creator number she states the platform total plainly ("Creators: N signed up", chip "N creators signed up"). Maggie's money in Sig is now two-decimal (P3-1: "$174.50", never "$174.5" — fixed in sigdata's mny formatters and the owed chip). Business counts through their links remain (allowed). The Sig privacy screen was NOT loosened: a partner typing "how many creators on the platform" still gets the scoped-data refusal — Maggie volunteers the one figure on Home/chips, she does not open platform aggregates on demand. Flagging for Jeff/reviewer awareness; changing the screen was outside the brief.
- A5 (ptStatsHtml): "Businesses signed" subtext no longer carries "N creator(s) attributed".

**B. Performance vs Wallet contradiction (app.js).** loadPartnerStats now branches: when /me/stats reports basis "no_deal" or no dealCards AND the summary payload is loaded, the top block renders from state.partnerData via the new ptStatsSummaryHtml — Your share %, Subscription revenue / mo, Accrued to you (with the month's accruing figure), Paid to date (with still-owed), all two-decimal via fmtMoney, plus an activity line (businesses joined, offers live, visits booked, posts live) from the same payload. The empty gate keys off that real activity; a truly empty partner gets the honest fills-in sentence. Partners WITH an entered deal get ptStatsHtml byte-for-byte as before.

**C. Messages (app.js, loadThreads).** Partner-only branches: the head sub, the toolbar button ("Get your links" → Links), and the empty state — "No conversations yet. When a business or creator in your markets messages you, or the Magpie team writes, it lands here." Creator/business copy untouched (suite-pinned).

**D. Demo seed earnings (router.js, ensureDemoPartner).** Fresh seed: Sample Cafe now carries `subscription: { status: "active", planName: "Growth" }` — the exact shape the share-only earnings engine counts (active status + planPriceMonthly 349 on the record), tester-flagged like every demo sample. Backfill: when a demo partner already exists, re-running POST /admin/partners/demo sets its share to 65 and adds the missing subscription to its Sample Cafe, duplicating nothing (suite: seed old-shape fixture → re-seed → exactly one cafe, one demo partner, share 65, subscription active; second re-seed still clean). Demo summary now accrues 65% × $349 = $226.85/mo. verify-build162 (fencing) green; platform total unchanged by seeding (suite-asserted).

**E. Plain-words sweep (partner surfaces only).**
- "Bench" → "your creators" in: Home greeting, Markets next-steps, Creators tab sub + fills-in line, Links "How your share works", partnerSigActions, partner Help Q&As, partner rail/menu rows. Creator/business "Bench" (their own tab) untouched.
- Sig → Maggie on partner surfaces: partner rail/menu row label, Help card button "Open Maggie". (The phone bar and rail already mapped the Sig tab to "Maggie" via the shared btnHtml rule — verified in the walk.) Partner Sig intro/greeting also de-jargoned ("monthly summary (your month pack)", "which markets are yours").
- Nav/head alignment: Performance page head "Reports" → "Performance"; NAV_LABEL_125 + RAIL_SHORT map Performance → "Performance" (the Performance tab exists only in the partner shell); partner rail first stop "Overview" → "Home"; partner menu/hamburger rows "Reports" → "Performance"; Home next-step "See your reports" → "See your performance".
- Wallet segments "Fund"/"Returns" → "Accruing" / "Paid & packs", each with a one-line plain explanation under the tabs; segment contents and ptEarnSetSeg wiring identical (the fund segment's "pays out under Returns" sentence updated to match).
- Creators tab: one legend line under the head with the real tier bands from markets.js TIERS (Neighbors 500–2,000 followers, Locals 2,000–15,000, Headliners 15,000+) plus what Local % means.
- Performance milestones: null milestone prints "Still counting" (was "—"); "(1 POSTS)" → "(1 post)" / "(N posts)".
- Links one-pager: placeholder line replaced with exactly "Want the partner one-pager for your team? Ask the Magpie team for the current copy any time: hello@magpielocal.com."
- QR (P2-7): **local-env-only gap, not a code defect.** /api/partner/qr returns 501 only when the `qrcode-generator` package cannot be required; it is a declared dependency (package.json) and Netlify bundles it. With dependencies present the endpoint returns 200 image/svg+xml — proven by verify-build189 PL-61 (pre-existing), by verify-build285's HTTP check, and by the rendered walk (every QR <img> loaded on the Links tab at both widths). The audit walk ran in a worktree with no node_modules installed. The self-hiding img stays as is. Production was not re-verified from here (no live check run by the builder).

**F.** See the flag at the top. Files: public/app.js (form default), router.js (route default, createPartnerUser default, demo seed + backfill).

**G. Empty-partner Home (partnerHomeHtml).** When a partner has no attributed creators, no attributed businesses and no earnings, Home renders the platform "Creators" card plus a "Your share starts here" fills-in panel instead of the zero grid. Any activity at all → the normal Home.

## Files touched

- netlify/functions/lib/router.js — platformCreators (A1), demo seed + backfill (D/F), create defaults (F).
- netlify/functions/lib/sigdata.js — partner facts/facts-lines/answer/chips (A4), 2dp money (P3-1).
- public/app.js — Home/Markets/Creators/Performance/Earnings/Links/Help/SigActions/Messages/nav (A2–A5, B, C, E, F form, G).
- netlify/functions/lib/build.js + public/index.html — stamp 2026.12.08-285.
- scripts/verify-build285.mjs — NEW suite (53 checks).
- Pin updates in the repo's established pattern: stamp pins in verify-build265/266/268/269/270/271/272/273/278/279/281/282/283/284; verify-shell (partner rail "Home" pin), verify-build188 PL-63 and verify-sig-everywhere ("Open Maggie" pins).

## Suite results (this worktree)

- verify-build285: **53 passed, 0 failed**
- verify-partner: **42 passed, 0 failed**
- verify-build162: **green (phase 1 + phase 2)** — demo fencing intact
- verify-build284: **61 passed, 0 failed** (status lock untouched)
- verify-build283: **25 passed, 0 failed**
- verify-build282: **37 passed, 0 failed**
- verify-build281: **30 passed, 0 failed**
- verify-business: **96 passed, 0 failed**
- Also run: verify-shell 80/1, verify-sig-everywhere 29/4, verify-navparity 32/2, verify-build188, verify-build189, verify-sig — **identical pass/fail counts on the pristine Build -284 base** (checked in a clean HEAD worktree), so those failures are pre-existing, not -285 regressions; the three pins -285 re-aimed pass.

## Rendered walk (Playwright, full Chromium, local dev server, deps present)

Three partner states (demo fresh-seeded via the real admin route / Acme-like with a live $349 subscription at 50% / empty) × 8 tabs × 1280 + 390: **110 assertions passed, 0 failed.** Screenshots in docs/build-285-proof/shots-after/ (48 files). Asserted from the DOM:
- Home shows the platform total (3 in the fixture) and it equals GET /api/public/totals' creators figure for every state; no "Creators claimed/complete" anywhere.
- Markets: no per-market creator stats, no numbers in next-step copy, no "bench".
- Acme Performance money == Wallet money ($174.50 accrued, $349.00 revenue, $0.00 paid); no "No deal on file yet". Demo Performance no longer claims nothing came through and shows $226.85.
- Demo Wallet accrued $226.85 > $0 (65% of $349).
- Empty Home: platform Creators card + "Your share starts here", no zero grid; empty Performance keeps the honest fills-in line.
- Messages empty state is the partner copy in all three states; Help says "Open Maggie"; Earnings segments read Accruing / Paid & packs.
- Every <img> on every walked tab loaded (complete && naturalWidth > 0), QR codes included.
- Phone bar reads Home · Businesses · Maggie · Performance · Menu; rail reads Home / Maggie / Performance.

## Unproven / flagged

- Production QR generation was not live-checked by the builder (see E/QR above) — local proof with deps present is strong, and PL-61 pins it, but a reviewer with production access can confirm in one request.
- The Sig privacy screen still refuses a partner's typed "how many creators in total" question (see A4) — deliberate scope call, surfaced here rather than silently changed.
- Admin Partners 390px stack (P2-8), Preview-as-partner picker (P2-9), Account Google line (P3-4): out of scope per the brief, untouched.

## Follow-up (2026-12-08, same branch): Maggie answers a partner's total-creator question

The A4 scope call above is reversed for exactly one question. Fix A put the single platform-total creator figure on the partner Home, but the Sig privacy screen still refused a partner who TYPED "how many creators are there in total?" — Maggie showed the number on Home and would not say it in chat. Now she does, for partners only:

- **sigdata.js — `isPartnerTotalCreatorsAsk(t)` + `partnerTotalCreatorsText(f)`** (new, beside normQ): a creator count ask carrying NO scoping signal is the total question. Any scope signal disqualifies it: a market ("in Richmond", "per market", "for Richmond"), partner attribution ("my links", "did I bring", "through…"), a status slice ("approved creators"), a time slice ("this month"), or a second subject (businesses, partners, signups). The answer text is built from the fact sheet's `platformCreators` — the same field Fix A wired from the summary payload's `platformTotals126` aggregate — so chat, Home, and GET /api/public/totals can never disagree. No new scans (LOADER RULE untouched).
- **sigdata.js — `sigPrivacyScreen` §4**: a partner whose fact sheet carries `platformCreators` and whose question passes the detector is exempted from the two platform-total refusals. Facts missing → no exemption → the screen stays closed (fail closed, as before). Every other role's screen is untouched.
- **sigdata.js — `answerPartner`**: the detector runs right after the team-seat intent and before the funnel branch (which would otherwise answer with the funnel text, or with the fills-in line and NO number for an empty partner). The answer is the figure plainly, no scope wording: **"There are N creators on Magpie."** (singular: "There is 1 creator on Magpie.")
- Team seats: a seat's fact sheet is built from the ORG's summary (partnerSummary resolves the org in buildSigFacts), so the same figure rides a seat's sheet — suite-pinned at the facts layer in verify-build285.
- Unchanged, suite-pinned: per-market creator counts refused ("how many creators in Richmond"); attributed counts refused ("how many creators did I bring"); the older attributed phrasing "how many creators claimed through my links" keeps today's redirect (funnel answer, attributed creator count never stated — verify-sigphrasing d5 still green); total BUSINESS counts still refused for partners; creator/business/admin Sig behavior byte-identical (creator + business controls in verify-build285 FU4, refused exactly as before).
- verify-sigprivacy pin re-aimed in the repo's established pattern: "how many creators are on signl in total" moved from the partner refused-probes to a partner control asserting the exact answer ("There are 2 creators on Magpie." in that fixture), plus a new partner per-market refusal probe. It remains a refused probe for creator and business sessions in the same suite.

Suite results (follow-up):
- verify-build285: **65 passed, 0 failed** (53 + 12 new: 5 source/facts-layer pins, 7 HTTP checks FU1–FU4). Note: this worktree had no node_modules, so the E/QR check failed until `qrcode-generator` was installed (--no-save, untracked); with it, the suite is fully green — the documented local-env gap, not a code change.
- verify-partner: **42 passed, 0 failed**
- verify-sigprivacy: **ALL PASS (49)** — including the re-aimed partner total control.
- verify-sigphrasing: **25 passed, 2 failed — identical on the pristine -285 base (e085909)**: [creator] bare 'help' clarify, [business] 'what do i owe' — pre-existing, neither touches a partner path.
- verify-sig-everywhere: **29 passed, 4 failed — identical on the pristine base** (same 4 admin Sig load checks; matches the count recorded in the -285 notes above).
- verify-sig: crashes identically on both trees after its first 2 checks (`ReferenceError: sigNextStepsText218 is not defined` in the client-bank eval, verify-sig.mjs:97) — pre-existing on the pristine base, unrelated to this change.

Unproven (follow-up): with a real AI provider enabled (MAGGIE_AI_ENABLED), the router's AI layer runs after the privacy screen and before the deterministic answerer, as it does for every question; the model's grounding line for partners already states the same figure ("Creators: N signed up"), but the exact plain wording above is guaranteed on the deterministic path (AI off, or AI failure fallback), not against a live model paraphrase. No live/production check was run.
