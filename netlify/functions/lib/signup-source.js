// Magpie Signup Source Attribution (Build -327, Jeff, 2026-12-11).
//
// Jeff's ask: see which source led to each signup, and keep
// running stats on source to signups. Build -325 already
// attributes WEBSITE visits and joins the conversions a tracked
// visit produces, but most signups never touch a tracked visit:
// they arrive through outreach claim links and creator invite
// links straight into the app. This module closes that gap at
// the one moment the truth is knowable, the registration itself.
//
// THE STAMP. Every new creator and business record created
// through handleRegister is stamped once, at birth, with:
//
//   signupLane        a canonical lane slug (below)
//   signupLaneLabel   the display label the admin reads
//                     ("Email claim link", "Invite link",
//                     "Creator audit", "Instagram", ...)
//   signupLaneDetail  the lane's own detail where one exists
//                     (the inviting creator's handle, the
//                     partner code, the claim's market, the
//                     visit's UTM campaign)
//   signupLaneAt      when the stamp was written
//
// The stamp lives in its OWN fields, beside the record's raw
// signupSource slug (Build -54 / -197), never instead of it:
// that raw slug has live consumers (the audit funnel's stamp
// check, partner accounting, the Data sources view) and keeps
// its exact meaning. This mirrors the codebase's own precedent
// (partnerId the foreign key beside signupSource the string).
// The stamp is set once: applySignupLane327 refuses to write
// over an existing stamp or a pending marker, and no later
// edit, profile save, or sync path rewrites these fields.
//
// DERIVATION ORDER (first match wins, resolved entirely from
// data already in the request or on the fresh record; nothing
// here scans a prefix on the request path, per the LOADER
// RULE):
//   1. The registration carries the claim-link marker (the
//      client persists it when a claim landing's prefill
//      params are present, the same discipline as signl_ref /
//      signl_src / signl_ticket) -> "Email claim link".
//      Creators only: a business form in a browser that once
//      opened a claim link is not a claim signup.
//   2. A referral credit (referredBy, including a golden
//      ticket's issuer, which the register stamps onto
//      referredBy itself) -> "Invite link", detail @handle.
//   3. The audit funnels' handoff (raw signupSource "audit")
//      -> "Creator audit" or "Business audit" by role.
//   4. A partner link (raw signupSource "partner-<code>")
//      -> "Partner link", detail the code.
//   5. The visitor cookie (mp_vid) joins a tracked site visit
//      through the vid pointer the visit ingest writes
//      (sitevid:{vid}, one point read) -> the visit's own
//      derived source, in -325's vocabulary ("Instagram",
//      "Google", ...). Test and automated visits never join.
//   6. The record's own first-touch fields (Build -197's
//      utmSource / referrerHost, resolved through the same
//      siteSource324 rules) name a source -> that source.
//   7. A visitor cookie exists but nothing resolves it (a
//      visit from the hours before vid pointers existed):
//      the stamp stays PENDING (signupLanePending, signupVid)
//      and the daily rollup resolves it from the visit
//      records, off the request path; a visit that never
//      surfaces resolves to "Direct".
//   8. Nothing at all -> "Direct / app": no tracked visit, no
//      link, no tag. The app itself was the door.
//
// THE LEDGER. Counts must survive the underlying records
// changing, so the daily rollup (runSignupSourceRollup327,
// riding the metrics-sync seam beside the -326 public post
// lane, failure-isolated) folds each stamped signup into an
// append-only ledger exactly once: signuplog:{userId} exists
// means counted, keyed by the user id, so a retry or replay
// of the rollup can never count a signup twice. The
// aggregates (signupsrc:totals and one signupsrc:day:{date}
// per ET day) are a pure recompute from the ledger on every
// run: deterministic, replay-safe, and independent of the
// user records from the moment a signup is folded. Testers
// never fold. Only signups this build's register path stamped
// (or left pending) ever fold: the ~584 records that predate
// the build carry no stamp and are never backfilled or
// guessed at, so every number in the admin section is a
// signup since the build shipped (Dec 11, 2026).
//
// THE ADMIN READ (signupSourceAdmin327) is O(31) point gets:
// the totals record plus the last 30 day records. No prefix
// scan rides an admin page load.

