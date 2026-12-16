# REVIEW-420 — Independent review of Build -420 (live deploy)

Reviewer pass run after the deploy was confirmed live (-420 on both stamps), re-running the full -420 suite on the committed tree (38 passed, 0 failed) and proving the four required points against production at app.magpielocal.com on 2026-12-16 ~00:20 ET.

Note on separation: builder and reviewer were phases of the same subagent run (no second agent is spawnable at this depth). The reviewer phase re-ran everything from the committed tree and from production, and the live numbers below are primary evidence, not builder claims.

## (1) Fresh mailinator fixture signup completes, classified excluded, public totals do not move — PASS

- Totals immediately before (GET /api/public/totals, 05:20:19Z): `{"creators":673,"totalFollowers":74394680,"localFollowers":23413645}`
- POST /api/auth/register (creator quick claim, b420proof@mailinator.com, handle @b420proof, 2,000 Instagram followers, 40% local) → 201, record: id `98a0bc1b-0dd6-4e26-adb2-50126b5b8bc3`, status `pending` (normal flow), `tester: true`, `testExcluded: true`, `testExcludedReason: "test_domain:mailinator.com"`, `testExcludedAt: 2026-12-16T05:20:22.107Z`.
- Totals immediately after (05:20:29Z): `{"creators":673,"totalFollowers":74394680,"localFollowers":23413645}` — identical. The fixture's 2,000 followers / 800 local followers counted nowhere.

## (2) Real-domain signup NOT excluded, counts as before — PASS

- POST /api/auth/register (creator quick claim, b420realproof@brightlanternmail.com, handle @b420realproof, 4,321 Instagram followers, 50% local) → 201, `tester: false`, no testExcluded fields.
- Totals after (05:20:39Z): `{"creators":674,"totalFollowers":74399001,"localFollowers":23415806}` — creators +1, totalFollowers +4,321 exactly, localFollowers +2,161 (4,321 × 50%, rounded). Counts exactly as a normal signup did before this build.

## (3) Tester badge + reason visible in admin — PASS (payload + shipped code), live screenshot UNPROVEN

- Fixture-suite proof against the real admin API: the admin applications payload for an excluded record carries `tester: true` and `testExcludedReason`, the admin pending queue excludes excluded pending creators while including a real one, and the shipped public/app.js renders the Tester badge with the reason in both admin surfaces (card badge `Auto-excluded: <reason>`; applications row `Tester: <reason>`).
- UNPROVEN: a visual screenshot of the live Admin console. That needs Jeff's admin session, which this run does not have. The two proof fixtures below are pending/visible in Admin for Jeff to see the badge on.

## (4) Totals reconciliation before/after — PASS

- Pre-build live totals (on -419, 05:19:02Z): creators 673, totalFollowers 74,394,680, localFollowers 23,413,645.
- On -420 before any proof fixture (05:20:19Z): identical (673 / 74,394,680 / 23,413,645). The deploy itself moved nothing.
- After the mailinator proof fixture: identical (excluded, as designed).
- After the real-domain proof fixture: 674 / 74,399,001 / 23,415,806 — the +1 creator is the real-domain proof fixture ONLY.
- The 10 existing Dec 15 fixtures are still unflagged (out of scope; needs Jeff's admin session). Nothing in this build touched any existing record: no emails sent by the build, no deletions, no status changes to real creators. No existing real creator was observed matching a pattern in anything this run read (the only production records created or read were the two proof fixtures and the public totals).

## Proof fixtures for Jeff's removal list (created by this review, production)

1. **@b420proof** — b420proof@mailinator.com — user id 98a0bc1b-0dd6-4e26-adb2-50126b5b8bc3 — creator, pending, tester-flagged (test_domain:mailinator.com). Counts nowhere; safe to delete or leave flagged.
2. **@b420realproof** — b420realproof@brightlanternmail.com — user id 58c6a091-1492-4e9f-90c8-8283a7277bfd — creator, pending, NOT flagged (by design, to prove real signups count). It currently adds +1 creator / +4,321 followers to the public totals until Jeff deletes it in Admin.
