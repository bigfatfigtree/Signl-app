# Build -285 — Partner-facing surfaces: rendered audit (BEFORE state)

Audit only. No app code was changed. Local fixtures only; production was not touched.

- Worktree: `~/workspace/signl-app-build285` (branch `build-285-partner-admin`, off Build -284, stamp 2026.12.08-284)
- Method: local dev server (`scripts/dev-server.mjs`, SIGNL_LOCAL=1, file-backed store, port 8971), seeded following `scripts/verify-partner.mjs`; rendered walk in Playwright (full Chromium, `channel="chromium"`, pylibs at `~/workspace/xmedium-qa/pylibs`) at desktop 1280×900 and phone 390×844. Localhost was reached directly with `no_proxy` set (the established pattern in `scripts/qa-build249.py` and the other in-repo QA scripts); the relay/app-proxy chain is for reaching remote/production surfaces and was not needed for a same-host local server.
- Every stat value below was asserted from the rendered DOM text, not eyeballed. Every `<img>` was checked with `complete && naturalWidth > 0`. Horizontal overflow was checked via `scrollWidth > clientWidth` on every surface: **none found on any surface at either width.** No error boxes, no `undefined`, no `NaN`, no lorem/placeholder text rendered on any partner surface.

## Seeded accounts walked

| Slug in screenshots | Account | State |
|---|---|---|
| `demo` | Demo Media Group (POST /api/admin/partners/demo, code `demo`, jeff+partnerdemo@magpielocal.com, 60% share, Virginia Beach) | Sample attributed creators/businesses, a completed visit, posts live |
| `acme` | Acme Media (partnera@fixtures.dev, code `acme-media`, **50% share**, Virginia Beach + Richmond, teamAdmin) | 1 attributed creator (`@acmeclaimed`), 1 attributed business (Acme Attributed Cafe) with a live $349/mo subscription patched into the local store, exactly as verify-partner.mjs does |
| `empty` | Beta Profile (partnerb@fixtures.dev, code `beta-profile`, 60% share, Virginia Beach, not teamAdmin) | No attributed activity at all (empty state) |
| `admin` / `admin-preview` | Admin (jeff@joinsignl.com) | Admin Home, Admin Partners tab, Preview-as-partner |

Ground truth from the API for the same seed (GET /api/partner/summary): Acme earnings sharePct 50, monthlyRevenue 349, accruedMonthly 174.50, paidTotal 0 — the Wallet renders this correctly; Performance does not (Finding P1-3).

---

## 1. Surface inventory

Partner console tabs are `PARTNER_TABS` in public/app.js: Home, Markets, Creators, Businesses, Messages, Performance, Earnings, Links, Account, Help, Sig, Team.
Phone bottom bar (390px, verified in screenshots): **Overview · Businesses · Maggie · Reports · Menu** — i.e. Home, Businesses, Sig (labelled "Maggie"), Performance (labelled "Reports"), Menu. It matches the brief's expected bar, but the bar labels do not match the tab names (see P2-4).

| Surface (tab) | What it shows (rendered) |
|---|---|
| Home | Co-brand head (demo only), "Hi, <partner>" greeting, Maggie helper card with a one-line count summary + "Maggie noticed" chips, Quick Highlights (Creators claimed / Creators complete / Businesses joined / Wallet), Next steps (Share your creator link / Invite a business / See your reports) |
| Markets | One card per assigned market with a 5-stat row (Creators claimed / Complete / Businesses / Offers live / Posts live), a computed "Next step" sentence and a button; a `#pt-race` container below (rendered empty in this walk) |
| Creators | Roster of attributed creators: handle, stage badge (Claimed / Complete / Approved), tier, Local %, market. Sub: "The bench your links brought in. Contact details stay private, always." No email addresses rendered — verified |
| Businesses | Attributed businesses: name, status badge, category, plan, market |
| Messages | The generic visit/offer thread surface (folders, Inbox, "No messages yet") — see P1-4 |
| Performance | Two stacked systems: (a) a period stats block (Week/Month/Year/All time) — deal-based for a partner with a summary, empty-state text for the demo partner; (b) "Reports": Offers live / Visits booked / Redeemed / Posts live / Views day 7-14-30 tiles + register-value line |
| Earnings (nav label "Wallet") | Share % / Subscription revenue /mo / Accrued to you /mo / Paid to date, Fund/Returns segments, accrual explainer |
| Links ("Links & assets") | Per-market creator claim link + business signup link with Copy buttons and a QR `<img>` (see P2-6), "How your share works" panel, partner one-pager note |
| Account | Partner profile (type, contact, status, markets, share %, agreement state), sign-in email, password change form |
| Help | Maggie guide card ("Open Sig" button), plain-words FAQ questions, hello@magpielocal.com contact |
| Sig (nav label "Maggie") | "Your guide / Maggie / Ready" chat surface: scoped-data explainer, suggested prompts carrying the partner's counts, conversation box |
| Team | Only in the nav when `partner.teamAdmin` is set (Acme: yes; Demo and Beta: not in nav). Acme renders the full seat manager (invite form, seat kinds). For non-teamAdmin partners the tab still renders if navigated to directly, showing "Team seats are managed by your partner lead. Ask Magpie to name one for your org." — it is not reachable from their UI |
| Admin → Partners tab | Every partner as a fully expanded editor card inline (share %, status, agreement, markets, co-brand, pilot scopes, team seats/team-admin checkbox, Save partner / Message), a Deals section per partner ("No deal on file…" + New deal form), then New partner form, Seed demo partner, and Impact Portal pilots. There is no separate partner detail page — the detail/deal editor IS this tab |
| Admin Home → Preview as partner | `adminPreviewAs126('partner')`: read-only preview of the **demo** partner only (no partner picker), with a clear banner: "ADMIN VIEW — Viewing Demo Partner's account · Read only · Nothing you do here changes their account" + Exit view. Works at both widths and matches the real demo-partner Home exactly |

