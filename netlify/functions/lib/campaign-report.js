// Magpie Campaign Report (Build -326, Jeff, 2026-12-11).
//
// The closed-loop answer to the vendor post-tracking pitch Jeff
// passed on: Magpie already knows which creator was booked by
// which business and already captures the creator's post link
// against the booking (POST /api/posts). This module adds the
// three pieces that were missing:
//
//   1. A shareable report page per post: an unlisted link
//      (/report/<token>, token minted on the post record) the
//      business opens with no login, rendering the post, the
//      creator, the metric cards, growth since posting, and
//      the ROI framing ("ROI businesses can actually track").
//   2. A public-metrics pull lane that walks the tracked posts
//      on the existing daily metrics clock and pulls what each
//      platform LEGITIMATELY publishes:
//        - YouTube: the Data API v3 statistics for a public
//          video, using YOUTUBE_API_KEY when set, or the
//          creator's own connected YouTube account token
//          (Build -108 platconn lane) when she has one.
//        - Instagram / Facebook: NOT public. Per-post counts
//          stay behind the Meta App Review gate the
//          metrics-sync seam already documents (gate G4);
//          this lane reports "not_public" and the numbers keep
//          flowing through the creator-report lane, labeled
//          "creator" exactly as the -226 labeling law requires.
//        - TikTok: NOT public. TikTok publishes no per-post
//          counts without the creator's connected account;
//          reported "not_public", never scraped.
//      Pulled numbers land through metrics-sync's
//      applyPulledMetrics, so every pulled metric flips its
//      per-metric source label to "platform" and appends a
//      "platform" snapshot to the same time series the creator
//      reports write. The two sources never blend silently.
//   3. The report token: minted when a post is created (the
//      router calls ensurePostReportToken326 on both creation
//      paths) and backfilled for older posts by the sync walk
//      and the admin read, so every tracked post has a link.
//
// Nothing here scrapes a platform, calls an unofficial endpoint,
// or invents a number: a metric the pull does not return keeps
// its stored value and its stored source label, and a platform
// with no legitimate public route says so in the sync summary.
//
// THE SCREENSHOT BRIDGE (Build -326 follow-on, Jeff, 2026-12-11
// 22:29 ET, on Brenda's recommendation): creators are not going
// to type their own numbers, so alongside the post-link paste
// the creator can upload ONE screenshot of the post's insights
// (the platform's own analytics screen). A vision read extracts
// views/likes/comments/shares/saves from the image; the read
// numbers sit PENDING on the post until the creator confirms or
// corrects them in one step, and only then do they count, as a
// snapshot labeled "screenshot" in the same time series and the
// same per-metric source map the other lanes write. The image
// itself is kept (postshot:{postId}:{shotId}, the postfile
// storage pattern) as the receipt behind the numbers, viewable
// in the admin Campaign Reports room. A number the read cannot
// see clearly stays null: the read never guesses, and nothing
// counts before the creator's confirm.

const crypto = require("crypto");
const { applyPulledMetrics, METRIC_KEYS_226 } = require("./metrics-sync");

const PLATFORM_LABELS_326 = {
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  facebook: "Facebook",
  threads: "Threads",
  x: "X",
  twitter: "X",
  twitch: "Twitch",
  linkedin: "LinkedIn",
  pinterest: "Pinterest",
  snapchat: "Snapchat",
};

function platformLabel326(id) {
  if (!id) return "the platform";
  return PLATFORM_LABELS_326[String(id).toLowerCase()] || String(id);
}

function detectPlatform326(url) {
  const s = String(url || "").toLowerCase();
  if (/instagram\.com|instagr\.am/.test(s)) return "instagram";
  if (/tiktok\.com/.test(s)) return "tiktok";
  if (/youtube\.com|youtu\.be/.test(s)) return "youtube";
  if (/facebook\.com|fb\.watch/.test(s)) return "facebook";
  if (/threads\.net/.test(s)) return "threads";
  if (/twitch\.tv/.test(s)) return "twitch";
  if (/(^|\.)x\.com|twitter\.com/.test(s)) return "x";
  return null;
}

function youtubeVideoId326(url) {
  const s = String(url || "");
  let m = s.match(/[?&]v=([A-Za-z0-9_-]{6,})/);
  if (m) return m[1];
  m = s.match(/youtu\.be\/([A-Za-z0-9_-]{6,})/);
  if (m) return m[1];
  m = s.match(/\/(?:shorts|live|embed)\/([A-Za-z0-9_-]{6,})/);
  if (m) return m[1];
  return null;
}

function numOrNull(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
}

// One post, one answer: { status: "ok", metrics } when a
// legitimate public route produced numbers, otherwise a plain
// status the sync summary counts and the post record carries:
//   not_public     the platform publishes nothing without the
//                  creator's connected account
//   not_configured YouTube lane has neither an API key nor a
//                  connected creator account to read through
//   unavailable    the route exists but this call failed
async function fetchPublicPostMetrics326(post, opts) {
  const o = opts || {};
  const platform = String(post.platform || detectPlatform326(post.url) || "").toLowerCase();
  if (platform === "youtube") {
    const vid = youtubeVideoId326(post.url);
    if (!vid) return { status: "unavailable", reason: "Could not read a video id from the post link" };
    const apiKey = o.apiKey !== undefined ? o.apiKey : (process.env.YOUTUBE_API_KEY || "");
    let bearer = "";
    if (!apiKey && typeof o.getYouTubeAuth === "function") {
      try {
        const a = await o.getYouTubeAuth(post.creatorId);
        if (a && a.bearer) bearer = a.bearer;
      } catch (e) { /* a failed auth read is a not_configured answer, not a crash */ }
    }
    if (!apiKey && !bearer) {
      return { status: "not_configured", reason: "YouTube pulls need YOUTUBE_API_KEY or the creator's connected YouTube account" };
    }
    const base = (o.youtubeApiBase || process.env.YOUTUBE_API_BASE_URL || "https://www.googleapis.com").replace(/\/+$/, "");
    const url = `${base}/youtube/v3/videos?part=statistics&id=${encodeURIComponent(vid)}${apiKey ? `&key=${encodeURIComponent(apiKey)}` : ""}`;
    const fetchImpl = o.fetchImpl || fetch;
    let res;
    try {
      res = await fetchImpl(url, bearer ? { headers: { Authorization: `Bearer ${bearer}` } } : undefined);
    } catch (e) {
      return { status: "unavailable", reason: "YouTube could not be reached" };
    }
    if (!res || !res.ok) return { status: "unavailable", reason: `YouTube answered ${res ? res.status : "no response"}` };
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    const item = data && Array.isArray(data.items) ? data.items[0] : null;
    if (!item || !item.statistics) return { status: "unavailable", reason: "That video was not found on YouTube" };
    const st = item.statistics;
    return {
      status: "ok",
      metrics: {
        views: numOrNull(st.viewCount),
        likes: numOrNull(st.likeCount),
        comments: numOrNull(st.commentCount),
        shares: null, // YouTube does not publish a share count
        saves: null,
      },
    };
  }
  if (platform === "instagram" || platform === "facebook") {
    return { status: "not_public", reason: "Meta publishes no per-post counts without the creator's connected account (App Review gate)" };
  }
  if (platform === "tiktok") {
    return { status: "not_public", reason: "TikTok publishes no per-post counts without the creator's connected account" };
  }
  if (!platform) return { status: "not_public", reason: "The platform behind this link is not one Magpie can read" };
  return { status: "not_public", reason: `${platformLabel326(platform)} publishes no per-post counts Magpie can read` };
}

