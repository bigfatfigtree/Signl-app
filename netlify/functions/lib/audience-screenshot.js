// The audience screenshot lane (Build -327, Jeff, 2026-12-11).
//
// The post bridge's twin, pointed at the creator's audience
// instead of one post's numbers. Instagram connect is gated on
// Meta's review, so until it clears the creator uploads ONE
// screenshot of her Instagram professional dashboard audience
// page (the screen that lists her followers' top cities with
// their shares). A vision read (the same Gemini lane, key
// conventions and honesty outcomes as the -326 post bridge in
// lib/campaign-report.js) extracts the city rows and the total
// follower count when the screen shows one. The read sits
// PENDING on the shot: nothing counts, no stated share moves,
// until the creator confirms or corrects the rows in one step.
//
// On confirm, and only on confirm:
//   - the confirmed city rows are stored as the creator's
//     audience breakdown of record, creator.audienceScreenshot,
//     with source "screenshot" and the capture/confirm stamps;
//   - the cities are summed into Magpie markets through the
//     SAME city table the connected lane uses (MARKETS[].cities,
//     the mapping behind summarizeAudienceCities in
//     lib/platform-connect.js), and the resulting per-market
//     shares become the creator's stated shares: the home
//     market's share lands in localAudiencePct with
//     localAudienceSource "Instagram screenshot", and other
//     markets merge into audienceMarkets (an existing entry
//     keeps its switch; a market the screenshot introduces is
//     stored with its switch OFF, the Build -160 rule for
//     surface-created declarations, until the creator flips it
//     on under the travel acknowledgement);
//   - nothing is blended: the connected lane's
//     audienceVerification record is never touched here, the
//     per-platform rates (platformLocalPct) are never touched,
//     and a later hand edit in Profile re-labels the headline
//     share Self-reported exactly as it does today.
//
// The image itself is the receipt: bytes live at
// audshot:{userId}:{shotId} (the postfile storage pattern);
// the user record carries shot metadata only, capped at the
// latest AUDIENCE_SHOT_CAP_327 shots, and a trimmed shot's
// bytes are deleted with it (no orphaned receipts).
//
// Freshness mirrors the connected lane: the connected check
// goes stale at VERIFICATION_STALE_DAYS (45) and its Verified
// label comes off; here audienceScreenshotState327 reports
// the same 45-day window off the confirm stamp, and the
// creator's surface says so and asks for a fresh screenshot.
// The confirmed numbers themselves stand until replaced, the
// same way stated shares stand when a verification goes stale.
const { MARKETS } = require("./markets");
const {
  canonicalMarketName,
  normalizeAudienceMarkets,
  storedAudienceMarkets,
  VERIFICATION_STALE_DAYS,
} = require("./audience-markets");
const { parseInsightsImage326, parseReadNumber326 } = require("./campaign-report");

const AUDIENCE_SOURCE_LABEL_327 = "Instagram screenshot";
const AUDIENCE_SHOT_CAP_327 = 3;
const AUDIENCE_CITY_CAP_327 = 25;

function round1(n) {
  return Math.round(n * 10) / 10;
}

// One audience share off a vision read or a confirm body: a
// number, a plain string ("41.2"), or a percent string
// ("41.2%"). Shares are percentages, so the honest range is
// 0 to 100 with one decimal kept. Anything else is null,
// never a guess: the read leaves blank what it cannot see
// clearly, and a confirm row with an unreadable share drops
// out instead of landing as a number.
function parseAudiencePct327(v) {
  let n = null;
  if (typeof v === "number") {
    n = v;
  } else if (typeof v === "string") {
    const s = v.trim().replace(/,/g, "").replace(/%$/, "").trim();
    if (!s) return null;
    if (!/^\d+(?:\.\d+)?$/.test(s)) return null;
    n = Number(s);
  }
  if (n === null || !Number.isFinite(n) || n < 0 || n > 100) return null;
  return round1(n);
}

// City rows, cleaned for storage: a name (trimmed, capped,
// HTML-ish junk stripped of angle brackets) and a readable
// share. Rows without either drop out. Duplicates of the same
// city (case-insensitive) keep the largest share, the same
// rule normalizeAudienceMarkets applies to markets. Order is
// strongest first, capped at AUDIENCE_CITY_CAP_327 rows.
function cleanAudienceCities327(input) {
  if (!Array.isArray(input)) return [];
  const byCity = new Map();
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const city = String(raw.city === null || raw.city === undefined ? "" : raw.city)
      .replace(/[<>]/g, "").trim().slice(0, 60);
    if (!city) continue;
    const pct = parseAudiencePct327(raw.pct);
    if (pct === null || pct <= 0) continue;
    const key = city.toLowerCase();
    const prev = byCity.get(key);
    if (!prev || pct > prev.pct) byCity.set(key, { city, pct });
  }
  return [...byCity.values()]
    .sort((a, b) => (b.pct - a.pct) || (a.city < b.city ? -1 : 1))
    .slice(0, AUDIENCE_CITY_CAP_327);
}

