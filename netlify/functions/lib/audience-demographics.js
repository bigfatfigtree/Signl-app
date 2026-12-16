// The audience demographics lane (Build -350, Jeff, 2026-12-12).
//
// The audience screenshot lane's sibling (Build -327, in
// lib/audience-screenshot.js), pointed at WHO the followers
// are instead of where they live. Instagram connect is gated
// on Meta's review, so until it clears the creator uploads a
// screenshot of her Instagram audience insights screens (the
// age range, gender, and most active times sections). A vision
// read (the same Gemini lane, key conventions and honesty
// outcomes as the -327 lane) extracts what is printed there:
// age-band shares and the gender split as printed percentages,
// and the most active times as PEAK WINDOWS ONLY, because the
// activity chart prints no numbers and this lane never invents
// one. The read sits PENDING on the shot: nothing counts until
// the creator confirms or corrects it in one step.
//
// On confirm, and only on confirm, the confirmed read is stored
// as creator.audienceDemographics with source "screenshot".
// This lane writes NOTHING else: no stated shares, no
// audienceVerification, no platformLocalPct, no cities record.
// The numbers stand as a rough guide to the creator's audience
// mix for businesses, labeled with their source everywhere
// they render, and they go stale on the same 45-day window the
// connected lane uses (VERIFICATION_STALE_DAYS off the confirm
// stamp), after which the creator's surface asks for a fresh
// screenshot.
//
// The image itself is the receipt: bytes live at
// demshot:{userId}:{shotId} (the postfile storage pattern);
// the user record carries shot metadata only, capped at the
// latest DEMOGRAPHIC_SHOT_CAP_350 shots, and a trimmed shot's
// bytes are deleted with it (no orphaned receipts).
const {
  VERIFICATION_STALE_DAYS,
} = require("./audience-markets");
const { parseInsightsImage326 } = require("./campaign-report");
const { parseAudiencePct327 } = require("./audience-screenshot");

const DEMOGRAPHICS_SOURCE_LABEL_350 = "Instagram screenshot";
const DEMOGRAPHIC_SHOT_CAP_350 = 3;
const AGE_BANDS_350 = ["13-17", "18-24", "25-34", "35-44", "45-54", "55-64", "65+"];

// Age-band shares, cleaned for storage: a sparse map from the
// seven canonical bands to the share printed for each. The
// read may answer with a map or with rows of {band, pct};
// either way unknown bands drop, unreadable shares drop, a
// band printed twice keeps the larger share, and a zero share
// is not stored (it carries no information the display needs).
function cleanAgeBands350(input) {
  const out = {};
  const take = (band, pctRaw) => {
    const b = String(band === null || band === undefined ? "" : band).trim();
    if (!AGE_BANDS_350.includes(b)) return;
    const pct = parseAudiencePct327(pctRaw);
    if (pct === null || pct <= 0) return;
    if (typeof out[b] !== "number" || pct > out[b]) out[b] = pct;
  };
  if (Array.isArray(input)) {
    for (const raw of input) {
      if (!raw || typeof raw !== "object") continue;
      take(raw.band !== undefined ? raw.band : raw.range, raw.pct !== undefined ? raw.pct : raw.share);
    }
  } else if (input && typeof input === "object") {
    for (const [band, pct] of Object.entries(input)) take(band, pct);
  }
  return out;
}

// The gender split, cleaned: women and men shares as printed,
// through the same share parser. Kept exactly as printed even
// when the two do not sum to 100 (the screen is the receipt;
// display rounds to whole numbers). Null when neither side
// could be read.
function cleanGender350(input) {
  if (!input || typeof input !== "object") return null;
  const women = parseAudiencePct327(input.women !== undefined ? input.women : input.female);
  const men = parseAudiencePct327(input.men !== undefined ? input.men : input.male);
  if (women === null && men === null) return null;
  if (!(women > 0) && !(men > 0)) return null;
  return { women, men };
}