// ---------- the insights screenshot bridge ----------

const INSIGHTS_IMAGE_TYPES_326 = ["image/png", "image/jpeg", "image/webp"];
const INSIGHTS_IMAGE_MAX_BYTES_326 = 12 * 1024 * 1024;

// Validate an uploaded insights image (the profile-photo wire
// shape: { dataUrl } or { dataBase64, contentType }). Images
// only, screenshot-sized cap. Returns { meta, record } in the
// postfile storage shape, or { error }.
function parseInsightsImage326(b) {
  if (!b || typeof b !== "object") return { error: "Send the screenshot image." };
  let dataBase64 = null; let contentType = null;
  if (typeof b.dataUrl === "string") {
    const m = b.dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (!m) return { error: "That image could not be read. Upload the screenshot itself (PNG, JPG or WebP)." };
    contentType = m[1];
    dataBase64 = m[2];
  } else if (typeof b.dataBase64 === "string") {
    dataBase64 = b.dataBase64;
    contentType = String(b.contentType || b.type || "");
    if (!INSIGHTS_IMAGE_TYPES_326.includes(contentType)) return { error: "Upload the screenshot itself (PNG, JPG or WebP)." };
  }
  if (!dataBase64) return { error: "Attach the screenshot: send dataUrl or dataBase64 with the image." };
  const bytes = Math.floor((dataBase64.length * 3) / 4);
  if (bytes > INSIGHTS_IMAGE_MAX_BYTES_326) return { error: "That image is too large. Screenshots are small: please use one under 12 MB." };
  if (bytes < 64) return { error: "That image looks empty. Upload the screenshot of your post insights." };
  return { meta: { contentType, bytes }, record: { contentType, dataBase64, bytes } };
}

// The same ceiling the performance route's validator has
// always enforced on typed numbers (2e9). A read above it is
// a misread (an extra three zeros is all it takes), so it
// reads as blank, never as a number: the cap lives HERE, at
// the read boundary, so no caller can land an uncapped value
// by falling back to the read (review finding D1).
const READ_METRIC_CAP_326 = 2000000000;

// One number off a vision read: a plain integer, a grouped
// string ("86,400"), or an abbreviated platform figure
// ("86.4K", "1.2M", "3B"). Anything else is null, never a
// guess: the read leaves blank what it cannot see clearly.
function parseReadNumber326(v) {
  let n = null;
  if (typeof v === "number") {
    n = v;
  } else if (typeof v === "string") {
    const s = v.trim().replace(/,/g, "").replace(/\s+/g, "");
    if (!s) return null;
    const m = s.match(/^(\d+(?:\.\d+)?)([KMB])?$/i);
    if (!m) return null;
    const mult = !m[2] ? 1 : m[2].toUpperCase() === "K" ? 1e3 : m[2].toUpperCase() === "M" ? 1e6 : 1e9;
    n = Number(m[1]) * mult;
  }
  if (n === null || !Number.isFinite(n) || n < 0 || n > READ_METRIC_CAP_326) return null;
  return Math.floor(n);
}

function cleanReadMetrics326(raw) {
  const out = { views: null, likes: null, comments: null, shares: null, saves: null };
  if (!raw || typeof raw !== "object") return out;
  for (const k of Object.keys(out)) out[k] = parseReadNumber326(raw[k]);
  return out;
}

const INSIGHTS_READ_PROMPT_326 = [
  "This image is a screenshot of a social media post's insights or analytics screen, the screen the platform itself shows the creator.",
  "Read ONLY the numbers visibly printed on it for this one post: views (plays, impressions or reach if that is what the screen calls them; prefer the views/plays figure), likes, comments, shares, saves.",
  "Expand abbreviated figures into full integers: 86.4K means 86400, 1.2M means 1200000.",
  "If a number is not clearly visible on the screen, answer null for it. Never estimate, never infer one number from another, never use numbers from a different post or a lifetime account total when the screen shows both.",
  "Reply with JSON only, no other text: {\"views\": <integer or null>, \"likes\": <integer or null>, \"comments\": <integer or null>, \"shares\": <integer or null>, \"saves\": <integer or null>}",
].join(" ");

// The vision read itself. Default lane: Google Gemini
// generateContent with the image inline (the same provider
// family and key conventions as lib/maggie-ai.js). Tests
// inject opts.readImpl or stub fetch at the boundary.
// Outcomes mirror the pull lane's honesty: "ok" with at least
// one number read, "unreadable" when the model answered but
// no number was legible, "not_configured" with no API key,
// "unavailable" when the call itself failed. A non-ok outcome
// carries metrics: null; nothing downstream may count it.
async function readInsightsScreenshot326(image, opts) {
  const o = opts || {};
  if (typeof o.readImpl === "function") {
    let raw = null;
    try { raw = await o.readImpl(image); } catch (e) { return { status: "unavailable", metrics: null, reason: "The read failed" }; }
    const metrics = cleanReadMetrics326(raw);
    return METRIC_KEYS_226.some((k) => metrics[k] !== null)
      ? { status: "ok", metrics, model: o.model || "injected" }
      : { status: "unreadable", metrics: null, reason: "No numbers could be read from that screenshot" };
  }
  const apiKey = o.apiKey !== undefined ? o.apiKey : (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "");
  if (!apiKey) return { status: "not_configured", metrics: null, reason: "The screenshot read needs GEMINI_API_KEY in the environment" };
  const model = o.model || process.env.INSIGHTS_VISION_MODEL || process.env.GEMINI_MODEL || "gemini-3.8-flash";
  const base = (o.geminiApiBase || process.env.GEMINI_API_BASE_URL || "https://generativelanguage.googleapis.com").replace(/\/+$/, "");
  const url = `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const fetchImpl = o.fetchImpl || fetch;
  let res;
  try {
    res = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ text: INSIGHTS_READ_PROMPT_326 }, { inlineData: { mimeType: image.contentType, data: image.dataBase64 } }] }],
        generationConfig: { temperature: 0, responseMimeType: "application/json" },
      }),
    });
  } catch (e) {
    return { status: "unavailable", metrics: null, reason: "The reading service could not be reached" };
  }
  if (!res || !res.ok) return { status: "unavailable", metrics: null, reason: `The reading service answered ${res ? res.status : "no response"}`, model };
  let data = null;
  try { data = await res.json(); } catch (e) { data = null; }
  const parts = data && data.candidates && data.candidates[0] && data.candidates[0].content ? data.candidates[0].content.parts : null;
  const text = Array.isArray(parts) ? parts.map((p) => (p && typeof p.text === "string" ? p.text : "")).join("") : "";
  let parsed = null;
  if (text) {
    try { parsed = JSON.parse(text.replace(/```(?:json)?/gi, "").trim()); } catch (e) { parsed = null; }
  }
  if (!parsed || typeof parsed !== "object") return { status: "unavailable", metrics: null, reason: "The reading service answered without readable numbers", model };
  const metrics = cleanReadMetrics326(parsed);
  return METRIC_KEYS_226.some((k) => metrics[k] !== null)
    ? { status: "ok", metrics, model }
    : { status: "unreadable", metrics: null, reason: "No numbers could be read from that screenshot", model };
}

