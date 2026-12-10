// Local Creator Marketing Audit (business audit) — instant report
// pipe (Jeff, 2026-12-10, Build -312). The business twin of
// audit-api.js, same architecture and rules, deliberately standalone
// and NOT routed through lib/router.js.
//
// The marketing site's business audit page
// (magpielocal.com/business-audit) dual-posts each request here the
// moment a business submits, so the full report can be generated and
// shown on the post-submit screen in the same session.
//
// Flow:
//   POST /intake   { business, category, city, name, email, website, hp }
//     Stores bizauditreq:{id} { status: "building" } and emails the
//     request, with a one-time write-back token, to the team inbox.
//     The business audit worker (a scheduled job on the ops side)
//     reads that email, runs the audit, and posts the finished
//     report back. Returns { ok: true, id } — the page polls
//     /status with the id.
//   GET  /status?id=    -> { status: "building" | "ready" }
//   GET  /fragment?id=  -> { status, html } report fragment for the
//     page to render in place on the post-submit screen.
//   GET  /report?id=    -> the full standalone report page (the link
//     the delivery email's "See your audit" button points at).
//     While building, serves an honest building page that refreshes
//     itself; the URL never changes.
//   POST /report   { id, token, fragment }
//     The worker's write-back. The token is stored only as a SHA-256
//     hash on the record; a wrong token writes nothing. A successful
//     post CONSUMES the token (its hash is deleted), so an ordinary
//     write-back is one-shot.
//   POST /regen    { id, email }
//     Regeneration (Build -314): re-issues a record's write-back
//     credential so a report can be posted again (e.g. a redesigned
//     fragment) without weakening the one-shot model above. Proof:
//     the caller must know the record's own contact email (the
//     address the request was submitted under), compared as hashes.
//     A fresh token is minted and delivered ONLY through the same
//     trusted channel as intake — a bridge email to the team inbox —
//     never in the HTTP response and never logged. The record's
//     status and current fragment are untouched, so the existing
//     report keeps serving until the regenerated fragment posts
//     (and that post consumes the new token like any other).
//     Bounded: at most 5 regenerations per record, at least 60
//     seconds apart. Every issuance is an auditable event on the
//     record (regenCount, lastRegenAt, regenLog).
//
// Privacy: report URLs carry an unguessable id and are noindexed;
// nothing here lists or exposes other businesses' audits. Market
// figures in reports come from public market data only — nothing in
// this pipe reads or exposes Magpie roster data.

const crypto = require("crypto");
const store = require("./lib/store");
const { sendEmail } = require("./lib/email");

const SITE_ORIGINS = ["https://magpielocal.com", "https://www.magpielocal.com"];
const TEAM_INBOX = "team@magpielocal.com";
const KEY = (id) => `bizauditreq:${id}`;
const MAX_FRAGMENT = 240000;
const MAX_REGENS = 5;
const REGEN_MIN_INTERVAL_MS = 60000;

function cors(event) {
  const origin = (event.headers && (event.headers.origin || event.headers.Origin)) || "";
  const allow = SITE_ORIGINS.indexOf(origin) > -1 ? origin : SITE_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  };
}

function json(statusCode, obj, headers) {
  return {
    statusCode,
    headers: Object.assign({ "Content-Type": "application/json" }, headers || {}),
    body: JSON.stringify(obj),
  };
}

function sha256(s) {
  return crypto.createHash("sha256").update(String(s)).digest("hex");
}

function clean(v, cap) {
  return String(v == null ? "" : v).trim().slice(0, cap);
}

function parseBody(event) {
  if (!event.body) return {};
  const raw = event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return {};
  }
}

function shell(title, inner) {
  return [
    "<!DOCTYPE html>",
    '<html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="robots" content="noindex, nofollow">',
    `<title>${title}</title>`,
    "<style>body{margin:0;background:#faf7f2;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#101418}",
    ".wrap{max-width:680px;margin:0 auto;padding:28px 18px 48px}",
    ".brand{font-size:22px;font-weight:800;letter-spacing:-.01em;margin:6px 0 18px}",
    ".brand span{background:linear-gradient(90deg,#019bfc,#00d084);-webkit-background-clip:text;background-clip:text;color:transparent}",
    "</style></head><body>",
    `<div class="wrap"><div class="brand">Magpie<span>.</span></div>`,
    inner,
    "</div></body></html>",
  ].join("\n");
}

