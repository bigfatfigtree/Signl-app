# Build -284 — INDEPENDENT REVIEW (reviewer ≠ builder, Jeff's 2026-11-09 rule)

Worktree: ~/workspace/signl-app-build284, branch build-284-status-lock, base origin/main 1f50263 (Build -283).
Reviewer ran every suite and probe below personally on 2026-12-08; nothing taken from the builder's report.
Review only — no commit, merge, push, or deploy performed; no real creator record touched (all testing on local fixtures, SIGNL_MAIL_STUB=1).

## VERDICT: SHIP

No defects found that block the ship. Four non-blocking observations are listed at the end.

## A. Suites re-run by the reviewer (actual numbers)

| Suite | Builder claim | Reviewer result |
|---|---|---|
| verify-build284 | 61/61 | **61 passed, 0 failed** |
| verify-build283 | 25/25 | **25 passed, 0 failed** |
| verify-build282 | 37/37 | **37 passed, 0 failed** |
| verify-build281 | 30/30 | **30 passed, 0 failed** |
| verify-business | 96/96 | **96 passed, 0 failed** |
| verify-build265 | 31/31 | 31 passed, 0 failed |
| verify-build266 | 37/37 | 37 passed, 0 failed |
| verify-build268 | 54/54 | 54 passed, 0 failed |
| verify-build269 | 65/65 | 65 passed, 0 failed |
| verify-build270 | 49/49 | 49 passed, 0 failed |
| verify-build271 | 39/39 | 39 passed, 0 failed |
| verify-build272 | 35/35 | 35 passed, 0 failed |
| verify-build273 | 81/81 | 81 passed, 0 failed |
| verify-build278 | 46/46 | 46 passed, 0 failed |
| verify-build279 | 58/58 | 58 passed, 0 failed |

Pre-existing failure spot-check: verify-autodecisions = **60 passed / 1 failed** on this tree AND **60/1 with the identical failure label** ("rule A: approval email queued exactly once (standard template path)") on a pristine origin/main (-283) worktree the reviewer created and removed. Confirmed pre-existing, not caused by -284. verify-build246 / verify-build249 not re-run (per brief: do not chase).

Reviewer's own adversarial probe (fresh local store, 14 checks, all passed): stale pending over approved blocked with other fields applied + reviewedBy/reviewedAt preserved; missing-status write over approved blocked (logged as "(missing)"); pending over rejected blocked; approved→rejected decision-shaped write passes the guard untouched; pending-over-pending applies with NO blocked event; non-user keys untouched; null / array incoming values pass through without crashing; stored values of unexpected shape (string / number / array) do not crash a pending write; exactly the expected status_regression_blocked events logged, with a real caller path (e.g. the probe's own frame); facade exports complete.

## B. Diff audit (store.js + router.js read in full)

Diff stat: 17 files, +339/−51 — store.js, router.js, build.js stamp, public/index.html stamps, 13 verify-suite re-pins, plus untracked proof docs + verify-build284 + two fixtures. Nothing else.

### Choke-point completeness — PASS
- `grep -rn "@netlify/blobs"` / `getStore` across the whole `netlify/` tree (lib + all function entry points): the ONLY consumer is `netlify/functions/lib/store.js` (require at store.js:147). No other backend module touches Blobs directly.
- The exported `set` is `guardedSet284` and nothing else; there is no exported unguarded set, and the internal `backend` object is not exported. Every module imports the same facade (`require("./store")`; bizdev via `storeLib` + `store()` accessor, same object).
- Dynamic-key writes audited individually: every variable-key `store.set` in router.js and bizdev.js resolves to a non-user prefix (pageview:, snapshot:, msgstate:, acode:, approvalfanout:, signupfanout:, favorite:, accrual:, bdev* flags, row.key/r.key values drawn from application:/vdeal:/aoffer:/acode:/note:/bdevlog:-family lists, etc.). NONE can resolve to a `user:` key at runtime — and even if one hypothetically did, it would still pass through guardedSet284, which keys on the resolved key string. The guard is therefore complete by construction, not by call-site discipline.

