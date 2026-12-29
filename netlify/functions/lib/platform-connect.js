// Connect Accounts: creator platform connections for audience sync
// (Jeff, 2026-10-28: "connect these things to their platforms so it
// always updates their numbers" — hugely important, his words).
//
// One creator connects a platform once (OAuth, server-side). From
// then on that platform's audience count is fetched by the provider,
// written over the hand-typed number on every sync, and labeled
// Synced everywhere it shows. Platforms that are not connected stay
// exactly as they were: typed by the creator, labeled Self-reported.
//
// HONESTY BOUNDARY (the rule this module exists to keep): a count
// may only be labeled "Synced" when a real provider fetch produced
// it. Nothing here scrapes, guesses, or simulates a count. A
// platform whose provider is not live reports its gate plainly
// (Meta: approved 2026-12-15, credentials landing; TikTok:
// application being prepared) and its rows stay Self-reported
// until a real fetch lands.
//
// TOKEN STORAGE: OAuth tokens live ONLY in platconn: records
// (server-side store), never on any client payload. The creator
// record carries a display-only mirror (creator.platformSync:
// last sync time, last count, account label) so every payload that
// already ships the creator record can render the Synced mark with
// no extra reads and no secrets anywhere near it.
//
// PROVIDERS
//   YouTube — LIVE path, built end to end in this module. Google
//     OAuth (youtube.readonly) + YouTube Data API v3
//     channels?mine statistics.subscriberCount. Credentials come
//     from env: GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET
//     (+ optional YOUTUBE_REDIRECT_URI; defaults to
//     {APP_URL}/api/me/platforms/youtube/callback). With the env
//     absent the connect button renders an honest "being enabled"
//     state instead of a dead OAuth link.
//   Instagram — BUILT (Build -108, 2026-11-03), GOING LIVE
//     (Build -403, 2026-12-15). The full OAuth + audience-city
//     lane exists below. Meta App Review APPROVED both scopes
//     (instagram_business_basic + instagram_business_manage_
//     insights) on 2026-12-15 with zero required actions, so
//     gate G4 is cleared and the only remaining switch is the
//     Meta app credentials landing in env: with META_APP_ID /
//     META_APP_SECRET set the row renders "available"; without
//     them it renders "enabling" (being switched on), the same
//     honest placeholder YouTube uses pre-credentials.
//   Facebook — BUILT, SHIPS DARK (Build -404, merged from the
//     Dec 12 Facebook connect lane). The full OAuth + Page lane
//     exists below, mirroring the Instagram lane: standard
//     Facebook Login, long-lived user token, Page selection,
//     Page follower count + Page audience-city geography
//     (page_follows_city) written through the same
//     audienceVerification lane with source "facebook". It
//     lights up only when Meta App Review approves the Pages
//     permissions for FACEBOOK's own app (pages_show_list and
//     pages_read_engagement are what the lane requests; the
//     read_insights story lives at FACEBOOK_SCOPES below)
//     AND the Facebook app credentials land in env under their
//     OWN names (FACEBOOK_APP_ID / FACEBOOK_APP_SECRET — the
//     Meta credential pair the Instagram lane reads belongs to
//     the Instagram app, and this lane never reads it). Until then
//     the row renders "In review with Meta", exactly as before.
//   TikTok — BUILT, SHIPS DARK (2026-12-12). The full Login Kit
//     OAuth + Display API user-info lane exists below, mirroring
//     YouTube/Instagram; it lights up only when TikTok approves
//     the Magpie app (Login Kit + user.info.basic /
//     user.info.profile / user.info.stats) AND the credentials
//     land in env (TIKTOK_CLIENT_KEY / TIKTOK_CLIENT_SECRET).
//     Until then the row renders "planned" and the start route
//     bounces back ?tt=unavailable. HONESTY NOTE: the Display API
//     exposes NO audience geography or demographics for the
//     connected creator — its user object is profile fields and
//     counts only — so this lane syncs the follower count and
//     NOTHING else. It never writes audienceVerification and
//     never implies a local-share check. (Audience demographics
//     exist only in the separate TikTok API for Business
//     Accounts API under user.insights, a different product and
//     approval Magpie has not applied for; see
//     docs/tiktok-submission-packet.md.)
//
// TEST SEAMS (unset in production): GOOGLE_AUTH_URL, GOOGLE_TOKEN_URL
// and YOUTUBE_API_BASE_URL override the Google endpoints so the
// verify suite can run the full flow against a local stub.
// TikTok mirrors this: TIKTOK_AUTH_URL / TIKTOK_TOKEN_URL /
// TIKTOK_API_BASE_URL override the TikTok endpoints.
// Facebook mirrors this too: FACEBOOK_AUTH_URL /
// FACEBOOK_TOKEN_URL / FACEBOOK_GRAPH_BASE override the Meta
// endpoints for the Facebook lane.

const crypto = require("crypto");
const store = require("./store");

const YOUTUBE_SCOPE = "https://www.googleapis.com/auth/youtube.readonly";
const OAUTH_STATE_TTL_MS = 1000 * 60 * 10;

function appBaseUrl() {
  return (process.env.APP_URL || "https://app.magpielocal.com").replace(/\/+$/, "");
}

// Build -123: one Google Cloud project serves both YouTube
// connect and Google sign-in, so the dedicated GOOGLE_OAUTH_*
// pair falls back to the sign-in pair (GOOGLE_CLIENT_ID /
// GOOGLE_CLIENT_SECRET) when unset. Jeff sets one client once;
// either name keeps working.
function googleClientId() {
  return process.env.GOOGLE_OAUTH_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || "";
}
function googleClientSecret() {
  return process.env.GOOGLE_OAUTH_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET || "";
}

function youtubeConfigured() {
  return !!(googleClientId() && googleClientSecret());
}

function youtubeRedirectUri() {
  if (process.env.YOUTUBE_REDIRECT_URI) return process.env.YOUTUBE_REDIRECT_URI;
  return `${appBaseUrl()}/api/me/platforms/youtube/callback`;
}

function googleAuthUrl() {
  return process.env.GOOGLE_AUTH_URL || "https://accounts.google.com/o/oauth2/v2/auth";
}
function googleTokenUrl() {
  return process.env.GOOGLE_TOKEN_URL || "https://oauth2.googleapis.com/token";
}
function youtubeApiBase() {
  return (process.env.YOUTUBE_API_BASE_URL || "https://www.googleapis.com").replace(/\/+$/, "");
}

// ---------- connection records ----------

function connKey(userId, platform) {
  return `platconn:${userId}:${platform}`;
}

async function getConnection(userId, platform) {
  return (await store.get(connKey(userId, platform))) || null;
}

async function saveConnection(conn) {
  conn.updatedAt = new Date().toISOString();
  await store.set(connKey(conn.userId, conn.platform), conn);
  return conn;
}

async function deleteConnection(userId, platform) {
  await store.del(connKey(userId, platform));
}

async function listConnectionsForUser(userId) {
  const rows = await store.list(`platconn:${userId}:`);
  return rows.map((r) => r.value).filter(Boolean);
}

async function listAllConnections() {
  const rows = await store.list("platconn:");
  return rows.map((r) => r.value).filter(Boolean);
}

// ---------- OAuth state (single-use, short-lived) ----------

// Build -485: `extra` lets a start route stamp facts about the
// flow onto the state record (today: viaBrowser, set when the
// Instagram flow was routed out to the system browser by the
// native-shell handoff below; the callback reads it back to pick
// its landing page). Optional and additive: every existing
// caller passes nothing and gets the record shape it always got.
async function createOAuthState(userId, platform, extra) {
  const token = crypto.randomBytes(24).toString("hex");
  await store.set(`oauthstate:${token}`, Object.assign({
    userId,
    platform,
    createdAt: Date.now(),
  }, extra || {}));
  return token;
}

async function consumeOAuthState(token) {
  if (!token || typeof token !== "string") return null;
  const rec = await store.get(`oauthstate:${token}`);
  if (!rec) return null;
  await store.del(`oauthstate:${token}`);
  if (Date.now() - (rec.createdAt || 0) > OAUTH_STATE_TTL_MS) return null;
  return rec;
}