async function handleIntake(event, headers) {
  const b = parseBody(event);
  if (clean(b.hp, 10)) return json(200, { ok: true }, headers); // honeypot: pretend success, store nothing
  const business = clean(b.business, 120);
  const category = clean(b.category, 80);
  const city = clean(b.city, 60);
  const name = clean(b.name, 80);
  const email = clean(b.email, 120).toLowerCase();
  const website = clean(b.website, 200);
  if (!business || !category || !city || !name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json(400, { error: "Missing or invalid fields" }, headers);
  }
  const id = crypto.randomUUID();
  const token = crypto.randomBytes(24).toString("hex");
  const rec = {
    id,
    business,
    category,
    city,
    name,
    email,
    website,
    status: "building",
    tokenHash: sha256(token),
    createdAt: new Date().toISOString(),
    readyAt: null,
    fragment: null,
  };
  await store.set(KEY(id), rec);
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
        `Business: ${business}`,
        `Category: ${category}`,
        `City: ${city}`,
        `Contact name: ${name}`,
        `Email: ${email}`,
        `Website: ${website || "(not given)"}`,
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
  return json(200, { ok: true, id }, headers);
}

async function handleReportPost(event, headers) {
  const b = parseBody(event);
  const id = clean(b.id, 40);
  const token = clean(b.token, 80);
  const fragment = typeof b.fragment === "string" ? b.fragment : "";
  if (!id || !token || !fragment) return json(400, { error: "Missing id, token or fragment" }, headers);
  if (fragment.length > MAX_FRAGMENT) return json(413, { error: "Fragment too large" }, headers);
  const rec = await store.get(KEY(id));
  if (!rec) return json(404, { error: "Unknown request" }, headers);
  const given = Buffer.from(sha256(token), "hex");
  const expected = Buffer.from(String(rec.tokenHash || ""), "hex");
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    return json(401, { error: "Bad token" }, headers);
  }
  const updated = Object.assign({}, rec, {
    status: "ready",
    fragment,
    readyAt: new Date().toISOString(),
  });
  delete updated.tokenHash;
  await store.set(KEY(id), updated);
  return json(200, { ok: true, id, status: "ready" }, headers);
}

async function handleRegen(event, headers) {
  const b = parseBody(event);
  const id = clean(b.id, 40);
  const email = clean(b.email, 120).toLowerCase();
  if (!id || !email) return json(400, { error: "Missing id or email" }, headers);
  const rec = await store.get(KEY(id));
  if (!rec) return json(404, { error: "Unknown request" }, headers);
  // Proof: knowledge of the record's own contact email, compared as
  // SHA-256 hashes so the check is constant-time and the stored
  // record never has to hold a second credential for it.
  const givenHash = Buffer.from(sha256(email), "hex");
  const recordHash = Buffer.from(sha256(String(rec.email || "").toLowerCase()), "hex");
  if (!crypto.timingSafeEqual(givenHash, recordHash)) {
    return json(403, { error: "Email does not match this request" }, headers);
  }
  const regenCount = rec.regenCount || 0;
  if (regenCount >= MAX_REGENS) {
    return json(429, { error: "Regeneration limit reached for this request" }, headers);
  }
  const lastRegenMs = rec.lastRegenAt ? Date.parse(rec.lastRegenAt) : 0;
  if (lastRegenMs && Date.now() - lastRegenMs < REGEN_MIN_INTERVAL_MS) {
    return json(429, { error: "A regeneration was issued moments ago; check the team inbox" }, headers);
  }
  const token = crypto.randomBytes(24).toString("hex");
  const now = new Date().toISOString();
  const regenLog = (Array.isArray(rec.regenLog) ? rec.regenLog : []).concat(now).slice(-20);
  // Status and fragment are deliberately NOT touched: the current
  // report keeps serving while the regeneration is outstanding, and
  // the fresh token replaces any earlier one (single outstanding
  // credential, the same posture as a fresh intake).
  await store.set(KEY(id), Object.assign({}, rec, {
    tokenHash: sha256(token),
    regenCount: regenCount + 1,
    lastRegenAt: now,
    regenLog,
  }));
  let bridgeEmailSent = false;
  try {
    const result = await sendEmail({
      to: TEAM_INBOX,
      subject: `Business Creator Audit REGENERATION ${regenCount + 1} for request ${id}`,
      text: [
        "A regeneration was issued for an existing Local Creator Marketing Audit request.",
        "This is NOT a new request: do not re-run the audit and do not resend the delivery email unless asked.",
        "Post the regenerated report fragment with the write-back token below; it supersedes any earlier token for this request.",
        "",
        `Request ID: ${id}`,
        `Business: ${rec.business}`,
        `Category: ${rec.category}`,
        `City: ${rec.city}`,
        `Contact name: ${rec.name}`,
        `Email: ${rec.email}`,
        `Website: ${rec.website || "(not given)"}`,
        `Regeneration: ${regenCount + 1} of ${MAX_REGENS}`,
        `Issued: ${now}`,
        `Write-back token: ${token}`,
        "",
        "POST the fragment to:",
        "https://app.magpielocal.com/.netlify/functions/biz-audit-api/report",
        'with JSON { "id": "<Request ID>", "token": "<Write-back token>", "fragment": "<report HTML fragment>" }.',
      ].join("\n"),
    });
    bridgeEmailSent = !!(result && result.sent);
  } catch (e) {
    console.error("Business audit regen bridge email failed (token stored):", e);
  }
  // The token itself is never returned here; delivery is the bridge
  // email above, exactly as at intake.
  return json(200, { ok: true, id, regenCount: regenCount + 1, bridgeEmailSent }, headers);
}

