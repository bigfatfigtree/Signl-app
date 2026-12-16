# Build -420 Result — Auto-exclude test signups

Jeff approved the build 2026-12-15 23:45 ET ("Go ahead and build it") and approved the cloned repo 2026-12-16 00:15 ET ("Go ahead with the cloned repo too"). Base: production at Build -419 (origin/main 962418a + review commit 1f8bc28).

## Commit / deploy

App commit: **94b39ae** on origin/main. Netlify deploy confirmed live: `X-Signl-Build: 2026.12.16-420` on /api/bootstrap AND `window.__SIGNL_BUILD__ = "2026.12.16-420"` in the served shell (polled: -419, -419, then -420 on both).

Stamps: `netlify/functions/lib/build.js` and `public/index.html` (all 6 spots) → 2026.12.16-420.

## Diff summary (5 files + 1 new suite)

- `netlify/functions/lib/router.js`: ONE classifier beside the -402 logic.
  - `TEST_SIGNUP_DOMAINS_420`: mailinator.com/net/org, mailinator2.com, guerrillamail.com/net + guerrillamailblock.com, sharklasers.com, temp-mail.org, tempmail.com, 10minutemail.com, throwawaymail.com, yopmail.com, maildrop.cc, getnada.com, trashmail.com, fakeinbox.com, dispostable.com, mailnesia.com, mintemail.com, mytemp.email, tempinbox.com, fixtures.dev, example.com, example.net, example.org, joinsignl.com, magpielocal.com. Subdomain-aware (exact domain or any subdomain); lookalike-safe (notexample.com and example.com.evil.org do NOT match, unit-proven).
  - `TEST_SIGNUP_PATTERNS_420` over email, handle, name, business name: `fixture`, `qa\d`, `probe`, `test\d`. Plain "test" or "qa" without a digit does NOT match (unit-proven).
  - `classifyTestSignup420(fields)` returns a deterministic reason (`test_domain:<domain>` or `test_pattern:<id>:<field>`) or null. `stampTestExcluded420` stamps tester:true + testExcluded:true + testExcludedReason + testExcludedAt.
  - handleRegister: classifier runs at creation, after the signup-source stamp and before the first `store.set(user:...)`, for every signup door that flows through it (creator quick claim, creator full form, business local, business national, add-a-side dual-role). Only the NEW record is stamped; a linked primary is never touched. Signup completes end to end unchanged (status flow, session, fan-out all as before).
  - Bizapp conversion: `bizappLooksTest402` is byte-identical (its records are still never converted). A conversion that slips past -402 but matches the -420 classifier is still converted, but the account is born tester-flagged with the same three stamps.
  - Exported for tests as `__test420`.
- `public/app.js` (2 spots): the Admin Tester badge now also shows the reason — a warn badge `Auto-excluded: <reason>` on the admin card, and `Tester: <reason>` in the applications table row.
- `package.json`: `verify-build420` script + appended to the verify chain.
- `scripts/verify-build420.mjs` (new): 38 checks.

## LOADER RULE

Router `store.get(` count: **619 before, 619 after** (zero new store reads; the classifier is pure string matching over fields already in hand). Zero counting-code changes: every count already skips `isTester(u)`.

## Suite results

- verify-build420 (new): **38 passed, 0 failed** — source pins (stamps, loader 619, classifier placement, -402 gate unchanged, admin reason rendering), 16 classifier unit cases (domains, subdomains, lookalikes, patterns, negatives), and behavioral proofs on a fixture store: mailinator quick claim completes 201 and is born excluded with reason `test_domain:mailinator.com` and unchanged pending status; real-domain full-form creator NOT excluded; qa-digit handle creator excluded by pattern; example.com business completes and is born excluded; real business NOT excluded; mailinator bizapp (past the -402 gate) still converts and is born excluded; real bizapp NOT excluded; admin pending queue excludes the excluded pending creators and includes the real one; admin payload for an excluded record carries tester + testExcludedReason.
- Regressions vs pristine -419 baselines measured before/after:
  - verify-build418: **93/0** — identical to baseline.
  - verify-build419: 43 passed / 2 failed — the 2 are its own -419 stamp pins (fail on any later build; same class as prior builds).
  - verify-build409: 28/2, verify-build403: 26/1 — stamp pins only.
  - verify-counts: 533 passed / 2 failed — identical failure set to baseline (fixture local-list Richmond/Nashville), no new failures.
  - verify-build402: baseline 39/2 (stamp pins); with -420, 38/3. The ONE new failure is the designed behavior change itself: its fixtures.dev "Fixture Yard Cafe / Harbour Lantern Tours" applications are now (correctly, per the approved spec listing fixtures.dev) born tester-flagged, so they no longer appear in the admin PENDING queue. All other -402 checks pass, including conversion, approval fan-out, and set-password flow.
  - verify-quickclaim: baseline 62/12; with -420, 51/23. verify-markets: baseline 35/0; with -420, 34/1. Same single root cause: those suites register their "real" fixture accounts at @fixtures.dev through handleRegister, so under the approved -420 spec those accounts are testers now (invisible to discovery/offers, out of the pending queue and roster counts, no reminder emails). This is the spec working as written, but the two suites can no longer exercise the claim/roster flows with fixtures.dev accounts. RECOMMENDED FOLLOW-UP (not done here, out of scope): re-pin verify-quickclaim and verify-markets to register fixtures at a neutral non-listed domain.

## Existing records

Untouched, as ordered. The 10 unflagged Dec 15 fixtures are still unflagged (flagging them needs Jeff's admin session; this build adds no code path that touches existing records). Before/after totals observed live are in REVIEW-420.md.