// ---------- Connect handoff (Build -485, Jeff's order 2026-12-22) ----------
//
// Why this exists, proven link by link on 2026-12-22 (Jay
// Diamandis, Dallas, approved creator): tapping Connect
// Instagram inside the iOS app navigated the Capacitor webview
// to www.instagram.com/oauth/authorize; Capacitor's navigation
// guard hands any main-frame navigation to a host outside its
// allowNavigation list to the OS (WebViewDelegationHandler:
// shouldAllowNavigation fails -> UIApplication.open), and iOS
// handed that URL to the Instagram app, which cannot render the
// authorize path and answered with its "The profile you're
// looking for doesn't exist" screen. No consent screen ever
// appeared, no callback ever reached this server, and Jay's
// account (a verified Creator account; Instagram's own API
// returns account_type "creator") was never the problem. The
// same flow completes end to end in a real browser (14
// production connections, most recently 2026-12-22).
//
// The interim fix uses the same guard on purpose: inside the
// native shell the client asks this server for a handoff link
// (POST /me/platforms/instagram/browser-link) and navigates the
// webview at it. The link's host is app.joinsignl.com, a legacy
// host that (a) is not in the shell's allowNavigation, so the
// shell hands the navigation to the OS exactly like it did for
// Instagram, and (b) is claimed by no app (the app's only
// associated domain is app.magpielocal.com), so the OS opens it
// in the system browser. Netlify's forced 301 on that host lands
// the browser on app.magpielocal.com/connect/instagram with the
// token's path and query preserved (verified live 2026-12-22),
// where the continue route consumes the token, binds a session
// for the same account, and starts the ordinary Instagram flow
// in the browser, where the authorize page renders as a web
// page. The token is single-use, user-bound, and lives ten
// minutes; it is minted only by an authenticated request from
// the account it binds. Android's Capacitor bridge applies the
// same allowNavigation rule (an outside main-frame load leaves
// via an ACTION_VIEW intent), so the same link covers the
// Android shell.

const CONNECT_HANDOFF_TTL_MS = 1000 * 60 * 10; // 10 minutes

async function createConnectHandoff(userId, platform) {
  const token = crypto.randomBytes(32).toString("hex");
  await store.set(`connecthandoff:${token}`, {
    userId,
    platform,
    createdAt: Date.now(),
  });
  return token;
}

async function consumeConnectHandoff(token) {
  if (!token || typeof token !== "string") return null;
  const rec = await store.get(`connecthandoff:${token}`);
  if (!rec) return null;
  await store.del(`connecthandoff:${token}`);
  if (Date.now() - (rec.createdAt || 0) > CONNECT_HANDOFF_TTL_MS) return null;
  return rec;
}

function connectHandoffBase() {
  return (process.env.CONNECT_HANDOFF_BASE || "https://app.joinsignl.com").replace(/\/+$/, "");
}

function buildInstagramBrowserHandoffUrl(token) {
  return `${connectHandoffBase()}/connect/instagram?t=${encodeURIComponent(token)}`;
}

// ---------- YouTube OAuth + Data API ----------

function buildYouTubeAuthUrl(state) {
  const params = new URLSearchParams({
    client_id: googleClientId(),
    redirect_uri: youtubeRedirectUri(),
    response_type: "code",
    scope: YOUTUBE_SCOPE,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `${googleAuthUrl()}?${params.toString()}`;
}

async function postTokenRequest(fields) {
  const res = await fetch(googleTokenUrl(), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields).toString(),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || !data.access_token) {
    throw new Error(`Google token request failed (HTTP ${res.status})`);
  }
  return data;
}

async function exchangeYouTubeCode(code) {
  return postTokenRequest({
    code,
    client_id: googleClientId(),
    client_secret: googleClientSecret(),
    redirect_uri: youtubeRedirectUri(),
    grant_type: "authorization_code",
  });
}

async function refreshYouTubeAccessToken(conn) {
  if (!conn.refreshToken) throw new Error("No refresh token stored for this YouTube connection");
  const data = await postTokenRequest({
    refresh_token: conn.refreshToken,
    client_id: googleClientId(),
    client_secret: googleClientSecret(),
    grant_type: "refresh_token",
  });
  conn.accessToken = data.access_token;
  if (data.refresh_token) conn.refreshToken = data.refresh_token;
  conn.tokenExpiresAt = Date.now() + Math.max(60, data.expires_in || 3600) * 1000;
  await saveConnection(conn);
  return conn;
}

async function fetchYouTubeChannel(accessToken) {
  const url = `${youtubeApiBase()}/youtube/v3/channels?part=snippet,statistics&mine=true`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) throw new Error(`YouTube channels request failed (HTTP ${res.status})`);
  const data = await res.json().catch(() => null);
  const item = data && Array.isArray(data.items) ? data.items[0] : null;
  if (!item) return null;
  const stats = item.statistics || {};
  return {
    id: item.id || null,
    title: (item.snippet && item.snippet.title) || null,
    customUrl: (item.snippet && item.snippet.customUrl) || null,
    hiddenSubscriberCount: stats.hiddenSubscriberCount === true,
    subscriberCount: stats.subscriberCount === undefined ? null : Number(stats.subscriberCount),
  };
}

// The sync fetch: returns { status: "ok", count } and persists the
// fresh count + sync stamp on the connection record, or a plain
// non-ok status ("hidden" when the channel hides its subscriber
// count, "error" when the provider could not be read). Token
// refresh happens here, once, when the stored token is expired or
// rejected; a revoked grant surfaces as "error" and the row falls
// back to its last synced display until the creator reconnects.
async function fetchYouTubeSubscriberCount(conn) {
  try {
    if (!conn.accessToken || (conn.tokenExpiresAt && Date.now() > conn.tokenExpiresAt - 60000)) {
      await refreshYouTubeAccessToken(conn);
    }
    let channel;
    try {
      channel = await fetchYouTubeChannel(conn.accessToken);
    } catch (e) {
      await refreshYouTubeAccessToken(conn);
      channel = await fetchYouTubeChannel(conn.accessToken);
    }
    if (!channel) {
      conn.lastSyncStatus = "error";
      conn.lastSyncAt = new Date().toISOString();
      await saveConnection(conn);
      return { status: "error" };
    }
    conn.accountId = channel.id || conn.accountId;
    conn.accountLabel = channel.title || conn.accountLabel;
    conn.lastSyncAt = new Date().toISOString();
    if (channel.hiddenSubscriberCount || channel.subscriberCount === null || !Number.isFinite(channel.subscriberCount)) {
      conn.lastSyncStatus = "hidden";
      await saveConnection(conn);
      return { status: "hidden" };
    }
    conn.lastCount = Math.floor(channel.subscriberCount);
    conn.lastSyncStatus = "ok";
    await saveConnection(conn);
    return { status: "ok", count: conn.lastCount };
  } catch (e) {
    try {
      conn.lastSyncStatus = "error";
      conn.lastSyncAt = new Date().toISOString();
      await saveConnection(conn);
    } catch (ignored) { /* the status report below is the contract */ }
    return { status: "error" };
  }
}

async function saveYouTubeConnection(userId, tokens, channel) {
  const now = new Date().toISOString();
  const existing = await getConnection(userId, "youtube");
  const conn = {
    userId,
    platform: "youtube",
    accountId: channel.id || null,
    accountLabel: channel.title || null,
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token || (existing && existing.refreshToken) || null,
    tokenExpiresAt: Date.now() + Math.max(60, tokens.expires_in || 3600) * 1000,
    connectedAt: (existing && existing.connectedAt) || now,
    lastSyncAt: (existing && existing.lastSyncAt) || null,
    lastCount: existing && typeof existing.lastCount === "number" ? existing.lastCount : null,
    lastSyncStatus: (existing && existing.lastSyncStatus) || null,
  };
  await saveConnection(conn);
  return conn;
}

// ---------- Instagram OAuth + Graph API (Build -108, item 12) ----------
// The full lane is built, mirroring YouTube: OAuth (Instagram
// Login), long-lived tokens stored server-side only, refresh,
// profile + audience-city fetches. It shipped DARK behind gate
// G4 until Meta's App Review approved both scopes on 2026-12-15
// (Build -403); from that approval, with the Meta app credentials
// absent from the environment the row renders "enabling" and
// the start route bounces back ?ig=unavailable. Setting
// META_APP_ID / META_APP_SECRET is the whole flip. TEST SEAMS (unset in production):
// INSTAGRAM_AUTH_URL / INSTAGRAM_TOKEN_URL / INSTAGRAM_GRAPH_BASE
// override the Meta endpoints so the verify suite can run the
// whole flow against a local stub, exactly like the YouTube
// seams above.

const INSTAGRAM_SCOPES = "instagram_business_basic,instagram_business_manage_insights";

function instagramConfigured() {
  return !!(process.env.META_APP_ID && process.env.META_APP_SECRET);
}

function instagramRedirectUri() {
  if (process.env.INSTAGRAM_REDIRECT_URI) return process.env.INSTAGRAM_REDIRECT_URI;
  return `${appBaseUrl()}/api/me/platforms/instagram/callback`;
}

