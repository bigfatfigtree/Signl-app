# Build -294pw proof — Admin "Set login password" for partner accounts

Stamp: 2026.12.09-295 · Base: 698d861 (Build -294, origin/main; rebased onto the claims-signups build after it shipped first and took the -294 stamp) ·
Worktree: ~/workspace/signl-app-build294pw (branch build-294pw).

## What was built

Server (netlify/functions/lib/router.js, additive, inside the
existing admin block beside the other partner actions):
- New route POST /api/admin/partners/:id/set-password { password }.
  Admin-only (same gate as every /admin route). 404 unless the
  target is a partner login; 400 under 10 characters.
- Implementation reuses the reset machinery exactly: the handler
  mints a token with issuePasswordResetToken(target) and
  immediately consumes it through handleReset itself (the same
  function POST /api/auth/reset runs). So the password is stored
  via the reset path's scrypt hashing, a dual-role linked side
  syncs, the token + pointer are deleted, and every existing
  session of the partner's is revoked — identical effects to a
  completed reset, except no email exists anywhere in the path:
  the route never calls deliverEmail/sendEmail (pinned by the
  verify suite reading the route's own block).
- Password only: the partner record (markets, share, code, deal,
  brand, scopes) is never written by this route; the partner
  PATCH (and its known market re-save behaviour) is untouched.
  An audit event admin_set_partner_password records the set.

Client (public/app.js, additive):
- Every Admin -> Partners card gains a "Set login password"
  password field + button under Save partner, with one plain
  line: no email is sent, nothing else changes, other sessions
  sign out. adminSetPartnerPassword() posts ONLY { password }
  to the new endpoint; it is not part of the Save partner PATCH.

## Verification

- scripts/verify-build294pw.mjs: 33 passed, 0 failed. Covers
  source pins (incl. no-email in the route block), anonymous +
  signed-in-creator rejection, short-password 400, non-partner
  404, set -> old password dead / new password signs in through
  the real login route / console renders, zero email events
  emitted by the set, no live reset token left behind, pre-set
  session revoked, partner record byte-identical, audit event
  present, and regressions: original USD Demo Media Group and
  demo-ca both seed, take a password through the NEW action,
  sign in and render; /api/public/totals identical pre/post;
  no market live in bootstrap.
- scripts/verify-build293.mjs re-run on this codebase: 65
  passed, 2 failed — the 2 failures are that suite's own stamp
  pins (it expects 2026.12.09-293; this build is -294). Every
  functional Pattison check passes.
- docs/build-294-proof/walk294pw.py: 15 passed, 0 failed
  (fixture store, real Chromium): admin signs in, seeds
  Pattison, sets Paul's password to NorthPeak-2026 through the
  NEW action, zero email events, Paul signs in with it and the
  Pattison Home renders at 1280 + 390 with every <img> loaded.
  Shots: shots/01-admin-partners-set-password-1280.png (the
  Pattison card's new field + button), shots/02-pattison-home-
  1280.png, shots/02-pattison-home-390.png — all read by the
  builder before filing.

## Production

- Pre-deploy fence (2026-12-09 ~17:10 ET):
  GET https://app.magpielocal.com/api/public/totals =
  540 creators · 57,437,730 totalFollowers · 19,545,260
  localFollowers (matches the coordinator's 16:53 ET reading).
- Post-deploy fence + live stamp + production password status:
  see the addendum appended below after the push.

## Production addendum (2026-12-09, after the push)

- Deploy: pushed build-294pw -> origin/main (cdb39ee + e56e5e6)
  on top of the claims crew's -294 (caa8de5/698d861, which had
  shipped first and taken the -294 stamp; this build rebased
  onto it and bumped to 2026.12.09-295; claimsSignups294 is
  intact in the shipped router.js, 7 references, and their
  verify-build294 suite passes 36 checks on this tree with only
  its own -294 stamp pins failing, as expected).
- Live stamp confirmed by curl: app.magpielocal.com serves
  2026.12.09-295.
- Fence AFTER: GET /api/public/totals = 540 creators ·
  57,437,730 totalFollowers · 19,545,260 localFollowers —
  identical to the pre-deploy reading. No leak.
- Live bootstrap: zero markets live ("marketLive":true count 0).
- PRODUCTION PASSWORD: NOT SET by this crew. The new endpoint
  is live and correctly refuses unauthenticated calls
  ("Sign in required"), and a production sign-in attempt with
  pk@pattisonmedia.com + NorthPeak-2026 returns "Email or
  password did not match" — the password has not been set yet.
  No legitimate crew-usable admin-auth route exists: the repo's
  scripts/docs only ever authenticate fixture admins
  (admin@signl.test in a local store); the production admin is
  Jeff's own env-set account, and the Netlify API token is
  expired, so there is no env route either. Direct store writes
  were not attempted (policy-stopped earlier tonight).
  Exact manual steps for an admin-signed-in session (Jeff):
  app.magpielocal.com -> Admin -> Partners -> Pattison Media
  card -> "Set login password" field -> type NorthPeak-2026 ->
  tap "Set login password". The card confirms "Password set for
  pk@pattisonmedia.com. No email was sent." Paul can then sign
  in with pk@pattisonmedia.com / NorthPeak-2026 and change it
  himself from his account settings.
