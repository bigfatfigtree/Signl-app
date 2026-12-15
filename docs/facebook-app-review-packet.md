# Facebook App Review — Submission Packet (READY TO FILE, DO NOT FILE YET)

App: Magpie (Meta app that also carries the pending Instagram submission)
Prepared: 2026-12-12 · Lane: Facebook connect for creators (Pages)
Status: **HOLD — do not submit until the filing check in §1 is resolved by Jeff.**

---

## 1. THE HARD FILING CHECK — read this first

**Question:** Jeff has an Instagram App Review submission IN PROGRESS on this
same app (id 1125748023333221, submitted Nov 26 2026, still "Review in
progress"). What happens to it if a new submission is created/submitted on the
same app for the Facebook Pages permissions?

**Verdict: DO NOT FILE until the Instagram submission resolves (or Jeff
explicitly accepts the risk). The Meta documentation does not guarantee the
pending submission is safe, so per the standing rule for this check, the
answer defaults to "would risk the Instagram submission."**

What the research actually found:

- Meta's App Review documentation describes submission *limits* — secondary
  guides that quote Meta's App Review pages verbatim (read Nov–Dec 2026)
  report: a developer account and a business portfolio may each have **3
  submissions in progress at one time** and 15 (developer) / 30 (business
  portfolio) submissions in any rolling 30-day period, and that "a submission
  counts as in progress from the moment you submit until Meta issues a
  decision." That language implies concurrent submissions are *possible*, but
  it nowhere states that creating or submitting a new submission leaves an
  existing in-progress submission untouched, un-reset, or un-merged.
  Sources: https://postgate.studio/blog/facebook-app-review and
  https://easycoexistence.com/docs/platforms/meta-app-review-time (both
  quoting Meta's App Review documentation; see the access note below).
- Meta's submission guide (as quoted by the same sources) also warns that
  changing the app's basic or advanced settings after submitting may trigger
  a re-review — and adding a new use case / permission set for Facebook Pages
  is exactly that kind of change to the same app.
- No Meta page found states, in either direction, what happens to an
  in-progress submission when a second submission is filed on the same app:
  not "it cancels it," and not "it is unaffected."

**Access note (honesty):** developers.facebook.com itself returned HTTP 403
to this research pass's fetch tool on every attempt (permissions reference,
App Review submission guide), so the quotes above come from current
secondary guides that reproduce Meta's documentation language with read
dates, not from a direct fetch of Meta's pages. The permission and metric
facts in §2–§3 are corroborated across Meta's own changelog summaries as
republished by Meta's developer-announcement coverage (the November 15, 2025
Page Insights deprecations) and multiple integration references that track
Meta's permissions reference. Before filing, a human should re-read, in the
dashboard itself: App Review → Requests (does the dashboard offer "add to
submission" vs a separate submission for the same app?) — that screen is the
authoritative answer to this section's question.

**Recommended filing path (for Jeff's decision):**
1. Preferred: wait for the Instagram submission (Nov 26) to reach a decision,
   then file this packet as the next submission on the same app.
2. Alternative Jeff may choose: in the dashboard, check whether the pending
   submission can be *edited to add* the three Pages permissions (one
   submission, amended) rather than creating a second one. If the dashboard
   offers that, the screencast and justifications below drop straight in.
3. Not recommended: filing a second, separate submission while the first is
   in progress, on the current state of the documentation.

---

## 2. What is being requested

Advanced Access to three Facebook permissions, for one use case only:
a Magpie creator connects their own Facebook account, picks a Facebook Page
they manage, and Magpie reads that Page's follower count and the geographic
(city) breakdown of its followers, so the creator's local-audience share on
Magpie can be checked against Facebook's own data and labeled
"Verified from Facebook" where it agrees (within 10 points) with the share
the creator stated. Magpie never posts to, edits, or manages any Page.

| Permission | What it unlocks in this flow | App Review needed? |
|---|---|---|
| `pages_show_list` | Lists the Pages the connecting user manages (`GET /me/accounts`), so the creator can pick which of their Pages is connected. Without it the app cannot know which Page to read. | Yes — Advanced Access required for users with no role on the app. |
| `pages_read_engagement` | Reads Page content and metadata for Pages the user manages, including the Page node's `followers_count` (the follower count Magpie syncs). Also the required dependency for reading Page insights. | Yes — Advanced Access. |
| `read_insights` | Reads Page Insights for the selected Page: the `page_follows_city` metric (followers by city, period=lifetime) that produces the audience geography, and Page/post view metrics (`page_media_view`, `post_media_view`). The token must come from a person who can perform the ANALYZE task on the Page. | Yes — Advanced Access. |
| `public_profile` | The person's basic identity at login (name, profile id), used only to complete the login and label the connection. | No — approved by default. |

Explicitly NOT requested: `pages_manage_posts`, `pages_manage_engagement`,
`pages_manage_metadata`, `pages_read_user_content`, `pages_messaging`,
`business_management`. Magpie reads counts and geography only; it never
publishes, moderates, messages, or changes Page settings, and it does not
read other people's posts or comments. (This minimal set is deliberate:
Meta's permissions guidance rejects requests for permissions the app does
not use.)

### Metrics used, and their current status (Meta, 2025-11-15 changes)

- **Follower count:** `followers_count` field on the Page node
  (`GET /{page-id}?fields=followers_count`), also returned per Page by
  `GET /me/accounts`. Current, not deprecated.
- **Audience geography (city level):** Page Insights metric
  **`page_follows_city`**, period `lifetime` — the number of the Page's
  followers in each city. This is the metric that gives city-level data.
  Its predecessor `page_fans_city` (and `page_fans`, `page_fans_country`,
  `page_fans_locale`) was **deprecated by Meta for all API versions
  effective November 15, 2025**, with `page_follows_city` /
  `page_follows_country` named as the replacements. Calling the old names
  now returns an invalid-metric error.
- **Page/post metrics:** `page_media_view` and `post_media_view` (the views
  metrics that replaced the deprecated `page_impressions` /
  `post_impressions` family on 2025-11-15). The shipped lane's sync reads
  the follower count and `page_follows_city`; the views metrics are read
  through the same `read_insights` permission for the campaign post-tracking
  surface and are listed here so the permission's use is fully described.
- **Availability limits (Meta):** Page Insights exist only for Pages with
  100 or more followers/likes, and demographic breakdowns need 100+ people
  in the audience; data can lag ~48 hours. Magpie's UI states both plainly
  ("Pages under 100 followers do not get city data from Meta") instead of
  treating them as errors.

### Login product: standard Facebook Login (not Login for Business)

The flow uses **standard Facebook Login** — the facebook.com OAuth dialog
with an explicit scope list (`pages_show_list,pages_read_engagement,
read_insights`), a server-side code exchange, and a long-lived **user**
access token, from which the selected Page's Page access token is taken
(both stored server-side only). Facebook Login for Business is Meta's
separate product for a partner onboarding *another business's* assets
through saved configurations (`config_id`) and system-user tokens
(Embedded Signup / tech-provider flows). Magpie's creators connect **their
own** Pages with their own accounts, which is the standard Login case in
Meta's Pages API flow; no business asset is being onboarded by a third
party, and no system-user token is needed or wanted.

### Where the code lives (for the reviewer's "is it built?" check)

Branch `connect-facebook` (not merged, not deployed):
`netlify/functions/lib/platform-connect.js` (Facebook OAuth + Graph lane),
`netlify/functions/lib/router.js` routes
`GET /api/me/platforms/facebook/start|callback`,
`POST /api/me/platforms/facebook/sync|page|disconnect`,
audience data written through `netlify/functions/lib/audience-markets.js`
(`computeAudienceVerification`, `source: "facebook"`). The lane is gated on
its own `FACEBOOK_APP_ID` / `FACEBOOK_APP_SECRET` env pair (separate from the
Instagram lane's credentials, and filed as Facebook's own App Review request)
and renders an honest "in review with Meta" state until credentials land.

---

## 3. Per-permission justification text (paste into the submission form)

### Use-case description (app-level)

> Magpie is a marketplace that connects local content creators with local
> businesses for paid promotional visits. A creator's value to a local
> business depends on how much of their audience is actually local, so
> Magpie shows each creator's local-audience share to businesses before
> they book. Creators type that share themselves when they sign up.
> "Connect Facebook" lets a creator prove it: the creator logs in with
> Facebook, picks a Facebook Page they manage, and Magpie reads that
> Page's follower count and the city breakdown of its followers from
> Meta. Magpie compares the city data with the share the creator stated;
> where the two agree within 10 points, the share is labeled "Verified
> from Facebook" on the creator's profile. The creator's stated numbers
> are never changed by the sync. Magpie only reads; it never posts to,
> edits, or manages any Page, and it never reads anyone's posts or
> comments. Tokens are stored server-side only and are never shown in
> the app or sent to the browser.

### `pages_show_list`

> Magpie needs pages_show_list so a creator who connects Facebook can
> choose which of their own Pages Magpie should read. On connect, the
> app calls GET /me/accounts and shows the creator the Pages they
> manage; the creator picks one (the first is connected by default and
> they can switch in the app at any time). Without this permission the
> app cannot learn which Pages the user manages, so there would be
> nothing to connect. The list is used for Page selection only; Page
> access tokens from this call are stored server-side and are never
> displayed or sent to the client.

### `pages_read_engagement`

> Magpie needs pages_read_engagement to read the selected Page's
> follower count (the followers_count field on the Page node), which is
> the number Magpie keeps in sync on the creator's profile in place of
> the count the creator typed by hand. It is also the required
> dependency for reading that Page's insights. Magpie reads Page
> metadata and counts only; it does not read, store, or display the
> content of posts or comments, and it makes no write calls of any
> kind.

### `read_insights`

> Magpie needs read_insights to read one Page Insights metric for the
> Page the creator selected: page_follows_city (period=lifetime), the
> count of the Page's followers in each city. Magpie totals those city
> counts into the share of the creator's audience that lives in each of
> the creator's markets and compares it with the local-audience share
> the creator stated on their profile. Where the two agree within 10
> points, the profile shows a "Verified from Facebook" label; where
> they do not, the share stays labeled self-reported. The same
> permission also reads the page_media_view and post_media_view counts
> used to show a business the views on a sponsored post the creator
> published for their campaign. No insights data is sold, shared, or
> used for advertising; it is shown only as the creator's own verified
> audience figures.

---

## 4. Screencast shot list / script

One recording per permission is Meta's expectation; record the full flow
once (shots 1–9) and cut three clips from it, each starting at the login
(shot 2) so every clip shows its permission being granted and used.
Record at 1080p or better, browser zoom ~110%, no audio needed; add
on-screen captions naming the permission at the moment it is used.
Record with a test creator account whose Facebook user manages a test
Page with 100+ followers (Meta returns no city data below 100).

1. **Start in Magpie, signed out of the test creator account.** Sign in
   to Magpie as the test creator. Go to Profile → Connected accounts.
   The Facebook row reads "Not connected."
2. **Login + grant.** Click "Connect Facebook." The Facebook login
   dialog opens. Log in as the test Facebook user. The permission
   screen lists pages_show_list, pages_read_engagement and
   read_insights. Caption: "User grants pages_show_list,
   pages_read_engagement, read_insights." Click Continue/Allow.
   *(This shot is the head of all three clips.)*
3. **pages_show_list in use.** Back in Magpie, the Facebook row shows
   "Connected" with the test Page's name. If the test user manages two
   Pages, open the Page picker, show both Page names, and switch to the
   second Page; the row updates to that Page. Caption: "pages_show_list
   lists the Pages this user manages; the creator picks one."
   *(End of the pages_show_list clip.)*
4. **pages_read_engagement in use.** In the audience section, the
   Facebook follower count now carries the "Synced" mark and matches
   the test Page's real follower count (show the Page on facebook.com
   in a second tab with the same count visible). Click "Sync now"; the
   "followers last checked" date updates. Caption:
   "pages_read_engagement reads the Page's follower count."
   *(End of the pages_read_engagement clip.)*
