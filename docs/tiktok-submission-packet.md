# TikTok Developer Submission Packet — Magpie (refreshed 2026-12-12)

Why this exists: Magpie creators connect their platforms once and their
audience counts then sync automatically and show as verified ("Synced")
instead of hand-typed ("Self-reported"). YouTube connect is live.
Instagram is built and in Meta App Review. The TikTok connect lane is now
BUILT to the same pattern (Login Kit OAuth + Display API follower count,
tokens only in server-side `platconn:` records) and ships dark: it turns
on the moment TikTok approves this app AND the credentials land in the
server environment. This packet is the ready-to-file application: every
field researched against TikTok's own documentation (URLs cited
throughout, checked 2026-12-12), with paste-ready text and the exact
filing steps split between what an agent with portal access can do and
what Jeff personally must do.

This packet supersedes the 2026-10-28 SIGNL packet. What was stale in
that packet and is fixed here:

- Brand: SIGNL is now Magpie. App name, description and consent-screen
  text are Magpie wording.
- Domains: `joinsignl.com` / `app.joinsignl.com` are retired. The site
  is `magpielocal.com` and the app is `app.magpielocal.com`; the
  redirect URI below matches the route actually built in the app.
- Privacy and Terms URLs now point at the live Magpie pages (both
  verified live, HTTP 200, on 2026-12-12).
- The Oct packet's filing assumed the lane would be built after
  credentials issued. The lane is already built and stub-tested
  (`scripts/verify-tiktokconnect.mjs`, 46 checks), so the demo video
  can be recorded in TikTok's Sandbox mode as soon as the draft app
  exists.
- New research since October: the audience-geography verdict in
  section 4 (the Display API has none; the separate API for Business
  does, under a different approval), the Research API eligibility
  check, and TikTok's current app-review requirements (sandbox demo
  for first-time apps, URL verification for apps created after
  2024-09-09).

## 1. What we are asking TikTok for (and nothing more)

Products: **Login Kit** and the **Display API** (the TikTok API
user-info surface). TikTok's Display API getting-started guide states
the Display APIs need "Approval for both a Login Kit and TikTok API
products" (https://developers.tiktok.com/doc/display-api-get-started/).

Scopes, exactly three. TikTok's app review guidelines say "Only
request permissions and features that your app needs," and requesting
scopes the product does not demonstrably use is a rejection risk, so
this list is deliberately minimal. Source for every row:
https://developers.tiktok.com/docs/en/tiktok-api-scopes and the Get
User Info field table at
https://developers.tiktok.com/docs/zh-Hans/tiktok-api-v2-get-user-info
(the current Get User Info reference; the page is the zh-Hans mirror
of the English doc).

| Scope | What it returns (fields on `GET https://open.tiktokapis.com/v2/user/info/`) | Why Magpie needs it |
|---|---|---|
| `user.info.basic` | open_id, union_id, avatar_url, avatar_url_100, avatar_large_url, display_name | Confirm which TikTok account was connected (open_id keys the connection) and show the connection status on the creator's profile. Added by default for all apps with Login Kit. |
| `user.info.profile` | username, bio_description, profile_deep_link, profile_web_link, is_verified | Match the connected TikTok account to the creator's Magpie profile handle, so the synced count lands on the right profile, and label the connection with the creator's @username. |
| `user.info.stats` | follower_count, following_count, likes_count, video_count | The follower count itself: the one number Magpie syncs into the creator's audience stack, labeled Synced. |

Explicitly NOT requested: `video.list` (it would return the creator's
public videos with per-video view/like/comment/share counts; Magpie
reads no videos, so it is not requested even though it exists),
`video.upload`, `video.publish`, `video.manage`, all `comment.*`,
all `research.*`, all `portability.*`. Magpie reads no video data and
posts nothing to TikTok.

## 2. App registration values (paste-ready)