// Apply a CONFIRMED screenshot read to a post (mutates and
// returns the replaced keys). The twin of applyPulledMetrics
// with the third source label: each confirmed metric replaces
// the stored value and flips its per-metric source to
// "screenshot", the set is appended to post.snapshots[] with
// source "screenshot" (untouched metrics carried forward), and
// a first confirmed read sets post.reportedAt like a first
// typed report does. Unconfirmed reads never reach this
// function: the confirm route is the only caller.
function applyScreenshotMetrics326(post, confirmed, at) {
  if (!post || !confirmed || typeof confirmed !== "object") return [];
  const ts = at || new Date().toISOString();
  if (!post.metricSources || typeof post.metricSources !== "object") post.metricSources = {};
  const replaced = [];
  const snapshot = { at: ts, source: "screenshot" };
  for (const k of METRIC_KEYS_226) {
    // parseReadNumber326, not the uncapped numOrNull: the
    // 2e9 ceiling holds even if a caller hands this function
    // values that never passed the read cleaner (D1).
    const v = parseReadNumber326(confirmed[k]);
    if (v !== null) {
      post[k] = v;
      post.metricSources[k] = "screenshot";
      replaced.push(k);
    }
    snapshot[k] = typeof post[k] === "number" && Number.isFinite(post[k]) ? post[k] : null;
  }
  if (!replaced.length) return [];
  if (!Array.isArray(post.snapshots)) post.snapshots = [];
  post.snapshots.push(snapshot);
  post.lastSnapshotAt = ts;
  if (!post.reportedAt) post.reportedAt = ts;
  return replaced;
}

// The shot metadata as the API may show it: no storage key, no
// image bytes, just the read and its state.
function publicShot326(shot) {
  if (!shot) return null;
  return {
    id: shot.id,
    at: shot.at || null,
    contentType: shot.contentType || null,
    bytes: typeof shot.bytes === "number" ? shot.bytes : null,
    status: shot.status || null,
    readStatus: shot.readStatus || null,
    read: shot.read || null,
    confirmedAt: shot.confirmedAt || null,
    confirmedMetrics: shot.confirmedMetrics || null,
  };
}

function mintReportToken326() {
  return crypto.randomUUID();
}

// Mint (once) and index a post's report token. Mutates the post;
// the caller saves the post record. Returns the token.
async function ensurePostReportToken326(post, store) {
  if (!post) return null;
  if (!post.reportToken) {
    post.reportToken = mintReportToken326();
    post.reportTokenAt = new Date().toISOString();
  }
  if (store) {
    await store.set(`postreport:${post.reportToken}`, { postId: post.id, createdAt: post.reportTokenAt || new Date().toISOString() });
  }
  return post.reportToken;
}

// The daily public lane: one bounded list of the post: prefix
// (the store's list fetches values with bounded concurrency,
// never a serial per-key scan, the LOADER RULE), a token
// backfill for older posts, one provider answer per post with
// a URL, and applyPulledMetrics for the ones that return
// numbers. Every post records its last pull status either way,
// so the admin cards can say plainly what pulled and what did
// not. Runs on the same clock as POST /api/admin/metrics/sync.
async function runPublicPostSync326(opts) {
  const o = opts || {};
  const store = o.store || require("./store");
  let posts = Array.isArray(o.posts) ? o.posts : null;
  if (!posts) {
    try {
      posts = (await store.list("post:")).map((r) => r.value).filter(Boolean);
    } catch (e) {
      posts = [];
    }
  }
  const nowIso = o.now ? new Date(o.now).toISOString() : new Date().toISOString();
  const out = { enabled: true, walked: 0, synced: 0, notPublic: 0, notConfigured: 0, unavailable: 0, noUrl: 0, tokenBackfilled: 0 };
  for (const post of posts) {
    if (!post || !post.id) continue;
    out.walked += 1;
    let dirty = false;
    if (!post.reportToken) {
      await ensurePostReportToken326(post, store);
      out.tokenBackfilled += 1;
      dirty = true;
    }
    if (!post.url) {
      out.noUrl += 1;
    } else {
      let res = null;
      try { res = await fetchPublicPostMetrics326(post, o); } catch (e) { res = { status: "unavailable", reason: "The pull failed" }; }
      post.lastPullAt = nowIso;
      post.lastPullStatus = res.status;
      post.lastPullReason = res.reason || null;
      dirty = true;
      if (res.status === "ok" && res.metrics) {
        const replaced = applyPulledMetrics(post, res.metrics, nowIso);
        if (replaced.length) out.synced += 1;
      } else if (res.status === "not_public") out.notPublic += 1;
      else if (res.status === "not_configured") out.notConfigured += 1;
      else out.unavailable += 1;
    }
    if (dirty) {
      try { await store.set(`post:${post.id}`, post); } catch (e) { /* a failed write leaves the post as it was */ }
    }
  }
  return out;
}

// ---------- the report page model ----------

// The visit's cost to the business, mirroring the router's
// visitCostDollars226 field order (this module cannot import
// the router): the business's own entered comp cost first,
// then what a paid booking actually charged, then the caps.
function reportCostBasis326(booking) {
  if (!booking) return null;
  const paid = booking.kind === "paid" || !!booking.paidLane;
  const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);
  if (booking.compCostEntry && num(booking.compCostEntry.amount)) {
    return { dollars: num(booking.compCostEntry.amount), paid, basis: "entered cost" };
  }
  if (paid && booking.paidLane && num(booking.paidLane.businessTotal)) {
    return { dollars: num(booking.paidLane.businessTotal), paid, basis: "amount paid" };
  }
  if (num(booking.compCostActual)) return { dollars: num(booking.compCostActual), paid, basis: paid ? "amount paid" : "comp cost" };
  if (num(booking.dollarCap)) return { dollars: num(booking.dollarCap), paid, basis: paid ? "amount paid" : "comp value" };
  if (num(booking.cashRate)) return { dollars: num(booking.cashRate), paid, basis: "amount paid" };
  return null;
}

