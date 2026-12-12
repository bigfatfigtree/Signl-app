// Magpie Rising-Local Radar (Build -336, Jeff, 2026-12-12).
// Proprietary Build Set 2, piece 6: a per-market "heating up"
// watch list for creators, computed ONLY from Magpie's own
// flow. No external data, no scraping, no invented figures:
// every reason on a card traces to a record in the store.
//
// SIGNALS (each one backed by real records, or it does not
// appear):
//   1. Signup velocity: an approved creator whose record was
//      created inside the window. Reason: "New in the last 30
//      days", with their local follower count when the record
//      carries a local share for the market.
//   2. Campaign activity: bookings for the creator that
//      completed inside the window in this market (the same
//      completion stamp the campaign report reads: the post's
//      submittedAt, else the booking's updatedAt / createdAt).
//      Reason: "N campaigns in the last 30 days".
//   3. Audience growth: ONLY when per-creator audience history
//      snapshots exist. The reader accepts the snapshot shapes
//      the platform writes or is building toward:
//        - audsnap:{userId}:{yyyy-mm-dd} records carrying
//          { userId, at|date, localAudience, totalAudience,
//            localAudiencePct, stack }
//        - a creator.audienceSnapshots[] array on the record
//          with the same fields
//      Build -337 adapter: the lane that actually writes those
//      records is Build -330's audience history, and its shape
//      (datamoat.audienceSnapshot330) keys the record by
//      creatorId, not userId, and carries the home share as
//      localAudiencePct plus the OTHER markets' shares in a
//      perMarket map (the home market is never in perMarket).
//      The rollup groups by userId OR creatorId, and the
//      baseline for a market reads that market's own share:
//      localAudiencePct when the market is the snapshot's home,
//      perMarket[market] otherwise; a snapshot carrying no
//      share for the market gives no baseline for it, so the
//      signal stays honestly dark there instead of comparing
//      one market's audience against another's.
//      Growth compares the creator's CURRENT local audience in
//      the market against the snapshot nearest the start of
//      the window (at least 7 days old, at most 60), and the
//      reason names the real span ("Local audience up 18% in
//      27 days"). Below a 5% rise, or with no usable snapshot,
//      the signal stays dark: the radar runs on the other two
//      signals and never fabricates a growth number.
//
// THE ROLLUP (runRadarRollup336) rides the metrics-sync seam
// beside the -326 and -327 lanes, failure-isolated, off the
// request path. It walks the user:, booking: and post:
// prefixes ONCE per run through the store's bounded list()
// (values fetched with bounded concurrency, never a serial
// per-key scan) plus the audsnap: prefix when snapshots exist,
// and writes one precomputed record per market:
//   radar:market:{slug}  { market, entries, thin, updatedAt }
//   radar:index          { markets: [{ market, key }], updatedAt }
// The partner and admin reads (radarForMarkets336) are point
// gets only: the index plus one record per market. The LOADER
// RULE holds: nothing on a page load scans a prefix.
//
// HONESTY: a market whose approved creators show no signal in
// the window lands in the index with thin: true and an empty
// entries list, and the surfaces render "Not enough activity
// yet" for it. The list is never padded: an entry exists only
// when a signal fired, and every entry carries its reasons.

const { MARKETS, normalizeMarketName } = require("./markets");
const { listedMarketsFor } = require("./audience-markets");

const RADAR_WINDOW_DAYS_336 = 30;
const RADAR_LIST_MAX_336 = 8;
const RADAR_GROWTH_MIN_PCT_336 = 5;
const DAY_MS_336 = 86400000;