function instagramAuthUrlBase() {
  return process.env.INSTAGRAM_AUTH_URL || "https://www.instagram.com/oauth/authorize";
}
function instagramTokenUrl() {
  return process.env.INSTAGRAM_TOKEN_URL || "https://api.instagram.com/oauth/access_token";
}
function instagramGraphBase() {
  return (process.env.INSTAGRAM_GRAPH_BASE || "https://graph.instagram.com").replace(/\/+$/, "");
}

function buildInstagramAuthUrl(state) {
  const params = new URLSearchParams({
    client_id: process.env.META_APP_ID || "",
    redirect_uri: instagramRedirectUri(),
    response_type: "code",
    scope: INSTAGRAM_SCOPES,
    state,
  });
  return `${instagramAuthUrlBase()}?${params.toString()}`;
}

async function exchangeInstagramCode(code) {
  const res = await fetch(instagramTokenUrl(), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.META_APP_ID || "",
      client_secret: process.env.META_APP_SECRET || "",
      grant_type: "authorization_code",
      redirect_uri: instagramRedirectUri(),
      code,
    }).toString(),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || !data.access_token) {
    throw new Error(`Instagram token request failed (HTTP ${res.status})`);
  }
  return data; // { access_token (short-lived), user_id, permissions }
}

async function exchangeInstagramLongLived(shortToken) {
  const url = `${instagramGraphBase()}/access_token?grant_type=ig_exchange_token&client_secret=${encodeURIComponent(process.env.META_APP_SECRET || "")}&access_token=${encodeURIComponent(shortToken)}`;
  const res = await fetch(url);
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || !data.access_token) {
    throw new Error(`Instagram long-lived exchange failed (HTTP ${res.status})`);
  }
  return data; // { access_token, token_type, expires_in (~60 days) }
}

async function refreshInstagramAccessToken(conn) {
  if (!conn.accessToken) throw new Error("No access token stored for this Instagram connection");
  const url = `${instagramGraphBase()}/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(conn.accessToken)}`;
  const res = await fetch(url);
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || !data.access_token) {
    throw new Error(`Instagram token refresh failed (HTTP ${res.status})`);
  }
  conn.accessToken = data.access_token;
  conn.tokenExpiresAt = Date.now() + Math.max(60, data.expires_in || 5184000) * 1000;
  await saveConnection(conn);
  return conn;
}

async function fetchInstagramProfile(accessToken) {
  const res = await fetch(`${instagramGraphBase()}/me?fields=id,username,followers_count,profile_picture_url&access_token=${encodeURIComponent(accessToken)}`);
  if (!res.ok) throw new Error(`Instagram profile request failed (HTTP ${res.status})`);
  const data = await res.json().catch(() => null);
  if (!data || !data.id) return null;
  return {
    id: String(data.id),
    username: data.username || null,
    followersCount: data.followers_count === undefined || data.followers_count === null ? null : Number(data.followers_count),
    // Display-only (Build -403): the connected row shows the
    // account's own avatar next to its handle. It rides the
    // connection record and publicStates, never a payload secret.
    profilePictureUrl: data.profile_picture_url || null,
  };
}

// The geography fetch: Graph follower_demographics insights
// (lifetime, city breakdown). Meta retired the audience_city
// metric on 2023-12-11 in every API version: city geography now
// comes from metric=follower_demographics with
// metric_type=total_value, breakdown=city and a timeframe, and
// the counts land in total_value.breakdowns[].results[], whose
// dimension_values are ordered by dimension_keys (["timeframe",
// "city"], so the city is NOT index 0). Returns
// { status: "ok", cities: { "<City, ST>": count } } or a plain
// non-ok status: "no_data" when Meta returns no city rows
// (new accounts, under-100 audiences, the ~48h lag), "error"
// when the provider could not be read. The Graph error body is
// kept on the connection record (conn.lastSyncError, never the
// token) so a failure says why it failed. Token refresh mirrors
// the YouTube lane: once, when expired or rejected.
async function fetchInstagramAudienceCities(conn) {
  try {
    if (!conn.accessToken || (conn.tokenExpiresAt && Date.now() > conn.tokenExpiresAt - 60000)) {
      await refreshInstagramAccessToken(conn);
    }
    const read = async () => {
      const url = `${instagramGraphBase()}/${encodeURIComponent(conn.accountId || "me")}/insights?metric=follower_demographics&period=lifetime&metric_type=total_value&breakdown=city&timeframe=this_month&access_token=${encodeURIComponent(conn.accessToken)}`;
      const res = await fetch(url);
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        const err = new Error(`Instagram insights request failed (HTTP ${res.status})`);
        err.graphError = body && body.error ? { code: body.error.code != null ? body.error.code : null, type: body.error.type || null, message: body.error.message || null, subcode: body.error.error_subcode != null ? body.error.error_subcode : null } : null;
        throw err;
      }
      return res.json().catch(() => null);
    };
    let data;
    try { data = await read(); } catch (e1) {
      // One refresh + retry, mirroring the YouTube lane. If the
      // retry also fails, surface the FIRST error: its Graph
      // body is the diagnosable one (a refresh refusal, e.g. a
      // token under 24 hours old, would otherwise mask it).
      try { await refreshInstagramAccessToken(conn); data = await read(); }
      catch (e2) { throw (e1 && e1.graphError ? e1 : e2); }
    }
    const row = data && Array.isArray(data.data) ? data.data.find((r) => r && r.name === "follower_demographics") || data.data[0] : null;
    let value = null;
    if (row && Array.isArray(row.values) && row.values[0] && row.values[0].value && typeof row.values[0].value === "object") {
      value = row.values[0].value; // legacy values[] shape (pre-2024 responses and old test stubs)
    } else if (row && row.total_value && Array.isArray(row.total_value.breakdowns) && row.total_value.breakdowns[0] && Array.isArray(row.total_value.breakdowns[0].results)) {
      const bd = row.total_value.breakdowns[0];
      const keys = Array.isArray(bd.dimension_keys) ? bd.dimension_keys : [];
      let idx = keys.indexOf("city");
      if (idx < 0) idx = bd.results.length && Array.isArray(bd.results[0].dimension_values) ? bd.results[0].dimension_values.length - 1 : 0;
      value = Object.fromEntries(bd.results.map((r) => [(r.dimension_values || [])[idx], r.value]).filter(([k]) => k != null && k !== ""));
    }
    if (!value || typeof value !== "object" || !Object.keys(value).length) {
      conn.lastSyncStatus = "no_data";
      conn.lastSyncAt = new Date().toISOString();
      conn.lastSyncError = null;
      await saveConnection(conn);
      return { status: "no_data" };
    }
    conn.lastSyncStatus = "ok";
    conn.lastSyncAt = new Date().toISOString();
    conn.lastSyncError = null;
    await saveConnection(conn);
    return { status: "ok", cities: value };
  } catch (e) {
    // A failed geography call must not leave the insights
    // permission unexercised or the failure invisible: probe
    // with the simplest current insights call (reach, period
    // day). If the probe lands, Meta has registered a successful
    // insights call on this connection (what the App Review
    // test-call counter counts) and the honest geography state
    // for this pass is "no_data"; the demographics error stays
    // on the record either way. If the probe also fails, this
    // is a provider failure and stays "error".
    let probeOk = false;
    try {
      const probe = await fetch(`${instagramGraphBase()}/${encodeURIComponent(conn.accountId || "me")}/insights?metric=reach&period=day&access_token=${encodeURIComponent(conn.accessToken)}`);
      probeOk = probe.ok;
    } catch (ignored) { /* a failed probe leaves probeOk false */ }
    try {
      conn.lastSyncStatus = probeOk ? "no_data" : "error";
      conn.lastSyncAt = new Date().toISOString();
      conn.lastSyncError = e && e.graphError ? e.graphError : { message: String((e && e.message) || e) };
      await saveConnection(conn);
    } catch (ignored) { /* the status report below is the contract */ }
    return probeOk ? { status: "no_data" } : { status: "error" };
  }
}