function metricDelta326(snaps, key, nowMs) {
  const rows = (snaps || []).filter((s) => s && typeof s[key] === "number");
  if (!rows.length) return null;
  const latest = rows[rows.length - 1][key];
  const weekAgo = nowMs - 7 * 24 * 3600 * 1000;
  let base = rows[0];
  let baseLabel = "since posting";
  for (const s of rows) {
    if (Date.parse(s.at) <= weekAgo) { base = s; baseLabel = "this week"; }
    else break;
  }
  if (base === rows[rows.length - 1]) return null;
  const d = latest - base[key];
  return d > 0 ? { delta: d, label: baseLabel } : null;
}

// Build -385: the ONE post-series totals every admin surface
// shares. Campaign Reports (reportModel326 above) reads each
// post's top-level metric fields; this helper sums those exact
// fields over the exact same post records, so any surface that
// totals posts through here can never disagree with the
// Campaign Reports cards. postsDelivered counts every tracked
// post; reportedPosts counts the posts carrying at least one
// recorded metric; a metric no post carries sums to 0 (the
// honest state of the source data, never a hidden number).
function postTotals385(posts) {
  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const totals = { postsDelivered: 0, reportedPosts: 0, views: 0, likes: 0, comments: 0, shares: 0, saves: 0, total: 0 };
  for (const p of posts || []) {
    if (!p) continue;
    totals.postsDelivered += 1;
    let any = false;
    for (const k of METRIC_KEYS_226) {
      const v = num(p[k]);
      if (v !== null) { totals[k] += v; any = true; }
    }
    if (any) totals.reportedPosts += 1;
  }
  totals.total = totals.views + totals.likes + totals.comments + totals.shares + totals.saves;
  return totals;
}

function reportModel326(post, booking, creator, business, nowMs, walkins334) {
  const now = nowMs || Date.now();
  const snaps = Array.isArray(post.snapshots) ? post.snapshots : [];
  const sources = post.metricSources || {};
  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const metrics = {};
  for (const k of METRIC_KEYS_226) {
    metrics[k] = { value: num(post[k]), source: sources[k] || (num(post[k]) !== null ? "creator" : null), delta: metricDelta326(snaps, k, now) };
  }
  const firstViews = snaps.find((s) => s && typeof s.views === "number");
  const growthPct = firstViews && typeof post.views === "number" && firstViews.views > 0
    ? Math.round((((post.views - firstViews.views) / firstViews.views) * 100) * 10) / 10
    : null;
  const series = snaps.filter((s) => s && typeof s.views === "number").map((s) => ({ at: s.at, views: s.views }));
  const cost = reportCostBasis326(booking);
  const views = num(post.views);
  const roi = cost && views && views > 0
    ? {
        dollars: cost.dollars,
        paid: cost.paid,
        basis: cost.basis,
        per1k: Math.round(((cost.dollars / views) * 1000) * 100) / 100,
        perView: Math.round(((cost.dollars / views) * 100) * 1000) / 1000,
      }
    : null;
  const c = creator || {};
  const cc = c.creator || {};
  const b = business || {};
  const bb = b.business || {};
  // Build -335: the post's license state, in the same terms the
  // app uses. A granted license on the post wins; a paid booking
  // carries the standard license; otherwise the post can be
  // licensed at the creator's listed fee, or on request when the
  // creator has listed no fee (fee stays null, never invented).
  const grantedLic335 = post.license && post.license.status === "granted" ? post.license : null;
  const paidVisit335 = !!(booking && (booking.kind === "paid" || booking.paidLane));
  const listedFee335 = Number(cc.licensingFee);
  const license335 = grantedLic335
    ? { state: "licensed", fee: typeof grantedLic335.fee === "number" ? grantedLic335.fee : null, grantedAt: grantedLic335.grantedAt || null, windowEndsAt: grantedLic335.windowEndsAt || null }
    : paidVisit335
      ? { state: "included", fee: null, grantedAt: null, windowEndsAt: post.submittedAt || post.createdAt ? new Date(Date.parse(post.submittedAt || post.createdAt) + 90 * 24 * 3600 * 1000).toISOString() : null }
      : Number.isFinite(listedFee335) && listedFee335 >= 1
        ? { state: "available", fee: listedFee335, grantedAt: null, windowEndsAt: null }
        : { state: "on_request", fee: null, grantedAt: null, windowEndsAt: null };
  return {
    postId: post.id || null,
    businessName: (booking && booking.businessName) || bb.businessName || b.name || "Your business",
    businessCity: (booking && booking.market) || bb.city || b.city || null,
    creatorName: c.name || (booking && booking.creatorName) || "Your creator",
    creatorFirstName: (c.name || "the creator").split(" ")[0],
    creatorHandle: c.handle || cc.handle || cc.instagramHandle || null,
    creatorPhoto: c.photoUrl || cc.photoUrl || c.avatarUrl || null,
    localPct: (() => {
      const p = Number(c.localAudiencePct !== undefined ? c.localAudiencePct : cc.localAudiencePct);
      return Number.isFinite(p) && p > 0 ? Math.round(p) : null;
    })(),
    market: (booking && booking.market) || c.market || null,
    platform: post.platform || detectPlatform326(post.url) || "instagram",
    url: post.url || null,
    caption: post.caption || "",
    postedAt: post.submittedAt || post.createdAt || null,
    updatedAt: post.lastSnapshotAt || post.reportedAt || post.submittedAt || null,
    metrics,
    growthPct,
    series,
    roi,
    license: license335,
    hasNumbers: METRIC_KEYS_226.some((k) => metrics[k].value !== null),
    // Build -350: the booked creator's confirmed audience
    // demographics (age bands, gender split, peak windows),
    // projected business-safe by lib/audience-demographics.js
    // off the record the caller already loaded: no store read,
    // no scan (LOADER RULE). Null until the creator confirms a
    // demographics screenshot, and the report renders no card
    // when it is null. The require is lazy, at call time: the
    // demographics lib reads this module's image validator at
    // its own load, so a top-level require here would close a
    // load-order cycle.
    demographics: require("./audience-demographics").publicDemographics350(cc.audienceDemographics || null, now),
    // Build -333, Proof of Visit: the badge data. verified is
    // true ONLY off the stored geo comparison on the booking
    // (booking.visitProof.verified, written at check-in by
    // lib/visit-proof.js). Nothing here infers it: no proof,
    // an unverified proof, or a missing check-in all read as
    // plain checked-in (or not checked in) with no badge.
    visit: {
      checkedIn: !!(booking && booking.checkinAt),
      checkinAt: (booking && booking.checkinAt) || null,
      verified: !!(booking && booking.visitProof && booking.visitProof.verified === true),
      verifiedAt: (booking && booking.visitProof && booking.visitProof.at) || (booking && booking.checkinAt) || null,
    },
    // Build -334: walk-ins counted from the booking's own
    // walkin: redemption records (the router counts them with
    // one bounded prefix read and hands the number in). Null
    // when the caller did not count: the card stays off.
    walkins: typeof walkins334 === "number" && Number.isFinite(walkins334) ? walkins334 : null,
  };
}

// ---------- the report page HTML (the -326 mockup design) ----------

