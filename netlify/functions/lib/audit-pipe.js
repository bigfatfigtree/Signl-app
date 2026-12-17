// AI Visibility Audit — shared request creation (Build -434).
//
// ONE code path creates an audit request, whether it arrives
// from the public intake on the marketing site (audit-api.js,
// source "site") or from a signed-in creator re-running her
// audit in the dashboard (router.js, source "dashboard"). The
// record shape, the bridge email to the team inbox (the ops
// worker parses that email, so its subject and body are a
// contract — do not add or remove a line), and the
// bridgeEmailSent second write all live here so the two doors
// can never drift apart.
//
// This module also owns the two lookup indexes the dashboard
// reads instead of scanning the auditreq: prefix:
//   auditbyemail:{sha256 of the lowercased email}
//   auditbyhandle:{lowercased handle, no leading @}
// each holding { ids: [...], updatedAt } with the most recent
// request last, capped at 12 ids. The indexes are new key
// prefixes; no user: record is ever written here (the Build
// -284 status lock in store.js is untouched by this work).

const crypto = require("crypto");
const store = require("./store");
const { sendEmail } = require("./email");

const TEAM_INBOX = "team@magpielocal.com";
const KEY = (id) => `auditreq:${id}`;
const INDEX_CAP = 12;

function sha256(s) {
  return crypto.createHash("sha256").update(String(s)).digest("hex");
}

function clean(v, cap) {
  return String(v == null ? "" : v).trim().slice(0, cap);
}

function auditEmailKey(email) {
  return `auditbyemail:${sha256(String(email || "").toLowerCase())}`;
}

function auditHandleKey(handle) {
  return `auditbyhandle:${String(handle || "").toLowerCase().replace(/^@/, "")}`;
}

// Read-modify-write one index record: append the id if absent,
// keep the most recent last, drop the oldest past the cap.
async function appendAuditIndex(key, id) {
  if (!key || !id) return;
  const existing = await store.get(key);
  const ids = existing && Array.isArray(existing.ids) ? existing.ids.filter((x) => typeof x === "string") : [];
  if (!ids.includes(id)) ids.push(id);
  await store.set(key, { ids: ids.slice(-INDEX_CAP), updatedAt: new Date().toISOString() });
}

async function appendAuditIndexes(email, handle, id) {
  if (email) await appendAuditIndex(auditEmailKey(email), id);
  const hk = String(handle || "").toLowerCase().replace(/^@/, "");
  if (hk) await appendAuditIndex(auditHandleKey(handle), id);
}

// Create one audit request exactly as the public intake has
// always created it, plus the `source` field and the two index
// records. Returns { id }.
async function createAuditRequest({ name, handle, city, niche, email, lane, source } = {}) {
  const recName = clean(name, 80);
  const recHandle = clean(handle, 60);
  const recCity = clean(city, 60);
  const recNiche = clean(niche, 80);
  const recEmail = clean(email, 120).toLowerCase();
  const recLane = ["creator", "business", "manager", "music"].includes(lane) ? lane : "";
  const id = crypto.randomUUID();
  const token = crypto.randomBytes(24).toString("hex");
  const rec = {
    id,
    name: recName,
    handle: recHandle,
    city: recCity,
    niche: recNiche,
    email: recEmail,
    lane: recLane,
    status: "building",
    tokenHash: sha256(token),
    createdAt: new Date().toISOString(),
    readyAt: null,
    fragment: null,
    source: source === "dashboard" ? "dashboard" : "site",
  };
  await store.set(KEY(id), rec);
  await appendAuditIndexes(recEmail, recHandle, id);
  let bridgeEmailSent = false;
  try {
    const result = await sendEmail({
      to: TEAM_INBOX,
      subject: `AI Visibility Audit request ${id}`,
      text: [
        "A creator just requested an AI Visibility Audit on magpielocal.com.",
        "The instant-report worker picks the request up from this email.",
        "",
        `Request ID: ${id}`,
        `Name: ${recName}`,
        `Handle: ${recHandle}`,
        `City: ${recCity}`,
        `Niche: ${recNiche}`,
        `Email: ${recEmail}`,
        ...(recLane ? [`Lane: ${recLane}`] : []),
        `Submitted: ${rec.createdAt}`,
        `Write-back token: ${token}`,
        "",
        "When the report is built, POST the fragment to:",
        "https://app.magpielocal.com/.netlify/functions/audit-api/report",
        'with JSON { "id": "<Request ID>", "token": "<Write-back token>", "fragment": "<report HTML fragment>" }.',
      ].join("\n"),
    });
    bridgeEmailSent = !!(result && result.sent);
  } catch (e) {
    console.error("Audit intake bridge email failed (request saved):", e);
  }
  try {
    const saved = (await store.get(KEY(id))) || rec;
    await store.set(KEY(id), Object.assign({}, saved, { bridgeEmailSent }));
  } catch (e) { /* the record itself is already saved */ }
  return { id };
}

// ---------- the slim dashboard data shape ----------
// The worker's write-back may carry a `data` object with the
// numbers the dashboard renders. Only the whitelisted shape
// below is ever stored: every other field is dropped, strings
// and arrays are capped, and the free-text fields that get
// rendered as text (patterns, fixes) have HTML tags stripped.
function capStr(v, cap, strip) {
  let s = String(v == null ? "" : v);
  if (strip) s = s.replace(/<[^>]*>/g, "");
  return s.slice(0, cap);
}
function capInt(v) {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
}
function capArr(v, cap) {
  return Array.isArray(v) ? v.slice(0, cap) : [];
}

function sanitizeDashData(input) {
  const d = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const local = d.local && typeof d.local === "object" && typeof d.local.pct === "number" && Number.isFinite(d.local.pct)
    ? { pct: d.local.pct, basis: capStr(d.local.basis, 300) }
    : null;
  return {
    named: capInt(d.named),
    runsOk: capInt(d.runsOk),
    googlePageOne: capInt(d.googlePageOne),
    googleSearches: capInt(d.googleSearches),
    perQuestion: capArr(d.perQuestion, 6).map((q) => {
      const o = q && typeof q === "object" ? q : {};
      return { prompt: capStr(o.prompt, 200), namedIn: capInt(o.namedIn), runs: capInt(o.runs) };
    }),
    googleQueries: capArr(d.googleQueries, 6).map((q) => {
      const o = q && typeof q === "object" ? q : {};
      return { q: capStr(o.q, 200), appears: !!(o && o.appears) };
    }),
    winners: capArr(d.winners, 10).map((w) => {
      const o = w && typeof w === "object" ? w : {};
      return { handle: capStr(o.handle, 80), name: capStr(o.name, 80), count: capInt(o.count), of: capInt(o.of) };
    }),
    patterns: capArr(d.patterns, 6).map((p) => capStr(p, 600, true)),
    fixes: capArr(d.fixes, 8).map((f) => {
      const o = f && typeof f === "object" ? f : {};
      return { title: capStr(o.title, 200, true), body: capStr(o.body, 600, true) };
    }),
    checks: capArr(d.checks, 10).map((c) => {
      const o = c && typeof c === "object" ? c : {};
      return {
        label: capStr(o.label, 120),
        status: o.status === "pass" || o.status === "todo" || o.status === "unknown" ? o.status : "unknown",
        note: capStr(o.note, 600),
      };
    }),
    local,
    controlNote: capStr(d.controlNote, 600),
  };
}

module.exports = {
  createAuditRequest,
  sanitizeDashData,
  auditEmailKey,
  auditHandleKey,
  appendAuditIndex,
  appendAuditIndexes,
  sha256,
  TEAM_INBOX,
};
