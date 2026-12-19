// Magpie post-metrics auto-sync (UX redesign section 3, 2026-10-24;
// provider built Phase 2, Jeff, 2026-12-19).
//
// HONESTY BOUNDARY: a post metric is labeled "platform" only when
// it was actually pulled from the creator's connected account by
// the provider below. Creator-reported numbers stay labeled
// source "creator" until a pull replaces that same metric. The
// flag still gates everything: with METRICS_AUTOSYNC off this
// module changes zero behavior and reports itself off, exactly
// as it always has. Nothing scrapes anything; the only network
// calls are the Instagram API with Instagram Login, made with
// the connected creator's own token.
//
// AUDIENCE COUNTS are a separate lane with a separate provider
// (Connect Accounts, 2026-10-28, lib/platform-connect.js): a
// creator's YouTube subscriber count IS fetched for real once they
// connect, and only that fetched number may carry the Synced label.
// The daily clock below drives both lanes: runMetricsSync accepts a
// syncAudience hook from the router (the router owns the creator
// record writes) and runs it regardless of the Meta flag, because
// the YouTube lane is not gated on Meta anything.
//
// ACTIVATION CHECKLIST — all four landed 2026-12-19 (Jeff):
//   1. Meta App Review: APPROVED, and the approved submission is
//      the one covering instagram_business_basic +
//      instagram_business_manage_insights (confirmed from Meta's
//      console, daily check 2026-12-19 08:50 ET). Access
//      Verification remains "In review" with zero required
//      actions and does not gate the insights permission.
//   2. Creator Instagram connection flow: BUILT (Build -108).
//   3. Token storage: BUILT (Build -108) — platconn: records,
//      server-side only, long-lived with refresh handling in
//      lib/platform-connect.js.
//   4. Env flag: METRICS_AUTOSYNC=1 set in this build's
//      netlify.toml [build.environment].
// fetchPostMetrics is implemented below against the Instagram
// API; runMetricsSync walks the submitted posts on the daily
// clock and applies pulls through applyPulledMetrics, appending
// snapshots with source "platform" to the same post.snapshots[]
// series the creator-report route writes. The route, schedule,
// and payload shapes did not change.

// Build -226 (Jeff, 2026-11-21): the auto-populate pipe, feature-
// flagged OFF by default (METRICS_AUTOSYNC unset or not "1" changes
// zero behavior: no post is read for sync, no snapshot is written,
// and the return shape is exactly the historical one). When the
// flag is ON, runMetricsSync walks submitted posts once (one
// bounded store list of the post: prefix; the store's list()
// fetches values with bounded concurrency, never a serial per-key
// scan), asks the provider for each post's metrics, and applies
// what comes back through applyPulledMetrics. Phase 2 (2026-12-19)
// replaced the stub provider with the real Instagram pull above
// and set the flag in this build's netlify.toml; the Meta app
// credentials in env (META_APP_ID / META_APP_SECRET) are what the
// Build -108 connection lane needs for creators to connect.
//
// LABELING LAW (Build -226): pulled numbers are labeled "platform",
// creator-reported numbers stay labeled "creator". The two never
// blend silently: post.metricSources carries one source per metric
// ({ views: "creator", likes: "platform", ... }), a pulled value
// replaces the reported value for that same metric only, and the
// source label for that metric flips with it. Metrics a pull does
// not return keep their creator value and their creator label.

const METRIC_KEYS_226 = ["views", "likes", "comments", "shares", "saves"];

// ROI extension (Jeff, 2026-12-19 13:06): the receipt's return
// figure prices DELIVERED local reach, so the sync also asks
// for the post's unique reach and its profile visits, and — on
// a separate best-effort call — the profile actions (calls,
// directions, emails, texts, link taps) the post drove. These
// ride the same per-metric source discipline as the five above.
// METRIC_KEYS_226 itself is unchanged: campaign-report reads it
// as the engagement set, and its meaning does not move.
const METRIC_KEYS_RECEIPT_455 = METRIC_KEYS_226.concat(["reach", "profileVisits"]);