function esc326(s) {
  return String(s === null || s === undefined ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function fmt326(n) {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return "–";
  return Math.round(Number(n)).toLocaleString("en-US");
}
function money326(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return "–";
  return v >= 100 ? `$${Math.round(v).toLocaleString("en-US")}` : `$${v.toFixed(2)}`;
}
function dateWords326(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "America/New_York" });
  } catch (e) { return ""; }
}
function timeWords333(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });
  } catch (e) { return ""; }
}
function relWords326(iso, nowMs) {
  if (!iso) return "";
  const ms = (nowMs || Date.now()) - Date.parse(iso);
  if (!Number.isFinite(ms) || ms < 0) return "";
  const mins = Math.floor(ms / 60000);
  if (mins < 60) return mins <= 1 ? "just now" : `${mins} minutes ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return hrs === 1 ? "1 hour ago" : `${hrs} hours ago`;
  const days = Math.floor(hrs / 24);
  return days === 1 ? "1 day ago" : `${days} days ago`;
}

function trendSvg326(series, postedAt) {
  const pts = [];
  if (postedAt) pts.push({ at: postedAt, views: 0 });
  for (const s of series || []) pts.push(s);
  if (pts.length < 2) return "";
  const max = Math.max(...pts.map((p) => p.views), 1);
  const W = 358, H = 104, PAD = 6;
  const xy = pts.map((p, i) => {
    const x = pts.length === 1 ? W : (i / (pts.length - 1)) * W;
    const y = H - PAD - (p.views / max) * (H - PAD * 2);
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
  });
  const line = xy.map((p, i) => `${i === 0 ? "M" : "L"}${p[0]},${p[1]}`).join(" ");
  const area = `${line} L${W},${H} L0,${H} Z`;
  const last = xy[xy.length - 1];
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="tg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0AA6C2"/><stop offset="1" stop-color="#00B67A"/></linearGradient>
      <linearGradient id="tf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#00B67A" stop-opacity=".28"/><stop offset="1" stop-color="#0AA6C2" stop-opacity=".03"/></linearGradient>
    </defs>
    <path d="${area}" fill="url(#tf)"/>
    <path d="${line}" fill="none" stroke="url(#tg)" stroke-width="3" stroke-linecap="round"/>
    <circle cx="${last[0]}" cy="${last[1]}" r="4.5" fill="#00B67A"/>
  </svg>`;
}