Data-isolation positives (checked, not findings): Acme's roster contains only `@acmeclaimed`; Beta's creator never appears; demo sample creators never appear in a real partner's roster; no creator email addresses are rendered to any partner.

---

## 2. Creator counts — BEFORE state vs Jeff's 2026-12-08 decision

**Decision (Jeff, 2026-12-08 12:19 ET):** the partner dashboard will show ONE platform-wide TOTAL creator figure (the real platform total, e.g. from /api/public/totals), presented plainly with NO scope wording (never labelled as their city or as the whole platform), and NO per-market/per-city creator counts anywhere in the partner view.

**Does any platform-total creator figure exist in the partner view today? No.** Zero occurrences in any rendered partner surface (searched all walked partner text for a platform/total/all-markets creator figure). The total exists server-side — `platformTotals126` in router.js backs GET /api/public/totals and the Admin Home strip ("Creators signed up — across all markets: 8" in this local seed, admin role only) — but the partner console never shows it. Every creator number a partner sees today is scoped to their own links.

Every place the partner role currently shows a creator count, with the exact seeded values rendered:

| # | Place | Demo partner (rendered) | Acme (rendered) | Empty partner (rendered) |
|---|---|---|---|---|
| 1 | Home — Maggie line | "4 creators claimed, 2 complete, 2 businesses in through your links" | "1 creator claimed, 0 complete, 1 business in through your links" | No count: "Your funnel fills in here…" |
| 2 | Home — "Maggie noticed" chips | "4 creators through your links" | "1 creator through your links" (+ "$174.5 accrued…") | No chips |
| 3 | Home — Quick Highlights cards | **Creators claimed: 4** ("Through your links"); **Creators complete: 2** ("Ready to book") | **Creators claimed: 1; Creators complete: 0** | **Creators claimed: 0; Creators complete: 0** (zero grid still rendered, see P2-5) |
| 4 | Markets — per-market stat row | Virginia Beach: **Creators claimed 4, Complete 2** (Businesses 2, Offers live 1, Posts live 1) | Virginia Beach: **Creators claimed 1, Complete 0**; Richmond: **Creators claimed 0, Complete 0** | Virginia Beach: **Creators claimed 0, Complete 0** |
| 5 | Markets — "Next step" prose | "4 claimed in Virginia Beach, 2 complete…" | "1 claimed in Virginia Beach, 0 complete…"; "No creators have claimed in Richmond yet" | "No creators have claimed in Virginia Beach yet" |
| 6 | Creators tab | No aggregate count card. The count is the roster itself: 4 creators listed — @samplecoastaleats (Claimed), @samplevbcreates (Complete), @samplebeachfoodie (Complete), @samplesurfmom (Approved) | 1 creator listed: @acmeclaimed (Claimed) | No roster; fills-in empty state |
| 7 | Performance — stats tiles | No creator count tile (the period block renders the empty-state sentence instead, see P1-2; the Reports tiles are offers/visits/posts/views only) | **Businesses signed: 1**, subtext "**1 creator attributed**" — the only creator count on this tab. The By-market table has no creator column | No creator count (empty-state text) |
| 8 | Sig — prompt chips / facts | "**4 creators through your links**" (and "2 businesses through your links") | "**1 creator through your links**" (and "1 business through your links", "$174.5 accrued and owed to you") | No count: "All quiet right now" |
| 9 | Admin Preview-as-partner | Same as demo Home: Creators claimed 4, Creators complete 2 | n/a (preview only targets the demo partner) | n/a |