// Sum Graph city counts into per-market shares. City keys arrive
// as "Nashville, Tennessee" (or sometimes bare names); the part
// before the comma, case-insensitively, is matched against each
// market's typed city list in markets.js. A city claimed by two
// lists goes to the first market in MARKETS order. Cities in no
// list are "elsewhere". Percentages are of the summed city
// audience (the audience Meta actually located).
const { MARKETS: IG_MARKETS } = require("./markets");
function summarizeAudienceCities(cities) {
  const byCity = new Map();
  for (const m of IG_MARKETS) {
    for (const city of m.cities || []) {
      const key = String(city).trim().toLowerCase();
      if (!byCity.has(key)) byCity.set(key, m.name);
    }
  }
  const counts = {};
  let total = 0;
  let matched = 0;
  for (const [rawName, rawCount] of Object.entries(cities || {})) {
    const n = Number(rawCount);
    if (!Number.isFinite(n) || n <= 0) continue;
    total += n;
    const cityKey = String(rawName).split(",")[0].trim().toLowerCase();
    const market = byCity.get(cityKey);
    if (market) { counts[market] = (counts[market] || 0) + n; matched += n; }
  }
  const perMarket = {};
  if (total > 0) for (const [market, n] of Object.entries(counts)) perMarket[market] = Math.round((n / total) * 1000) / 10;
  return { perMarket, total, matchedTotal: matched, elsewherePct: total > 0 ? Math.round(((total - matched) / total) * 1000) / 10 : 0 };
}


// Build -431: the gender/age sibling of the city fetch. Pure
// parser for a follower_demographics insights response read
// with breakdown=gender_age. Counts arrive in
// total_value.breakdowns[]: the breakdown whose dimension_keys
// include BOTH "gender" and "age" (their order varies, so the
// indexes are mapped from dimension_keys, never assumed), and
// each results[] row carries dimension_values aligned to those
// keys plus a numeric value (a COUNT). Gender keys: "F" is
// women, "M" is men; any other key (e.g. "U") counts toward
// the total denominator only. Age keys are the canonical
// bands; unknown bands count toward the denominator only.
// Shares are percentages of the summed total, rounded to 1
// decimal. Null when the total is <= 0 or no usable rows land.
// The legacy values[0].value object shape ("F.18-24" style
// keys, or a nested { F: { "18-24": n } } map) is read when it
// is unambiguous; the production Graph API returns
// total_value, so an ambiguous legacy shape returns no-data.
const INSTAGRAM_AGE_BANDS_431 = ["13-17", "18-24", "25-34", "35-44", "45-54", "55-64", "65+"];
function parseInstagramGenderAgeDemographics(data) {
  const rows = data && Array.isArray(data.data) ? data.data : (data && typeof data === "object" ? [data] : []);
  const row = rows.find((r) => r && r.name === "follower_demographics") || rows[0] || null;
  if (!row || typeof row !== "object") return null;
  let total = 0;
  let women = 0;
  let men = 0;
  const ageCounts = {};
  const take = (genderKey, ageKey, rawCount) => {
    const n = Number(rawCount);
    if (!Number.isFinite(n) || n <= 0) return;
    total += n;
    if (genderKey === "F") women += n;
    else if (genderKey === "M") men += n;
    if (INSTAGRAM_AGE_BANDS_431.includes(ageKey)) ageCounts[ageKey] = (ageCounts[ageKey] || 0) + n;
  };
  let usable = false;
  const breakdowns = row.total_value && Array.isArray(row.total_value.breakdowns) ? row.total_value.breakdowns : [];
  const bd = breakdowns.find((b) => b && Array.isArray(b.dimension_keys) && b.dimension_keys.includes("gender") && b.dimension_keys.includes("age"));
  if (bd && Array.isArray(bd.results)) {
    const gi = bd.dimension_keys.indexOf("gender");
    const ai = bd.dimension_keys.indexOf("age");
    for (const r of bd.results) {
      if (!r || !Array.isArray(r.dimension_values)) continue;
      const before = total;
      take(r.dimension_values[gi], r.dimension_values[ai], r.value);
      if (total > before) usable = true;
    }
  } else if (Array.isArray(row.values) && row.values[0] && row.values[0].value && typeof row.values[0].value === "object") {
    const value = row.values[0].value;
    for (const [k, v] of Object.entries(value)) {
      if (v && typeof v === "object" && !Array.isArray(v)) {
        // Nested form: { F: { "18-24": n } } — the outer key is
        // the gender, the inner keys are the age bands.
        if (!["F", "M", "U"].includes(k)) continue;
        for (const [band, n] of Object.entries(v)) { const before = total; take(k, band, n); if (total > before) usable = true; }
      } else {
        // Flat form: "F.18-24" style keys.
        const m = /^([FMU])\.(.+)$/.exec(k);
        if (!m) continue;
        const before = total;
        take(m[1], m[2], v);
        if (total > before) usable = true;
      }
    }
  }
  if (!usable || total <= 0) return null;
  const pct = (n) => Math.round((n / total) * 1000) / 10;
  const ageBands = {};
  for (const band of INSTAGRAM_AGE_BANDS_431) {
    if (ageCounts[band]) { const p = pct(ageCounts[band]); if (p > 0) ageBands[band] = p; }
  }
  return {
    ageBands,
    gender: { women: women > 0 ? pct(women) : null, men: men > 0 ? pct(men) : null },
  };
}

// The demographics fetch: Graph follower_demographics insights
// (lifetime, gender_age breakdown), mirroring
// fetchInstagramAudienceCities — token refresh when expired,
// one refresh + retry on failure surfacing the first error's
// graphError. Returns { status: "ok", ageBands, gender } |
// { status: "no_data" } | { status: "error" }. DIFFERENCE from
// the city lane: this lane does NOT write conn.lastSyncStatus /
// lastSyncAt / lastSyncError (the city lane owns those fields)
// and does NOT run the reach probe. Token-refresh saves (inside
// refreshInstagramAccessToken) are fine.
async function fetchInstagramAudienceDemographics(conn) {
  try {
    if (!conn.accessToken || (conn.tokenExpiresAt && Date.now() > conn.tokenExpiresAt - 60000)) {
      await refreshInstagramAccessToken(conn);
    }
    const read = async () => {
      const url = `${instagramGraphBase()}/${encodeURIComponent(conn.accountId || "me")}/insights?metric=follower_demographics&period=lifetime&metric_type=total_value&breakdown=gender_age&timeframe=this_month&access_token=${encodeURIComponent(conn.accessToken)}`;
      const res = await fetch(url);
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        const err = new Error(`Instagram insights request failed (HTTP ${res.status})`);
        err.graphError = body && body.error ? { code: body.error.code != null ? body.error.code : null, type: body.error.type || null, message: body.error.message || null, subcode: body.error.error_subcode != null ? body.error.error_subcode : null } : null;
        throw err;
      }
      return res.json().catch(() => null);
    };
    let data;
    try { data = await read(); } catch (e1) {
      try { await refreshInstagramAccessToken(conn); data = await read(); }
      catch (e2) { throw (e1 && e1.graphError ? e1 : e2); }
    }
    const parsed = parseInstagramGenderAgeDemographics(data);
    if (!parsed) return { status: "no_data" };
    return { status: "ok", ageBands: parsed.ageBands, gender: parsed.gender };
  } catch (e) {
    return { status: "error" };
  }
}

async function saveInstagramConnection(userId, tokens, profile) {
  const now = new Date().toISOString();
  const existing = await getConnection(userId, "instagram");
  const conn = {
    userId,
    platform: "instagram",
    accountId: profile.id || null,
    accountLabel: profile.username ? `@${profile.username}` : null,
    accountAvatarUrl: profile.profilePictureUrl || (existing && existing.accountAvatarUrl) || null,
    accessToken: tokens.access_token,
    refreshToken: null, // Instagram long-lived tokens refresh in place; there is no separate refresh token.
    tokenExpiresAt: Date.now() + Math.max(60, tokens.expires_in || 5184000) * 1000,
    connectedAt: (existing && existing.connectedAt) || now,
    lastSyncAt: (existing && existing.lastSyncAt) || null,
    lastCount: existing && typeof existing.lastCount === "number" ? existing.lastCount : null,
    lastSyncStatus: (existing && existing.lastSyncStatus) || null,
  };
  await saveConnection(conn);
  return conn;
}

