# TikTok Sandbox Demo — Checkpoint Report

Date: 2026-12-12. Scope: preparation only. Nothing merged, nothing
deployed, no credentials handled, no recording made. Branch under
audit: `connect-tiktok` at commit `04b534e`, based on Build -329
(`391f379`). Current main: `cd54e61` (Build -342).

Checkpoints in this report: (1) lane code audit for sandbox
operation, (2) verify battery run, (3) drift check against main,
(4) recording plan. Each claim below names its evidence; anything
not proven is labeled UNPROVEN.

## (a) Sandbox readiness verdict

**READY, with no code changes needed on the branch.** The lane can
run against TikTok's Sandbox exactly as built; the remaining work
is sequencing (merge, deploy, credential paste), not code.

Evidence from `netlify/functions/lib/platform-connect.js`:

- The lane reads exactly six TikTok env vars:
  `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET` (the gate —
  `tiktokConfigured()` is true only when both are non-empty),
  plus optional overrides `TIKTOK_REDIRECT_URI`, `TIKTOK_AUTH_URL`,
  `TIKTOK_TOKEN_URL`, `TIKTOK_API_BASE_URL`. No other file reads
  TikTok env (grep over `netlify/functions/`).
- TikTok's Sandbox is a separate app instance with its own
  client_key/client_secret, but it answers on the SAME endpoints
  the lane already targets
  (`https://www.tiktok.com/v2/auth/authorize/` and
  `https://open.tiktokapis.com`), and only Sandbox target users
  can complete its authorization. So a sandbox run needs nothing
  but the sandbox credential pair in the two gate variables. The
  endpoint-override hooks exist if that ever changes; they are not
  needed for the sandbox.
- There is exactly ONE credential-pair slot by design. That is
  safe here because no production pair is in Netlify yet (per
  parent context; not independently verifiable from this machine —
  the stored Netlify token returns 401): Jeff pastes the SANDBOX
  pair for the recording, and after TikTok approves the production
  app he replaces the same two values with the production pair.
  Nothing about the future production pair is disturbed.
- Redirect URI: `tiktokRedirectUri()` defaults to
  `${APP_URL || "https://app.magpielocal.com"}/api/me/platforms/tiktok/callback`,
  which is character-for-character the URI registered in both the
  production app and the Sandbox. `TIKTOK_REDIRECT_URI` does NOT
  need to be set.
- Router surface (router.js): `GET /me/platforms/tiktok/start`
  (bounces to `?tt=unavailable` when unconfigured; otherwise mints
  OAuth state and 302s to TikTok), `GET /me/platforms/tiktok/callback`
  (state consumed and checked against the signed-in creator, code
  exchanged, profile read, connection saved, first sync run),
  `POST /me/platforms/tiktok/sync`, `POST /me/platforms/tiktok/disconnect`.
  All creator-gated. The callback does NOT require the TikTok
  username to match a handle typed on the Magpie profile — the
  connection keys on the signed-in Magpie creator and labels itself
  from TikTok's returned username. Any creator account can
  therefore be the recording account.
