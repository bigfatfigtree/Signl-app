# Build -333 Proof of Visit: rendered QA

Fixture data only (seed: scripts/qa-build333-seed.mjs, runner:
scripts/qa-build333.py, qa-build333 16/16). Dev server on
localhost:8952 against a throwaway fixture store; the report
page was read at its function path (production rewrites
/report/<token> to it, netlify.toml Build -326). The report
logo URL is built with https from the host (correct in
production); the harness served the real on-disk
public/assets/logo.png for that one URL so the image-load
assertion could run locally.

States proven, screenshots read by the builder:

- report-verified-390.png / report-verified-desktop.png:
  the green Verified visit badge card, gradient tick,
  "Maya checked in at Bella Notte · Thu, Dec 10 at 7:15 AM",
  above the metrics. No overflow, every image loaded.
- report-unverified-390.png / report-unverified-desktop.png:
  the same report with an unverified stored proof: one plain
  line, "Maya checked in · Thu, Dec 10 at 7:15 AM", and NO
  badge anywhere on the page.

Batteries: verify-build333 43/43, verify-campaign 128/128,
verify-build326 44/44.