// ---------- Facebook OAuth + Graph API (Facebook connect lane) ----------
// Mirrors the Instagram lane above, with the differences the
// Facebook platform forces:
//   * Login is STANDARD Facebook Login (the facebook.com OAuth
//     dialog with an explicit scope list). Facebook Login for
//     Business is Meta's product for onboarding ANOTHER
//     business's assets through saved configurations and
//     system-user tokens (Embedded Signup / tech-provider
//     flows); a Magpie creator connects their OWN Pages with
//     their own user token, which is the standard Login case in
//     Meta's Pages API get-started flow.
//   * The grant is about PAGES, not the person: the creator
//     picks which Page they manage is the connected one. The
//     /me/accounts answer carries a Page access token per Page;
//     Page tokens live ONLY in the platconn record (conn.pages
//     and conn.pageAccessToken), never on a client payload —
//     publicStates exposes page id + name only.
//   * A long-lived Page token derived from a long-lived user
//     token does not expire on its own schedule; the user token
//     (~60 days) is refreshed by re-exchange (fb_exchange_token)
//     when it nears expiry, exactly the IG long-lived pattern.
//   * Geography: Page Insights metric page_follows_city
//     (period=lifetime) — the city breakdown of the Page's
//     followers. It REPLACED page_fans_city, which Meta
//     deprecated for all API versions on 2025-11-15. Insights
//     demographic data exists only for Pages with 100+
//     followers, so small Pages land in the same plain states
//     the Instagram lane uses (below_100 / no_data).
// Ships DARK behind its own gate: with
// FACEBOOK_APP_ID / FACEBOOK_APP_SECRET absent the start route bounces
// ?fb=unavailable and the row reads in_review. TEST SEAMS
// (unset in production): FACEBOOK_AUTH_URL / FACEBOOK_TOKEN_URL
// / FACEBOOK_GRAPH_BASE override the Meta endpoints so the
// verify suite runs the whole flow against a local stub.

// Build -431 (addition 2, Jeff, 2026-12-16, from the live
// connect diagnosis): read_insights was NOT requested. Jeff's
// Meta portal showed pages_show_list and pages_read_engagement
// as "Ready for testing" but read_insights did not exist in
// the app's permission list at all, so Facebook rejected the
// whole dialog with "Invalid Scopes" and connect was blocked.
// With only the two granted permissions requested, connect,
// the Page list and follower counts worked; the read_insights-
// powered geography lane (fetchFacebookAudienceCities) simply
// degraded to its plain no_data/error states.
// Build -434 bundle (Jeff's decision, 2026-12-17): read_insights
// is RESTORED here so all three permissions go into today's
// Facebook App Review submission at once. read_insights has
// been added to the app in the portal; if the dialog is used
// before Meta grants it, the same "Invalid Scopes" failure
// from Dec 16 can recur — the connect stays gated to Jeff's
// own test path (addition 3 below) until Advanced Access
// lands, so no creator can hit it.
const FACEBOOK_SCOPES = "pages_show_list,pages_read_engagement,read_insights";

function facebookConfigured() {
  return !!(process.env.FACEBOOK_APP_ID && process.env.FACEBOOK_APP_SECRET);
}

// Build -431 (addition 3, Jeff, 2026-12-16): Facebook connect
// is NOT open to every creator yet. Meta has not granted
// Advanced Access for pages_show_list + pages_read_engagement,
// so the connect dialog fails for ordinary creators, and Jeff
// ruled that a button that fails is worse than one labeled
// honestly. Until Advanced Access lands, the live connect
// button shows ONLY on Jeff's own test path: his creator
// account (wjrimmer@gmail.com) and the admin creator preview
// (a session carrying the viewAs marker). Every other creator
// sees the Facebook row as "Coming soon": visible, not
// tappable, and the start route bounces them the same way,
// so the gate is enforced server-side, not just painted on.
// THE FLIP: when Meta grants Advanced Access, set
// FACEBOOK_CONNECT_PUBLIC to true. One line, and every creator
// gets the live button; nothing else changes.
const FACEBOOK_CONNECT_PUBLIC = false;
const FACEBOOK_CONNECT_TEST_EMAIL = "wjrimmer@gmail.com";
function facebookTestSeamsActive431() {
  // The documented verify-only seams above (FACEBOOK_AUTH_URL /
  // FACEBOOK_GRAPH_BASE, unset in production): with the Meta
  // endpoints pointed at a local stub there is no real dialog
  // to protect, so the verify suites exercise the open path.
  // Production never sets these.
  return !!(process.env.FACEBOOK_AUTH_URL || process.env.FACEBOOK_GRAPH_BASE);
}
function facebookConnectOpenFor(user, viewAs) {
  if (FACEBOOK_CONNECT_PUBLIC) return true;
  if (viewAs) return true;
  if (facebookTestSeamsActive431()) return true;
  const email = user && user.email ? String(user.email).toLowerCase() : "";
  return email === FACEBOOK_CONNECT_TEST_EMAIL;
}

// Build -459 (Jeff, 2026-12-19): the Facebook gate pattern now
// covers EVERY platform connect. Until each lane is fixed and
// verified end to end, Instagram, TikTok and YouTube read
// "coming_soon" for ordinary creators, exactly like Facebook:
// no connect button, and the start routes bounce them to the
// coming-soon notice server-side. Jeff's own test paths stay
// exactly as Facebook's works (his account, the admin creator
// preview's viewAs marker, and the verify-only stub seams,
// which production never sets). A completed connection is
// untouched: publicStates checks the connection record first,
// so connected creators keep their state and synced counts.
// THE FLIP, per platform: set its *_CONNECT_PUBLIC flag to
// true once that lane is proven, and every creator gets the
// live button; nothing else changes.
// Build -474 (Jeff, 2026-12-22): THE FLIP for Instagram.
// Jeff's own role-free test account (@bigfatfigtree, no role
// on the Meta app) connected end to end on 2026-12-22, proving
// the lane works for ordinary accounts, and Jeff ordered
// Instagram connect open to everyone. The -466 and -473
// per-account exemptions below are moot for Instagram now and
// stay in place untouched; TikTok, YouTube and Facebook stay
// on the -459 gate exactly as they are.
const INSTAGRAM_CONNECT_PUBLIC = true;
// Build -475 (Jeff, 2026-12-22): THE FLIP for TikTok.
// Jeff connected his own TikTok account end to end through
// the production app on 2026-12-16, proving the lane works
// for ordinary accounts, and on 2026-12-22 Jeff ordered
// TikTok connect open to everyone, same as Instagram in
// Build -474. YouTube and Facebook stay on the -459 gate
// exactly as they are.
const TIKTOK_CONNECT_PUBLIC = true;
// Build -501 (Jeff, 2026-12-29): THE FLIP for YouTube.
// Google approved Magpie's OAuth verification on 2026-12-29:
// brand verification approved and data access verified for
// the youtube.readonly scope, consent screen In production,
// YouTube Data API v3 enabled (project magpie-517921). The
// lane itself was already built end to end in this module
// (Google OAuth + channels?mine subscriber sync), and the
// Google credentials are in env (GOOGLE_CLIENT_ID /
// GOOGLE_CLIENT_SECRET, the pair youtubeConfigured() falls
// back to), so Jeff ordered YouTube connect open to
// everyone, same as Instagram in Build -474 and TikTok in
// Build -475. Facebook stays on the -459 gate exactly as
// it is.
const YOUTUBE_CONNECT_PUBLIC = true;
const CONNECT_TEST_EMAIL_459 = "wjrimmer@gmail.com";
function connectOpenFor459(publicFlag, seamsActive, user, viewAs) {
  if (publicFlag) return true;
  if (viewAs) return true;
  if (seamsActive) return true;
  const email = user && user.email ? String(user.email).toLowerCase() : "";
  return email === CONNECT_TEST_EMAIL_459;
}
// Build -466 (Jeff, 2026-12-20): ONE extra account gets the
// live Instagram button, Instagram only — Jeff's second creator
// account (jeff@tropicaloasis.com). Meta's support case
// 1569451729579582 (rep Lina) asked for a screen recording of a
// REAL failed authorization from an account with no role on the
// Meta app: Jeff's main account is the app Administrator and
// @magpielocal is an Instagram Tester, so neither can fail on
// camera. This account signs in with an Instagram that holds no
// app role, so its attempt produces the genuine error ordinary
// creators hit. The exemption keys on the Magpie account email
// only; TikTok, YouTube and Facebook stay on the -459 gate for
// this account, and every other creator is unchanged. REMOVE
// this constant when the Meta case closes (or when Instagram
// flips public on Jeff's word, whichever comes first).
const INSTAGRAM_CONNECT_EXTRA_EMAIL_466 = "jeff@tropicaloasis.com";
// Build -473 (Jeff, 2026-12-22): ONE more account gets the live
// Instagram button, Instagram only — creator Jay Diamandis
// (jay.diamandis@icloud.com, @jay.diamandis, Dallas, approved).
// Jay hit the genuine Instagram authorization error ordinary
// creators hit; Jake Morrison (Technical Support) told him on
// 2026-12-19 we were fixing it and to hold off retrying. Jeff's
// own role-free test connect succeeded end to end on 2026-12-22,
// proving the lane now works, so Jeff ordered Jay ungated so he
// can retry. Same shape as -466: the exemption keys on the
// Magpie account email only; TikTok, YouTube and Facebook stay
// on the -459 gate for this account, and every other creator is
// unchanged. REMOVE with the -466 constant when Instagram flips
// public on Jeff's word.
const INSTAGRAM_CONNECT_EXTRA_EMAIL_473 = "jay.diamandis@icloud.com";
function instagramConnectOpenFor(user, viewAs) {
  if (connectOpenFor459(INSTAGRAM_CONNECT_PUBLIC, !!(process.env.INSTAGRAM_AUTH_URL || process.env.INSTAGRAM_GRAPH_BASE), user, viewAs)) return true;
  const email = user && user.email ? String(user.email).toLowerCase() : "";
  return email === INSTAGRAM_CONNECT_EXTRA_EMAIL_466 || email === INSTAGRAM_CONNECT_EXTRA_EMAIL_473;
}
function tiktokConnectOpenFor(user, viewAs) {
  return connectOpenFor459(TIKTOK_CONNECT_PUBLIC, !!process.env.TIKTOK_AUTH_URL, user, viewAs);
}
function youtubeConnectOpenFor(user, viewAs) {
  return connectOpenFor459(YOUTUBE_CONNECT_PUBLIC, !!process.env.GOOGLE_AUTH_URL, user, viewAs);
}