function radarSlug336(market) {
  return String(market || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function fmtCount336(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v < 0) return "0";
  if (v >= 1000000) { const s = (v / 1000000).toFixed(1).replace(/\.0$/, ""); return `${s}M`; }
  if (v >= 1000) { const s = (v / 1000).toFixed(1).replace(/\.0$/, ""); return `${s}k`; }
  return String(Math.round(v));
}

// A creator's local audience in one market, from the record's
// own numbers only: total audience times the share they carry
// for that market (the same math localFollowersByPlatform
// uses). Null when either side is unknown: never guessed.
function localAudience336(user, pct) {
  const total = Number(user && user.creator && user.creator.totalAudience);
  if (!Number.isFinite(total) || total <= 0) return null;
  if (pct === null || pct === undefined || !Number.isFinite(Number(pct))) return null;
  return Math.round((total * Number(pct)) / 100);
}

// One snapshot's local audience figure, from whichever fields
// the snapshot actually carries. Null when it carries none.
// With a market (Build -337): the figure is THAT market's
// audience in the snapshot. A direct localAudience is already
// a local figure and wins. Otherwise the share is resolved
// per market from the Build -330 shape: the snapshot's home
// market (snap.market) reads localAudiencePct, any other
// market reads perMarket[market], and a market the snapshot
// carries no share for returns null (no baseline, no signal).
// Without a market, the original home-share math applies.
function snapshotLocal336(snap, market) {
  if (!snap || typeof snap !== "object") return null;
  const direct = Number(snap.localAudience);
  if (Number.isFinite(direct) && direct > 0) return direct;
  const total = Number(snap.totalAudience);
  if (!Number.isFinite(total) || total <= 0) return null;
  let pct = null;
  if (market) {
    const want = normalizeMarketName(String(market));
    const home = snap.market ? normalizeMarketName(String(snap.market)) : "";
    let rawPct = null;
    if (home && want === home) {
      rawPct = snap.localAudiencePct;
    } else if (snap.perMarket && typeof snap.perMarket === "object") {
      for (const k of Object.keys(snap.perMarket)) {
        if (normalizeMarketName(String(k)) === want) { rawPct = snap.perMarket[k]; break; }
      }
    }
    // An explicitly null share (the -330 writer emits null
    // when a creator has no local %) is NO share, not zero:
    // Number(null) would otherwise read it as a 0 baseline.
    if (rawPct === null || rawPct === undefined) return null;
    pct = Number(rawPct);
    if (!Number.isFinite(pct)) return null;
  } else {
    if (snap.localAudiencePct === null || snap.localAudiencePct === undefined) return null;
    pct = Number(snap.localAudiencePct);
    if (!Number.isFinite(pct)) return null;
  }
  return Math.round((total * pct) / 100);
}

function snapshotAtMs336(snap) {
  if (!snap || typeof snap !== "object") return NaN;
  const t = Date.parse(snap.at || snap.date || snap.capturedAt || "");
  return Number.isFinite(t) ? t : NaN;
}

// Growth for one creator in one market: current local audience
// vs the snapshot nearest the window start. Returns
// { pct, days } or null. The baseline must sit at least 7 days
// back (a real span, not same-week noise) and at most 60 days
// back (older than that is a different story, not this radar).
function growthFor336(currentLocal, snapshots, nowMs, windowDays, market) {
  if (!currentLocal || currentLocal <= 0 || !Array.isArray(snapshots) || !snapshots.length) return null;
  const target = nowMs - windowDays * DAY_MS_336;
  let best = null;
  for (const s of snapshots) {
    const at = snapshotAtMs336(s);
    if (!Number.isFinite(at)) continue;
    const ageDays = (nowMs - at) / DAY_MS_336;
    if (ageDays < 7 || ageDays > 60) continue;
    const local = snapshotLocal336(s, market);
    if (!local || local <= 0) continue;
    const dist = Math.abs(at - target);
    if (!best || dist < best.dist) best = { local, at, dist };
  }
  if (!best) return null;
  const pct = ((currentLocal - best.local) / best.local) * 100;
  if (!Number.isFinite(pct) || pct < RADAR_GROWTH_MIN_PCT_336) return null;
  return { pct: Math.round(pct), days: Math.max(1, Math.round((nowMs - best.at) / DAY_MS_336)) };
}

// Pure computation. Inputs are plain record arrays (the rollup
// supplies them from the store; tests supply fixtures):
//   users      user: records
//   bookings   booking: records
//   posts      post: records
//   snapshotsByCreator  Map or object: userId -> snapshot[]
//   nowMs      the run's clock
//   isTester   tester exclusion (injected by the caller)
// Returns { generatedAt, markets: [{ market, key, thin,
// entries }] } covering every canonical market that has at
// least one approved creator or one completed booking in the
// window, plus every market named in MARKETS that has any
// approved creator at all (thin when nothing fired).
function computeRadar336(input) {
  const i = input || {};
  const nowMs = typeof i.nowMs === "number" ? i.nowMs : Date.now();
  const windowDays = i.windowDays || RADAR_WINDOW_DAYS_336;
  const windowStart = nowMs - windowDays * DAY_MS_336;
  const isTester = typeof i.isTester === "function" ? i.isTester : (u) => !!(u && u.tester);
  const snapsOf = (id) => {
    const m = i.snapshotsByCreator;
    if (!m) return [];
    if (typeof m.get === "function") return m.get(id) || [];
    return m[id] || [];
  };

  const users = (Array.isArray(i.users) ? i.users : []).filter(Boolean);
  const creators = users.filter((u) => u.role === "creator" && u.status === "approved" && u.creator && !isTester(u));
  const userById = new Map(users.map((u) => [u.id, u]));

  // Completed campaign activity in the window, per creator per
  // market. Completion time follows visitCompletedAt's rule.
  const postByBooking = new Map();
  for (const p of Array.isArray(i.posts) ? i.posts : []) {
    if (p && p.bookingId && !postByBooking.has(p.bookingId)) postByBooking.set(p.bookingId, p);
  }
  const campaigns = new Map(); // creatorId -> Map(market -> count)
  for (const b of Array.isArray(i.bookings) ? i.bookings : []) {
    if (!b || b.status !== "completed" || !b.creatorId) continue;
    const post = postByBooking.get(b.id);
    const at = Date.parse((post && post.submittedAt) || b.updatedAt || b.createdAt || "");
    if (!Number.isFinite(at) || at < windowStart || at > nowMs) continue;
    let market = b.market ? normalizeMarketName(String(b.market)) : "";
    if (!market) {
      const biz = userById.get(b.businessId);
      if (biz && biz.market) market = normalizeMarketName(String(biz.market));
    }
    if (!market) {
      const c = userById.get(b.creatorId);
      if (c && c.market) market = normalizeMarketName(String(c.market));
    }
    if (!market) continue;
    if (!campaigns.has(b.creatorId)) campaigns.set(b.creatorId, new Map());
    const per = campaigns.get(b.creatorId);
    per.set(market, (per.get(market) || 0) + 1);
  }

  // Per market, per creator: signals, score, reasons.
  const byMarket = new Map(); // market -> Map(creatorId -> entry)
  const ensureMarket = (market) => { if (!byMarket.has(market)) byMarket.set(market, new Map()); return byMarket.get(market); };
  for (const u of creators) {
    for (const lm of listedMarketsFor(u)) {
      const market = normalizeMarketName(lm.market);
      if (!market) continue;
      ensureMarket(market);
      const local = localAudience336(u, lm.pct);
      const campaignCount = (campaigns.get(u.id) || new Map()).get(market) || 0;
      const createdMs = Date.parse(u.createdAt || "");
      const isNew = Number.isFinite(createdMs) && createdMs >= windowStart && createdMs <= nowMs;
      const growth = growthFor336(local, snapsOf(u.id), nowMs, windowDays, market);
      if (!isNew && !campaignCount && !growth) continue;
      const reasons = [];
      let score = 0;
      if (growth) { reasons.push(`Local audience up ${growth.pct}% in ${growth.days} days`); score += Math.min(50, growth.pct); }
      if (campaignCount) { reasons.push(`${campaignCount} campaign${campaignCount === 1 ? "" : "s"} in the last ${windowDays} days`); score += Math.min(45, campaignCount * 15); }
      if (isNew) {
        const tail = local ? ` · ${fmtCount336(local)} local followers` : (Number(u.creator.totalAudience) > 0 ? ` · ${fmtCount336(u.creator.totalAudience)} followers` : "");
        reasons.push(`New in the last ${windowDays} days${tail}`);
        score += 20;
      }
      byMarket.get(market).set(u.id, {
        creatorId: u.id,
        name: u.name || "",
        handle: (u.creator && u.creator.handle) || "",
        market,
        score: Math.round(score * 10) / 10,
        localFollowers: local,
        totalAudience: Number(u.creator.totalAudience) || 0,
        reasons,
        signals: { newSignup: !!isNew, campaigns: campaignCount, growthPct: growth ? growth.pct : null },
      });
    }
  }
  // A market with completed bookings but no listed creator
  // still appears (thin) so the surfaces can be honest about it.
  for (const per of campaigns.values()) for (const market of per.keys()) ensureMarket(market);

  const markets = [...byMarket.entries()].map(([market, entriesMap]) => {
    const entries = [...entriesMap.values()]
      .sort((a, b) => (b.score - a.score) || ((b.localFollowers || 0) - (a.localFollowers || 0)) || String(a.name).localeCompare(String(b.name)))
      .slice(0, RADAR_LIST_MAX_336);
    return { market, key: `radar:market:${radarSlug336(market)}`, thin: entries.length === 0, entries };
  }).sort((a, b) => a.market.localeCompare(b.market));
  return { generatedAt: new Date(nowMs).toISOString(), markets };
}

// The rollup: one bounded pass over the store, then one write
// per market plus the index. Replay-safe by construction: the
// records are a pure recompute of the store at run time.
async function runRadarRollup336(opts) {
  const o = opts || {};
  const store = o.store || require("./store");
  const nowMs = typeof o.nowMs === "number" ? o.nowMs : Date.now();
  const users = (await store.list("user:")).map((r) => r && r.value).filter(Boolean);
  const bookings = (await store.list("booking:")).map((r) => r && r.value).filter(Boolean);
  const posts = (await store.list("post:")).map((r) => r && r.value).filter(Boolean);
  // Audience history snapshots: read the audsnap: prefix when
  // the snapshot-history build has landed records there; until
  // then this list is empty and the growth signal stays dark.
  // Snapshots carried on the creator record itself are read too.
  const snapshotsByCreator = new Map();
  try {
    const rows = await store.list("audsnap:");
    for (const r of rows) {
      const v = r && r.value;
      // Build -337: Build -330's writer keys snapshots by
      // creatorId; the original userId shape is accepted too.
      const uid = v && (v.userId || v.creatorId);
      if (!v || !uid) continue;
      if (!snapshotsByCreator.has(uid)) snapshotsByCreator.set(uid, []);
      snapshotsByCreator.get(uid).push(v);
    }
  } catch (e) { /* no snapshot lane yet: growth stays dark */ }
  for (const u of users) {
    const arr = u && u.creator && Array.isArray(u.creator.audienceSnapshots) ? u.creator.audienceSnapshots : null;
    if (arr && arr.length) {
      if (!snapshotsByCreator.has(u.id)) snapshotsByCreator.set(u.id, []);
      snapshotsByCreator.get(u.id).push(...arr);
    }
  }
  const out = computeRadar336({ users, bookings, posts, snapshotsByCreator, nowMs, isTester: o.isTester });
  const updatedAt = new Date(nowMs).toISOString();
  for (const m of out.markets) {
    await store.set(m.key, { market: m.market, thin: m.thin, entries: m.entries, updatedAt });
  }
  await store.set("radar:index", { markets: out.markets.map((m) => ({ market: m.market, key: m.key, thin: m.thin })), updatedAt });
  return {
    markets: out.markets.length,
    heated: out.markets.filter((m) => !m.thin).length,
    entries: out.markets.reduce((s, m) => s + m.entries.length, 0),
    growthLive: snapshotsByCreator.size > 0,
    updatedAt,
  };
}

// The read path for both surfaces: point gets only (the index,
// then one record per requested market via getMany). A market
// with no rollup record yet reads as thin, never as an error.
async function radarForMarkets336(opts) {
  const o = opts || {};
  const store = o.store || require("./store");
  const wanted = (Array.isArray(o.markets) ? o.markets : []).map((m) => normalizeMarketName(String(m || ""))).filter(Boolean);
  const index = await store.get("radar:index");
  const indexMarkets = index && Array.isArray(index.markets) ? index.markets : [];
  const keyFor = new Map(indexMarkets.map((m) => [normalizeMarketName(m.market), m.key]));
  const names = wanted.length ? wanted : indexMarkets.map((m) => m.market);
  const keys = names.map((m) => keyFor.get(normalizeMarketName(m)) || `radar:market:${radarSlug336(m)}`);
  const rows = keys.length ? await store.getMany(keys) : [];
  const byKey = new Map(rows.map((r) => [r.key, r.value]));
  const markets = names.map((m, idx) => {
    const rec = byKey.get(keys[idx]);
    if (!rec) return { market: m, thin: true, entries: [], updatedAt: index ? index.updatedAt || null : null };
    const entries = Array.isArray(rec.entries) ? rec.entries : [];
    return { market: rec.market || m, thin: entries.length === 0, entries, updatedAt: rec.updatedAt || null };
  });
  return { markets, updatedAt: index ? index.updatedAt || null : null };
}

module.exports = {
  RADAR_WINDOW_DAYS_336,
  RADAR_LIST_MAX_336,
  radarSlug336,
  fmtCount336,
  localAudience336,
  snapshotLocal336,
  growthFor336,
  computeRadar336,
  runRadarRollup336,
  radarForMarkets336,
};