Earnings, Links, Businesses, Account, Help, Messages and Team show no creator counts.

---

## 3. Screenshots index

All under `docs/build-285-proof/shots-before/` — 80 captures in total (full-page).

- Partner, demo (populated): `demo-{home,markets,creators,businesses,messages,performance,earnings,links,account,help,sig,team}-{1280,390}.png`
- Partner, Acme (real attributed activity, 50% share): `acme-{…same 12 tabs…}-{1280,390}.png`
- Partner, empty state: `empty-{…same 12 tabs…}-{1280,390}.png`
- Admin: `admin-home-{1280,390}.png`, `admin-partners-{1280,390}.png`, `admin-preview-partner-{1280,390}.png`
- `admin-partner-detail-{1280,390}.png` are **not** a partner detail page: no separate detail route exists (detail/deals are inline on the Partners tab); these two files show where an automated click on the first deal/view-like button actually lands (an unrelated admin surface), and are kept only so the attempt is auditable.

Raw DOM assertions for every capture are in the walk output (stat labels + values, broken-image list, overflow, console errors) — key values are quoted in the findings below.

---

## 4. Findings (ranked)

### P1 — would embarrass or break the live Pattison demo

**P1-1. Per-market creator counts in Markets (fix required under Jeff's 2026-12-08 decision).**
Surface: Partner → Markets, both widths, all three partners. Evidence: demo Virginia Beach tile "4 CREATORS CLAIMED / 2 COMPLETE"; Acme Virginia Beach "1 / 0" and Richmond "0 / 0", plus next-step prose repeating the counts per city ("1 claimed in Virginia Beach, 0 complete…"). The decision bans per-market/per-city creator counts anywhere in the partner view.
Fix: remove Creators claimed + Complete from the per-market tiles and from the next-step sentences; keep Businesses / Offers live / Posts live per market if wanted.

**P1-2. The same scoped creator counts are on Home, Sig, Creators and Performance too (same decision).**
Evidence: §2 rows 1–3, 6–8 — Home Quick Highlights "Creators claimed 4 / Creators complete 2 — Through your links", Maggie's line and chips, Sig's "4 creators through your links" chip, Performance (Acme) "1 creator attributed", and the Creators roster itself enumerating the partner's attributed creators. No platform-total figure exists anywhere in the partner view today to replace them with.
Fix: introduce the single platform-total creator figure (from /api/public/totals, `platformTotals126` population) with a plain label and no scope wording, and strip the through-your-links creator counts from Home highlights, Maggie's line/chips, Sig prompts, and the Performance subtext. Note for the builder: the Creators roster is a list of named people, not a count card — Jeff's decision as worded covers counts; whether the roster itself stays is a call to confirm with Jeff, not assumed here.

**P1-3. Performance contradicts Wallet on money for a real partner.**
Surface: Partner → Performance vs Earnings, Acme, both widths. Performance renders "YOUR SHARE THIS PERIOD — $0 / Of $0 gross attributable", "ACCRUED TO DATE — $0 / Paid $0 · still owed $0", "No deal on file yet — Your share starts accruing the moment your deal terms are entered… shows no share figures it cannot back", and a By-market row "Virginia Beach … Gross $0, Your share $0". The same partner's Wallet renders "Your share 50% / Subscription revenue $349/mo / Accrued to you $174.50/mo", and Home shows "Wallet $174.50 — $174.50 accruing this month". The API ground truth agrees with Wallet (sharePct 50, monthlyRevenue 349, accruedMonthly 174.50). Performance is reading the separate deal/Command-Center data source, for which no data source exists for this partner (no deal record was ever entered), so it prints $0 and tells the partner their share has not started.
Fix: before the demo, either enter a deal for the demoed partner so both systems agree, or make Performance fall back to the standing-share figures when no deal exists instead of printing $0 + "No deal on file yet" next to a Wallet that says $174.50.

**P1-4. Performance contradicts itself for the demo partner.**
Surface: Partner → Performance, demo partner, both widths. Directly under the Week/Month/Year/All time switcher: "Nothing has come through your links yet. When the first business signs in one of your markets, this fills in…" — and immediately below it, Reports renders Offers live 1, Visits booked 1, Redeemed 1, Posts live 1, Views day 7 "12.4k", and "Register value tracked: $212.40 · Visits redeemed: 1 · Audience code uses: 6". The demo partner Jeff is most likely to show has businesses, a visit and posts; the page's first sentence says the opposite.
Fix: the period block's empty state must key off the same attributed activity the Reports block uses, not off the (absent) deal data.

**P1-5. Messages tab is another role's surface, with instructions a partner cannot follow.**
Surface: Partner → Messages, all partners, both widths. Rendered copy: "Talk to a business about a visit or an offer." / "No messages yet — Conversations attach to a visit or an offer. Apply to an offer, or accept an invite, and the conversation lives here." A media partner never applies to an offer or accepts a visit invite; this is the creator/business thread surface loaded unchanged (renderPartnerTab routes Messages to the generic `loadThreads()`). If Paul Kaye clicks Messages in the demo, the product looks unfinished.
Fix: give partners a partner-appropriate Messages empty state (e.g. conversations with Magpie and with businesses/creators they brought in), or hide the tab for partners until it exists.

**P1-6. The demo partner's money story is all zeros.**
Surface: Demo partner Home / Earnings / Performance, both widths. Wallet card: "$0 — $0 accruing this month"; Earnings: "60% Your share / $0 Subscription revenue /mo / $0 Accrued to you /mo / $0 Paid to date — Nothing accrued yet", even though the demo seed's Sample Cafe is shown on Businesses as "Active · Growth plan". Reason, stated plainly: the demo seed puts no paid subscription record on file for its sample businesses, so there is genuinely no revenue data source behind these cards — the $0s are honest, but the intended demo account cannot show the earnings story at all, while a real partner (Acme) can.
Fix: seed the demo partner's sample business with a subscription on file (sample-tagged like its other records) so the demo Wallet shows a share accruing, or demo earnings signed in as a real seeded partner instead of the demo partner.

### P2 — confusing or ugly

**P2-1. Two names for the same helper: "Sig" vs "Maggie".** The tab key is "Sig"; the surface, the phone bar and the desktop rail all say "Maggie"; Help's button says "Open Sig" ("Questions about your numbers? Maggie reads your dashboard…" directly above a button labelled Open Sig). A stranger has no way to know Sig = Maggie in 5 seconds. Fix: one name on every partner surface, including the Help button.

**P2-2. "Bench" is used everywhere and explained nowhere.** Home greeting: "Your markets, your bench, your share…"; Creators sub: "The bench your links brought in"; Markets next step: "Complete creators are the bench businesses book"; Links panel: "they are the bench that makes businesses stay". A first-time partner cannot parse "bench" in 5 seconds. Fix: say "your creators" (or explain bench once, in place, on Home).

**P2-3. Sig's own explainer is insider jargon.** Sig tab, all partners: "I read only your records: your funnel, your earnings, your month packs, your territory, your scopes." Prompts: "Send me my latest month pack", "How does my portal look?", "What does my territory cover?" — month pack, territory, scopes and portal are never defined on any partner surface. Fix: plain words ("your monthly summary", "your markets") or a one-line definition at first use.

**P2-4. Nav labels don't match tab names.** Phone bar: Overview (= Home), Maggie (= Sig), Reports (= Performance), Menu. Desktop rail groups the same tabs under headings a stranger didn't choose ("Start here / Your market / Grow / Grow / Account" — the word "Grow" appears twice as a group heading). A demo viewer told "click Performance" will look for a word that isn't on the phone. Fix: use the tab names in the bar, or rename the tabs to the bar's words — one vocabulary.

**P2-5. Empty partner still gets a grid of zeros on Home.** Beta Home Quick Highlights: "Creators claimed 0 / Creators complete 0 / Businesses joined 0 / Wallet $0", even though Maggie's line on the same screen uses the fills-in voice ("Your funnel fills in here. Share your creator link and I will keep count from the first claim.") and the Creators/Businesses tabs correctly use fills-in empty states. (Under P1-2's fix this grid is being replaced anyway.) Fix: suppress the zero highlights until the first attributed record exists.