### LOADER RULE — PASS
- The diff adds NO prefix scan / list / listKeys call anywhere (the only `list`/`listKeys` lines in the diff are the facade re-exports in store.js).
- The guard's cost is ONE point `backend.get` per `user:` write whose incoming status is pending/missing; writes carrying a decision skip the read entirely. Nothing is added to any read path.
- `approvalEmailPlan284` reuses the pre-existing -239 read (`listEventsForSubject`, limit 100) — same cost shape as the guard it replaces. Its call sites: the fan-out drain (off the request path, twice per job exactly as -239 was), applyAutoDecision (replacing the identical -239 walk), and queueApprovalFanout246 ONLY inside the done+sent settle branch (a re-approval of an already-delivered record). The first-approval decision path keeps its -246 cost shape: one job-record point read, no event walk.

### Fail-open safety — PASS
- Stored-read failure: caught, treated as no stored record, unguarded write proceeds (documented posture, availability first).
- Event-log failure after a blocked write: caught and console.error'd; the preserving write has already landed and is returned.
- Unexpected shapes verified by probe: incoming null / array / non-object → guard skips cleanly to the plain write; stored string / number / array / null → no crash, no corruption, write proceeds.
- Lazy events require: `require("./events")` happens inside guardedSet284 at call time, never at module load. events.js requires store.js at its top; by the time any set() runs, store.js is fully loaded, so the circular require resolves to complete exports. The blocked-event write itself is an `event:` key, which the guard passes straight through — no recursion.

### Decision-path integrity — PASS
- applyReviewDecision243's decision write carries "approved"/"rejected" — the guard only fires on pending/missing incoming status, so it can never block or alter a decision. Re-approval (stored approved → incoming approved) and manual approval→rejection / rejection→approval all pass untouched: Jeff's manual decision authority is intact; only the pending-ward regression is locked, exactly per his rule.
- The under-minimum writes in both decision functions carry the record's own current status (pending in the normal case, where the stored record is also pending → guard inert). Verified in code and by suite section (d).
- applyAutoDecision still early-returns unless the in-hand record is pending (router.js, first line of the function), so it cannot carry "pending" onto a decided record; its approve/reject writes are decision-shaped and guard-inert. Fan-out job writes use `approvalfanout:` keys — non-user, guard-inert.
- One cosmetic edge (observation 3 below): a stale under-minimum stamp can land on a concurrently-decided record, but its STATUS is preserved by the lock, which is the field the lock exists to protect.

### Facade compatibility — PASS
- Codebase-wide census of `store.*` usage: set (653), get (576), list (195), del (81), getMany (29), listKeys (23), versionFor (10), version (4) — every one exists on the new facade with the same semantics (thin wrappers over the same backend object; version/versionFor/isLocal attached exactly as before). bizdev's `storeLib.versionFor` guards and router's memo helpers work unchanged (proven by the passing bizdev/business suites). No caller uses `store.delete` or any other removed name. The backend's own set/del still bump the global + per-prefix version counters, so all version-keyed memos invalidate exactly as before.

## C. Audit-claim verification — PASS (142 confirmed)
Independent recount of `store.set("user:…")` / `` store.set(`user:…`) `` sites, including bizdev's `store().set(...)` form:
router.js **126**, bizdev.js **6**, national.js **4**, recruiters.js **3**, pilots.js **2**, auth.js **1** = **142**. Matches write-path-inventory.txt exactly.
Dynamic-key claim ("no dynamic-key user writes exist") independently verified per section B — TRUE, and moot besides, since the guard sits on the resolved key.