5. **read_insights in use.** On the creator's profile, the local
   audience line now reads "Verified from Facebook" for the market
   whose stated share matches, and the verification line under the
   Facebook row names the checked markets. Caption: "read_insights
   reads page_follows_city; Magpie compares it with the creator's
   stated share."
6. **The business view.** Sign in as the test business, open the
   creator's public profile: the "Verified from Facebook" badge shows
   next to the local share. Caption: "Businesses see the Verified
   label, never the raw data."
7. **Disconnect.** Back as the creator, click Disconnect on the
   Facebook row, confirm. The row returns to "Not connected," the
   count is editable again, and the Verified badge is gone from the
   public profile. Caption: "Disconnect deletes the stored tokens and
   removes the Verified label."
8. *(End of the read_insights clip — it runs shots 2, 4, 5, 6, 7.)*

Pre-recording checklist: the lane only runs when the Meta app
credentials are in the server environment and the reviewer build is
deployed; record against the live app (app.magpielocal.com) after the
credentials land, using the fixture/test accounts in §5, with the test
Page pre-seeded above 100 followers so city data exists.

---

## 5. Reviewer test instructions (paste into "How to test" / verification)

> Magpie is a live web app. No download is needed.
>
> 1. Go to https://app.magpielocal.com and sign in with the test
>    creator account: [TEST CREATOR EMAIL] / [TEST CREATOR PASSWORD]
>    (fill in before submitting — use a dedicated review account,
>    never a personal one).
> 2. Open the Profile tab and scroll to "Connected accounts."
> 3. On the Facebook row, click "Connect Facebook." You will be taken
>    to Facebook's login dialog.
> 4. Log in with the test Facebook account: [TEST FACEBOOK EMAIL] /
>    [TEST FACEBOOK PASSWORD] (fill in before submitting). This
>    account manages a test Page, "Magpie Review Test Page," which has
>    over 100 followers so Insights data is available. Approve the
>    three requested permissions (pages_show_list,
>    pages_read_engagement, read_insights).
> 5. You will return to Magpie with Facebook shown as Connected and
>    the test Page named. The Facebook follower count in the audience
>    section is marked "Synced," and the local share shows "Verified
>    from Facebook" because the Page's city data (page_follows_city)
>    matches the share on the test profile.
> 6. Click "Sync now" on the Facebook row to re-run the check. Click
>    "Disconnect" to remove the connection; the Verified label is
>    removed with it.
> 7. To see what a business sees, sign out and sign in with the test
>    business account: [TEST BUSINESS EMAIL] / [TEST BUSINESS
>    PASSWORD], then open the test creator's profile from Discover —
>    the "Verified from Facebook" badge appears next to their local
>    audience share.
>
> Notes for the reviewer: Magpie never posts to or manages the Page;
> all three permissions are read-only in our implementation. Pages
> with fewer than 100 followers receive no city data from Meta, so
> please test with the provided test Page, which is above that floor.

Before filing, a human must: create the three test accounts above on
the live app, create/seed the test Facebook Page above 100 followers,
fill in the six credential placeholders, and make at least one
successful API call with each requested permission within 30 days of
submitting (Meta greys out "Request advanced access" until it logs
one) — the connect flow in §4 shots 2–5, run once with an app-role
account, produces exactly those calls.

---

## 6. Filing checklist for the human at the dashboard

1. Resolve §1 (Instagram submission decided, or Jeff accepts the risk /
   chooses the amend-the-pending-submission route).
2. Confirm Business Verification still shows Verified for the app.
3. Confirm app Basic Settings: icon, privacy policy URL, category,
   data-deletion URL all present (unchanged from the Instagram filing).
4. Run the §4 flow once with an app-role test account so Meta logs a
   successful call per permission; wait for the calls to register
   (Meta says logging can take up to 2 days).
5. Record the §4 screencasts; fill §5's credential placeholders.
6. App Review → Permissions and Features → Request advanced access for
   `pages_show_list`, `pages_read_engagement`, `read_insights`; paste
   §3's justifications; upload the clips; paste §5's instructions.
7. Submit. Do not switch the app or any market live as part of filing.