function facebookRedirectUri() {
  if (process.env.FACEBOOK_REDIRECT_URI) return process.env.FACEBOOK_REDIRECT_URI;
  return `${appBaseUrl()}/api/me/platforms/facebook/callback`;
}

function facebookAuthUrlBase() {
  return process.env.FACEBOOK_AUTH_URL || "https://www.facebook.com/v24.0/dialog/oauth";
}
function facebookTokenUrl() {
  return process.env.FACEBOOK_TOKEN_URL || "https://graph.facebook.com/v24.0/oauth/access_token";
}
function facebookGraphBase() {
  return (process.env.FACEBOOK_GRAPH_BASE || "https://graph.facebook.com/v24.0").replace(/\/+$/, "");
}

function buildFacebookAuthUrl(state) {
  const params = new URLSearchParams({
    client_id: process.env.FACEBOOK_APP_ID || "",
    redirect_uri: facebookRedirectUri(),
    response_type: "code",
    scope: FACEBOOK_SCOPES,
    state,
  });
  return `${facebookAuthUrlBase()}?${params.toString()}`;
}

async function exchangeFacebookCode(code) {
  const url = `${facebookTokenUrl()}?client_id=${encodeURIComponent(process.env.FACEBOOK_APP_ID || "")}&client_secret=${encodeURIComponent(process.env.FACEBOOK_APP_SECRET || "")}&redirect_uri=${encodeURIComponent(facebookRedirectUri())}&code=${encodeURIComponent(code)}`;
  const res = await fetch(url);
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || !data.access_token) {
    throw new Error(`Facebook token request failed (HTTP ${res.status})`);
  }
  return data; // { access_token (short-lived user token), token_type, expires_in }
}

async function exchangeFacebookLongLived(shortToken) {
  const url = `${facebookTokenUrl()}?grant_type=fb_exchange_token&client_id=${encodeURIComponent(process.env.FACEBOOK_APP_ID || "")}&client_secret=${encodeURIComponent(process.env.FACEBOOK_APP_SECRET || "")}&fb_exchange_token=${encodeURIComponent(shortToken)}`;
  const res = await fetch(url);
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || !data.access_token) {
    throw new Error(`Facebook long-lived exchange failed (HTTP ${res.status})`);
  }
  return data; // { access_token (long-lived user token, ~60 days), token_type, expires_in }
}

async function refreshFacebookAccessToken(conn) {
  if (!conn.accessToken) throw new Error("No access token stored for this Facebook connection");
  const data = await exchangeFacebookLongLived(conn.accessToken);
  conn.accessToken = data.access_token;
  conn.tokenExpiresAt = Date.now() + Math.max(60, data.expires_in || 5184000) * 1000;
  // Page tokens were minted from the previous user token; the
  // stored Page token for the selected Page is re-read on the
  // next /me/accounts fetch in the sync lane.
  await saveConnection(conn);
  return conn;
}

// The Pages this creator manages (pages_show_list): id, name,
// the Page's own access token, and its follower count
// (followers_count on the Page node, pages_read_engagement).
// Returns [] when the account manages no Pages — the connect
// then lands as the plain "no_page" state, never a fake link.
async function fetchFacebookPages(accessToken) {
  const res = await fetch(`${facebookGraphBase()}/me/accounts?fields=id,name,access_token,followers_count,fan_count&access_token=${encodeURIComponent(accessToken)}`);
  if (!res.ok) throw new Error(`Facebook accounts request failed (HTTP ${res.status})`);
  const data = await res.json().catch(() => null);
  const rows = data && Array.isArray(data.data) ? data.data : [];
  return rows.filter((r) => r && r.id).map((r) => ({
    id: String(r.id),
    name: r.name || null,
    accessToken: r.access_token || null,
    followersCount: r.followers_count === undefined || r.followers_count === null ? (r.fan_count === undefined || r.fan_count === null ? null : Number(r.fan_count)) : Number(r.followers_count),
  }));
}

// One Page's current follower count, read with the Page token.
async function fetchFacebookPage(accessToken, pageId) {
  const res = await fetch(`${facebookGraphBase()}/${encodeURIComponent(pageId)}?fields=id,name,followers_count,fan_count&access_token=${encodeURIComponent(accessToken)}`);
  if (!res.ok) throw new Error(`Facebook page request failed (HTTP ${res.status})`);
  const data = await res.json().catch(() => null);
  if (!data || !data.id) return null;
  return {
    id: String(data.id),
    name: data.name || null,
    followersCount: data.followers_count === undefined || data.followers_count === null ? (data.fan_count === undefined || data.fan_count === null ? null : Number(data.fan_count)) : Number(data.followers_count),
  };
}

// The geography fetch: Page Insights page_follows_city,
// period=lifetime — the count of the Page's followers per city,
// as a { "<City, ST>": count } object in the metric's latest
// values entry. Same return contract and plain states as the
// Instagram lane: "ok" with cities, "no_data" when Meta returns
// no city rows (new Page, under-100 audience, the insights
// lag), "error" when the provider could not be read. The Graph
// error body is kept on the connection record
// (conn.lastSyncError, never the token).
async function fetchFacebookAudienceCities(conn) {
  try {
    if (!conn.accessToken || (conn.tokenExpiresAt && Date.now() > conn.tokenExpiresAt - 60000)) {
      await refreshFacebookAccessToken(conn);
    }
    const pageToken = conn.pageAccessToken || conn.accessToken;
    const read = async () => {
      const url = `${facebookGraphBase()}/${encodeURIComponent(conn.accountId || "")}/insights?metric=page_follows_city&period=lifetime&access_token=${encodeURIComponent(pageToken)}`;
      const res = await fetch(url);
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        const err = new Error(`Facebook insights request failed (HTTP ${res.status})`);
        err.graphError = body && body.error ? { code: body.error.code != null ? body.error.code : null, type: body.error.type || null, message: body.error.message || null, subcode: body.error.error_subcode != null ? body.error.error_subcode : null } : null;
        throw err;
      }
      return res.json().catch(() => null);
    };
    let data;
    try { data = await read(); } catch (e1) {
      // One refresh + retry, mirroring the other lanes. If the
      // retry also fails, surface the FIRST error: its Graph
      // body is the diagnosable one.
      try { await refreshFacebookAccessToken(conn); data = await read(); }
      catch (e2) { throw (e1 && e1.graphError ? e1 : e2); }
    }
    const row = data && Array.isArray(data.data) ? data.data.find((r) => r && r.name === "page_follows_city") || data.data[0] : null;
    const values = row && Array.isArray(row.values) ? row.values : [];
    const latest = values.length ? values[values.length - 1] : null;
    const value = latest && latest.value && typeof latest.value === "object" ? latest.value : null;
    if (!value || !Object.keys(value).length) {
      conn.lastSyncStatus = "no_data";
      conn.lastSyncAt = new Date().toISOString();
      conn.lastSyncError = null;
      await saveConnection(conn);
      return { status: "no_data" };
    }
    conn.lastSyncStatus = "ok";
    conn.lastSyncAt = new Date().toISOString();
    conn.lastSyncError = null;
    await saveConnection(conn);
    return { status: "ok", cities: value };
  } catch (e) {
    try {
      conn.lastSyncStatus = "error";
      conn.lastSyncAt = new Date().toISOString();
      conn.lastSyncError = e && e.graphError ? e.graphError : { message: String((e && e.message) || e) };
      await saveConnection(conn);
    } catch (ignored) { /* the status report below is the contract */ }
    return { status: "error" };
  }
}