**P2-6. QR codes on Links do not render in this local walk — production unverified.** Links tab, all partners: the QR `<img src="/api/partner/qr?…">` fails the loaded-image assertion (demo 1 broken, Acme 2 broken, empty 1 broken) and the image's own `onerror` hides its container, so no QR and no placeholder is visible. Direct API check: the endpoint returns **501 `{"error":"QR generation is unavailable on this deployment; the link works on its own."}`** on the local deployment — so this is a deployment capability gap locally, by design it degrades silently. Whether QR generation works on production could not be verified from this local audit. Fix/verify: confirm the QR endpoint returns an image on production before the demo if Jeff plans to show Links; the silent self-hide means nobody will notice either way.

**P2-7. Admin Partners tab is one very long expanded stack at 390px.** Every partner renders fully expanded (editor + co-brand + pilot scopes + team seats + deals), followed by the New partner form, Seed demo, and the full pilot creation form; the list cap ("Show all 3") sits after the expanded cards. On the phone screenshot the tab is a single column several screens long before the create form. For a real partner list this is unworkable in a demo if Jeff opens it on his phone. Fix: collapse partner cards to a summary row with an expand/edit action, especially under 600px.

**P2-8. Admin Preview-as-partner can only preview the demo partner.** Admin Home's Preview-as offers Business / Creator / Partner; Partner opens the demo partner with no way to pick a different partner. Fine for tomorrow's demo, limiting for checking a real partner's view (e.g. Pattison's, once created). Fix: a partner picker on the preview, defaulting to demo.