function metricsAutosyncEnabled(env) {
  const e = env || process.env;
  return e.METRICS_AUTOSYNC === "1";
}

function cleanMetric226(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.floor(n);
}

// Apply one pulled metric set to a post record (mutates and
// returns it). Only metrics the pull actually returns are touched:
// each returned metric replaces the stored value, flips its
// per-metric source to "platform", and the new set is appended to
// post.snapshots[] with source "platform" (carrying forward the
// untouched metrics, exactly like a creator snapshot update).
// Returns the list of metric keys that were replaced.
function applyPulledMetrics(post, pulled, at) {
  if (!post || !pulled || typeof pulled !== "object") return [];
  const ts = at || new Date().toISOString();
  if (!post.metricSources || typeof post.metricSources !== "object") post.metricSources = {};
  const replaced = [];
  const snapshot = { at: ts, source: "platform" };
  for (const k of METRIC_KEYS_RECEIPT_455) {
    const v = cleanMetric226(pulled[k]);
    if (v !== null) {
      post[k] = v;
      post.metricSources[k] = "platform";
      replaced.push(k);
    }
    snapshot[k] = typeof post[k] === "number" && Number.isFinite(post[k]) ? post[k] : null;
  }
  // Profile actions ride as one object (they arrive as one
  // breakdown metric): a returned set replaces the stored one
  // whole and flips its source, exactly like a flat metric.
  const pa = cleanProfileActions455(pulled.profileActions);
  if (pa) {
    post.profileActions = pa;
    post.metricSources.profileActions = "platform";
    replaced.push("profileActions");
  }
  snapshot.profileActions = post.profileActions && typeof post.profileActions === "object" ? post.profileActions : null;
  if (!replaced.length) return [];
  if (!Array.isArray(post.snapshots)) post.snapshots = [];
  post.snapshots.push(snapshot);
  post.lastSnapshotAt = ts;
  post.pulledAt = ts;
  return replaced;
}

// The stored shape for profile actions: a total plus the
// per-action counts the platform returned (null for an action
// it did not break out). Anything malformed reads as "not
// returned" — the caller leaves the stored set untouched.
function cleanProfileActions455(raw) {
  if (!raw || typeof raw !== "object") return null;
  const num = (v) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
  };
  const out = {
    total: num(raw.total),
    calls: num(raw.calls),
    directions: num(raw.directions),
    emails: num(raw.emails),
    texts: num(raw.texts),
    linkTaps: num(raw.linkTaps),
  };
  const parts = [out.calls, out.directions, out.emails, out.texts, out.linkTaps].filter((v) => v !== null);
  if (out.total === null) {
    if (!parts.length) return null;
    out.total = parts.reduce((s, v) => s + v, 0);
  }
  return out;
}

// The creator-report twin, used by the router's performance route
// so both lanes write the same per-metric source shape: provided
// metrics take the "creator" label, unprovided ones keep theirs.
function applyCreatorMetrics(post, provided) {
  if (!post || !provided || typeof provided !== "object") return post;
  if (!post.metricSources || typeof post.metricSources !== "object") post.metricSources = {};
  for (const k of METRIC_KEYS_RECEIPT_455) {
    if (provided[k] !== null && provided[k] !== undefined) post.metricSources[k] = "creator";
    else if (typeof post[k] === "number" && Number.isFinite(post[k]) && !post.metricSources[k]) post.metricSources[k] = "creator";
  }
  return post;
}

