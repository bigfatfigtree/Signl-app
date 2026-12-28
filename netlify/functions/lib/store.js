// Storage layer for Magpie.
// Production: Netlify Blobs (store name "signl-data"), key-per-record.
// Local dev / verification: a single JSON file on disk, selected when
// SIGNL_LOCAL=1. The rest of the app only sees this interface:
//   get(key) -> object|null
//   set(key, object)
//   del(key)
//   list(prefix) -> [{ key, value }] sorted by key
//   listKeys(prefix) -> [key] sorted, WITHOUT fetching values
//   getMany(keys) -> [{ key, value }] sorted by key, values fetched
//     with bounded concurrency (never one serial round trip per key)
//
// Record key conventions:
//   user:{uuid}                  account + profile/business payload
//   email:{lowercased email}     { userId } uniqueness index
//   session:{token}              { userId, createdAt, expiresAt }
//                                (a view-as session, Build -67, also
//                                carries viewAs { adminId, adminEmail,
//                                adminSessionToken, businessId,
//                                businessName, enteredAt } and its
//                                userId is the viewed business's id)
//   pwreset:{sha256 of token}    { userId, email, createdAt, expiresAt } password reset, hash only at rest
//   pwreset-user:{userId}        { tokenHash, createdAt } latest reset token per account
//   offer:{uuid}                 comp offer
//   booking:{uuid}               booking + redemption credential state
//   code:{SGNL-XXXXXX}          { bookingId } redemption lookup index
//   post:{uuid}                  submitted post record
//   message:{uuid}               message (threadId = sorted pair of user ids)
//   favorite:{businessId}:{creatorId}  { createdAt }
//   event:{yyyy-mm-dd}:{uuid}    append-only event log record
//   photo:{userId}               creator profile photo { contentType, dataBase64, bytes, uploadedAt }
//   config:markets               { flags: { [marketName]: true } } market activation; absent = not live
//   bizapp:{uuid}                founding business application captured by the site safety net (POST /api/founding-application)
//   campaign:{id}                outreach campaign config { armed, lastError, lastRunAt, totalSent, ... }
//   campaign-recipient:{id}:{email}  one queued/sent/skipped outreach recipient
//   platconn:{userId}:{platform} Connect Accounts connection: OAuth tokens (server-side ONLY,
//                                never on a client payload) + last synced audience count
//   oauthstate:{token}           single-use OAuth state for a platform connect flow (10 min TTL)
//   sqconn:{businessId}          Square Connect register connection (Build -44): OAuth tokens
//                                ENCRYPTED at rest (server-side ONLY, never on a client payload),
//                                merchant + locations, code->discount catalog map, sync state
//   walkcode:{codeId}            per-booking walk-in code record (Build -334):
//                                { codeId, bookingId, code, createdAt, status, expiresAt }
//   walkcode-by-code:{NORMAL}    { codeId, bookingId } typed-entry index for a walk-in code
//   walkcode-booking:{bookingId} { codeId } the booking's one walk-in code
//   walkin:{bookingId}:{uuid}    one walk-in redemption (Build -334):
//                                { id, bookingId, creatorId, businessId, market, codeId, redeemedAt, source }
//   sqloy:{businessId}:{hmac}:{firstEventId}  Square loyalty came-back match key (Build -44):
//                                an HMAC of the loyalty account id (never the id itself, never
//                                on any payload) -> the counted first visit it may match
//
// Build -284: EVERY write in the backend funnels through this
// module's exported set() — it is the only @netlify/blobs
// consumer in the codebase — and set() carries the STATUS LOCK
// for user: records (see guardedSet284 below).

const fs = require("fs");
const path = require("path");

const LOCAL = process.env.SIGNL_LOCAL === "1";
const DB_PATH =
  process.env.SIGNL_LOCAL_DB ||
  path.join(__dirname, "..", "..", "..", ".localdb.json");

let fileCache = null;

function loadFile() {
  if (fileCache) return fileCache;
  try {
    fileCache = JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
  } catch (e) {
    fileCache = {};
  }
  return fileCache;
}

function saveFile() {
  const tmp = DB_PATH + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(fileCache));
  fs.renameSync(tmp, DB_PATH);
}

// Monotonic write counter (2026-11-06): every set/del in either
// backend bumps it. Read-side aggregate caches key on it, so any
// write anywhere invalidates them instantly — a cache can only
// ever serve data from a store state that had no writes since.
let storeVersion = 0;
function bumpVersion() { storeVersion += 1; }