// A whole vision read, cleaned: the city rows plus the total
// follower count when the screen showed one (an integer under
// the same 2e9 ceiling the post bridge enforces, through
// parseReadNumber326; absent or junk reads as null).
function cleanAudienceRead327(raw) {
  if (!raw || typeof raw !== "object") return { totalFollowers: null, cities: [] };
  return {
    totalFollowers: parseReadNumber326(raw.totalFollowers),
    cities: cleanAudienceCities327(raw.cities),
  };
}

const AUDIENCE_READ_PROMPT_327 = [
  "This image is a screenshot of a social media account's audience or followers insights screen, the professional dashboard page that shows where the account's followers live.",
  "Read ONLY what is visibly printed on it: the total follower count if the screen shows one, and the top cities list, each city with the percentage of followers shown next to it.",
  "Expand abbreviated follower counts into full integers: 12.4K means 12400, 1.2M means 1200000. Percentages stay as printed, decimals included (41.2 means 41.2).",
  "If the follower count is not clearly visible, answer null for it. If a city's percentage is not clearly visible next to that city, leave that city out. Never estimate, never infer one figure from another, and never use a different screen's numbers (reach, accounts engaged, age or gender splits are not cities).",
  "Reply with JSON only, no other text: {\"totalFollowers\": <integer or null>, \"cities\": [{\"city\": \"<city name as printed>\", \"pct\": <number>}]}",
].join(" ");