// One peak-window label pair, cleaned: short trimmed text,
// angle brackets stripped. A window carrying a percentage
// figure is dropped whole: the activity chart prints no
// numbers, so a number here means the read wandered off the
// chart, and this lane never shows an activity number.
function cleanPeakWindow350(raw) {
  if (!raw || typeof raw !== "object") return null;
  const clean = (v) => String(v === null || v === undefined ? "" : v).replace(/[<>]/g, "").trim().slice(0, 24);
  const days = clean(raw.days);
  const hours = clean(raw.hours);
  if (!days && !hours) return null;
  if (days.includes("%") || hours.includes("%")) return null;
  return { days, hours };
}

function cleanPeakWindows350(input) {
  if (!Array.isArray(input)) return [];
  const out = [];
  for (const raw of input) {
    const w = cleanPeakWindow350(raw);
    if (w) out.push(w);
    if (out.length >= 3) break;
  }
  return out;
}

// A whole vision read, cleaned: age bands, gender, peak
// windows. Sections the screen did not show come back empty,
// never estimated.
function cleanDemographicsRead350(raw) {
  if (!raw || typeof raw !== "object") return { ageBands: {}, gender: null, peakWindows: [] };
  return {
    ageBands: cleanAgeBands350(raw.ageBands !== undefined ? raw.ageBands : raw.ageRanges),
    gender: cleanGender350(raw.gender),
    peakWindows: cleanPeakWindows350(raw.peakWindows !== undefined ? raw.peakWindows : raw.mostActiveTimes),
  };
}

function demographicsReadHasData350(read) {
  return !!read && (Object.keys(read.ageBands || {}).length > 0 || !!read.gender || (read.peakWindows || []).length > 0);
}

const AUDIENCE_DEMOGRAPHICS_READ_PROMPT_350 = [
  "This image is a screenshot of a social media account's audience insights screen, the professional dashboard sections that show the followers' age ranges, the gender split, and the times followers are most active.",
  "Read ONLY what is visibly printed on it. For the age ranges section, give each age band (13-17, 18-24, 25-34, 35-44, 45-54, 55-64, 65+) with the percentage printed next to it. For the gender section, give the women and men percentages as printed.",
  "For the most active times section, describe ONLY the peak windows: the days and hours where the activity chart's bars are tallest, as short labels like {\"days\": \"Tue-Thu\", \"hours\": \"6 PM-9 PM\"}. The chart prints no percentages, so return NO percentage for activity, ever.",
  "Percentages stay as printed, decimals included (41.2 means 41.2). If a section is not visible on this screen, leave it empty or null. Never estimate, never infer one figure from another, and never use a different screen's numbers (cities and follower counts are not demographics).",
  "Reply with JSON only, no other text: {\"ageBands\": {\"<band>\": <number>}, \"gender\": {\"women\": <number>, \"men\": <number>} or null, \"peakWindows\": [{\"days\": \"<days>\", \"hours\": \"<hours>\"}]}",
].join(" ");

