# Build -336 proof: Rising-Local Radar

Rendered QA on fixture data only (scripts/qa-build336-seed.mjs +
scripts/qa-build336.py, Playwright full chromium against the
local dev server). qa-build336: 16 passed, 0 failed.

Fixture truth the screenshots were cross-checked against,
record by record:

- Bee Busy @busybee336: 20,000 total audience, 50% local =
  10,000 local. Three bookings completed in the window (posts
  submitted 3, 9, 20 days before the run); a fourth completion
  45 days out and one open booking do NOT count. Card reads
  "10k local followers" and "3 campaigns in the last 30 days".
- Nova New @newnova336: joined 5 days before the run, 24,600
  total, 50% local = 12,300. Card reads "12.3k local followers"
  and "New in the last 30 days · 12.3k local followers".
- Gal Grow @growgal336: audience snapshot (audsnap record) 30
  days before the run at 10,000 local; current 23,600 x 50% =
  11,800 local. Card reads "11.8k local followers" and "Local
  audience up 18% in 30 days".
- Virginia Beach: Quinn Quiet is approved but has no signal
  in the window. The market renders the honest thin state
  ("Not enough activity yet" in the partner portal, "not
  enough activity yet" in the admin Biz Dev view) and Quinn
  appears nowhere. The list is never padded.

Ranking on both surfaces: Bee (campaigns) over Nova (new
signup) over Gal (growth), matching the battery's score math.

Screenshots (all read by the builder, numbers verified
against the fixture records above):
- partner-radar-390.png: partner portal Markets tab, phone.
- partner-radar-desktop.png: partner portal Markets tab.
- admin-bizdev-radar-desktop.png: admin Biz Dev view panel.
- admin-bizdev-radar-390.png: admin Biz Dev view, phone.

Also asserted in the run: no horizontal overflow and no
broken images on the partner Markets page at 390px.