**P2-9. Creator tier names on the Creators roster are unexplained.** Demo roster rows read "Neighbors · Local 91%", "Locals · Local 78%", "Headliners · Spanish 31%" — Neighbors/Locals/Headliners are tier names a stranger cannot rank or parse, and no legend exists on the tab. Fix: a one-line legend or plainer labels.

**P2-10. Earnings "Fund / Returns" segments are unexplained.** Earnings (all partners): two segment tabs "Fund" and "Returns" above "Nothing accrued yet / Accrued, not yet paid", with one sentence ("It lands here first, then pays out under Returns") as the only explanation. A partner cannot tell what Fund holds vs Returns in 5 seconds. Fix: one plain line per segment at first use.

### P3 — nits

**P3-1. Money formatting is inconsistent between Maggie/Sig and Wallet.** Maggie's chip and Sig's prompt say "$174.5 accrued and owed to you"; Wallet and Home say "$174.50". Same number, two renderings, same partner, adjacent tabs.

**P3-2. Demo Performance tiles show unexplained dashes and a grammar slip.** "— VIEWS, DAY 14" and "— VIEWS, DAY 30" (the underlying posts are simply not 14/30 days old — true, but unexplained), and the tile label "VIEWS, DAY 7 (1 POSTS)".

**P3-3. One demo creator row drops the Local % the others carry.** Creators tab: @samplesurfmom renders "Headliners · Spanish 31% · Virginia Beach · Sample" with no "Local …%" segment, while the other three sample creators all show one. (No local-% value exists in that sample record — a seed data gap, not a rendering bug.)

**P3-4. Account page advertises an unfinished feature.** All partners: "Google: sign-in with Google is being switched on. Until it opens, your email and password are the way in." Harmless, but it is roadmap copy on a customer surface.

**P3-5. Full-page 390px captures show the fixed bottom bar floating over mid-page content** (e.g. demo-home-390.png, where the bar covers the "Creators complete" highlight). This is primarily a full-page screenshot stitching artefact; in a real viewport the bar is fixed at the foot. Not asserted as a live layout defect — flagged only so nobody reads the screenshots as one.

**P3-6. Console noise in the local walk is environmental, not app defects.** Recurring `ERR_TUNNEL_CONNECTION_FAILED` (external resources through the sandbox egress), a pre-login 401, and the QR 501 above were the only console errors; no page errors and no error boxes rendered on any partner surface.

---

## 5. What is solid (verified, not just unflagged)

- No horizontal overflow at 390px on any of the 12 partner tabs × 3 partners, Admin Partners, or the preview; no blank/"—"/undefined/NaN stat cards anywhere except the explained Performance day-14/30 dashes (P3-2).
- Role isolation holds in the rendered UI: each partner sees only their own attributed creators/businesses; no creator emails are exposed; demo samples never leak into a real partner's surfaces.
- Phone bottom bar is exactly Overview · Businesses · Maggie · Reports · Menu, and every tab loads at both widths for all three partner states (populated, real-activity, empty).
- Admin Preview-as-partner is honestly labelled read-only and matches the demo partner's real Home value-for-value (claimed 4, complete 2, businesses 2, Wallet $0).
- Acme's Wallet math is right and matches the API: 50% of $349 = $174.50 accrued, $0 paid, labelled "Accrued, not yet paid" — never shown as paid.