const REPORT_CSS_326 = `
  * { margin:0; padding:0; box-sizing:border-box; }
  :root{ --blue:#0AA6C2; --green:#00B67A; --ink:#171512; --muted:#6E6A61; --line:#E8E6E1;
    --grad:linear-gradient(92deg,#0AA6C2 0%,#00B67A 100%); }
  body{ font-family:'Instrument Sans',system-ui,-apple-system,sans-serif; background:#fff; color:var(--ink); -webkit-font-smoothing:antialiased; }
  .page{ max-width:430px; margin:0 auto; padding:20px 16px 30px; }
  .top{ display:flex; align-items:center; justify-content:space-between; }
  .top img{ height:26px; width:auto; display:block; }
  .live{ display:flex; align-items:center; gap:6px; font-size:11px; font-weight:700; letter-spacing:.08em; color:var(--green); border:1.5px solid #BFE9D2; background:#E9FBF1; border-radius:8px; padding:5px 9px; }
  .live .dot{ width:7px; height:7px; border-radius:50%; background:var(--green); }
  .title{ margin-top:18px; }
  .kicker{ font-size:11px; font-weight:700; letter-spacing:.14em; color:var(--muted); }
  .title h1{ font-size:31px; font-weight:700; letter-spacing:-.02em; margin-top:3px; }
  .title p{ font-size:13.5px; color:var(--muted); margin-top:3px; }
  .card{ background:#fff; border:1px solid var(--line); border-radius:18px; padding:16px; margin-top:14px; box-shadow:0 1px 3px rgba(23,21,18,.04); }
  .creator{ display:flex; align-items:center; gap:11px; }
  .creator img{ width:46px; height:46px; border-radius:50%; object-fit:cover; }
  .creator .initials{ width:46px; height:46px; border-radius:50%; background:var(--grad); color:#fff; font-weight:700; font-size:17px; display:flex; align-items:center; justify-content:center; flex:none; }
  .creator .nm{ font-size:16.5px; font-weight:700; }
  .creator .hd{ font-size:12.5px; color:var(--muted); margin-top:1px; }
  .localchip{ margin-left:auto; text-align:right; flex:none; }
  .localchip .big{ font-size:17px; font-weight:700; color:var(--green); }
  .localchip .sm{ font-size:10.5px; color:var(--muted); font-weight:600; }
  .postimg{ margin-top:13px; border-radius:14px; overflow:hidden; position:relative; display:block; text-decoration:none; }
  .postimg img{ width:100%; height:308px; object-fit:cover; display:block; }
  .postpanel{ height:308px; background:var(--grad); display:flex; flex-direction:column; align-items:center; justify-content:center; gap:10px; color:#fff; }
  .postpanel .pf{ font-size:15px; font-weight:700; letter-spacing:.1em; }
  .play{ position:absolute; right:12px; bottom:12px; background:rgba(10,10,10,.55); color:#fff; font-size:12px; font-weight:600; border-radius:8px; padding:6px 10px; }
  .caption{ font-size:13.5px; margin-top:12px; line-height:1.45; }
  .caption .when{ color:var(--muted); }
  .hero{ background:var(--grad); border:none; color:#fff; padding:20px 18px; }
  .hero .lbl{ font-size:12px; font-weight:700; letter-spacing:.13em; opacity:.85; }
  .hero .num{ font-size:58px; font-weight:700; letter-spacing:-.03em; line-height:1.02; margin-top:4px; font-variant-numeric:tabular-nums; }
  .hero .sub{ font-size:14px; margin-top:5px; opacity:.95; }
  .grid{ display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-top:12px; }
  .metric{ border:1px solid var(--line); border-radius:18px; padding:15px 16px 13px; background:#fff; box-shadow:0 1px 3px rgba(23,21,18,.04); }
  .metric .ic{ font-size:11px; font-weight:700; letter-spacing:.1em; color:var(--muted); }
  .metric .n{ font-size:30px; font-weight:700; letter-spacing:-.02em; margin-top:5px; font-variant-numeric:tabular-nums; }
  .metric .d{ font-size:12px; color:var(--green); font-weight:600; margin-top:2px; }
  .metric .src{ font-size:10.5px; color:var(--muted); margin-top:3px; }
  .roi{ background:#171512; color:#fff; border:none; padding:19px 18px; }
  .roi .lbl{ font-size:12px; font-weight:700; letter-spacing:.13em; color:#BFE9D2; }
  .roi .row{ display:flex; align-items:flex-end; justify-content:space-between; margin-top:8px; }
  .roi .big{ font-size:44px; font-weight:700; letter-spacing:-.025em; line-height:1; font-variant-numeric:tabular-nums; }
  .roi .per{ font-size:13.5px; color:#CFCBC2; padding-bottom:5px; text-align:right; }
  .roi .math{ margin-top:13px; padding-top:13px; border-top:1px solid #33302A; font-size:13.5px; line-height:1.55; color:#EDEBE6; }
  .roi .math .g{ color:#7BD8AE; font-weight:700; }
  .trend .head{ display:flex; justify-content:space-between; align-items:baseline; }
  .trend h3, .local h3{ font-size:16.5px; font-weight:700; }
  .trend .up{ font-size:13px; font-weight:700; color:var(--green); }
  .trend svg{ width:100%; height:104px; display:block; margin-top:10px; }
  .local p{ font-size:13.5px; color:var(--muted); margin-top:4px; line-height:1.5; }
  .bar{ height:12px; border-radius:6px; background:#EFF0EC; margin-top:12px; overflow:hidden; }
  .bar i{ display:block; height:100%; background:var(--grad); border-radius:6px; }
  .local .pct{ font-size:26px; font-weight:700; margin-top:10px; }
  .local .pct span{ font-size:13px; color:var(--muted); font-weight:600; }
  .demo h3{ font-size:16.5px; font-weight:700; }
  .demo .src{ font-size:12px; color:var(--muted); margin-top:4px; line-height:1.5; }
  .demo .bands{ margin-top:8px; }
  .demo .band{ display:flex; justify-content:space-between; gap:12px; font-size:13.5px; padding:5px 0; border-bottom:1px solid var(--line); }
  .demo .band:last-child{ border-bottom:none; }
  .demo .band b{ font-variant-numeric:tabular-nums; }
  .demo .split{ font-size:15px; font-weight:700; margin-top:12px; }
  .demo .peak{ font-size:13.5px; color:var(--muted); margin-top:6px; line-height:1.5; }
  .visitproof{ display:flex; align-items:center; gap:11px; border:1.5px solid #BFE9D2; background:#E9FBF1; }
  .visitproof .tick{ width:34px; height:34px; border-radius:50%; background:var(--grad); color:#fff; display:flex; align-items:center; justify-content:center; flex:none; }
  .visitproof .vt{ font-size:15.5px; font-weight:700; }
  .visitproof .vs{ font-size:12.5px; color:var(--muted); margin-top:1px; }
  .visitplain{ font-size:13px; color:var(--muted); }
  .walkins .lbl{ font-size:12px; font-weight:700; letter-spacing:.13em; color:var(--muted); }
  .walkins .num{ font-size:44px; font-weight:700; letter-spacing:-.025em; line-height:1.05; margin-top:4px; font-variant-numeric:tabular-nums; }
  .walkins .sub{ font-size:13.5px; color:var(--muted); margin-top:4px; line-height:1.5; }
  .license .lbl{ font-size:12px; font-weight:700; letter-spacing:.13em; color:var(--muted); }
  .license .big{ font-size:30px; font-weight:700; letter-spacing:-.02em; margin-top:6px; }
  .license p{ font-size:13.5px; color:var(--muted); margin-top:6px; line-height:1.55; }
  .license .act{ display:block; margin-top:13px; text-align:center; background:var(--grad); color:#fff; font-size:15px; font-weight:700; text-decoration:none; border-radius:12px; padding:13px 14px; }
  .waiting{ text-align:center; padding:26px 18px; }
  .waiting .n{ font-size:21px; font-weight:700; }
  .waiting p{ font-size:13.5px; color:var(--muted); margin-top:6px; line-height:1.5; }
  .foot{ margin-top:18px; text-align:center; }
  .foot .src{ font-size:11.5px; color:var(--muted); line-height:1.5; }
  .foot .brand{ margin-top:9px; font-size:11px; font-weight:700; letter-spacing:.12em; color:#B9B4A9; }
  /* Build -370: booking blue system (design-booking-2026-12-13/booking.css), scoped to this page only. */
  body.k370-report{ background:#FAF6EE; }
  .k370-report{ --grad:linear-gradient(92deg,#0A9BDB 0%,#00C2A8 55%,#35D465 100%); }
  .k370-report .card{ border-radius:20px; box-shadow:0 5px 22px rgba(11,45,70,.10); border:none; }
  .k370-report .title h1{ color:#0B3556; font-family:Archivo,'Helvetica Neue',sans-serif; font-weight:800; }
  .k370-report .kicker{ color:#8a8271; }
  .k370-report .hero{ background:linear-gradient(165deg,#0E4066,#0A2E4A 52%,#062137); color:#fff; }
  .k370-report .hero .lbl,.k370-report .hero .sub{ color:#9FC3DE; }
  .k370-report .hero .num{ background:linear-gradient(92deg,#39B6F0,#2BDDBE 55%,#5CE67E); -webkit-background-clip:text; background-clip:text; color:transparent; }
  .k370-report .walkins{ background:linear-gradient(165deg,#0E4066,#0A2E4A 52%,#062137); color:#fff; }
  .k370-report .walkins .lbl,.k370-report .walkins .sub{ color:#9FC3DE; }
  .k370-report .license .act{ background:linear-gradient(92deg,#0A9BDB,#00C2A8 55%,#35D465); border-radius:14px; box-shadow:0 8px 22px rgba(0,160,140,.35); }
`;