// The Meta provider (Phase 2, Jeff, 2026-12-19): fetchPostMetrics
// is LIVE against the Instagram API with Instagram Login, riding
// the creator's platconn: connection from lib/platform-connect.js
// (Meta App Review approved 2026-12-19, including
// instagram_business_manage_insights; Jeff confirmed, and the
// day's Meta console check confirmed the approved submission is
// the one carrying that permission).
//
// THE EDGE MATRIX — every case lands in an honest, labeled state;
// this provider NEVER invents a number and NEVER throws:
//   1. Connected creator, post on the connected account: metrics
//      pulled from the account's own media insights; the caller
//      applies them per metric with source "platform".
//   2. Connected creator, post on an UNCONNECTED channel (a
//      TikTok post, or an Instagram post that is not in the
//      connected account's own media): { status: "unavailable",
//      reason: "channel_not_connected" | "not_own_media" } — the
//      creator-reported figures carry the receipt, labeled with
//      the channel named.
//   3. Creator not connected at all: reason "no_connection" —
//      creator-reported figures only; nothing here nags (the
//      connection prompts live on the creator's own surfaces).
//   4. Token expired or revoked mid-campaign: one refresh, one
//      retry; on failure the connection is marked
//      lastSyncStatus "error" and the provider answers
//      reason "auth" — the post keeps its last real values with
//      their as-of date, and a later manual creator report still
//      lands per metric through applyCreatorMetrics, the two
//      layers coexisting under their own sources.
//   5. Post deleted or made private after counting: the media is
//      gone from the account's list (and the post had been
//      platform-counted before) or insights answer "object does
//      not exist" — { status: "gone" }; runMetricsSync freezes
//      the post (metricsState "gone"), the last counted values
//      stay on the receipt labeled last counted {date}, never
//      zeroed, never grown again. If the post comes back, the
//      next successful pull clears the freeze and counting
//      resumes.
//   6. A metric the platform does not return for that post type
//      is simply absent from the returned set: applyPulledMetrics
//      touches only returned metrics, so nothing is substituted.
//   7. Both sides read the same post record, so the business and
//      creator receipts carry the same figures and labels.
function igShortcodeFromUrl455(url) {
  const m = String(url || "").match(/instagram\.com\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/i);
  return m ? m[1] : null;
}

// The profile_activity row, in whichever shape the API sends
// it: a plain total, a per-action map, or a total_value with
// action_type breakdowns. Returns the stored shape
// ({ total, calls, directions, emails, texts, linkTaps }) or
// null when the row carries nothing countable — an absent or
// unreadable breakdown is "not returned", never a zero.
function parseProfileActivity455(row) {
  if (!row || typeof row !== "object") return null;
  const ACTION_KEYS_455 = [["CALL", "calls"], ["DIRECTION", "directions"], ["EMAIL", "emails"], ["TEXT", "texts"], ["BIO_LINK_CLICKED", "linkTaps"], ["LINK_CLICKED", "linkTaps"]];
  const num = (v) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
  };
  const out = { total: null, calls: null, directions: null, emails: null, texts: null, linkTaps: null };
  const takeMap = (obj) => {
    if (!obj || typeof obj !== "object") return false;
    let any = false;
    for (const k of Object.keys(obj)) {
      const hit = ACTION_KEYS_455.find(([name]) => String(k).toUpperCase().includes(name));
      const v = num(obj[k]);
      if (hit && v !== null) { out[hit[1]] = v; any = true; }
    }
    return any;
  };
  const tv = row.total_value && typeof row.total_value === "object" ? row.total_value : null;
  const firstVal = row.values && row.values[0] ? row.values[0].value : undefined;
  if (typeof firstVal === "number") out.total = num(firstVal);
  else if (firstVal && typeof firstVal === "object") takeMap(firstVal);
  if (tv) {
    if (typeof tv.value === "number" && out.total === null) out.total = num(tv.value);
    if (tv.value && typeof tv.value === "object") takeMap(tv.value);
    const bds = Array.isArray(tv.breakdowns) ? tv.breakdowns : [];
    for (const bd of bds) {
      if (!bd) continue;
      const dims = (Array.isArray(bd.dimension_keys) ? bd.dimension_keys : []).concat(Array.isArray(bd.dimension_values) ? bd.dimension_values : []).join(" ").toUpperCase();
      const hit = ACTION_KEYS_455.find(([name]) => dims.includes(name));
      const v = num(bd.value);
      if (hit && v !== null) out[hit[1]] = v;
    }
  }
  return cleanProfileActions455(out);
}