async function saveFacebookConnection(userId, tokens, pages, selectedPageId) {
  const now = new Date().toISOString();
  const existing = await getConnection(userId, "facebook");
  const selected = pages.find((p) => p.id === selectedPageId) || pages[0] || null;
  const conn = {
    userId,
    platform: "facebook",
    accountId: selected ? selected.id : null,
    accountLabel: selected ? selected.name : null,
    accessToken: tokens.access_token,
    refreshToken: null, // Facebook long-lived user tokens re-exchange in place; there is no separate refresh token.
    pageAccessToken: selected ? selected.accessToken : null,
    // Every Page the creator granted, tokens included: this
    // record is server-side only, and the Page picker switches
    // the selection from this list without a new OAuth round.
    pages: pages.map((p) => ({ id: p.id, name: p.name, accessToken: p.accessToken, followersCount: p.followersCount })),
    tokenExpiresAt: Date.now() + Math.max(60, tokens.expires_in || 5184000) * 1000,
    connectedAt: (existing && existing.connectedAt) || now,
    lastSyncAt: (existing && existing.lastSyncAt) || null,
    lastCount: existing && typeof existing.lastCount === "number" ? existing.lastCount : null,
    lastSyncStatus: (existing && existing.lastSyncStatus) || null,
  };
  await saveConnection(conn);
  return conn;
}

// Switch the connected Page from the stored grant list. The
// caller re-syncs after this lands.
async function selectFacebookPage(conn, pageId) {
  const page = (conn.pages || []).find((p) => p.id === String(pageId));
  if (!page) return null;
  conn.accountId = page.id;
  conn.accountLabel = page.name || conn.accountLabel;
  conn.pageAccessToken = page.accessToken || conn.pageAccessToken;
  await saveConnection(conn);
  return conn;
}

// ---------- TikTok OAuth + Display API (2026-12-12) ----------
// Login Kit for Web (OAuth 2.0 authorization-code flow) plus the
// Display API's GET /v2/user/info/. TikTok's credential names are
// client_key / client_secret (NOT client_id): the authorize URL
// is https://www.tiktok.com/v2/auth/authorize/ with client_key,
// scope, response_type=code, redirect_uri and state; the token
// endpoint is POST https://open.tiktokapis.com/v2/oauth/token/
// (form-encoded). Access tokens live 24 hours; refresh tokens
// 365 days, and a refresh may return a NEW refresh token, which
// must replace the stored one. Scopes requested are exactly the
// three the product demonstrably uses — user.info.basic (open_id,
// union_id, avatar, display_name), user.info.profile (username,
// bio_description, profile_deep_link, profile_web_link,
// is_verified) and user.info.stats (follower_count,
// following_count, likes_count, video_count). video.list is NOT
// requested: Magpie reads no videos, and TikTok's review
// guidelines say to request only the scopes the app needs.
// There is deliberately NO geography/demographics fetch here:
// the Display API user object has no such fields.

const TIKTOK_SCOPES = "user.info.basic,user.info.profile,user.info.stats";
const TIKTOK_USER_FIELDS = "open_id,union_id,avatar_url,display_name,username,bio_description,profile_deep_link,is_verified,follower_count,following_count,likes_count,video_count";

function tiktokClientKey() {
  return process.env.TIKTOK_CLIENT_KEY || "";
}
function tiktokClientSecret() {
  return process.env.TIKTOK_CLIENT_SECRET || "";
}

function tiktokConfigured() {
  return !!(tiktokClientKey() && tiktokClientSecret());
}

function tiktokRedirectUri() {
  if (process.env.TIKTOK_REDIRECT_URI) return process.env.TIKTOK_REDIRECT_URI;
  return `${appBaseUrl()}/api/me/platforms/tiktok/callback`;
}

function tiktokAuthUrlBase() {
  return process.env.TIKTOK_AUTH_URL || "https://www.tiktok.com/v2/auth/authorize/";
}
function tiktokTokenUrl() {
  return process.env.TIKTOK_TOKEN_URL || "https://open.tiktokapis.com/v2/oauth/token/";
}
function tiktokApiBase() {
  return (process.env.TIKTOK_API_BASE_URL || "https://open.tiktokapis.com").replace(/\/+$/, "");
}

function buildTikTokAuthUrl(state) {
  const params = new URLSearchParams({
    client_key: tiktokClientKey(),
    scope: TIKTOK_SCOPES,
    response_type: "code",
    redirect_uri: tiktokRedirectUri(),
    state,
  });
  return `${tiktokAuthUrlBase()}?${params.toString()}`;
}

// The v2 token endpoint answers with the token fields at the top
// level; older shapes wrapped them in `data`. Accept both, and
// treat a TikTok error payload (error / error_code) as failure.
function unwrapTikTokTokenPayload(data) {
  if (!data || typeof data !== "object") return null;
  const body = data.data && typeof data.data === "object" && (data.data.access_token || data.data.error_code !== undefined) ? data.data : data;
  if (body.error && body.error !== "ok") return null;
  if (typeof body.error_code === "number" && body.error_code !== 0) return null;
  if (!body.access_token) return null;
  return body;
}

async function postTikTokTokenRequest(fields) {
  const res = await fetch(tiktokTokenUrl(), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "Cache-Control": "no-cache" },
    body: new URLSearchParams(fields).toString(),
  });
  const data = await res.json().catch(() => null);
  const body = unwrapTikTokTokenPayload(data);
  if (!res.ok || !body) {
    throw new Error(`TikTok token request failed (HTTP ${res.status})`);
  }
  return body;
}

async function exchangeTikTokCode(code) {
  return postTikTokTokenRequest({
    client_key: tiktokClientKey(),
    client_secret: tiktokClientSecret(),
    code,
    grant_type: "authorization_code",
    redirect_uri: tiktokRedirectUri(),
  });
}

async function refreshTikTokAccessToken(conn) {
  if (!conn.refreshToken) throw new Error("No refresh token stored for this TikTok connection");
  const data = await postTikTokTokenRequest({
    client_key: tiktokClientKey(),
    client_secret: tiktokClientSecret(),
    grant_type: "refresh_token",
    refresh_token: conn.refreshToken,
  });
  conn.accessToken = data.access_token;
  // TikTok may rotate the refresh token on refresh; the newly
  // returned one is the only valid one from that moment.
  if (data.refresh_token) conn.refreshToken = data.refresh_token;
  conn.tokenExpiresAt = Date.now() + Math.max(60, data.expires_in || 86400) * 1000;
  if (data.refresh_expires_in) conn.refreshTokenExpiresAt = Date.now() + Math.max(60, data.refresh_expires_in) * 1000;
  if (data.open_id) conn.accountId = data.open_id;
  await saveConnection(conn);
  return conn;
}

// Pure parser for the Display API user object, exported for the
// verify suite. Returns null when the payload carries no user.
function parseTikTokUserInfo(data) {
  const user = data && data.data && typeof data.data === "object" ? data.data.user : null;
  if (!user || typeof user !== "object") return null;
  const num = (v) => (v === undefined || v === null ? null : Number(v));
  return {
    openId: user.open_id || null,
    unionId: user.union_id || null,
    displayName: user.display_name || null,
    username: user.username || null,
    avatarUrl: user.avatar_url || null,
    profileDeepLink: user.profile_deep_link || null,
    isVerified: user.is_verified === true,
    followerCount: num(user.follower_count),
    followingCount: num(user.following_count),
    likesCount: num(user.likes_count),
    videoCount: num(user.video_count),
  };
}