- **App name:** Magpie
- **App owner:** an organization account for Extra Medium LLC if one
  exists, otherwise Jeff's developer account (TikTok recommends an
  organization owner; an individual owner is "not recommended for real
  app integrations" — https://developers.tiktok.com/doc/getting-started-create-an-app/).
- **Platform:** Web
- **Category:** Business / Productivity (closest fit in the console list)
- **App icon:** the Magpie logo, 1024 x 1024 px, JPEG/JPG/PNG, up to
  5 MB (icon spec: https://developers.tiktok.com/doc/getting-started-create-an-app/).
  Source asset: `~/workspace/signl-site/assets/logo.png` (confirm it is
  exported at 1024 x 1024 before upload).
- **Website URL:** https://magpielocal.com/ (must be a fully developed,
  externally facing website, not a landing or login page; the Privacy
  and Terms links must be visible on it without opening a menu —
  https://developers.tiktok.com/docs/en/app-review-guidelines)
- **Description** (shown to creators on the TikTok consent screen, so
  it is written for them):
  > Magpie is a local creator marketing platform. Local businesses book
  > local creators for visits and paid posts. When you connect TikTok,
  > Magpie reads your follower count and keeps the audience number on
  > your Magpie profile up to date on its own, so businesses see a
  > verified count instead of one you typed. Magpie never posts to
  > TikTok, never reads your videos, and never sees your password. You
  > can disconnect at any time in your Magpie profile, which deletes
  > the stored tokens.
- **Privacy Policy URL:** https://magpielocal.com/privacy.html
- **Terms of Service URL:** https://magpielocal.com/terms.html
- **Redirect URI** (Login Kit for Web settings; must match character
  for character, https, absolute, static, no query or fragment; max
  10 URIs, each under 512 characters —
  https://developers.tiktok.com/docs/en/login-kit-web):
  `https://app.magpielocal.com/api/me/platforms/tiktok/callback`
  This is the callback route built in the app
  (`GET /api/me/platforms/tiktok/callback`). A `TIKTOK_REDIRECT_URI`
  server env override exists but production should use this default.
- **URL properties / domain verification:** for apps created after
  2024-09-09, the Terms of Service URL, Privacy Policy URL and Web
  URL must all be verified before review submission, via the app's
  **URL properties** button, by Domain or by URL prefix (signature
  file upload) — https://developers.tiktok.com/doc/getting-started-create-an-app/.

## 3. Scope justifications (paste-ready for the review form)

The App review section requires "a detailed explanation of how each
product and scope works within your app or website"
(https://developers.tiktok.com/docs/en/app-review-guidelines).

- **Login Kit (product):** "Magpie creators connect their own TikTok
  account from their Magpie profile (Connected accounts panel) so
  their audience count can verify itself. Login Kit is the sign-in
  and consent flow for that connection. Magpie does not offer
  'sign in with TikTok' as a login method; Login Kit is used only to
  authorize the Display API read described below."
- **Display API / user info (product):** "After consent, Magpie calls
  GET /v2/user/info/ with the creator's own access token and reads
  the profile and count fields listed per scope below. The follower
  count is written into the creator's Magpie audience profile in
  place of a hand-typed number, labeled as synced from TikTok,
  refreshed daily and on demand, and shown to local businesses
  evaluating creators."
- **user.info.basic:** "We use open_id to key the connection, and
  display_name and avatar to show the creator which account is
  connected on their profile settings screen."
- **user.info.profile:** "We read the connected account's username to
  match the TikTok connection to the creator's existing Magpie
  profile (their handle is their public identity on the platform)
  and to label the connection with the same public @username the
  creator already advertises."
- **user.info.stats:** "Our core use: the creator's follower_count.
  It replaces the hand-typed TikTok number in the creator's audience
  stack and is labeled Synced. The other statistics returned
  (following, likes and video counts) are not displayed in the
  product."

## 4. THE AUDIENCE-GEOGRAPHY VERDICT (read before filing)

**The Login Kit / Display API app described above CANNOT get any
audience geography or demographic data about a connected creator's
followers. There is no city, country, age or gender field anywhere in
its surface.** The complete field list for `GET /v2/user/info/` is
the profile and count fields in section 1 (source:
https://developers.tiktok.com/docs/en/tiktok-api-scopes and
https://developers.tiktok.com/docs/zh-Hans/tiktok-api-v2-get-user-info). `video.list`
adds per-video counts only (view_count, like_count, comment_count,
share_count, duration, create_time; source:
https://developers.tiktok.com/docs/zh-Hans/tiktok-api-v1-video-list).
So a TikTok connection in Magpie syncs the follower count and nothing
else: it cannot verify a creator's local audience share the way the
Instagram lane does, and no Magpie surface claims otherwise. The
built lane writes no audience-verification record.

The two other TikTok surfaces, checked separately:

- **Research API: not available to Magpie, full stop.** Access
  requires affiliation with an academic institution (US, EEA, UK or
  Switzerland) or an EU not-for-profit/independent research body,
  independence from commercial interests, a non-commercial
  public-interest research proposal, disclosed funding and an ethical
  review (https://developers.tiktok.com/products/research-api).
  Magpie is a commercial product and is ineligible. Its user-info
  endpoint also returns counts only, no audience geography (fields:
  display_name, bio_description, avatar_url, is_verified,
  follower_count, following_count, likes_count, video_count, bio_url —
  https://developers.tiktok.com/docs/en/research-api-specs-query-user-info).
- **TikTok API for Business (Accounts API): the ONLY TikTok surface
  with audience geography, and it is a separate product with a
  separate approval that this packet does NOT file.** Its
  `GET https://business-api.tiktok.com/open_api/v1.3/business/get/`
  endpoint returns `audience_cities`, `audience_countries`,
  `audience_ages` and `audience_genders` for an authorized account
  (field list in the official endpoint doc:
  https://business-api.tiktok.com/portal/docs/get-profile-data-of-a-tiktok-account/v1.3).
  The conditions are different in kind, not degree: it lives on the
  business-api.tiktok.com portal (not developers.tiktok.com), it is
  authorized through the TikTok Accounts permission (the
  `user.insights` scope family), and per TikTok's own note on that
  doc, starting 2026-03-20 developers must complete an **Accounts
  API Access Application Form** before submitting a new developer
  app or requesting a scope increase that includes the TikTok
  Accounts permission. Whether Magpie's creator-connect use case is
  eligible for that program, and whether ordinary creator (non-
  business) accounts can authorize it, is not established by the
  public docs read for this packet. That is a separate decision for
  Jeff, with its own research pass, before any filing. Nothing in
  the built lane depends on it, and no workaround (scraping,
  unofficial APIs, buying aggregated data) is acceptable: those
  violate TikTok's terms and Magpie's own honesty boundary.

Practical consequence for the product story: on TikTok, "Synced"
means the follower count is verified. A creator's local share on
TikTok stays self-reported (or screenshot-confirmed, like other
unconnected platforms) unless and until the Business Accounts route
is separately pursued and approved.

## 5. Demo video (required; first-time apps must use Sandbox)

Requirements (https://developers.tiktok.com/docs/en/app-review-guidelines
and https://developers.tiktok.com/doc/getting-started-create-an-app/):

- At least one demo video showing the complete end-to-end flow of the
  up-to-date integration; maximum 5 videos, up to 50 MB each.
- If the app has not been approved before, the integration must be
  demonstrated in the portal's **Sandbox** environment.
- All selected products and scopes must be clearly demonstrated; any
  product or scope not demonstrated should be removed before review.
- The video must show the real website where the feature is
  integrated, and its domain must match the Website URL provided
  (app.magpielocal.com / magpielocal.com).
- The UI and the user interactions must be clearly visible.

Shot list (record at desktop resolution, no voiceover needed):

1. Creator (Sandbox test account) signed in to Magpie, on their
  Profile, Connected accounts panel: the TikTok row, not connected.
2. Creator taps "Connect TikTok".
3. TikTok login + consent screen showing exactly the three scopes
  (user.info.basic, user.info.profile, user.info.stats).
4. Return to Magpie: the TikTok row now shows Connected, the
  @username, and the follower count the API returned, with the
  Synced mark in the audience section.
5. Creator taps "Sync now"; the count refreshes.
6. Creator taps "Disconnect"; the row returns to not connected and
  the count stays as a typed, Self-reported number (stored tokens
  deleted).

Sandbox note: the app must first be switched to Sandbox mode in the
portal and a Sandbox created (with test users) before this can be
recorded; the production configuration is what gets submitted.

## 6. Data handling (what the review will probe, already true)

- Tokens are stored server-side only, in `platconn:` records, the
  same connection store the YouTube and Instagram integrations use;
  no token ever reaches a client payload (verified by the test
  battery).
- Disconnect deletes the stored tokens and the connection record;
  the last synced count remains as the creator's own editable
  number, labeled Self-reported from that moment.
- Access tokens live about 24 hours; refresh tokens about a year;
  a refresh may rotate the refresh token and the lane stores the
  newly returned one (per TikTok's token management doc:
  https://developers.tiktok.com/doc/oauth-user-access-token-management/).
  A revoked grant simply returns the row to Self-reported on its
  next failed sync.
- No scraping anywhere in the pipeline, and no data is read for any
  creator who has not connected their own account and consented.

## 7. Filing checklist

### An agent with portal access can do all of this

1. Fill the app basics from section 2 (name, icon, category,
   description, Website URL, Privacy and Terms URLs). Platform: Web.
2. Add products: Login Kit, then Display API. In the Login Kit
   settings, set the Redirect URI to the exact value in section 2.
3. Add scopes: `user.info.basic`, `user.info.profile`,
   `user.info.stats`. Nothing else.
4. Save as a draft and note the Client key location on the app page
   (the secret itself moves only in Jeff's step below).
5. Prepare URL verification: run the URL properties flow and, if the
   URL-prefix method is used, place the signature file (that file
   placement is a site deploy, which needs Jeff's ship order under
   the standing deploy-batching rule).
6. Create the Sandbox, add test users, and record the demo video
   from the section 5 shot list against the built lane.
7. Paste the section 3 justifications into the App review section
   and upload the demo video. Save. Stop before Submit.

### Jeff personally must do each of these

1. Create the TikTok for Developers account (or sign in to the one
   that will own Magpie's developer assets) with his own email and
   complete any identity verification TikTok asks for.
2. Create or choose the organization that owns the app (Extra Medium
   LLC) and complete any organization verification TikTok asks for.
3. Accept TikTok's developer terms and agreements when the portal
   presents them.
4. Copy the Client key and Client secret from the app page into the
   Magpie Netlify environment as `TIKTOK_CLIENT_KEY` and
   `TIKTOK_CLIENT_SECRET` (never into chat, email, or the repo).
   The TikTok row in the app flips from "being prepared" to a
   working Connect button on the next deploy after these land.
5. Click **Submit for review** himself once steps above are done and
   the demo video is uploaded.

## 8. Honest expectations

TikTok reviews production scope access app by app. TikTok publishes
no official review timeline ("We do not provide an official review
timeline or any guarantees for approval" — developer guidelines via
https://developers.tiktok.com/docs/en/app-review-guidelines);
follow-up questions and a revise-and-resubmit round are normal.
Review status shows in the portal as Draft, In review, Live or Not
approved, with reviewer comments under History. Nothing in the launch
waits on this. Until approval lands and the credentials are set,
TikTok counts stay typed and labeled Self-reported, like every other
unconnected platform.