const metaProvider = {
  name: "meta",
  async fetchPostMetrics(post) {
    try {
      if (!post) return { status: "unavailable", reason: "no_post" };
      let channel = String(post.platform || "").toLowerCase();
      if (!channel && /instagram\.com/i.test(String(post.url || ""))) channel = "instagram";
      if (!channel && /facebook\.com|fb\.watch/i.test(String(post.url || ""))) channel = "facebook";
      // Case 2/3 boundary: only Instagram has a connection lane
      // today. Facebook posts land here too — the FB Page lane is
      // not built (Facebook sits "in_review" in platform-connect),
      // so a Facebook post honestly stays creator-reported until
      // that lane exists; same for TikTok and every other channel.
      if (channel !== "instagram") return { status: "unavailable", reason: "channel_not_connected" };
      const platformConnect = require("./platform-connect");
      const conn = post.creatorId ? await platformConnect.getConnection(post.creatorId, "instagram") : null;
      if (!conn || !conn.accessToken) return { status: "unavailable", reason: "no_connection" };
      const code = igShortcodeFromUrl455(post.url);
      if (!code) return { status: "unavailable", reason: "bad_url" };
      const base = platformConnect.instagramGraphBase();
      const wasSynced = !!(post.pulledAt || (post.metricSources && Object.values(post.metricSources).includes("platform")));
      const markAuthError = async () => {
        try {
          conn.lastSyncStatus = "error";
          conn.lastSyncAt = new Date().toISOString();
          await platformConnect.saveConnection(conn);
        } catch (e) { /* the labeled return below is the contract */ }
      };
      const markSyncOk = async () => {
        try {
          conn.lastSyncStatus = "ok";
          conn.lastSyncAt = new Date().toISOString();
          await platformConnect.saveConnection(conn);
        } catch (e) { /* bookkeeping only; the metrics are the contract */ }
      };
      // Token hygiene mirrors the audience lane: refresh once when
      // expired or inside the last minute; a rejected refresh is
      // the revoked case (case 4).
      if (!conn.tokenExpiresAt || Date.now() > conn.tokenExpiresAt - 60000) {
        try { await platformConnect.refreshInstagramAccessToken(conn); }
        catch (e) { await markAuthError(); return { status: "unavailable", reason: "auth" }; }
      }
      const isAuthErr = (r) => !!r && (r.status === 401 || (r.data && r.data.error && r.data.error.code === 190));
      const rawGet = async (url) => {
        try {
          const res = await fetch(url);
          return { ok: res.ok, status: res.status, data: await res.json().catch(() => null) };
        } catch (e) {
          return { ok: false, status: 0, data: null };
        }
      };
      // One GET with the case-4 discipline: on an auth rejection,
      // refresh once and retry once; a second rejection (or a
      // failed refresh) marks the connection and stops the sync
      // for this post, leaving every stored value untouched.
      const igGet = async (path) => {
        const build = () => `${base}${path}${path.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(conn.accessToken)}`;
        let r = await rawGet(build());
        if (isAuthErr(r)) {
          try { await platformConnect.refreshInstagramAccessToken(conn); }
          catch (e) { await markAuthError(); return { authFailed: true }; }
          r = await rawGet(build());
          if (isAuthErr(r)) { await markAuthError(); return { authFailed: true }; }
        }
        return { res: r };
      };
      // Find the post in the connected account's OWN media (up to
      // three pages). A post from a different account is not here
      // (case 2); a post that WAS counted from this account and is
      // no longer here is gone (case 5).
      let mediaId = null;
      let after = null;
      for (let page = 0; page < 3 && !mediaId; page++) {
        const path = `/${encodeURIComponent(conn.accountId || "me")}/media?fields=id,permalink&limit=50${after ? `&after=${encodeURIComponent(after)}` : ""}`;
        const got = await igGet(path);
        if (got.authFailed) return { status: "unavailable", reason: "auth" };
        if (!got.res.ok) return { status: "unavailable", reason: "provider_error" };
        const items = got.res.data && Array.isArray(got.res.data.data) ? got.res.data.data : [];
        for (const it of items) {
          if (it && it.id && igShortcodeFromUrl455(it.permalink) === code) { mediaId = it.id; break; }
        }
        after = got.res.data && got.res.data.paging && got.res.data.paging.cursors && got.res.data.paging.cursors.after ? got.res.data.paging.cursors.after : null;
        if (!after) break;
      }
      if (!mediaId) {
        if (wasSynced) { await markSyncOk(); return { status: "gone" }; }
        return { status: "unavailable", reason: "not_own_media" };
      }
      const ins = await igGet(`/${encodeURIComponent(mediaId)}/insights?metric=views,likes,comments,shares,saved,reach`);
      if (ins.authFailed) return { status: "unavailable", reason: "auth" };
      if (!ins.res.ok) {
        const e = (ins.res.data && ins.res.data.error) || {};
        if (ins.res.status === 404 || (e.code === 100 && e.error_subcode === 33)) { await markSyncOk(); return { status: "gone" }; }
        return { status: "unavailable", reason: "provider_error" };
      }
      // Case 6: only metrics actually returned enter the set.
      const nameMap = { views: "views", likes: "likes", comments: "comments", shares: "shares", saved: "saves", reach: "reach" };
      const metrics = {};
      const rows = ins.res.data && Array.isArray(ins.res.data.data) ? ins.res.data.data : [];
      for (const row of rows) {
        const key = row && nameMap[row.name];
        if (!key) continue;
        const raw = row.values && row.values[0] ? row.values[0].value : (row.total_value ? row.total_value.value : null);
        const v = cleanMetric226(raw);
        if (v !== null) metrics[key] = v;
      }
      // Profile metrics (ROI extension, 2026-12-19): profile
      // visits and profile actions ride a SEPARATE best-effort
      // call. Availability varies by post type (Meta's docs are
      // inconsistent for Reels), so a failure here — or a metric
      // the call does not return — leaves the stored values and
      // labels untouched and never fails the main pull above.
      try {
        const prof = await igGet(`/${encodeURIComponent(mediaId)}/insights?metric=profile_visits,profile_activity`);
        if (!prof.authFailed && prof.res && prof.res.ok) {
          const prows = prof.res.data && Array.isArray(prof.res.data.data) ? prof.res.data.data : [];
          for (const row of prows) {
            if (!row) continue;
            if (row.name === "profile_visits") {
              const raw = row.values && row.values[0] ? row.values[0].value : (row.total_value ? row.total_value.value : null);
              const v = cleanMetric226(raw);
              if (v !== null) metrics.profileVisits = v;
            } else if (row.name === "profile_activity") {
              const pa = parseProfileActivity455(row);
              if (pa) metrics.profileActions = pa;
            }
          }
        }
      } catch (e) { /* best-effort: the main pull already landed */ }
      if (!Object.keys(metrics).length) return { status: "unavailable", reason: "no_metrics" };
      await markSyncOk();
      return { status: "ok", metrics };
    } catch (e) {
      return { status: "unavailable", reason: "provider_error" };
    }
  },
  // Audience geography (Build -108): the real fetch lives in
  // lib/platform-connect.js (the same module that owns the
  // connection and its token). This seam stays the metrics
  // module's door to it; the router's audience pass calls the
  // platform module directly, like the YouTube lane.
  async fetchAudienceCities(conn) {
    const platformConnect = require("./platform-connect");
    return platformConnect.fetchInstagramAudienceCities(conn);
  },
};