- Client surface (public/app.js, lane commit): the TikTok row has
  its own copy throughout — "Connect TikTok" button, "Sync now",
  the connected notice ("TikTok is connected… shows to businesses
  as Synced"), the honest note that TikTok shares the follower
  count, not audience cities, and the disconnect confirm. No
  Instagram wording leaks into the TikTok row.
- Sync path: callback and Sync-now both run
  `syncTikTokForConnection`, which mirrors the synced count onto
  the creator's audience stack with the Synced label; disconnect
  removes the mirror and keeps the last count as an editable,
  Self-reported number — exactly what shots 4–6 of the packet's
  shot list need to show.

Verify battery: `node scripts/verify-tiktokconnect.mjs` on the
branch as it stands — **46 passed, 0 failed** (run 2026-12-12).
The battery covers the full stubbed flow (connect, sync,
disconnect, Synced mirror removal, unconfigured "planned" state,
`?tt=unavailable` bounce) against fixture accounts.

UNPROVEN: a live round trip against TikTok's real Sandbox. The
battery stubs TikTok's endpoints; the first live proof is the
recording run itself.

## Drift against main (-342)

- `platform-connect.js`: main has not touched it since -329 (zero
  drift). The lane's core file merges clean.
- `router.js`: main moved +1056/−54 since -329; a `git merge-tree`
  dry run auto-merges it cleanly.
- `public/app.js`: main moved +868/−28 since -329; the dry run
  auto-merges it cleanly.
- `package.json`: **the one conflict**, proven by the same dry
  run. Both sides rewrote the single-line `verify` script: the
  lane inserts `npm run verify-tiktokconnect` after
  `verify-platformconnect`; main appends the build 330–342 suites
  at the end of the chain and adds their script keys. Resolution
  at merge time is mechanical: keep main's line, insert
  `npm run verify-tiktokconnect` in the same position, keep the
  lane's `verify-tiktokconnect` script key. Not done now — merging
  is out of scope for this checkpoint.
- The full verify chain has NOT been run on a merged tree; that is
  a step of the future merge, not of this checkpoint.

## (b) What Jeff pastes into Netlify, and when

Variable names only. Values come from the TikTok portal and are
never typed in chat, email, or the repo.

1. **For the sandbox recording (after the lane is merged and
   deployed dark):** paste the **Sandbox's** pair — from the
   Sandbox's Credentials panel in the portal, NOT the production
   app's pair — as:
   - `TIKTOK_CLIENT_KEY` = the Sandbox Client key
   - `TIKTOK_CLIENT_SECRET` = the Sandbox Client secret
   Then trigger a redeploy (Netlify functions pick up env changes
   only on a new deploy).
2. **Immediately after the recording:** delete both variables (or
   leave them and accept the note below) and redeploy, so the
   TikTok row goes back to its dark "being prepared" state.
   Operational caution: while the sandbox pair is live, the
   Connect TikTok button works on the real site for everyone, but
   only Sandbox target users (Jeff) can complete TikTok's side —
   any other creator who tries lands on an error. Keep the window
   short: paste, record, remove.
3. **After TikTok approves the production app (later, separate
   step):** replace the same two variables with the **production**
   app's Client key and Client secret and redeploy. That is the
   whole go-live flip.
4. Nothing else is pasted. In particular `TIKTOK_REDIRECT_URI`
   stays unset; the built-in default already matches the
   registered URI.

## (c) Recording plan (packet section 5 shot list)

- **Who runs it:** Jeff, at his own computer. The TikTok side of
  the flow must be his own TikTok account (it is the Sandbox's
  target user) signed in with his own credentials — no agent can
  or should handle those. Brenda guides click by click and checks
  the finished file before it is uploaded.
- **Browser:** desktop Chrome, signed in to (i) Magpie as the
  demo creator account and (ii) TikTok as Jeff's own account (the
  Sandbox target user). Record at desktop resolution, no
  voiceover, per the packet.
- **Preconditions, in order:** lane merged to main and deployed
  (Jeff's ship order; includes the package.json hand-fix, the full
  verify chain on the merged tree, and an independent review);
  sandbox pair pasted per (b)(1) and redeployed; the demo creator
  signed in to Magpie in the recording browser.
- **Shots (packet section 5, unchanged):**
  1. Demo creator on their Magpie Profile, Connected accounts
     panel: the TikTok row, not connected.
  2. Tap "Connect TikTok".
  3. TikTok login + consent screen showing exactly the three
     scopes (user.info.basic, user.info.profile, user.info.stats).
  4. Back in Magpie: the row shows Connected, Jeff's @username,
     and the follower count the API returned, with the Synced mark
     in the audience section.
  5. Tap "Sync now"; the count refreshes.
  6. Tap "Disconnect"; the row returns to not connected and the
     count stays as a typed, Self-reported number.
  Shot 6 also restores the demo account to its pre-recording
  state, so the recording leaves no residue.
- **After the recording:** Jeff removes the sandbox env pair per
  (b)(2); then, in the portal, pastes the packet section 3
  justifications into the App Review section, uploads the video,
  saves, and clicks **Submit for review** himself (packet
  section 7).

## (d) Remaining blockers, plainly

1. **The lane is not on main and not deployed.** The demo must be
   recorded on app.magpielocal.com (the packet's domain-match
   rule), so there is no recording until the branch merges and
   ships. The merge carries exactly one hand-fix (package.json,
   above) plus a full-chain verify and independent review on the
   merged tree, and a deploy needs Jeff's ship order under the
   standing deploy-batching rule.
2. **The sandbox credentials are not in Netlify.** Only Jeff can
   paste them (step (b)(1)), and only once the lane is deployed —
   pasting them earlier does nothing, because the code that reads
   them is not live.
3. **The live sandbox round trip is unproven until it runs.**
   Everything stub-side passes 46/46; if TikTok's sandbox refuses
   the flow for a portal-side reason (for example the sandbox's
   Login Kit redirect not matching), the fix is portal-side and
   Jeff makes it with Brenda's directions, as with today's setup.
4. No code gap on the branch blocks sandbox operation, and no
   branch edits were made by this checkpoint.