const SIGNUP_SOURCE_SINCE_327 = "2026-12-11";
const SIGNUP_SOURCE_SINCE_LABEL_327 = "Dec 11";
// ET midnight on the ship date, as a UTC instant (EST is UTC-5).
const SIGNUP_SOURCE_SINCE_MS_327 = Date.parse("2026-12-11T05:00:00.000Z");

const SIGNUP_LANE_LABELS_327 = {
  claim_link: "Email claim link",
  invite: "Invite link",
  creator_audit: "Creator audit",
  business_audit: "Business audit",
  partner_link: "Partner link",
  direct_app: "Direct / app",
  direct: "Direct",
};

// -325's derived sources arrive already display-shaped
// ("Instagram", "Google", a raw host). A first-touch utm slug
// arrives lowercase ("instagram"); normalize the known names
// to the same display shape so one channel never splits into
// two cards over capitalization.
const VISIT_SOURCE_DISPLAY_327 = {
  google: "Google",
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  linkedin: "LinkedIn",
  youtube: "YouTube",
  bing: "Bing",
  duckduckgo: "DuckDuckGo",
  x: "X",
  direct: "Direct",
  internal: "Internal",
};

function visitSourceLabel327(raw) {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (!s) return "";
  return VISIT_SOURCE_DISPLAY_327[s.toLowerCase()] || s;
}

function etDateStr327(ms) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
}

// Pure derivation. Inputs are plain values the router resolves
// from the request and the fresh record:
//   role           "creator" | "business"
//   claimLink      the request carried the claim-link marker
//   referredBy     the record's referral credit ("" if none)
//   signupSourceRaw the record's raw signupSource slug
//   partnerPrefix  the partner source prefix ("partner-")
//   visitLabel     the joined visit's display source ("" if
//                  no pointer join)
//   firstTouchLabel the record's first-touch display source
//                  ("" if none, "Direct" when the first touch
//                  carried no channel)
//   vidPresent     the request carried a visitor cookie
//   market         the registration's market (claim detail)
//   utmCampaign    the record's first-touch campaign (detail)
// Returns { lane, label, detail } or { pending: true }.
function deriveSignupLane327(input) {
  const i = input || {};
  const clean = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  if (i.role === "creator" && i.claimLink === true) {
    return { lane: "claim_link", label: SIGNUP_LANE_LABELS_327.claim_link, detail: clean(i.market, 60) };
  }
  const ref = clean(i.referredBy, 40).replace(/^@/, "");
  if (ref) {
    return { lane: "invite", label: SIGNUP_LANE_LABELS_327.invite, detail: "@" + ref };
  }
  const raw = clean(i.signupSourceRaw, 40).toLowerCase();
  if (raw === "audit") {
    const lane = i.role === "business" ? "business_audit" : "creator_audit";
    return { lane, label: SIGNUP_LANE_LABELS_327[lane], detail: "" };
  }
  const prefix = typeof i.partnerPrefix === "string" ? i.partnerPrefix : "partner-";
  if (raw && raw.startsWith(prefix) && raw.length > prefix.length) {
    return { lane: "partner_link", label: SIGNUP_LANE_LABELS_327.partner_link, detail: clean(raw.slice(prefix.length), 40) };
  }
  const visit = visitSourceLabel327(i.visitLabel);
  if (visit && visit !== "Internal") {
    return { lane: "visit", label: visit, detail: clean(i.utmCampaign, 60) };
  }
  const touch = visitSourceLabel327(i.firstTouchLabel);
  if (touch && touch !== "Direct" && touch !== "Internal") {
    return { lane: "visit", label: touch, detail: clean(i.utmCampaign, 60) };
  }
  if (i.vidPresent === true) return { pending: true };
  return { lane: "direct_app", label: SIGNUP_LANE_LABELS_327.direct_app, detail: "" };
}

// Set-once application. A record that already carries a lane
// or a pending marker is returned untouched, so neither a
// replayed registration path nor a later sync can restamp it.
function applySignupLane327(user, derived, vid, nowIsoStr) {
  if (!user || typeof user !== "object") return false;
  if (user.signupLane || user.signupLanePending) return false;
  if (derived && derived.pending) {
    user.signupLanePending = true;
    if (vid) user.signupVid = String(vid).slice(0, 80);
    return true;
  }
  if (!derived || !derived.label) return false;
  user.signupLane = derived.lane || "visit";
  user.signupLaneLabel = derived.label;
  if (derived.detail) user.signupLaneDetail = derived.detail;
  user.signupLaneAt = nowIsoStr || null;
  return true;
}

