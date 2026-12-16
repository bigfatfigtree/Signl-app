# Build -423 — Instagram connect launch (Jeff's order, 2026-12-16)

## Why
Meta App Review was approved 2026-12-15 (instagram_business_basic +
instagram_business_manage_insights) and the connect lane shipped
server-side in Build -405, but no real creator had ever connected end
to end. Jeff asked why the connect was not launched in the creators'
dashboard. The launch check found the lane live but unlaunched in the
UI (below). This build is the launch.

## What was live before (production, Build -421, checked 2026-12-16)
- Server lane complete: OAuth start/callback, sync, disconnect routes;
  `instagramConfigured: true` in production; the start route 302s to
  the real Instagram OAuth (client_id 4792743461051043, redirect
  https://app.magpielocal.com/api/me/platforms/instagram/callback,
  both approved scopes). Proven live with a throwaway fixture creator
  (@igconnectprobe, tester-flagged, counts nowhere).
- The burial, for approved creators:
  - The profile-completion checklist had NO connect step at all.
  - The Connected accounts panel sat on the Profile tab BELOW the
    entire profile editor, at both render sites.
  - The live-market home had a connect prompt (Build -108), but the
    founding home, the home every creator actually sees since no
    market is live, had only photo + invite ideas.
  - A pending creator sees only the in-review home; no connect UI
    exists before approval (by design, unchanged).

## The fix (4 changes)
1. router.js `profileCompletionItems`: when
   `platformConnect.instagramConfigured()`, an OPTIONAL item is
   appended: `{ id: "connect", label: "Connect Instagram so your
   follower count verifies itself", points: null, done:
   !!platformSync.instagram, required: false }`. Completion is
   computed from required items only, so it never gates; the item is
   absent entirely when the lane is unconfigured.
2. public/app.js, both Profile render sites: `connectedAccountsHtml(u)`
   moved BEFORE `creatorProfileHtml(u)`; the panel now opens the
   Profile tab.
3. public/app.js, founding-home Next steps queue: new `cr_connect_ig`
   idea, gated on bootstrap `platformConnect.instagram.oauthConfigured
   && !platformSync.instagram` (the same gate as the live home), text:
   "Connect Instagram and your follower count checks itself against
   Instagram's own numbers. Businesses see a Synced mark next to it,
   and your local share can earn the Verified mark." Its button goes
   to the Profile tab and scrolls to #connected-accounts.
4. public/app.js `earnActionFor`: `case "connect"` routes checklist
   rows to the panel.
Stamps 2026.12.16-423 in lib/build.js and public/index.html (6 spots).
New scripts/verify-build423.mjs (19 checks) wired into the verify
chain. LOADER RULE: router store.get( count unchanged at 619.

## The renumber
This build was built and fully reviewed as "-422". Before it could
push, a parallel build (the Admin Stats blank-cards fix Jeff also
ordered 2026-12-16) shipped under -422 (203b139 + record 3f60f43).
The launch build was renumbered to -423 and re-applied clean on top
of -422; a second independent reviewer delta-checked the renumbered
diff (the -422 stats fix verified intact; verify-build422 then reads
29/1, the one failure being its own -422 stamp pin, supersession
only). See REVIEW-423.md.

## Suites
- verify-build423: 19 passed, 0 failed.
- verify-build422 (on the -423 tree): 29 passed, 1 failed (stamp pin).
- verify-build420: 36 passed, 2 failed (stale stamp pins only).
- verify-build421: 48 passed, 2 failed (stale stamp pins only).
- verify-platformconnect: 40 passed, 5 failed, IDENTICAL failure set
  on a pristine origin/main checkout (pre-existing: Discover
  visibility + business-payload Synced-mark checks; untouched here).

## Local rendered QA (xmedium-qa Playwright chain, seeded approved
creators, dummy Meta env)
- Founding Home Next steps shows the connect idea with its button:
  docs/shots-423/home-nextsteps-connect-idea.png.
- Clicking it lands on Profile scrolled to the Connected accounts
  panel at the very top (panel top = viewport top), Instagram row
  "Not connected" with a Connect Instagram button:
  docs/shots-423/profile-connected-accounts-top.png.
- The panel's Connect Instagram button fires the real start route;
  the captured OAuth request carries the callback redirect and both
  approved scopes (dummy client_id locally, as expected).
- Server payloads: a complete creator's items end with connect and
  complete stays true; an incomplete creator shows connect:false;
  platform state instagram:available.
- Every visible <img> on both screens asserted loaded
  (complete && naturalWidth > 0), per the workspace QA image rule.

## Live deploy proof (2026-12-16, after push of 6167dec)
- app.magpielocal.com serves all 6 shell stamps as 2026.12.16-423;
  /api/bootstrap healthy.
- Re-probe with the @igconnectprobe fixture session: /api/auth/me
  profileCompletion now includes the connect item verbatim
  (required:false, points:null); /api/me/platforms still shows
  instagram "available" with instagramConfigured true; the start
  route still 302s to www.instagram.com/oauth/authorize with the
  production client_id, the production callback, and both approved
  scopes.

## The honest boundary
A real end-to-end connect still requires a real creator's Instagram
login. Everything up to the Instagram login screen is proven on
production; no creator has completed a connect yet, so the callback,
sync, and Synced/Verified marks remain proven only against the local
stub harness (verify-platformconnect's YouTube lane exercises the
same machinery; the Instagram lane's server contract is pinned by
the production start-route probe above).

## Fixture for Jeff's removal list
@igconnectprobe (user d35b8d33-923e-499a-a766-10c4462fe217,
igconnectprobe@fixtures.dev, pending, tester-flagged) was registered
on production for the launch check and re-probe. It moves no counts.
Delete it whenever the other proof fixtures are removed.
