# Build -281 — builder proof

Branch: build281 · Stamp: 2026.12.07-281 · NOT deployed (coordinator deploys after independent review).

## Defect 1 — founding business view-as surfaces blank (Visits, Messages, Wallet Bookings)
Root cause (code level): the three surfaces are the business surfaces whose
rendering depended on marketplace fetches the founding gate refuses
(router.js MARKETPLACE_SECTIONS gate: /bookings and /messages 403 for a
founding business, FOUNDING_BUSINESS_MESSAGE).
- Wallet Bookings had NO founding branch at all: renderPlanTab always called
  loadBizWalletBookings125 -> GET /bookings -> 403 -> a bare error box inside
  the Wallet shell (reproduced locally: the tab showed only the founding
  refusal sentence, no explained empty state).
- Visits/Messages had founding intercepts ONLY in renderBusinessDash; the
  loaders themselves (loadMyVisits/loadThreads) fetch first and paint only
  after the fetch resolves, so any direct entry (deep link, Sig walk-to, or a
  slow/failed read) landed on an empty tab body or a heading over an error box.
Fix (public/app.js only; no server change, no loader on the request path):
- loadBizWalletBookings125: founding businesses get an explained pre-launch
  empty state ("Bookings open when <market> opens" + what will appear there)
  and no fetch fires.
- loadMyVisits / loadThreads: founding guard at the loader head (renders the
  existing founding Visits/Messages states) + a loading skeleton painted
  immediately for everyone else, so the tab is never blank mid-read.

## Defect 2 — no admin preview-as for creators
Root cause: POST /admin/creators/:id/view existed only for the dedicated
TEST creator (Build -126/-192 guard refuses real creators by design), and no
other door existed; Admin Creators/Requests offered no view-as control for a
real creator.
Fix:
- netlify/functions/lib/router.js: new POST /admin/creators/:id/view-as —
  any APPROVED creator (real or tester), mints the same read-only view
  session as the business view (auth.createViewSession, role "creator",
  label "Name (@handle)"), audit-logged admin_viewed_creator_account with
  via:"view-as"; exit reuses handleExitView (admin_exited_creator_view).
  adminGate138: view-as is Jeff-only for teammates, same as view.
  The test-creator door is unchanged and still refuses real creators.
- public/app.js: adminViewCreatorAs(id) mirrors adminViewBusiness (POST +
  reload); entry points: Admin Creators list ("Preview as" on approved
  rows), Requests row-more ("Preview as creator"), and the account detail
  panel ("Preview as this creator"). The existing ADMIN VIEW banner
  (renderViewAsBanner) shows the creator label; Exit view returns to Admin.

## Verify suites
- NEW scripts/verify-build281.mjs: 30 passed, 0 failed.
- verify-build279: 58/58 · verify-build278: 46/46 · verify-build273: 81/81 ·
  verify-build269: 65/65 · verify-build268: 54/54 · verify-build265: 31/31 ·
  verify-build266: 37/37 · verify-build270: 49/49 · verify-build271: 39/39 ·
  verify-build272: 35/35 (stamp re-pins to -281 in the suites that pin the
  current stamp, following the -279/-280 pattern).
- Pre-existing failures, identical on origin/main base (verified in a clean
  /tmp/base281 worktree): verify-build67 (demo-showcase checks, 58 ok both),
  verify-build68 (92 passed/5 failed both), verify-build125 (109/13 both),
  verify-build126 (42/6 both), verify-build192 (29/2 both, pins its own old
  stamp). No new failures.

## Rendered QA (Playwright, local dev server on this build, seeded founding
business + approved real creator; desktop 1280 and 390px; full text in
qa281-rendered-text.json, screenshots in this folder)
- Business view-as banner: "ADMIN VIEW · Viewing Repro Bistro's account ·
  Read only · Nothing you do here changes their account"
- Visits (both widths): "Visits open when Hampton Roads opens · When your
  market opens, this is where your creator visits live: who is coming, when,
  and the code they show at your counter..." + staff PIN + counter sections.
- Messages (both widths): "Messages open with your first campaign · Once
  your market opens and a campaign is out, you talk to creators here..."
- Wallet Bookings (both widths, NEW state): "Bookings open when Hampton
  Roads opens · Your business is on the founding list, so no creator can be
  booked yet and nothing has been charged. When your market opens and you
  book a creator paid... each booking shows up here with its cost and its
  status." (Before the fix this tab showed only the server's founding
  refusal sentence in an error box.)
- Creator preview-as via the Creators-list "Preview as" button (clicked in
  the UI): banner "ADMIN VIEW · Viewing Real Preview Creator
  (@realpreview281)'s account · Read only..."
- Creator Dashboard: real home ("Hi, Real · Maggie ... Set your paid rate
  so businesses can book you paid" + Businesses near your followers card).
- Creator Wallet: "Made $0.00 · On its way $0.00 · Paid out $0.00 · YOUR
  NEXT MOVE..." (real creator Wallet structure and values).
- Creator Find offers: real surface ("Find offers · 0 open visits near you ·
  No open visits match · Loosen the filters, or check back soon...").
- All visible <img> on the touched surfaces loaded (complete &&
  naturalWidth > 0).
- Known pre-existing noise: a "pageerror: Unexpected token '<'" appears on
  base code locally too (an asset answered with HTML by the local dev
  server); not introduced by this build.

## Fresh-eyes pass
Touched surfaces read in plain words; the new Bookings state names what
happens, when it opens, and what will appear. No new insider terms. The
creator Find offers empty state is the creator's own pre-existing copy.