// Build -170: per-prefix write counters. The global version
// above changes on EVERY write anywhere — including high-churn
// bookkeeping (event:, session:, pmstate:) that most aggregates
// never read — so in a live store the version-keyed memos almost
// never survived to a second read (the admin slowness Jeff
// reported 2026-11-09). versionFor(prefixes) composes a version
// string from ONLY the named prefixes' counters: a memo keyed
// on it is invalidated exactly when a record it could have read
// is written, and survives unrelated writes. Same TTL backstop
// discipline as the global memo (cross-container writes are
// still only bounded by the TTL).
const prefixVersions = new Map();
function bumpPrefix(key) {
  const seg = String(key || "").split(":")[0];
  if (!seg) return;
  prefixVersions.set(seg, (prefixVersions.get(seg) || 0) + 1);
}
function versionFor(prefixes) {
  return (prefixes || []).map((p) => `${p}=${prefixVersions.get(p) || 0}`).join(",");
}

const fileStore = {
  async get(key) {
    const db = loadFile();
    return Object.prototype.hasOwnProperty.call(db, key) ? db[key] : null;
  },
  async set(key, value) {
    const db = loadFile();
    db[key] = value;
    saveFile();
    bumpVersion();
    bumpPrefix(key);
  },
  async del(key) {
    const db = loadFile();
    delete db[key];
    saveFile();
    bumpVersion();
    bumpPrefix(key);
  },
  async list(prefix) {
    const db = loadFile();
    return Object.keys(db)
      .filter((k) => k.startsWith(prefix))
      .sort()
      .map((k) => ({ key: k, value: db[k] }));
  },
  async listKeys(prefix) {
    const db = loadFile();
    return Object.keys(db).filter((k) => k.startsWith(prefix)).sort();
  },
  async getMany(keys) {
    const db = loadFile();
    return keys
      .filter((k) => Object.prototype.hasOwnProperty.call(db, k))
      .sort()
      .map((k) => ({ key: k, value: db[k] }));
  },
};

let blobsStore = null;
function getBlobs() {
  if (!blobsStore) {
    const { getStore } = require("@netlify/blobs");
    const opts = { name: "signl-data", consistency: "strong" };
    // Manual configuration path: this site's function runtime does not
    // receive the automatic Blobs environment, so when the explicit
    // credentials are present in env, use them.
    if (process.env.NETLIFY_BLOBS_SITE_ID && process.env.NETLIFY_BLOBS_TOKEN) {
      opts.siteID = process.env.NETLIFY_BLOBS_SITE_ID;
      opts.token = process.env.NETLIFY_BLOBS_TOKEN;
    }
    blobsStore = getStore(opts);
  }
  return blobsStore;
}

// Fetch values for a list of keys with bounded concurrency. The
// previous list() awaited one Blobs get per key, strictly serially:
// cost grew linearly with record count until admin reads over the
// big prefixes (event:, campaign-recipient:) blew the function
// timeout and the Admin Events / Campaign tabs hung on "Loading..."
// forever (2026-10-25 follow-up to INCIDENT-2026-10-25). Same
// contract as before (sorted by key, vanished keys skipped), just
// parallel.
const VALUE_FETCH_CONCURRENCY = 12;
// Build -496: a caller may opt into a wider fetch for its own
// list only (opts.concurrency, capped at 64). The default is
// unchanged for every existing caller. The two admin reads that
// broke on 2026-12-28 (site-traffic's sitevisit:/siteconv: scan
// and the recruiter queue's prospect: scan) fetch thousands of
// small records; at 12-wide they outgrew the client's 12s GET
// deadline as the record counts grew, so those reads pass 40.
async function fetchValues(keys, concurrency) {
  const store = getBlobs();
  const rows = new Array(keys.length).fill(null);
  let next = 0;
  async function worker() {
    while (next < keys.length) {
      const i = next;
      next += 1;
      const value = await store.get(keys[i], { type: "json" });
      if (value !== null && value !== undefined) rows[i] = { key: keys[i], value };
    }
  }
  const limit = Math.max(1, Math.min(Number(concurrency) || VALUE_FETCH_CONCURRENCY, 64));
  const workers = Math.min(limit, keys.length);
  await Promise.all(Array.from({ length: workers }, () => worker()));
  return rows.filter(Boolean);
}

const blobsAdapter = {
  async get(key) {
    return await getBlobs().get(key, { type: "json" });
  },
  async set(key, value) {
    await getBlobs().setJSON(key, value);
    bumpVersion();
    bumpPrefix(key);
  },
  async del(key) {
    await getBlobs().delete(key);
    bumpVersion();
    bumpPrefix(key);
  },
  async listKeys(prefix) {
    const store = getBlobs();
    const keys = [];
    let cursor;
    do {
      const page = await store.list({ prefix, cursor });
      for (const blob of page.blobs) keys.push(blob.key);
      cursor = page.cursor;
    } while (cursor);
    keys.sort();
    return keys;
  },
  async getMany(keys, opts) {
    const rows = await fetchValues([...keys].sort(), opts && opts.concurrency);
    rows.sort((a, b) => (a.key < b.key ? -1 : 1));
    return rows;
  },
  async list(prefix, opts) {
    const keys = await blobsAdapter.listKeys(prefix);
    return await blobsAdapter.getMany(keys, opts);
  },
};