async function fetchTikTokUserInfo(accessToken) {
  const url = `${tiktokApiBase()}/v2/user/info/?fields=${encodeURIComponent(TIKTOK_USER_FIELDS)}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) throw new Error(`TikTok user info request failed (HTTP ${res.status})`);
  const data = await res.json().catch(() => null);
  if (data && data.error && data.error.code && data.error.code !== "ok") {
    throw new Error(`TikTok user info request failed (${data.error.code})`);
  }
  return parseTikTokUserInfo(data);
}

// The sync fetch, mirroring the YouTube lane: returns
// { status: "ok", count } and persists the fresh count + sync
// stamp on the connection record, or { status: "error" } when
// the provider could not be read. Token refresh happens once,
// when the stored token is expired or rejected. Counts only —
// TikTok's Display API has no audience geography to fetch.
async function fetchTikTokFollowerCount(conn) {
  try {
    if (!conn.accessToken || (conn.tokenExpiresAt && Date.now() > conn.tokenExpiresAt - 60000)) {
      await refreshTikTokAccessToken(conn);
    }
    let user;
    try {
      user = await fetchTikTokUserInfo(conn.accessToken);
    } catch (e) {
      await refreshTikTokAccessToken(conn);
      user = await fetchTikTokUserInfo(conn.accessToken);
    }
    if (!user) {
      conn.lastSyncStatus = "error";
      conn.lastSyncAt = new Date().toISOString();
      await saveConnection(conn);
      return { status: "error" };
    }
    conn.accountId = user.openId || conn.accountId;
    conn.accountLabel = user.username ? `@${user.username}` : user.displayName || conn.accountLabel;
    conn.lastSyncAt = new Date().toISOString();
    if (user.followerCount === null || !Number.isFinite(user.followerCount)) {
      conn.lastSyncStatus = "error";
      await saveConnection(conn);
      return { status: "error" };
    }
    conn.lastCount = Math.floor(user.followerCount);
    conn.lastSyncStatus = "ok";
    await saveConnection(conn);
    return { status: "ok", count: conn.lastCount, user };
  } catch (e) {
    try {
      conn.lastSyncStatus = "error";
      conn.lastSyncAt = new Date().toISOString();
      await saveConnection(conn);
    } catch (ignored) { /* the status report below is the contract */ }
    return { status: "error" };
  }
}

async function saveTikTokConnection(userId, tokens, user) {
  const now = new Date().toISOString();
  const existing = await getConnection(userId, "tiktok");
  const conn = {
    userId,
    platform: "tiktok",
    accountId: user.openId || null,
    accountLabel: user.username ? `@${user.username}` : user.displayName || null,
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token || (existing && existing.refreshToken) || null,
    tokenExpiresAt: Date.now() + Math.max(60, tokens.expires_in || 86400) * 1000,
    refreshTokenExpiresAt: tokens.refresh_expires_in ? Date.now() + Math.max(60, tokens.refresh_expires_in) * 1000 : (existing && existing.refreshTokenExpiresAt) || null,
    grantedScopes: tokens.scope || TIKTOK_SCOPES,
    connectedAt: (existing && existing.connectedAt) || now,
    lastSyncAt: (existing && existing.lastSyncAt) || null,
    lastCount: existing && typeof existing.lastCount === "number" ? existing.lastCount : null,
    lastSyncStatus: (existing && existing.lastSyncStatus) || null,
  };
  await saveConnection(conn);
  return conn;
}

// ---------- public per-platform state (NO tokens, ever) ----------

// The state machine every row of the Connect surface renders from:
//   connected   — a live connection exists; the count is synced
//   available   — the creator can connect right now (only on a
//                 platform whose gate is open for this viewer)
//   coming_soon — the uniform public state for Instagram,
//                 TikTok, YouTube and Facebook (Build -459):
//                 gated until each lane is fixed and verified,
//                 whether its credentials are set or not, so the
//                 public label always reads "Coming soon"
//   enabling / planned / in_review — retired as public states
//                 for the four connect platforms (Build -459);
//                 the renderers still handle them, nothing maps
//                 to them any more
//   manual      — no connect exists for this platform (X,
//                 LinkedIn, Snapchat); the count stays typed
//                 and Self-reported
async function publicStates(userId, gateCtx) {
  const conns = await listConnectionsForUser(userId);
  const byPlatform = {};
  for (const conn of conns) byPlatform[conn.platform] = conn;
  const defs = [
    { platform: "instagram", label: "Instagram" },
    { platform: "tiktok", label: "TikTok" },
    { platform: "facebook", label: "Facebook" },
    { platform: "x", label: "X" },
    { platform: "linkedin", label: "LinkedIn" },
    { platform: "youtube", label: "YouTube" },
    { platform: "snapchat", label: "Snapchat" },
  ];
  return defs.map((d) => {
    const conn = byPlatform[d.platform] || null;
    let state;
    if (conn) state = "connected";
    // Build -459: YouTube, Instagram and TikTok sit behind the
    // same gate as Facebook (see the *ConnectOpenFor family
    // above): "available" only on Jeff's test path with the
    // lane configured, "coming_soon" for everyone else,
    // configured or not, so the public label is uniform.
    else if (d.platform === "youtube") state = youtubeConfigured() && gateCtx && youtubeConnectOpenFor(gateCtx.user, gateCtx.viewAs) ? "available" : "coming_soon";
    else if (d.platform === "instagram") state = instagramConfigured() && gateCtx && instagramConnectOpenFor(gateCtx.user, gateCtx.viewAs) ? "available" : "coming_soon";
    // Build -431 (addition 3): a configured-but-gated Facebook
    // lane reads "coming_soon" for everyone outside Jeff's test
    // path (see facebookConnectOpenFor); a connected record
    // stays "connected", and a caller that passes no viewer
    // context gets the honest public state (gate closed).
    // Build -459 (Jeff's standing rule): Facebook's label must
    // ALWAYS read "Coming soon" for the public, so the
    // UNCONFIGURED state maps to "coming_soon" too, never to
    // "in_review" (which the renderers label "In review with
    // Meta"). Removing the Meta credentials must not be able
    // to flip the public label without anyone touching the UI.
    // Jeff's own test path (facebookConnectOpenFor) is
    // untouched: it is only reachable when configured.
    else if (d.platform === "facebook") state = !facebookConfigured() ? "coming_soon" : (gateCtx && facebookConnectOpenFor(gateCtx.user, gateCtx.viewAs)) ? "available" : "coming_soon";
    else if (d.platform === "tiktok") state = tiktokConfigured() && gateCtx && tiktokConnectOpenFor(gateCtx.user, gateCtx.viewAs) ? "available" : "coming_soon";
    else state = "manual";
    return {
      platform: d.platform,
      label: d.label,
      state,
      connected: !!conn,
      accountId: conn ? conn.accountId || null : null,
      accountLabel: conn ? conn.accountLabel || null : null,
      accountAvatarUrl: conn ? conn.accountAvatarUrl || null : null,
      lastSyncAt: conn ? conn.lastSyncAt || null : null,
      lastCount: conn && typeof conn.lastCount === "number" ? conn.lastCount : null,
      lastSyncStatus: conn ? conn.lastSyncStatus || null : null,
      // Facebook Page selection: id + name only, so the picker
      // can render. Page tokens never leave the platconn record.
      pages: d.platform === "facebook" && conn && Array.isArray(conn.pages) ? conn.pages.map((p) => ({ id: p.id, name: p.name || null })) : undefined,
    };
  });
}

module.exports = {
  appBaseUrl,
  youtubeConfigured,
  youtubeRedirectUri,
  buildYouTubeAuthUrl,
  createOAuthState,
  consumeOAuthState,
  createConnectHandoff,
  consumeConnectHandoff,
  buildInstagramBrowserHandoffUrl,
  exchangeYouTubeCode,
  fetchYouTubeChannel,
  fetchYouTubeSubscriberCount,
  saveYouTubeConnection,
  instagramConfigured,
  instagramRedirectUri,
  buildInstagramAuthUrl,
  exchangeInstagramCode,
  exchangeInstagramLongLived,
  refreshInstagramAccessToken,
  instagramGraphBase,
  saveConnection,
  fetchInstagramProfile,
  fetchInstagramAudienceCities,
  parseInstagramGenderAgeDemographics,
  fetchInstagramAudienceDemographics,
  summarizeAudienceCities,
  saveInstagramConnection,
  facebookConfigured,
  FACEBOOK_CONNECT_PUBLIC,
  facebookConnectOpenFor,
  INSTAGRAM_CONNECT_PUBLIC,
  INSTAGRAM_CONNECT_EXTRA_EMAIL_466,
  INSTAGRAM_CONNECT_EXTRA_EMAIL_473,
  TIKTOK_CONNECT_PUBLIC,
  YOUTUBE_CONNECT_PUBLIC,
  instagramConnectOpenFor,
  tiktokConnectOpenFor,
  youtubeConnectOpenFor,
  facebookRedirectUri,
  buildFacebookAuthUrl,
  exchangeFacebookCode,
  exchangeFacebookLongLived,
  refreshFacebookAccessToken,
  fetchFacebookPages,
  fetchFacebookPage,
  fetchFacebookAudienceCities,
  saveFacebookConnection,
  selectFacebookPage,
  FACEBOOK_SCOPES,
  tiktokConfigured,
  tiktokRedirectUri,
  buildTikTokAuthUrl,
  exchangeTikTokCode,
  refreshTikTokAccessToken,
  fetchTikTokUserInfo,
  parseTikTokUserInfo,
  fetchTikTokFollowerCount,
  saveTikTokConnection,
  TIKTOK_SCOPES,
  getConnection,
  deleteConnection,
  listConnectionsForUser,
  listAllConnections,
  publicStates,
};