async function runMetricsSync(opts) {
  const o = opts || {};
  let out;
  if (!metricsAutosyncEnabled(o.env)) {
    out = { enabled: false, reason: "METRICS_AUTOSYNC is off" };
  } else {
    // Flag on: walk the submitted posts once and ask the provider
    // for each. Tests (and the future real provider) can inject
    // opts.provider / opts.fetchPostMetrics / opts.posts /
    // opts.savePost; production defaults read the store's post:
    // list (one bounded list, values fetched with bounded
    // concurrency by the store adapter, never a serial per-key
    // scan) and write changed posts back one set per changed post.
    const provider = o.provider || (typeof o.fetchPostMetrics === "function" ? { name: "injected", fetchPostMetrics: o.fetchPostMetrics } : metaProvider);
    let posts = Array.isArray(o.posts) ? o.posts : null;
    if (!posts) {
      try {
        const store = require("./store");
        posts = (await store.list("post:")).map((r) => r.value).filter(Boolean);
      } catch (e) {
        posts = [];
      }
    }
    let synced = 0;
    let unavailable = 0;
    let gone = 0;
    let providerStatus = null;
    const savePost226 = async (post) => {
      if (typeof o.savePost === "function") await o.savePost(post);
      else {
        try { const store = require("./store"); await store.set(`post:${post.id}`, post); } catch (e) { /* a failed write leaves the post as it was */ }
      }
    };
    for (const post of posts) {
      if (!post || !post.url) continue;
      let res = null;
      try { res = await provider.fetchPostMetrics(post); } catch (e) { res = { status: "unavailable" }; }
      // Case 5: the post is gone (deleted or made private after
      // counting). Freeze it: the last counted values stay exactly
      // as they are — no snapshot is appended, nothing is zeroed —
      // and the receipt reads them as last counted {date} from
      // here on. Stamped once; a second sync changes nothing.
      if (res && res.status === "gone") {
        gone += 1;
        if (post.metricsState !== "gone") {
          post.metricsState = "gone";
          post.metricsFrozenAt = post.lastSnapshotAt || post.pulledAt || (o.now ? new Date(o.now).toISOString() : new Date().toISOString());
          await savePost226(post);
        }
        continue;
      }
      if (!res || res.status === "unavailable" || !res.metrics) { unavailable += 1; if (res && res.status) providerStatus = res.status; continue; }
      const replaced = applyPulledMetrics(post, res.metrics, o.now ? new Date(o.now).toISOString() : undefined);
      if (replaced.length) {
        synced += 1;
        // A post that came back (public again) unfreezes: the
        // fresh pull above already resumed its series.
        if (post.metricsState === "gone") { delete post.metricsState; delete post.metricsFrozenAt; }
        await savePost226(post);
      }
    }
    out = { enabled: true, synced, unavailable, gone, providerStatus: providerStatus || (synced ? "ok" : "unavailable"), reason: synced ? "Platform metrics pulled" : (gone ? "No new metrics; some posts are no longer public and their last counts stand" : "No posts synced this run") };
  }
  // Connect Accounts audience sync (YouTube today): a real provider
  // lane that runs on this same daily clock, independent of the
  // Meta post-metrics flag above. The router passes the hook
  // because it owns the creator-record writes (stack, total, tier).
  if (typeof o.syncAudience === "function") {
    try {
      out.audience = await o.syncAudience();
    } catch (e) {
      out.audience = { error: String((e && e.message) || e) };
    }
  }
  return out;
}

module.exports = { runMetricsSync, metaProvider, metricsAutosyncEnabled, applyPulledMetrics, applyCreatorMetrics, METRIC_KEYS_226, METRIC_KEYS_RECEIPT_455, cleanProfileActions455, parseProfileActivity455 };
