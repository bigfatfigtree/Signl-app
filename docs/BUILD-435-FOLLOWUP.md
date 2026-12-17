# Build -435 follow-up — the Discounts room, discount codes, and the Stripe path

Jeff, 2026-12-17 17:46–17:47 ET: the admin control gets its own top-level
left-nav entry called **Discounts** ("That's the area I go to"); it must
actually change billing; discount codes live in the same area; and it all
has to function through Stripe. Built on branch `build-435-admin-terms`
on top of 546393e. NOT pushed.

## What was built

**Admin → Discounts (new top-level rail entry, Jeff-only).** One room:
- Every business with custom terms: name, market, status, the chain in
  the same plain words the business sees, the current period tagged
  "now". Searchable by business name or market.
- A picker for ANY business (search, first 50 shown) that opens the SAME
  terms editor as Review → More → Custom price terms — same endpoint
  (`POST /admin/custom-terms`), same storage (`business.customTerms` +
  `customTermsLog`), same `planChargeFor` pricing. Nothing forked. The
  editor now offers all 6 period rows the server accepts (was 4).
- The market launch-date control lives here too (same endpoint and
  cascade as the Markets room; saving from either place refreshes the
  room you are in).
- Gating: the API gate denies `discounts` / `discount-codes` /
  `custom-terms` for non-super admins, and both room-flag maps (server
  `ROOM_FLAGS`, client `adminTabsAllowed138`) carry `"Discounts":
  ["__jeff_only__"]`, a flag no teammate role holds.

**Business side: unchanged shape.** No Discounts tab, page, or panel
(Jeff's 17:39 reversal stands — regression-checked). Two minimal
additions only: a "Have a code?" field in the Wallet plan panel, and an
optional code field on the business signup form.

**Discount codes** (`discountcode:` store records — NOT the older
`business.discountEnabled/discountPct`, which is the separate
audience-code system and never prices plans). A code carries: text,
kind (free / percent off / amount off / flat $ per month), value,
duration (N months or ongoing), optional start/expiry dates, optional
usage limit, scope (any business / one market / one named business),
active on/off, redemption count + who redeemed. Managed in the
Discounts room (create, edit, turn off/on). Redemption at signup
(`discountCode` in the register body; a bad code never blocks signup —
the outcome rides in the response) or from the Wallet
(`POST /me/redeem-code`). A valid redemption lands as custom terms
through the same storage and pricing path, logged in `customTermsLog`
as `action: "code"` naming the code. Invalid, expired, not-yet-started,
exhausted, out-of-scope, inactive, or already-redeemed codes are
refused with a plain message and change nothing.

**Precedence rule (one rule, both doors): the most recent application
wins.** A code redemption replaces whatever terms are on the account;
a later hand-set save (or clear) replaces the code's terms. The terms
log records every change in order.

**Stripe wiring (the link that was NOT wired before this build).**
Before: self-serve checkout priced purely from the founding catalog
price ids + the FOUNDING100 coupon; custom terms priced only the
in-app receipts, so Jeff's terms never reached Stripe. Now:
- Checkout for a business with terms prices the CURRENT step of its
  chain (via `termsBillingSteps`, the same `planChargeFor` math the
  receipts use) through an ad-hoc monthly price on the plan's own
  Stripe product (cached per product+amount in the store). The
  founding coupon does not stack on terms. If the terms cannot be
  priced end to end, checkout falls back to the untouched catalog
  path rather than misprice.
- On `customer.subscription.created`, a chain with more than one step
  is laid out as a Stripe subscription schedule (one phase per step,
  boundaries at month grain), and the schedule id is recorded on the
  business. Single-step terms need no schedule. Schedule failures are
  logged (`billing_terms_schedule_failed`), never thrown — the
  subscription stands.
- No terms and no code: the catalog path is byte-for-byte the old
  behavior (catalog price id + founding coupon when Stripe holds it).

## Verification

- `scripts/verify-build435-discounts.mjs` — **76 passed, 0 failed.**
  Boots the app against a fake Stripe HTTP server (the established
  `STRIPE_API_BASE` pattern; test mode by construction). Covers: the
  nav entry + area payload; non-admin/business/anon refusals; the
  end-to-end billing proof from the area (chain free → $49×3 → $99
  charges exactly $0/$49/$49/$49/$99 by month on the receipt export;
  an edit changing a rate AND a start moves charges to $0 / standard
  $199 / $59 / $99; a clear returns $99 founding-credit then $199);
  codes (redeem at Wallet and at signup — 25% off prices $199 at
  $149.25; double redemption, usage limit, inactive, expired,
  not-yet-started, out-of-scope, unknown all refused, billing
  untouched); precedence both directions with the terms log order
  [set, code, set]; Stripe (terms checkout hands Stripe the $0
  ad-hoc price, no coupon; the created webhook produces a schedule
  with phases $0 → $49 → $99 ending at +1 and +4 months, schedule id
  recorded; the code variant checks out at $49 with NO schedule; the
  no-terms business checks out at the catalog price WITH the
  founding coupon and mints nothing).
  Stripe object ids from the run: prices `price_terms_1` ($0),
  `price_terms_2` (4900¢), `price_terms_3` (9900¢); sessions
  `cs_test_1..3`; schedule `sub_sched_1` on subscription
  `sub_terms1`. (Ids are from the fake Stripe the suite boots —
  the app's Stripe client only ever talked to it.)
- `scripts/verify-build435.mjs` — **55 passed, 0 failed** (unchanged).
- `scripts/verify-billing.mjs` — **26 passed, 3 failed** (known
  baseline, same three).
- `scripts/verify-admin.mjs` — **29 passed, 22 failed** (known
  baseline).
- `scripts/qa-build435-discounts.py` — **15 passed, 0 failed.**
  Rendered QA in Chromium, screenshots read by the builder:
  `docs/qa-435-discounts/discounts-desktop.png` (the room, all four
  sections), `discounts-390.png` (room at phone width, no overflow,
  no broken images), `discounts-editor-390.png` (the shared editor
  open inside the room with the Mission chain loaded, all 6 period
  rows), `business-wallet-390.png` (Wallet with the plain code
  field; bottom bar Home/Find/Maggie/Notifications/Menu — no
  Discounts tab).