exports.handler = async (event) => {
  const headers = cors(event);
  const method = (event.httpMethod || "GET").toUpperCase();
  const path = String(event.path || "");
  const tail = path.replace(/^.*\/biz-audit-api\/?/, "").split("?")[0];
  const qs = event.queryStringParameters || {};
  try {
    if (method === "OPTIONS") return { statusCode: 204, headers, body: "" };

    if (tail === "intake" && method === "POST") return await handleIntake(event, headers);

    if (tail === "report" && method === "POST") return await handleReportPost(event, headers);

    if (tail === "regen" && method === "POST") return await handleRegen(event, headers);

    if ((tail === "status" || tail === "fragment" || tail === "report") && method === "GET") {
      const id = clean(qs.id, 40);
      if (!id) return json(400, { error: "Missing id" }, headers);
      const rec = await store.get(KEY(id));
      if (!rec) {
        if (tail === "report") {
          return {
            statusCode: 404,
            headers: Object.assign({ "Content-Type": "text/html; charset=utf-8" }, headers),
            body: shell("Audit not found | Magpie", "<h1>We cannot find that audit.</h1><p>The link may be incomplete. Request a fresh audit any time at magpielocal.com/business-audit.</p>"),
          };
        }
        return json(404, { error: "Unknown request" }, headers);
      }
      if (tail === "status") return json(200, { status: rec.status }, headers);
      if (tail === "fragment") {
        return json(200, { status: rec.status, html: rec.status === "ready" ? rec.fragment || "" : "" }, headers);
      }
      // tail === "report": the standalone page.
      if (rec.status === "ready" && rec.fragment) {
        return {
          statusCode: 200,
          headers: Object.assign({ "Content-Type": "text/html; charset=utf-8" }, headers),
          body: shell("Your Local Creator Marketing Audit | Magpie", rec.fragment),
        };
      }
      return {
        statusCode: 200,
        headers: Object.assign({ "Content-Type": "text/html; charset=utf-8", "Refresh": "20" }, headers),
        body: shell(
          "Your audit is building | Magpie",
          "<h1>Your audit is building.</h1><p>We are running your searches and prompts right now. This page refreshes itself, and your full report will appear here, usually within a few minutes. We will also email you the moment it is ready.</p>"
        ),
      };
    }

    return json(404, { error: "Not found" }, headers);
  } catch (e) {
    console.error("Business audit API error:", e);
    return json(500, { error: "Something went wrong on our side. Please try again." }, headers);
  }
};