// The rollup's pending resolution writes through the same
// set-once guard: it fills ONLY a pending record, and clears
// the marker as it lands the lane.
function resolvePendingLane327(user, label, detail, nowIsoStr) {
  if (!user || typeof user !== "object") return false;
  if (user.signupLane || !user.signupLanePending) return false;
  const lbl = visitSourceLabel327(label) || SIGNUP_LANE_LABELS_327.direct;
  user.signupLane = lbl === SIGNUP_LANE_LABELS_327.direct_app ? "direct_app" : (lbl === SIGNUP_LANE_LABELS_327.direct ? "direct" : "visit");
  user.signupLaneLabel = lbl;
  if (detail) user.signupLaneDetail = String(detail).slice(0, 60);
  user.signupLaneAt = nowIsoStr || null;
  delete user.signupLanePending;
  return true;
}

async function runSignupSourceRollup327(opts) {
  const o = opts || {};
  const store = o.store || require("./store");
  const isTester = typeof o.isTester === "function" ? o.isTester : (u) => !!(u && u.tester);
  const nowMs = typeof o.nowMs === "number" ? o.nowMs : Date.now();
  const nowIsoStr = new Date(nowMs).toISOString();
  const summary = { counted: 0, resolved: 0, ledgerTotal: 0, skippedTesters: 0 };

  const userRows = await store.list("user:");
  const users = userRows.map((r) => r && r.value).filter(Boolean);
  let visitByVid = null;
  const visitMap327 = async () => {
    if (visitByVid) return visitByVid;
    visitByVid = new Map();
    const rows = await store.list("sitevisit:");
    for (const r of rows) {
      const v = r && r.value;
      if (!v || typeof v.vid !== "string" || !v.vid) continue;
      if (v.test === true || v.automated === true) continue;
      const prev = visitByVid.get(v.vid);
      if (!prev || String(v.startedAt || "") >= String(prev.startedAt || "")) visitByVid.set(v.vid, v);
    }
    return visitByVid;
  };

  for (const u of users) {
    if (!u || (u.role !== "creator" && u.role !== "business")) continue;
    const createdMs = Date.parse(u.createdAt || "");
    if (!Number.isFinite(createdMs) || createdMs < SIGNUP_SOURCE_SINCE_MS_327) continue;
    if (!u.signupLane && !u.signupLanePending) continue; // never stamped by this build: never backfilled
    if (isTester(u)) { summary.skippedTesters += 1; continue; }
    const logKey = `signuplog:${u.id}`;
    if (await store.get(logKey)) continue; // folded exactly once, by key
    if (u.signupLanePending) {
      // Resolve against a FRESH point read of the record, not
      // the list snapshot: the write below replaces the whole
      // record, and anything edited since the list was taken
      // must survive it. A record deleted in the meantime is
      // simply skipped.
      const fresh = await store.get(`user:${u.id}`);
      if (!fresh || !fresh.signupLanePending) continue;
      const map = await visitMap327();
      const visit = fresh.signupVid ? map.get(fresh.signupVid) : null;
      const label = visit ? visitSourceLabel327(visit.source) : "";
      const usable = !!label && label !== "Internal";
      // The visit's campaign detail rides only a real visit
      // source; a Direct fallback carries no detail.
      const detail = usable && visit.utm && visit.utm.campaign ? String(visit.utm.campaign).slice(0, 60) : "";
      if (resolvePendingLane327(fresh, usable ? label : SIGNUP_LANE_LABELS_327.direct, detail, nowIsoStr)) {
        await store.set(`user:${u.id}`, fresh);
        u.signupLane = fresh.signupLane;
        u.signupLaneLabel = fresh.signupLaneLabel;
        u.signupLaneDetail = fresh.signupLaneDetail;
        summary.resolved += 1;
      }
    }
    if (!u.signupLane || !u.signupLaneLabel) continue;
    await store.set(logKey, {
      userId: u.id,
      role: u.role,
      lane: u.signupLane,
      label: u.signupLaneLabel,
      detail: u.signupLaneDetail || "",
      day: etDateStr327(createdMs),
      countedAt: nowIsoStr,
    });
    summary.counted += 1;
  }

  // Aggregates are a pure recompute from the ledger, so any
  // number of replays lands on the same totals.
  const ledgerRows = await store.list("signuplog:");
  const ledger = ledgerRows.map((r) => r && r.value).filter((v) => v && typeof v.label === "string" && v.label);
  summary.ledgerTotal = ledger.length;
  const bump = (byLane, e) => {
    if (!byLane[e.label]) byLane[e.label] = { creators: 0, businesses: 0, total: 0 };
    if (e.role === "business") byLane[e.label].businesses += 1; else byLane[e.label].creators += 1;
    byLane[e.label].total += 1;
  };
  const totals = {};
  const byDay = new Map();
  for (const e of ledger) {
    bump(totals, e);
    const day = typeof e.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(e.day) ? e.day : etDateStr327(Date.parse(e.countedAt || "") || nowMs);
    if (!byDay.has(day)) byDay.set(day, {});
    bump(byDay.get(day), e);
  }
  await store.set("signupsrc:totals", { since: SIGNUP_SOURCE_SINCE_327, byLane: totals, total: ledger.length, updatedAt: nowIsoStr });
  for (const [day, byLane] of byDay.entries()) {
    const total = Object.values(byLane).reduce((s, r) => s + r.total, 0);
    await store.set(`signupsrc:day:${day}`, { date: day, byLane, total, updatedAt: nowIsoStr });
  }
  summary.days = byDay.size;
  return summary;
}

