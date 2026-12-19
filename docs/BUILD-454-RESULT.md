# Build -454 (REBUILD) — pending-home text cut + overdue-line fix

Status: LOCAL ONLY, NOT PUSHED. Tree: ~/workspace/signl-app-build-454
(worktree of the canonical signl-app repo, created locally from its
object store — no network fetch). Base: origin/main ba2c6b85
(Build -453, live). Stamp: 2026.12.18-454 (6 spots in index.html).

Why a rebuild: the original -454 tree vanished from disk after its
renders were copied out; its local commit was never pushed. This
rebuild re-applies the first crew's reported spec exactly, plus
Jeff's overdue-line fix (ordered 2026-12-18 20:51 ET), which the
original build did not have.

## Word counts (innerText of the pending surface, seeded -453
fixtures, measured by this crew on BOTH codebases, same method;
phone and desktop identical)
- Pending creator home: 419 (-453) → 117 (-454)
- Pending business home: 304 (-453) → 101 (-454)
The business count (101) and both base counts (419 / 304) match
the original crew's reported numbers exactly. The original -454
creator count was 136 with the old 30-word overdue line still in
place; the rebuild's 117 includes the new 10-word line.

Fidelity proof: the rebuilt business renders are byte-identical
to the original crew's surviving renders (sha256 a35e2dcd… phone,
39a13f2a… desktop). The creator renders differ from the original
crew's only in the overdue line, per the fix below.

## The cut (public/app.js)
- Creator status card = heading + decision chip only (welcome
  line and thanks paragraph removed). Decision chip kept verbatim:
  "Decision or a clear status within 2 business days" (locked
  promise copy).
- Market card (creator + business): headline + one line,
  "You are in early. Your founding place is held." Unlisted-market
  variant cut to one line the same way.
- Creator "What happens next" rows, verbatim: "We review
  applications by hand." / "Approval opens your full home." /
  "Businesses book finished profiles first."
- Business "What happens next" rows: "Decision within 2 business
  days." / "Approval opens your full home." / "Activation in
  application order."
- "What you can do now" block DELETED on the creator home and the
  business local branch. (The national business branch — a
  separate dormant Build -178 surface — keeps its -453 copy by
  design; only its header sub-line and signed-in-as line were
  shortened with the rest.)
- Photo upload: the raw file control is gone from view. One
  designed black button row, "Add your photo" — a <label
  class="btn" for="pending-photo"> bound to the hidden input;
  same handler (uploadPendingPhoto via onchange) and endpoint.
- Roster panel: slim for pending users only, keyed on
  status === "pending" (numbers + labels; intro prose, ladder
  explainer, tap-to-copy line, and the points-why prose cut;
  points line is now "Points: +3 per sign-up · +10 per approval.").
  The approved branch is byte-identical, so the Momentum tab
  renders exactly as before. The share block is built once above
  the branch (single approved placement — verify-share pins the
  placement count at five + definition).
- Claim payoff prose cut to single lines ("Put it in your bio.";
  rate explainer now "You keep 97%. Magpie holds the payment
  until the booking is done. Minimum … ."). Copy-link control
  and rate form functionally untouched.
- Business panel values, verbatim: "None picked. First campaign
  free." / "Held in application order" / "Locked while you stay
  subscribed" (unchanged) / "Free. We take nothing." / "Nothing
  due now. Handled at activation."
- Business intro line: "Founding business list, {place}."
  Signed-in-as note: "Signed in as {email}." Header sub:
  "You are signed up."
- Free line shortened on this surface only: "Magpie is free for
  creators. Always." (the shared CREATOR_FREE_LINE constant is
  untouched). 500 line: "Magpie starts at 500 total followers."
- Queue badge kept; the explanatory line under it removed.
  "Every application is reviewed by a person." paragraph removed.
  Wrong-market teaser: "Wrong market? Move it now, or later from
  Profile." (form itself functional, unchanged). Under-minimum
  notice and candidates prompt: functional, unchanged.
- ES translations updated alongside every changed creator string.

## Overdue fix (netlify/functions/lib/router.js, reviewStatusLine226)
- EN before: "We are still on your application. Reviews usually
  take up to two business days, and yours needs a little more
  time. We will email you the moment it is decided." (29 words)
- EN after: "Still in review. We email you the moment it is
  decided." (10 words)
- ES before: "Seguimos trabajando en tu solicitud. Las revisiones
  suelen tardar hasta dos días hábiles, y la tuya necesita un poco
  más de tiempo. Te escribiremos por correo en cuanto se decida."
- ES after: "Sigue en revisión. Te escribimos en cuanto se decida."
Substance preserved (still being worked on + email on decision).
No siblings: the function is the only one of its kind; its other
consumer is the review_still_on_it bilingual notification, which
inherits the short line. Client-side fallback copy in
pendingNote226Html is not on the rendered path (the server always
supplies reviewStatusLine for overdue users) and was left alone.

## Verification
- verify-453 (with the disclosed -454 updates in its header:
  pending-home check now asserts the -454 structure + absence of
  the can-do-now block; new business-local check; stamp -454):
  42 passed, 0 failed. (Base -453 suite on base code: 41/0.)
- Adjacent suites, fresh-state method (each run with the shared
  .localdb.json removed first, base code vs -454 code, failing
  check names compared): 29 of 32 compared suites identical,
  including verify-spanish 6/3, verify-quickclaim 51/23,
  verify-ladder (same), verify-campus 59/22, verify-referral
  (same pre-existing suite error). The three that moved assert
  deliberately superseded behavior and were updated with
  disclosed header notes, restoring their exact base failure
  sets: verify-build187 (3 checks), verify-build47 (C5),
  verify-share (fixed in code instead — the share placement
  count is back to five + definition, suite untouched).
  A full 424-suite sequential sweep was also run both ways; its
  extra diffs traced to shared-.localdb.json state pollution
  between sequential runs (admin sign-in 401s etc.) and did not
  reproduce under the fresh-state method.
- Render proof: scripts/render-454.py, 28 passed / 0 failed —
  includes the QA image rule (every <img> loaded) on every page,
  verbatim-string assertions, hidden-raw-file-control assertion,
  and word counts. All five renders were read by the crew.

## Renders (~/workspace/build-454-visuals/, copies in
docs/jeff-review-454/)
- 01-pending-creator-phone.png
- 02-pending-business-phone.png
- 03-pending-creator-desktop.png
- 04-pending-business-desktop.png
- 05-pending-creator-overdue-phone.png (the seeded pending
  fixture is past the 2-day promise, so 01/03 show the same
  shortened line; 05 is the dedicated overdue capture)

Tree left in place at ~/workspace/signl-app-build-454, committed
locally on branch build-454. NOT pushed.