const backend = LOCAL ? fileStore : blobsAdapter;

// ---------- Build -284: the status lock (Jeff, 2026-12-08) ----------
// Jeff's rule: no creator or business record EVER goes from
// approved (or rejected) back to pending unless Jeff does it
// manually himself. The Dec 4 case (@raleighfamilyadventure):
// approved at 10:53 ET, and a save whose read predated the
// approval wrote the whole stale record back over it — status
// "pending" riding along — because this store is last-write-
// wins with no compare-and-swap and Blobs reads can lag the
// approval write by seconds. Dozens of handlers load a user
// record once and later write the whole object back; any one
// of them could resurrect the pre-decision status the same
// way.
//
// The lock lives HERE, at the one choke point every user
// write in every module passes through, so coverage does not
// depend on each call site remembering a wrapper:
//   - On a set() of a user:{id} record whose incoming status
//     is "pending" (or missing — a write that omits the field
//     cannot be carrying a decision either), the CURRENTLY
//     STORED record is read back (the Blobs store is opened
//     with strong consistency, so this is the freshest read
//     the platform offers). If the stored record is decided
//     (approved / rejected), the stored decision fields
//     (status, reviewedBy, reviewedAt) are preserved in the
//     object actually written; every other field of the
//     incoming write applies exactly as before.
//   - The blocked attempt is appended to the record's event
//     log as a status_regression_blocked event (actorRole
//     "system", subjectId = the user id, the attempted and
//     preserved statuses, and the calling path where the
//     stack identifies it), so the daily checks and the Admin
//     Events surface can see attempts, not just outcomes.
//   - The two decision paths are unaffected BY CONSTRUCTION:
//     manual admin review (applyReviewDecision243) and the
//     auto-decision (applyAutoDecision) write "approved" /
//     "rejected", never "pending" onto a decided record, so
//     the guard never fires on them. New-record creation is
//     unaffected (no stored record, nothing to preserve).
//   - Cost: ONE point read per user write. No prefix scans,
//     nothing on any read path (the LOADER RULE is untouched).
//   - A failure to read the stored record fails OPEN to the
//     unguarded write (availability first, exactly like the
//     -239 guard), and a failure to log the event never fails
//     the write — the preservation has already landed by then.
const DECIDED_STATUSES284 = new Set(["approved", "rejected"]);
let logEvent284 = null;
function callerPath284() {
  try {
    const frames = String(new Error().stack || "")
      .split("\n")
      .slice(1)
      .map((s) => s.trim())
      .filter((s) => s.startsWith("at ") && !s.includes("store.js") && !s.includes("node:internal"));
    return (frames[0] || "unknown").replace(/^at\s+/, "").slice(0, 220);
  } catch (e) { return "unknown"; }
}
async function guardedSet284(key, value) {
  if (
    typeof key === "string" && key.startsWith("user:") &&
    value && typeof value === "object" && !Array.isArray(value)
  ) {
    const incoming = value.status;
    if (incoming === "pending" || incoming === undefined || incoming === null) {
      let stored = null;
      try { stored = await backend.get(key); } catch (e) { stored = null; }
      if (stored && DECIDED_STATUSES284.has(stored.status) && incoming !== stored.status) {
        const preserved = {
          ...value,
          status: stored.status,
          reviewedBy: stored.reviewedBy !== undefined ? stored.reviewedBy : null,
          reviewedAt: stored.reviewedAt !== undefined ? stored.reviewedAt : null,
        };
        const out = await backend.set(key, preserved);
        try {
          if (!logEvent284) {
            const ev = require("./events");
            if (ev && typeof ev.logEvent === "function") logEvent284 = ev.logEvent;
          }
          if (logEvent284) {
            await logEvent284({
              type: "status_regression_blocked",
              actorId: null,
              actorRole: "system",
              subjectId: key.slice("user:".length),
              market: stored.market || null,
              data: {
                attemptedStatus: incoming === undefined || incoming === null ? "(missing)" : incoming,
                preservedStatus: stored.status,
                path: callerPath284(),
              },
            });
          }
        } catch (e) {
          console.error("Magpie status lock: regression blocked but the event log write failed:", (e && e.message) || e);
        }
        return out;
      }
    }
  }
  return backend.set(key, value);
}

module.exports = {
  get: (key) => backend.get(key),
  set: guardedSet284,
  del: (key) => backend.del(key),
  list: (prefix, opts) => backend.list(prefix, opts),
  listKeys: (prefix) => backend.listKeys(prefix),
  getMany: (keys, opts) => backend.getMany(keys, opts),
};
module.exports.isLocal = LOCAL;
module.exports.version = () => storeVersion;
module.exports.versionFor = versionFor;
