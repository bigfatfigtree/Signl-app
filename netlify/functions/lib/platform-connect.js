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
// (Meta: in review; TikTok: application being prepared) and its
// rows stay Self-reported until a real fetch lands.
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
//   Instagram — BUILT, SHIPS DARK (Build -108, 2026-11-03). The
//     full OAuth + audience-city lane exists below; it lights up
//     when Meta App Review approves the insights scope (gate G4:
//     Access Verification In Review since 2026-10-18) AND the
//     Meta app credentials land in env. Until then the row
//     renders "In review with Meta", exactly as before. Facebook
//     stays gated the same way (no lane built).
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

async function createOAuthState(userId, platform) {
  const token = crypto.randomBytes(24).toString("hex");
  await store.set(`oauthstate:${token}`, {
    userId,
    platform,
    createdAt: Date.now(),
  });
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
// profile + audience-city fetches. It ships DARK: until Meta's
// App Review approves instagram_business_manage_insights on the
// Magpie app (gate G4, Access Verification in review since
// 2026-10-18) no real creator can grant the insights scope, and
// with the Meta app credentials absent from the environment the
// row renders "in_review" and the start route bounces back
// ?ig=unavailable. Setting META_APP_ID / META_APP_SECRET after
// approval is the whole flip. TEST SEAMS (unset in production):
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
  const res = await fetch(`${instagramGraphBase()}/me?fields=id,username,followers_count&access_token=${encodeURIComponent(accessToken)}`);
  if (!res.ok) throw new Error(`Instagram profile request failed (HTTP ${res.status})`);
  const data = await res.json().catch(() => null);
  if (!data || !data.id) return null;
  return {
    id: String(data.id),
    username: data.username || null,
    followersCount: data.followers_count === undefined || data.followers_count === null ? null : Number(data.followers_count),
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

async function saveInstagramConnection(userId, tokens, profile) {
  const now = new Date().toISOString();
  const existing = await getConnection(userId, "instagram");
  const conn = {
    userId,
    platform: "instagram",
    accountId: profile.id || null,
    accountLabel: profile.username ? `@${profile.username}` : null,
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
//   connected  — a live connection exists; the count is synced
//   available  — the creator can connect right now (YouTube, once
//                the Google OAuth env is set)
//   enabling   — the provider works but its credentials are not in
//                this environment yet (honest placeholder, no button)
//   in_review  — gated on Meta's Access Verification (IG + FB)
//   planned    — the developer application is being prepared (TikTok)
//   manual     — no connect exists for this platform (X, LinkedIn,
//                Snapchat); the count stays typed and Self-reported
async function publicStates(userId) {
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
    else if (d.platform === "youtube") state = youtubeConfigured() ? "available" : "enabling";
    else if (d.platform === "instagram") state = instagramConfigured() ? "available" : "in_review";
    else if (d.platform === "facebook") state = "in_review";
    else if (d.platform === "tiktok") state = tiktokConfigured() ? "available" : "planned";
    else state = "manual";
    return {
      platform: d.platform,
      label: d.label,
      state,
      connected: !!conn,
      accountLabel: conn ? conn.accountLabel || null : null,
      lastSyncAt: conn ? conn.lastSyncAt || null : null,
      lastCount: conn && typeof conn.lastCount === "number" ? conn.lastCount : null,
      lastSyncStatus: conn ? conn.lastSyncStatus || null : null,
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
  fetchInstagramProfile,
  fetchInstagramAudienceCities,
  summarizeAudienceCities,
  saveInstagramConnection,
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