// The vision read itself. Default lane: Google Gemini
// generateContent with the image inline, the same provider
// family, key conventions and model pin as the -327 lane
// (gemini-3.8-flash; the 2.5 pin 404s on the current project
// key). Tests inject opts.readImpl or stub fetch at the
// boundary. Outcomes mirror the -327 honesty: "ok" when at
// least one of age, gender, or activity was read, "unreadable"
// when the model answered but nothing legible came back,
// "not_configured" with no API key, "unavailable" when the
// call itself failed. A non-ok outcome carries read: null.
async function readAudienceDemographics350(image, opts) {
  const o = opts || {};
  if (typeof o.readImpl === "function") {
    let raw = null;
    try { raw = await o.readImpl(image); } catch (e) { return { status: "unavailable", read: null, reason: "The read failed" }; }
    const read = cleanDemographicsRead350(raw);
    return demographicsReadHasData350(read)
      ? { status: "ok", read, model: o.model || "injected" }
      : { status: "unreadable", read: null, reason: "No audience demographics could be read from that screenshot" };
  }
  const apiKey = o.apiKey !== undefined ? o.apiKey : (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "");
  if (!apiKey) return { status: "not_configured", read: null, reason: "The screenshot read needs GEMINI_API_KEY in the environment" };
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
        contents: [{ parts: [{ text: AUDIENCE_DEMOGRAPHICS_READ_PROMPT_350 }, { inlineData: { mimeType: image.contentType, data: image.dataBase64 } }] }],
        generationConfig: { temperature: 0, responseMimeType: "application/json" },
      }),
    });
  } catch (e) {
    return { status: "unavailable", read: null, reason: "The reading service could not be reached" };
  }
  if (!res || !res.ok) return { status: "unavailable", read: null, reason: `The reading service answered ${res ? res.status : "no response"}`, model };
  let data = null;
  try { data = await res.json(); } catch (e) { data = null; }
  const parts = data && data.candidates && data.candidates[0] && data.candidates[0].content ? data.candidates[0].content.parts : null;
  const text = Array.isArray(parts) ? parts.map((p) => (p && typeof p.text === "string" ? p.text : "")).join("") : "";
  let parsed = null;
  if (text) {
    try { parsed = JSON.parse(text.replace(/```(?:json)?/gi, "").trim()); } catch (e) { parsed = null; }
  }
  if (!parsed || typeof parsed !== "object") return { status: "unavailable", read: null, reason: "The reading service answered without readable numbers", model };
  const read = cleanDemographicsRead350(parsed);
  return demographicsReadHasData350(read)
    ? { status: "ok", read, model }
    : { status: "unreadable", read: null, reason: "No audience demographics could be read from that screenshot", model };
}

// Apply a CONFIRMED demographics read to the creator's record
// (mutates and returns a summary). The confirm route is the
// only caller: unconfirmed reads never reach this function.
// Writes creator.audienceDemographics and nothing else on the
// record: the stated shares, the cities breakdown, the
// connected verification, and the per-platform rates are all
// byte-identical before and after.
function applyAudienceDemographics350(user, confirmed, opts) {
  const o = opts || {};
  const ts = o.at || new Date().toISOString();
  const c = user.creator;
  const ageBands = cleanAgeBands350(confirmed && confirmed.ageBands);
  const gender = cleanGender350(confirmed && confirmed.gender);
  const peakWindows = cleanPeakWindows350(confirmed && confirmed.peakWindows);
  c.audienceDemographics = {
    source: "screenshot",
    platform: "instagram",
    capturedAt: o.capturedAt || null,
    confirmedAt: ts,
    shotId: o.shotId || null,
    ageBands,
    gender,
    peakWindows,
  };
  return {
    bands: Object.keys(ageBands).length,
    hasGender: !!gender,
    windows: peakWindows.length,
  };
}


// Build -431: apply a CONNECTED demographics read (Instagram's
// own measured gender/age numbers, fetched by
// platform-connect's fetchInstagramAudienceDemographics) to
// the creator's record. Mutates and returns a small summary,
// or null when the read carries nothing usable (nothing is
// written then). Writes creator.audienceDemographics and
// NOTHING else on the record. confirmedAt is set because, for
// the connect lane, the provider's own measured numbers ARE
// the confirmation: there is no screenshot and no creator
// confirm step behind them, and confirmedAt is the freshness
// stamp the existing 45-day staleness window
// (VERIFICATION_STALE_DAYS) reads. publicDemographics350 stays
// the only outward surface. Peak windows are not something the
// Graph demographics read carries, so a previous record's
// peak windows (e.g. from a confirmed screenshot) survive.
function applyConnectedDemographics431(user, read, opts) {
  const o = opts || {};
  const ts = o.at || new Date().toISOString();
  const c = user.creator;
  const ageBands = cleanAgeBands350(read && read.ageBands);
  const gender = cleanGender350(read && read.gender);
  if (!Object.keys(ageBands).length && !gender) return null;
  const prev = c.audienceDemographics && typeof c.audienceDemographics === "object" ? c.audienceDemographics : null;
  const prevWindows = prev ? cleanPeakWindows350(prev.peakWindows) : [];
  c.audienceDemographics = {
    source: "instagram",
    platform: "instagram",
    capturedAt: ts,
    confirmedAt: ts,
    shotId: null,
    ageBands,
    gender,
    peakWindows: prevWindows,
  };
  return {
    bands: Object.keys(ageBands).length,
    hasGender: !!gender,
  };
}

// The freshness state of the confirmed demographics, on the
// same VERIFICATION_STALE_DAYS (45) window off the confirm
// stamp as the cities lane: "none" until a screenshot is
// confirmed; stale only tells the creator's surface to ask
// for a fresh screenshot, the numbers stand either way.
function audienceDemographicsState350(user, nowMs) {
  const rec = user && user.creator ? user.creator.audienceDemographics : null;
  if (!rec || typeof rec !== "object" || !rec.confirmedAt) return "none";
  const at = Date.parse(rec.confirmedAt);
  if (Number.isFinite(at) && typeof nowMs === "number" && nowMs - at > VERIFICATION_STALE_DAYS * 86400000) return "stale";
  return "fresh";
}

// The business-safe projection of the confirmed record: age
// bands strongest first, the headline band, the gender split,
// the peak windows, and the freshness state. No storage keys,
// no image bytes, no shot internals. Null when no confirmed
// record exists, so surfaces render nothing at all rather
// than an empty card.
function publicDemographics350(record, nowMs) {
  if (!record || typeof record !== "object" || !record.confirmedAt) return null;
  const ageBands = AGE_BANDS_350
    .filter((band) => typeof (record.ageBands || {})[band] === "number")
    .map((band) => ({ band, pct: record.ageBands[band] }))
    .sort((a, b) => b.pct - a.pct);
  const gender = record.gender && typeof record.gender === "object"
    ? {
        women: typeof record.gender.women === "number" ? record.gender.women : null,
        men: typeof record.gender.men === "number" ? record.gender.men : null,
      }
    : null;
  const peakWindows = cleanPeakWindows350(record.peakWindows);
  if (!ageBands.length && !gender && !peakWindows.length) return null;
  const at = Date.parse(record.confirmedAt);
  const stale = Number.isFinite(at) && typeof nowMs === "number" && nowMs - at > VERIFICATION_STALE_DAYS * 86400000;
  return {
    ageBands,
    topAgeBand: ageBands.length ? ageBands[0] : null,
    gender: gender && (gender.women !== null || gender.men !== null) ? gender : null,
    peakWindows,
    confirmedAt: record.confirmedAt,
    stale: !!stale,
  };
}

// The shot metadata as the API may show it: no storage key,
// no image bytes, just the read and its state (the -327
// publicAudShot327 discipline).
function publicDemShot350(shot) {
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
    confirmedAgeBands: shot.confirmedAgeBands || null,
    confirmedGender: shot.confirmedGender || null,
    confirmedPeakWindows: shot.confirmedPeakWindows || null,
  };
}

module.exports = {
  DEMOGRAPHICS_SOURCE_LABEL_350,
  DEMOGRAPHIC_SHOT_CAP_350,
  AGE_BANDS_350,
  cleanAgeBands350,
  cleanGender350,
  cleanPeakWindows350,
  cleanDemographicsRead350,
  demographicsReadHasData350,
  readAudienceDemographics350,
  applyAudienceDemographics350,
  applyConnectedDemographics431,
  audienceDemographicsState350,
  publicDemographics350,
  publicDemShot350,
  // The image wire shape is the post bridge's own validator,
  // re-exported so the router has one require for the lane.
  parseInsightsImage326,
};