function campaignReportHtml326(model, opts) {
  const o = opts || {};
  const origin = o.origin || "https://app.magpielocal.com";
  const now = o.nowMs || Date.now();
  const m = model;
  const plat = platformLabel326(m.platform);
  const initials = esc326((m.creatorName || "C").trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "C");
  const avatar = m.creatorPhoto
    ? `<img src="${esc326(m.creatorPhoto)}" alt="">`
    : `<div class="initials">${initials}</div>`;
  const handleLine = m.creatorHandle ? `@${esc326(String(m.creatorHandle).replace(/^@/, ""))} · ${esc326(plat)}` : esc326(plat);
  const localChip = m.localPct !== null && m.localPct !== undefined
    ? `<div class="localchip"><div class="big">${m.localPct}%</div><div class="sm">LOCAL AUDIENCE</div></div>` : "";
  const ytId = String(m.platform || "").toLowerCase() === "youtube" ? youtubeVideoId326(m.url) : null;
  const postVisual = ytId
    ? `<img src="https://i.ytimg.com/vi/${esc326(ytId)}/hqdefault.jpg" alt="The post">`
    : `<div class="postpanel"><svg width="44" height="44" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="11" stroke="#fff" stroke-width="1.6" opacity=".85"/><path d="M10 8.2v7.6L16.5 12 10 8.2z" fill="#fff"/></svg><div class="pf">${esc326(plat.toUpperCase())}</div></div>`;
  const captionText = m.caption ? esc326(m.caption.length > 140 ? `${m.caption.slice(0, 140)}…` : m.caption) : "";
  const captionHtml = captionText
    ? `<p class="caption"><b>&ldquo;${captionText}&rdquo;</b> <span class="when">Posted ${esc326(dateWords326(m.postedAt))}</span></p>`
    : `<p class="caption"><span class="when">Posted ${esc326(dateWords326(m.postedAt))} · ${esc326(plat)}</span></p>`;
  const updated = relWords326(m.updatedAt, now);

  // Build -333: the visit line. The Verified visit badge
  // renders ONLY when the stored geo proof verified; a
  // checked-in but unverified visit gets one plain line and
  // no badge, and a visit that never checked in gets neither.
  let visitHtml = "";
  if (m.visit && m.visit.verified) {
    const when = `${dateWords326(m.visit.verifiedAt)}${timeWords333(m.visit.verifiedAt) ? ` at ${timeWords333(m.visit.verifiedAt)}` : ""}`;
    visitHtml = `
  <div class="card visitproof">
    <div class="tick"><svg width="17" height="17" viewBox="0 0 24 24" fill="none"><path d="M4 12.5l5.2 5L20 6.5" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
    <div>
      <div class="vt">Verified visit</div>
      <div class="vs">${esc326(m.creatorFirstName)} checked in at ${esc326(m.businessName)} · ${esc326(when)}</div>
    </div>
  </div>`;
  } else if (m.visit && m.visit.checkedIn) {
    const when = `${dateWords326(m.visit.checkinAt)}${timeWords333(m.visit.checkinAt) ? ` at ${timeWords333(m.visit.checkinAt)}` : ""}`;
    visitHtml = `
  <div class="card visitplain">${esc326(m.creatorFirstName)} checked in · ${esc326(when)}</div>`;
  }

  let numbersHtml = "";
  if (m.hasNumbers) {
    const views = m.metrics.views;
    const ICONS = {
      likes: '<svg width="13" height="12" viewBox="0 0 24 22" fill="none" style="vertical-align:-1px"><path d="M12 20.5S2 14.6 2 8.3 6.9 2 10.1 2c1.2 0 1.9.6 1.9.6s.7-.6 1.9-.6C17.1 2 22 4.9 22 8.3c0 6.3-10 12.2-10 12.2z" fill="#E4572E"/></svg>',
      comments: '<svg width="13" height="12" viewBox="0 0 24 22" fill="none" style="vertical-align:-1px"><path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 20l1.1-5.1A8.5 8.5 0 1 1 21 11.5z" fill="#0AA6C2"/></svg>',
      shares: '<svg width="13" height="12" viewBox="0 0 24 22" fill="none" style="vertical-align:-1px"><path d="M13 3l8 7-8 7v-4.5C6.5 12.5 4 14.6 2.5 18 2 13 4 7.5 13 6.5V3z" fill="#00B67A"/></svg>',
      saves: '<svg width="11" height="13" viewBox="0 0 18 22" fill="none" style="vertical-align:-2px"><path d="M2 2h14v19l-7-4.2L2 21V2z" fill="#006AFC"/></svg>',
    };
    const heroDelta = views.delta ? ` · <b>+${fmt326(views.delta.delta)} ${esc326(views.delta.label === "this week" ? "this week" : "since posting")}</b>` : "";
    const heroHtml = views.value !== null ? `
  <div class="card hero">
    <div class="lbl">PEOPLE WHO WATCHED</div>
    <div class="num">${fmt326(views.value)}</div>
    <div class="sub">views and counting${heroDelta}</div>
  </div>` : "";
    const metricCard = (label, key) => {
      const mm = m.metrics[key];
      if (!mm || mm.value === null) return "";
      const d = mm.delta ? `<div class="d">+${fmt326(mm.delta.delta)} ${esc326(mm.delta.label)}</div>` : "";
      const src = mm.source === "platform" ? `<div class="src">from ${esc326(plat)}</div>`
        : mm.source === "screenshot" ? `<div class="src">from ${esc326(m.creatorFirstName)}'s insights screenshot</div>`
        : `<div class="src">reported by ${esc326(m.creatorFirstName)}</div>`;
      return `<div class="metric"><div class="ic">${ICONS[key] || ""} ${label}</div><div class="n">${fmt326(mm.value)}</div>${d}${src}</div>`;
    };
    numbersHtml = `${heroHtml}
  <div class="grid">
    ${metricCard("LIKES", "likes")}
    ${metricCard("COMMENTS", "comments")}
    ${metricCard("SHARES", "shares")}
    ${metricCard("SAVES", "saves")}
  </div>`;
  } else {
    numbersHtml = `
  <div class="card waiting">
    <div class="n">The numbers are on their way</div>
    <p>${esc326(m.creatorFirstName)}'s post is live. Its views, likes and comments land on this page as they are counted, and this link updates itself.</p>
  </div>`;
  }

  const walkinsHtml = m.walkins !== null && m.walkins !== undefined ? `
  <div class="card walkins">
    <div class="lbl">WALK-INS</div>
    <div class="num">${fmt326(m.walkins)}</div>
    <div class="sub">Walk-ins: ${fmt326(m.walkins)}. ${m.walkins === 1 ? "One customer" : "Customers"} came in with ${esc326(m.creatorFirstName)}'s walk-in code and showed it at the register.</div>
  </div>` : "";

  let roiHtml = "";
  if (m.roi) {
    const costLine = m.roi.paid
      ? `You paid <b>${money326(m.roi.dollars)}</b> for this post.`
      : `Your only cost was <b>the comped visit, ${money326(m.roi.dollars)}</b>.`;
    roiHtml = `
  <div class="card roi">
    <div class="lbl">WHAT IT COST YOU</div>
    <div class="row"><div class="big">${money326(m.roi.per1k)}</div><div class="per">per 1,000<br>views</div></div>
    <div class="math">${costLine} It put ${esc326(m.businessName)} in front of <b>${fmt326(m.metrics.views.value)} people</b>, and <span class="g">every one of them chose to watch</span>. No ad buy. No agency. One local creator.</div>
  </div>`;
  }

  const trend = trendSvg326(m.series, m.postedAt);
  const trendHtml = trend ? `
  <div class="card trend">
    <div class="head"><h3>Still growing</h3>${m.growthPct !== null && m.growthPct > 0 ? `<div class="up">+${m.growthPct}% since the first count</div>` : ""}</div>
    ${trend}
  </div>` : "";

  const localHtml = m.localPct !== null && m.localPct !== undefined && m.market ? `
  <div class="card local">
    <h3>Who saw it</h3>
    <p>These were not random views from across the internet. They were your neighbors.</p>
    <div class="bar"><i style="width:${m.localPct}%"></i></div>
    <div class="pct">${m.localPct}% <span>of ${esc326(m.creatorFirstName)}'s audience lives in ${esc326(m.market)}</span></div>
  </div>` : "";

  // Build -350: the audience demographics card, the full strip
  // (the report is a detail surface): every confirmed age band,
  // the gender split, and the peak windows, beside the local
  // block, carrying the same source line and rough-guide
  // framing as the profile strip, plus the stale note when the
  // read is over 45 days old. Nothing renders when the creator
  // has confirmed no demographics.
  let demoHtml = "";
  if (m.demographics) {
    const d = m.demographics;
    const bandRows = (d.ageBands || []).map((b) => `<div class="band"><span>Ages ${esc326(b.band)}</span><b>${Math.round(b.pct)}%</b></div>`).join("");
    const genderLine = d.gender && (d.gender.women !== null || d.gender.men !== null)
      ? `<div class="split">${d.gender.women !== null ? `${Math.round(d.gender.women)}% women` : ""}${d.gender.women !== null && d.gender.men !== null ? " · " : ""}${d.gender.men !== null ? `${Math.round(d.gender.men)}% men` : ""}</div>`
      : "";
    const peakLine = (d.peakWindows || []).length
      ? `<p class="peak">Most active: ${d.peakWindows.map((w) => esc326([w.days, w.hours].filter(Boolean).join(", "))).join(" · ")}</p>`
      : "";
    demoHtml = `
  <div class="card demo">
    <h3>Who follows ${esc326(m.creatorFirstName)}</h3>
    <p class="src">From their Instagram audience. A rough guide to their audience mix: we do not have this for every channel, so treat it as a guide, not a measurement of their TikTok or YouTube audiences.${d.stale ? " This read is over 45 days old." : ""}</p>
    ${bandRows ? `<div class="bands">${bandRows}</div>` : ""}
    ${genderLine}
    ${peakLine}
  </div>`;
  }

  // Build -335: the license card. Granted and included states
  // say so in plain words; available and on-request states carry
  // the License this post action, which opens the app on this
  // post in Posts & licenses, where the signed-in business sends
  // the request (this public page has no session to send from).
  let licenseHtml = "";
  if (m.license) {
    const lic = m.license;
    const endsLine = lic.windowEndsAt ? ` Through ${esc326(dateWords326(lic.windowEndsAt))}.` : "";
    if (lic.state === "licensed") {
      licenseHtml = `
  <div class="card license">
    <div class="lbl">LICENSE</div>
    <div class="big">Licensed · 90 days${lic.fee !== null && lic.fee !== undefined ? ` · ${money326(lic.fee)}` : ""}</div>
    <p>You can repost this post and run it as an ad.${endsLine} ${esc326(m.creatorFirstName)} owns this content, always.</p>
  </div>`;
    } else if (lic.state === "included") {
      licenseHtml = `
  <div class="card license">
    <div class="lbl">LICENSE</div>
    <div class="big">Standard license included · 90 days</div>
    <p>This paid booking includes one standard license: repost this post and run it as an ad for 90 days from the post date, never longer.${endsLine} ${esc326(m.creatorFirstName)} owns this content, always.</p>
  </div>`;
    } else if (lic.state === "available") {
      licenseHtml = `
  <div class="card license">
    <div class="lbl">LICENSE THIS POST</div>
    <div class="big">${money326(lic.fee)}</div>
    <p>${esc326(m.creatorFirstName)}'s listed licensing fee. The license covers the right to repost this post and run it as an ad for 90 days, never longer, and ${esc326(m.creatorFirstName)} says yes or no to your request. The creator owns this content, always.</p>
    <a class="act" href="${esc326(origin)}/?licensePost=${esc326(m.postId || "")}">License this post</a>
  </div>`;
    } else if (lic.state === "on_request") {
      licenseHtml = `
  <div class="card license">
    <div class="lbl">LICENSE THIS POST</div>
    <div class="big">Available on request</div>
    <p>Licensing is available on request. ${esc326(m.creatorFirstName)} has not listed a fee, so your request goes without a price and they name their fee if they say yes. The license covers the right to repost this post and run it as an ad for 90 days, never longer. The creator owns this content, always.</p>
    <a class="act" href="${esc326(origin)}/?licensePost=${esc326(m.postId || "")}">License this post</a>
  </div>`;
    }
  }

  const anyPlatform = METRIC_KEYS_226.some((k) => m.metrics[k].source === "platform");
  const anyScreenshot = METRIC_KEYS_226.some((k) => m.metrics[k].source === "screenshot");
  const srcLine = anyPlatform
    ? `Numbers pulled straight from ${esc326(plat)} and refreshed daily.`
    : anyScreenshot
      ? `Numbers read from ${esc326(m.creatorFirstName)}'s own insights screenshot, the platform's own analytics screen, confirmed by ${esc326(m.creatorFirstName)}.`
      : `Numbers reported by ${esc326(m.creatorFirstName)} and refreshed as they come in.`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Campaign report · ${esc326(m.businessName)} · Magpie</title>
<style>${REPORT_CSS_326}</style>
</head>
<body class="k370-report">
<div class="page k370-report-page">
  <div class="top">
    <img src="${esc326(origin)}/assets/logo.png" alt="Magpie">
    <div class="live"><span class="dot"></span>LIVE REPORT</div>
  </div>
  <div class="title">
    <div class="kicker">CAMPAIGN REPORT</div>
    <h1>${esc326(m.businessName)}</h1>
    <p>${esc326(m.businessCity || m.market || "")}${updated ? ` · Updated ${esc326(updated)}` : ""}</p>
  </div>
  <div class="card">
    <div class="creator">
      ${avatar}
      <div>
        <div class="nm">${esc326(m.creatorName)}</div>
        <div class="hd">${handleLine}</div>
      </div>
      ${localChip}
    </div>
    <a class="postimg" href="${esc326(m.url || "#")}" target="_blank" rel="noopener">
      ${postVisual}
      <div class="play">▶ Watch the post</div>
    </a>
    ${captionHtml}
  </div>
  ${visitHtml}
  ${licenseHtml}
  ${numbersHtml}
  ${walkinsHtml}
  ${roiHtml}
  ${trendHtml}
  ${localHtml}
  ${demoHtml}
  <div class="foot">
    <div class="src">${srcLine}<br>This private link is yours to share with your team.</div>
    <div class="brand">POWERED BY MAGPIE</div>
  </div>
</div>
</body>
</html>`;
}

function campaignReportNotFoundHtml326(origin) {
  const o = origin || "https://app.magpielocal.com";
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Report not found · Magpie</title>
<style>${REPORT_CSS_326}</style>
</head>
<body>
<div class="page">
  <div class="top"><img src="${esc326(o)}/assets/logo.png" alt="Magpie"></div>
  <div class="card waiting" style="margin-top:22px">
    <div class="n">This report link is not live</div>
    <p>It may have been copied incompletely, or the report has not been shared yet. Ask the business or creator who sent it to share the link again.</p>
  </div>
  <div class="foot"><div class="brand">POWERED BY MAGPIE</div></div>
</div>
</body>
</html>`;
}

module.exports = {
  PLATFORM_LABELS_326,
  platformLabel326,
  detectPlatform326,
  youtubeVideoId326,
  fetchPublicPostMetrics326,
  parseInsightsImage326,
  parseReadNumber326,
  cleanReadMetrics326,
  readInsightsScreenshot326,
  applyScreenshotMetrics326,
  publicShot326,
  mintReportToken326,
  ensurePostReportToken326,
  runPublicPostSync326,
  reportCostBasis326,
  reportModel326,
  postTotals385,
  campaignReportHtml326,
  campaignReportNotFoundHtml326,
};
