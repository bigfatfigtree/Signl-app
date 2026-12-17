// Local Creator Marketing Audit (business audit) — shared
// request creation (Build -434). The business twin of
// lib/audit-pipe.js, with the same discipline:
//
// ONE code path creates a business audit request, whether it
// arrives from the public intake on the marketing site
// (biz-audit-api.js, source "site") or from a signed-in business
// re-running her audit in the dashboard (router.js, source
// "dashboard"). The record shape, the bridge email to the team
// inbox (the ops worker parses that email, so its subject and
// body are a contract — do not add or remove a line), and the
// bridgeEmailSent second write all live here so the two doors
// can never drift apart.
//
// This module also owns the lookup index the dashboard reads
// instead of scanning the bizauditreq: prefix:
//   bizauditbyemail:{sha256 of the lowercased email}
// holding { ids: [...], updatedAt } with the most recent request
// last, capped at 12 ids. The index is a new key prefix; no
// user: record is ever written here (the Build -284 status lock
// in store.js is untouched by this work).

const crypto = require("crypto");
const store = require("./store");
const { sendEmail } = require("./email");

const TEAM_INBOX = "team@magpielocal.com";
const KEY = (id) => `bizauditreq:${id}`;
const INDEX_CAP = 12;

function sha256(s) {
  return crypto.createHash("sha256").update(String(s)).digest("hex");
}

function clean(v, cap) {
  return String(v == null ? "" : v).trim().slice(0, cap);
}

function bizAuditEmailKey(email) {
  return `bizauditbyemail:${sha256(String(email || "").toLowerCase())}`;
}

// Read-modify-write the index record: append the id if absent,
// keep the most recent last, drop the oldest past the cap.
async function appendBizAuditIndex(key, id) {
  if (!key || !id) return;
  const existing = await store.get(key);
  const ids = existing && Array.isArray(existing.ids) ? existing.ids.filter((x) => typeof x === "string") : [];
  if (!ids.includes(id)) ids.push(id);
  await store.set(key, { ids: ids.slice(-INDEX_CAP), updatedAt: new Date().toISOString() });
}

async function appendBizAuditIndexes(email, id) {
  if (email) await appendBizAuditIndex(bizAuditEmailKey(email), id);
}

// Create one business audit request exactly as the public intake
// has always created it, plus the `source` field and the email
// index record. Returns { id }.
async function createBizAuditRequest({ business, category, city, name, email, website, lane, source } = {}) {
  const recBusiness = clean(business, 120);
  const recCategory = clean(category, 80);
  const recCity = clean(city, 60);
  const recName = clean(name, 80);
  const recEmail = clean(email, 120).toLowerCase();
  const recWebsite = clean(website, 200);
  const recLane = ["creator", "business", "manager", "music"].includes(lane) ? lane : "";
  const id = crypto.randomUUID();
  const token = crypto.randomBytes(24).toString("hex");
  const rec = {
    id,
    business: recBusiness,
    category: recCategory,
    city: recCity,
    name: recName,
    email: recEmail,
    website: recWebsite,
    lane: recLane,
    status: "building",
    tokenHash: sha256(token),
    createdAt: new Date().toISOString(),
    readyAt: null,
    fragment: null,
    source: source === "dashboard" ? "dashboard" : "site",
  };
  await store.set(KEY(id), rec);
  await appendBizAuditIndexes(recEmail, id);
  let bridgeEmailSent = false;
  try {
    const result = await sendEmail({
      to: TEAM_INBOX,
      subject: `Business Creator Audit request ${id}`,
      text: [
        "A business just requested a Local Creator Marketing Audit on magpielocal.com.",
        "The instant-report worker picks the request up from this email.",
        "",
        `Request ID: ${id}`,
        `Business: ${recBusiness}`,
        `Category: ${recCategory}`,
        `City: ${recCity}`,
        `Contact name: ${recName}`,
        `Email: ${recEmail}`,
        `Website: ${recWebsite || "(not given)"}`,
        ...(recLane ? [`Lane: ${recLane}`] : []),
        `Submitted: ${rec.createdAt}`,
        `Write-back token: ${token}`,
        "",
        "When the report is built, POST the fragment to:",
        "https://app.magpielocal.com/.netlify/functions/biz-audit-api/report",
        'with JSON { "id": "<Request ID>", "token": "<Write-back token>", "fragment": "<report HTML fragment>" }.',
      ].join("\n"),
    });
    bridgeEmailSent = !!(result && result.sent);
  } catch (e) {
    console.error("Business audit intake bridge email failed (request saved):", e);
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
// are trimmed and capped, numbers are clamped to non-negative
// integers, and the free-text fields that get rendered as text
// (gap, fixes, basics notes) have HTML tags stripped.
function capStr(v, cap, strip) {
  let s = String(v == null ? "" : v);
  if (strip) s = s.replace(/<[^>]*>/g, "");
  return s.trim().slice(0, cap);
}
function capInt(v) {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
}
function capArr(v, cap) {
  return Array.isArray(v) ? v.slice(0, cap) : [];
}

function sanitizeBizDashData(input) {
  const d = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const mkt = d.market && typeof d.market === "object" && !Array.isArray(d.market)
    ? { found: capInt(d.market.found), verified: capInt(d.market.verified), audience: capInt(d.market.audience) }
    : null;
  const controlNote = capStr(d.controlNote, 600, true);
  return {
    named: capInt(d.named),
    runsOk: capInt(d.runsOk),
    googleFound: capInt(d.googleFound),
    googleSearches: capInt(d.googleSearches),
    winners: capArr(d.winners, 6).map((w) => {
      const o = w && typeof w === "object" ? w : {};
      return { name: capStr(o.name, 120), count: capInt(o.count), of: capInt(o.of) };
    }),
    perQuestion: capArr(d.perQuestion, 12).map((q) => {
      const o = q && typeof q === "object" ? q : {};
      return { prompt: capStr(o.prompt, 200), namedIn: capInt(o.namedIn), runs: capInt(o.runs) };
    }),
    basics: capArr(d.basics, 6).map((b) => {
      const o = b && typeof b === "object" ? b : {};
      return {
        key: capStr(o.key, 60),
        label: capStr(o.label, 120),
        status: o.status === "pass" || o.status === "fix" || o.status === "unknown" ? o.status : "unknown",
        note: capStr(o.note, 600, true),
      };
    }),
    market: mkt,
    gap: capArr(d.gap, 6).map((g) => capStr(g, 600, true)),
    fixes: capArr(d.fixes, 6).map((f) => {
      const o = f && typeof f === "object" ? f : {};
      return { title: capStr(o.title, 200, true), body: capStr(o.body, 600, true) };
    }),
    controlNote: controlNote || null,
  };
}

module.exports = {
  createBizAuditRequest,
  sanitizeBizDashData,
  bizAuditEmailKey,
  appendBizAuditIndex,
  appendBizAuditIndexes,
  sha256,
  TEAM_INBOX,
};