## D. Email-fix logic — PASS
- **Resend permit cannot chain.** resendPermitted = newest status_regression_blocked ts > newest approval_email_sent ts. The permitted re-send itself writes a fresh approval_email_sent (via deliverEmail), moving alreadySentAt past the blocked event; any later plan computes suppressed. Suite section (e) proves the full cycle; section (f) proves the no-blocked-event case stays suppressed with the original date named.
- **Drain double-check cannot double-send.** The drain plans before the send flow and re-plans after the "sending" transition; if a rival's send landed in between, the second plan sees the rival's newer approval_email_sent, computes suppressed, logs approval_email_suppressed, and does not send. Claim ownership (claimId + state re-reads + deliverEmail's preSendCheck) is unchanged from -246 and composes with the plan checks.
- **Queue/drain disagreement is safe in both directions.** Queue permits → drain re-plans and can still suppress (no send). Queue settles (no permit) → nothing queued, response reports "suppressed" with the original date. The response note is built only from the queue outcome (point reads); the drain's plan is the final send-time authority, as documented.
- **Bulk route surfaces approvalEmail too**: the bulk handler passes `out.approvalEmail` through per result (router.js bulk review route), and the single route returns it at top level. Both creator and business approve branches capture the queue outcome.
- approvalEmailAlreadySent239 now has zero callers (definition retained) — the plan fully subsumes it at all three former call sites (drain ×2, auto-decision). Harmless dead code; see observation 1.

## E. Older-suite diffs — PASS, exactly as claimed
`git diff origin/main -- scripts/` inspected in full: verify-build265/266/268/269/270/271/273/278/279/281/282/283 change ONLY the -283 → -284 stamp pins (check-name strings AND the regex/string bodies, e.g. `/2026\.12\.08-283/g` → `-284`). verify-build272 additionally rewrites the one dedupe-guard check to assert the plan wiring (`await approvalEmailPlan284(` count ≥ 2 — actual count is 4 including the queue's `.catch` form — plus the `plan.suppressed = !plan.resendPermitted` body pin). No other assertion in any older suite was touched. build.js + index.html diffs are the stamp bump only (BUILD_ID + 5 shell stamps).

## F. Hard constraints — PASS
- No market-state changes: markets.js untouched, no `config:markets` write anywhere in the diff; zero markets live before/after (nothing in the diff can flip one).
- No record deletions: no new `store.del` on user records anywhere in the diff.
- No real creator data edited: all builder + reviewer testing ran against local fixture DBs.
- No real email sends: verify-build284 and fixture284-drain run with SIGNL_MAIL_STUB=1; sends are asserted from the event log only.

## Non-blocking observations (not defects against the brief; ship as-is)
1. `approvalEmailAlreadySent239` (router.js:9033) is now dead code — definition only, zero callers. Harmless; a future cleanup can delete it.
2. The plan's event walk inherits the -239 guard's pre-existing limit: `listEventsForSubject` returns at most the 100 newest subject events, so a record with 100+ newer subject events between its approval_email_sent and a blocked event would read as "never sent" and the drain would send. Identical exposure existed under -239; -284 does not widen it.
3. If applyAutoDecision's under-minimum branch runs on a stale pending copy of a record that was concurrently approved, the lock preserves the approved status (correct) but the `underMinimum` stamp still lands on the approved record. It is cleared by the next approval-path write (`delete target.underMinimum` / `delete u.underMinimum`). Cosmetic only; no status impact.
4. In the drain, a job suppressed by the plan is closed `done` with `sent: true` — the pre-existing -246 settle semantics (a prior send exists, so the record's fan-out IS delivered). Consistent with approvalJobSettles246; noted only so nobody reads the job flag as "this job sent".

## Bottom line
The lock sits at the one true choke point, fails open without crashing or corrupting on any shape probed, leaves both decision paths fully able to decide, preserves the store facade every module depends on, adds no scan to any request path, and the one permitted email re-send provably cannot chain. The builder's numbers, counts, and diff claims all reproduced independently.

**SHIP.**