// Admin read: the totals record plus the last 30 ET day
// records, point gets only. Rows carry all-time, last-30 and
// last-7 counts per source label, sorted by all-time.
async function signupSourceAdmin327(opts) {
  const o = opts || {};
  const store = o.store || require("./store");
  const nowMs = typeof o.nowMs === "number" ? o.nowMs : Date.now();
  const empty = { since: SIGNUP_SOURCE_SINCE_327, sinceLabel: SIGNUP_SOURCE_SINCE_LABEL_327, total: 0, rows: [] };
  const totalsRec = await store.get("signupsrc:totals");
  if (!totalsRec || !totalsRec.byLane) return empty;
  // The last 30 ET calendar dates, stepped on the calendar
  // (never by fixed 24h offsets, which drift across DST).
  const [ty, tm, td] = etDateStr327(nowMs).split("-").map(Number);
  const dayStrs = [];
  for (let i = 0; i < 30; i += 1) {
    const d = new Date(Date.UTC(ty, tm - 1, td - i));
    dayStrs.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`);
  }
  const dayRecs = await store.getMany(dayStrs.map((s) => `signupsrc:day:${s}`));
  const byDay = new Map(dayRecs.map((r) => [r.key, r.value]));
  const sumWindow = (days) => {
    const acc = {};
    for (let i = 0; i < days; i += 1) {
      const rec = byDay.get(`signupsrc:day:${dayStrs[i]}`);
      if (!rec || !rec.byLane) continue;
      for (const [label, n] of Object.entries(rec.byLane)) acc[label] = (acc[label] || 0) + (Number(n.total) || 0);
    }
    return acc;
  };
  const last7 = sumWindow(7);
  const last30 = sumWindow(30);
  const rows = Object.entries(totalsRec.byLane).map(([label, n]) => ({
    label,
    allTime: Number(n.total) || 0,
    creators: Number(n.creators) || 0,
    businesses: Number(n.businesses) || 0,
    last7: last7[label] || 0,
    last30: last30[label] || 0,
  })).sort((a, b) => (b.allTime - a.allTime) || a.label.localeCompare(b.label));
  return { since: totalsRec.since || SIGNUP_SOURCE_SINCE_327, sinceLabel: SIGNUP_SOURCE_SINCE_LABEL_327, total: Number(totalsRec.total) || 0, rows };
}

module.exports = {
  SIGNUP_SOURCE_SINCE_327,
  SIGNUP_SOURCE_SINCE_LABEL_327,
  SIGNUP_SOURCE_SINCE_MS_327,
  SIGNUP_LANE_LABELS_327,
  visitSourceLabel327,
  etDateStr327,
  deriveSignupLane327,
  applySignupLane327,
  resolvePendingLane327,
  runSignupSourceRollup327,
  signupSourceAdmin327,
};