// The vision read itself. Default lane: Google Gemini
// generateContent with the image inline, the same provider
// family, key conventions and model pin as the post bridge's
// readInsightsScreenshot326 (gemini-3.8-flash; the 2.5 pin
// 404s on the current project key). Tests inject
// opts.readImpl or stub fetch at the boundary. Outcomes mirror
// the post bridge's honesty: "ok" with at least one city row
// read, "unreadable" when the model answered but no city was
// legible, "not_configured" with no API key, "unavailable"
// when the call itself failed. A non-ok outcome carries
// read: null; nothing downstream may count it.
async function readAudienceScreenshot327(image, opts) {
  const o = opts || {};
  if (typeof o.readImpl === "function") {
    let raw = null;
    try { raw = await o.readImpl(image); } catch (e) { return { status: "unavailable", read: null, reason: "The read failed" }; }
    const read = cleanAudienceRead327(raw);
    return read.cities.length
      ? { status: "ok", read, model: o.model || "injected" }
      : { status: "unreadable", read: null, reason: "No audience cities could be read from that screenshot" };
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
        contents: [{ parts: [{ text: AUDIENCE_READ_PROMPT_327 }, { inlineData: { mimeType: image.contentType, data: image.dataBase64 } }] }],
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
  const read = cleanAudienceRead327(parsed);
  return read.cities.length
    ? { status: "ok", read, model }
    : { status: "unreadable", read: null, reason: "No audience cities could be read from that screenshot", model };
}

// Sum read city PERCENTAGES into per-market shares. The
// connected lane's summarizeAudienceCities does this from
// Graph counts; the screenshot already carries percentages,
// so the same city table (each market's typed city list in
// markets.js; the part before the comma, case-insensitive; a
// city claimed by two lists goes to the first market in
// MARKETS order) sums the shares directly. Cities in no list
// are "elsewhere", along with whatever share of the audience
// the top-cities screen never showed: elsewherePct is
// arithmetic on the read rows, never a claim.
function summarizeAudienceCitiesPct327(cities) {
  const byCity = new Map();
  for (const m of MARKETS) {
    for (const city of m.cities || []) {
      const key = String(city).trim().toLowerCase();
      if (!byCity.has(key)) byCity.set(key, m.name);
    }
  }
  const perMarket = {};
  let shown = 0;
  for (const row of cleanAudienceCities327(cities)) {
    shown += row.pct;
    const cityKey = String(row.city).split(",")[0].trim().toLowerCase();
    const market = byCity.get(cityKey);
    if (market) perMarket[market] = round1((perMarket[market] || 0) + row.pct);
  }
  return {
    perMarket,
    shownPct: round1(shown),
    elsewherePct: Math.max(0, round1(100 - shown)),
  };
}

// Apply a CONFIRMED audience read to the creator's record
// (mutates and returns a summary). The confirm route is the
// only caller: unconfirmed reads never reach this function.
// Writes, in order:
//   creator.audienceScreenshot: the breakdown of record
//     { source: "screenshot", platform: "instagram",
//       capturedAt, confirmedAt, shotId, cities (as confirmed),
//       perMarket, elsewherePct, totalFollowers }.
//   the home market's share (when the screenshot's cities
//     reach it) into creator.localAudiencePct, labeled
//     localAudienceSource "Instagram screenshot" and dated
//     localAudienceAsOf, exactly the fields a profile save
//     stamps for a typed share;
//   every other market the screenshot reaches into
//     creator.audienceMarkets, merged through
//     normalizeAudienceMarkets: an existing entry's pct is
//     refreshed and its switch rides along untouched; a new
//     market is stored with active: false (Build -160).
// Markets the screenshot does not reach keep whatever the
// creator already had: a top-cities screen shows only the
// top of the list, and absence from it is not a zero.
function applyAudienceScreenshot327(user, confirmed, opts) {
  const o = opts || {};
  const ts = o.at || new Date().toISOString();
  const c = user.creator;
  const cities = cleanAudienceCities327(confirmed && confirmed.cities);
  const totalFollowers = parseReadNumber326(confirmed && confirmed.totalFollowers);
  const summary = summarizeAudienceCitiesPct327(cities);
  const home = canonicalMarketName(user.market);
  c.audienceScreenshot = {
    source: "screenshot",
    platform: "instagram",
    capturedAt: o.capturedAt || null,
    confirmedAt: ts,
    shotId: o.shotId || null,
    cities,
    perMarket: summary.perMarket,
    elsewherePct: summary.elsewherePct,
    totalFollowers,
  };
  let homeApplied = false;
  if (home && typeof summary.perMarket[home] === "number") {
    c.localAudiencePct = summary.perMarket[home];
    c.localAudienceSource = AUDIENCE_SOURCE_LABEL_327;
    c.localAudienceAsOf = ts.slice(0, 10);
    homeApplied = true;
  }
  const existing = storedAudienceMarkets(user);
  const byMarket = new Map(existing.map((e) => [e.market, e]));
  let marketsTouched = false;
  for (const [market, pct] of Object.entries(summary.perMarket)) {
    if (home && market === home) continue;
    const prev = byMarket.get(market);
    if (prev) {
      const next = { market, pct };
      if (typeof prev.active === "boolean") next.active = prev.active;
      byMarket.set(market, next);
    } else {
      byMarket.set(market, { market, pct, active: false });
    }
    marketsTouched = true;
  }
  if (marketsTouched) {
    c.audienceMarkets = normalizeAudienceMarkets([...byMarket.values()], user.market);
    c.audienceMarketsAsOf = ts.slice(0, 10);
  }
  return { perMarket: summary.perMarket, elsewherePct: summary.elsewherePct, homeApplied, marketsTouched };
}

// The freshness state of the confirmed breakdown, mirroring
// verificationStatusOf's window for the connected lane: the
// same VERIFICATION_STALE_DAYS (45) off the confirm stamp.
// "none" until a screenshot is confirmed; the numbers stand
// either way, stale only tells the creator's surface to ask
// for a fresh screenshot.
function audienceScreenshotState327(user, nowMs) {
  const rec = user && user.creator ? user.creator.audienceScreenshot : null;
  if (!rec || typeof rec !== "object" || !rec.confirmedAt) return "none";
  const at = Date.parse(rec.confirmedAt);
  if (Number.isFinite(at) && typeof nowMs === "number" && nowMs - at > VERIFICATION_STALE_DAYS * 86400000) return "stale";
  return "fresh";
}

// The shot metadata as the API may show it: no storage key,
// no image bytes, just the read and its state (the post
// bridge's publicShot326 discipline).
function publicAudShot327(shot) {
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
    confirmedCities: shot.confirmedCities || null,
    confirmedTotalFollowers: typeof shot.confirmedTotalFollowers === "number" ? shot.confirmedTotalFollowers : null,
  };
}

module.exports = {
  AUDIENCE_SOURCE_LABEL_327,
  AUDIENCE_SHOT_CAP_327,
  AUDIENCE_CITY_CAP_327,
  parseAudiencePct327,
  cleanAudienceCities327,
  cleanAudienceRead327,
  readAudienceScreenshot327,
  summarizeAudienceCitiesPct327,
  applyAudienceScreenshot327,
  audienceScreenshotState327,
  publicAudShot327,
  // The image wire shape is the post bridge's own validator,
  // re-exported so the router has one require for the lane.
  parseInsightsImage326,
};
