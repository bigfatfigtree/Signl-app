# Build -331 proof: Partner Sales Kit

Rendered QA: `node scripts/qa-build331-seed.mjs <db>` + dev server +
`python3 scripts/qa-build331.py` — 22/22 passed (390px + desktop),
fixture accounts only, throwaway local DB.

Screenshots (all read by the builder):
- `saleskit-entry-390.png` / `saleskit-entry-desktop.png`: the Sales Kit
  tab in the partner portal, business picker loaded with the real
  Nashville business record.
- `saleskit-match-390.png` / `saleskit-match-desktop.png`: match results
  for Hot Chicken Place (fixture Nashville business record): 3 approved
  creators, 22k combined local followers in the app's compact form,
  cards at 12k / 8k / 2k.
- `saleskit-proposal-nashville-390.png` /
  `saleskit-proposal-nashville-desktop.png`: the generated public
  proposal page at /proposal/<token>: 3 creators, 22,000 combined local
  followers, cards 12,000 (80% local, paid from $250) / 8,000 (40%) /
  2,000 (50%), the four business points, plan book prices
  $199 / $349 / $699, "Your first campaign is free" with the clarifier,
  market-level honesty footer, real Magpie logo (asserted
  naturalWidth > 0), no horizontal overflow, no broken images.

The numbers on every surface were asserted against the underlying
fixture records by hand: 15,000 x 80% = 12,000; 20,000 x 40% = 8,000;
4,000 x 50% = 2,000; combined 22,000.

Battery: `node scripts/verify-build331.mjs` — 41 passed, 0 failed.
