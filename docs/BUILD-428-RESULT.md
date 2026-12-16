# Build -428 — I Love Manchester registered in the Partner Viewer

**What:** one data line. `{"slug": "ilovemanchester", "name": "I Love Manchester", "cat": "partner"}` added to PAGE_DIRECTORY396 in netlify/functions/lib/router.js (alphabetical, between iliffe and impresa), plus a 4-line registry comment. Registry: 236 → 237 entries (Partners 169 → 170; Businesses 43, Music 23, Agents & Managers 1 unchanged). The other 236 entries are hash-identical to the -427 registry (pins in verify-build428). Stamps -428 (build.js + 6 in public/index.html). No new store reads (router store.get( count 623, unchanged). No behavior change anywhere else.

**Why:** the Manchester partner Jeff asked about ("Manc") is I Love Manchester, pitched 2026-11-03 to Chris Greenhalgh (advertise@ilovemanchester.com) with NO /for/ page (empty slug in the pitch record, partner-followup-engine data/pitches.json + stages.json). Every other pitched partner has a page; this one never got one. The Manc Group was NOT the pitched partner: the Dec 15 England hunt screened it OUT (trading company dissolved after a creditors' voluntary liquidation, Jan 2026; no current named decider, SET.md). Nothing was built for The Manc Group.

**Site page:** magpielocal.com/for/ilovemanchester.html, shipped on the site repo (signl ae23e3c4) from the standing /for/ template via the England generator. Company-only, Manchester market, 65% partner share model (£250 average subscription, 100/250 business rungs, labeled illustrative), walkthrough video embedded (the live cut every /for/ page serves), "Send an email" next step to jeff@magpielocal.com, no platform numbers or creator counts, no tracking language in copy. Logo gap, honest: no sourceable I Love Manchester logo file, so the page ships without the placeband, the same pattern as 6 of the 11 England pages.

**Review:** independent reviewer verdict SHIP. Diff audit clean (exactly the claimed change set; package.json carries only the verify wiring). Neighbor suites: verify-build427 54/2 (its two -427 stamp pins, supersession only), verify-build415 21/8 (its -415 stamp/count/hash pins, supersession only; all behavioral checks pass).

**Verify:** verify-build428 15/0 — source pins (stamp, counts, unique slugs, hash-identical rest, loader count) + behavioral (fixture store seeded with ilovemanchester pageviews; GET /admin/page-views as admin returns Partners at 170 with the entry carrying opens 3, longestSec 240, lastViewedAt and recent).

**Live proof:**
- Site: GET https://magpielocal.com/for/ilovemanchester returns 200; rendered at 390px via the Playwright relay chain and the screenshot read: correct name/city throughout, no horizontal overflow (scrollWidth 390), zero console/page errors, walkthrough video loads (readyState 4, 1920x1080, 166.7s, poster 1920w), the Magpie logo image loads.
- App: shell stamps + API x-signl-build header read -428 after deploy (see live-proof line in the record commit message).

**Unproven, plainly:** the Partner Viewer directory visually showing the new row inside Jeff's signed-in admin session cannot be driven from here (his session only); the directory payload on identical code is proven by the fixture suite, and the production endpoint answers 401 unauthenticated (live and gated). The follow-up engine has the I Love Manchester thread STOPPED (they replied 2026-11-03, an acknowledgment; a human owns the thread) — this build sends nothing and changes nothing about that; any follow-up using the new link is Jeff's call, with a draft shown first per the standing rule.

**Fixtures:** none created. No production data touched.
