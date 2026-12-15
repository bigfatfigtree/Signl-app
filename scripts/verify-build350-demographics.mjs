#!/usr/bin/env node
// verify-build350-demographics.mjs — Build -350: the audience
// demographics lane (Jeff, 2026-12-12). The -327 screenshot
// lane's sibling for WHO the followers are: the creator uploads
// a screenshot of her Instagram audience page's age range,
// gender, and most active times sections; a vision read
// extracts the age-band shares and gender split as printed
// percentages, and the most active times as peak windows only
// (the activity chart prints no numbers, and none are ever
// shown); the read sits PENDING until she confirms or corrects
// it; only then does it land as creator.audienceDemographics,
// touching nothing else on the record. Businesses see a
// minimal strip on the creator's profile (headline age band,
// gender split, peak window), the full breakdown one tap down
// and on the campaign report, labeled "From their Instagram
// audience" as a rough guide.
//
// Proven here:
//   A. Source pins: the lib lane, both /me routes, the
//      publicUser storage-key strip, the publicCreator
//      projection, the client panel + strip wiring, the
//      campaign report model + card, the stamp.
//   B. Lib units: age-band / gender / peak-window cleaners
//      (a window carrying a % is dropped), the read outcomes
//      via an injected reader (ok / unreadable / unavailable /
//      not_configured), apply writing ONLY audienceDemographics
//      (stated shares, cities record, verification, platform
//      rates byte-identical), the 45-day freshness state, the
//      projection shape.
//   C. Behavioral (fixture store, Gemini stubbed at the fetch
//      boundary): the known fixture (scripts/fixtures/
//      demographics-known-350.png: 25-34 at 41.2 the headline
//      band, 68% women / 32% men, peak Tue-Thu 6 PM-9 PM)
//      uploads and reads back exactly; BEFORE the confirm no
//      demographics record exists and the card projection is
//      null (the gate); the confirm, with 25-34 corrected
//      41.2 to 40.0, lands the record and nothing else moves;
//      a second confirm is refused; a blank fixture reads
//      unreadable and can never be confirmed; a garbage upload
//      is refused; a business is refused; another creator
//      cannot confirm Maya's shot; with no Gemini key the shot
//      is stored as a receipt with no read; the 3-shot cap
//      trims metadata AND deletes the trimmed receipt; the
//      campaign report model carries the strip.
// Run: node scripts/verify-build350-demographics.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build350-demographics-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!350a";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
process.env.GEMINI_API_KEY = "test-key-demographics";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const dem = require("../netlify/functions/lib/audience-demographics.js");
const cr = require("../netlify/functions/lib/campaign-report.js");
const { handler } = require("../netlify/functions/api.js");
const root = process.cwd();

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

const BANDS = { "13-17": 4.1, "18-24": 22.6, "25-34": 41.2, "35-44": 18.9, "45-54": 8.4, "55-64": 3.2, "65+": 1.6 };
const GENDER = { women: 68, men: 32 };
const WINDOWS = [{ days: "Tue-Thu", hours: "6 PM-9 PM" }];
const knownB64 = fs.readFileSync(path.join(root, "scripts/fixtures/demographics-known-350.png")).toString("base64");
const blankB64 = fs.readFileSync(path.join(root, "scripts/fixtures/demographics-blank-350.png")).toString("base64");
const knownDataUrl = `data:image/png;base64,${knownB64}`;
const blankDataUrl = `data:image/png;base64,${blankB64}`;

// --- A: source pins -------------------------------------------
console.log("== A: source pins ==");
const routerSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
const libSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/audience-demographics.js"), "utf8");
const reportSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/campaign-report.js"), "utf8");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
const buildSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/build.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
check("lib: the demographics lane is exported",
  libSrc.includes("async function readAudienceDemographics350")
  && libSrc.includes("function applyAudienceDemographics350")
  && libSrc.includes("function publicDemographics350")
  && libSrc.includes("function publicDemShot350")
  && libSrc.includes("function audienceDemographicsState350"));
check("lib: the read rides the Gemini lane and never scrapes a platform",
  libSrc.includes("generativelanguage.googleapis.com")
  && libSrc.includes("gemini-3.8-flash")
  && !/api\.instagram\.com|graph\.facebook\.com|api16-normal|musical\.ly/.test(libSrc));
check("lib: the prompt forbids an activity percentage (the chart prints none)",
  libSrc.includes("return NO percentage for activity, ever"));
check("router: upload + confirm routes under /me, creator-gated, demshot storage",
  routerSrc.includes('seg[1] === "audience-demographics" && method === "POST"')
  && routerSrc.includes('seg[2] === "confirm"')
  && routerSrc.includes("applyAudienceDemographics350")
  && routerSrc.includes("demshot:"));
check("router: publicUser strips the demographics shot storage key",
  routerSrc.includes("demographicShots: rest.creator.demographicShots.map"));
check("router: publicCreator carries the projected demographics, sanitized shots",
  routerSrc.includes("audienceDemographics: audienceDemographics350.publicDemographics350")
  && routerSrc.includes("demographicShots: (Array.isArray(u.creator.demographicShots)"));
check("client: creator panel (upload, confirm card) mounted beside the cities panel",
  appJs.includes("audienceDemographicsPanel350") && appJs.includes("uploadAudienceDemographics350")
  && appJs.includes("confirmAudienceDemographics350")
  && (appJs.match(/audienceShotPanel327\(\) \+ audienceDemographicsPanel350\(\)/g) || []).length === 2);
check("client: the strip renderer feeds the profile builder, source + rough-guide lines verbatim",
  appJs.includes("demographicsStripHtml(c.audienceDemographics, c.userId)")
  && appJs.includes("From their Instagram audience")
  && appJs.includes("treat it as a guide, not a measurement of their TikTok or YouTube audiences")
  && appJs.includes("function demographicsProjection350"));
check("client: the strip uses no pill buttons (Jeff's design law)",
  !appJs.slice(appJs.indexOf("function demographicsStripHtml"), appJs.indexOf("function toggleDemographics350")).includes("pill"));
check("report: the model carries the projection and the page renders the full strip",
  reportSrc.includes("publicDemographics350(cc.audienceDemographics || null, now)")
  && reportSrc.includes("Who follows")
  && reportSrc.includes("From their Instagram audience"));
check("stamp: -351 in build.js and the shell",
  buildSrc.includes('2026.12.15-402') && indexHtml.includes('window.__SIGNL_BUILD__ = "2026.12.15-402"'));
check("no em dashes in the new lib, the router lane, the client sections or the report card",
  !libSrc.includes("—")
  && !routerSrc.slice(routerSrc.indexOf("Build -350 audience demographics lane"), routerSrc.indexOf('seg[0] === "posts" && method === "POST" && seg.length === 1')).includes("—")
  && !appJs.slice(appJs.indexOf("Build -350: the audience demographics strip"), appJs.indexOf("// The counter-side code-use logger")).includes("—")
  && !reportSrc.slice(reportSrc.indexOf("Build -350: the audience demographics card"), reportSrc.indexOf("Build -335: the license card")).includes("—"));

// --- B: lib units ----------------------------------------------
console.log("== B: lib units ==");
check("age cleaner: map and rows forms, junk bands drop, dupes keep the larger",
  (() => {
    const a = dem.cleanAgeBands350({ "25-34": "41.2%", "18-24": 22.6, "2-5": 50, "35-44": "x", "45-54": 0 });
    const b = dem.cleanAgeBands350([{ band: "25-34", pct: 30 }, { band: "25-34", pct: 41.2 }, { range: "65+", share: "1.6%" }, null, { band: "", pct: 5 }]);
    return a["25-34"] === 41.2 && a["18-24"] === 22.6 && !("2-5" in a) && !("35-44" in a) && !("45-54" in a)
      && b["25-34"] === 41.2 && b["65+"] === 1.6 && Object.keys(b).length === 2;
  })());
check("gender cleaner: printed values kept as printed, junk nulls, empty is null",
  (() => {
    const g = dem.cleanGender350({ women: "68%", men: 32 });
    return g && g.women === 68 && g.men === 32
      && dem.cleanGender350({ women: "x", men: null }) === null
      && dem.cleanGender350(null) === null
      && dem.cleanGender350({ female: 55 }) && dem.cleanGender350({ female: 55 }).women === 55;
  })());
check("peak windows: labels cleaned and capped; a window carrying a % is dropped whole",
  (() => {
    const ws = dem.cleanPeakWindows350([
      { days: "Tue-Thu", hours: "6 PM-9 PM" },
      { days: "Weekends", hours: "41% of the day" },
      { days: "<b>Sat</b>", hours: "" },
      { days: "Mon", hours: "7 AM" }, { days: "Fri", hours: "8 PM" },
    ]);
    return ws.length === 3 && ws[0].days === "Tue-Thu" && ws[0].hours === "6 PM-9 PM"
      && ws[1].days === "bSat/b" && ws[2].days === "Mon";
  })());
const okRead = await dem.readAudienceDemographics350({ contentType: "image/png", dataBase64: knownB64 }, { readImpl: async () => ({ ageBands: { "25-34": "41.2%" }, gender: { women: 68, men: 32 }, peakWindows: WINDOWS }) });
check("injected read: strings clean to numbers, ok status",
  okRead.status === "ok" && okRead.read.ageBands["25-34"] === 41.2 && okRead.read.gender.women === 68 && okRead.read.peakWindows[0].hours === "6 PM-9 PM");
const unRead = await dem.readAudienceDemographics350({ contentType: "image/png", dataBase64: blankB64 }, { readImpl: async () => ({ ageBands: {}, gender: null, peakWindows: [] }) });
check("injected read: nothing legible is unreadable, read null",
  unRead.status === "unreadable" && unRead.read === null);
const failRead = await dem.readAudienceDemographics350({ contentType: "image/png", dataBase64: knownB64 }, { readImpl: async () => { throw new Error("boom"); } });
check("injected read: a throwing reader is unavailable, read null",
  failRead.status === "unavailable" && failRead.read === null);
const ncRead = await dem.readAudienceDemographics350({ contentType: "image/png", dataBase64: knownB64 }, { apiKey: "" });
check("no API key is not_configured, read null",
  ncRead.status === "not_configured" && ncRead.read === null);
check("apply: writes ONLY audienceDemographics (shares, cities record, verification, rates byte-identical)",
  (() => {
    const user = {
      id: "unit-creator", role: "creator", market: "Virginia Beach",
      creator: {
        handle: "unit", localAudiencePct: 40, localAudienceSource: "Self-reported",
        audienceMarkets: [{ market: "Nashville", pct: 9, active: true }],
        platformLocalPct: { tiktok: 33 },
        audienceScreenshot: { source: "screenshot", cities: [{ city: "Norfolk", pct: 22.6 }] },
        audienceVerification: { source: "instagram", status: "verified" },
      },
    };
    const before = JSON.stringify(user.creator);
    const out = dem.applyAudienceDemographics350(user, { ageBands: BANDS, gender: GENDER, peakWindows: WINDOWS }, { shotId: "shot-unit", capturedAt: "2026-12-12T10:00:00.000Z", at: "2026-12-12T12:00:00.000Z" });
    const after = JSON.stringify({ ...user.creator, audienceDemographics: undefined });
    const rec = user.creator.audienceDemographics;
    return out.bands === 7 && out.hasGender === true && out.windows === 1
      && rec && rec.source === "screenshot" && rec.platform === "instagram"
      && rec.ageBands["25-34"] === 41.2 && rec.gender.women === 68
      && rec.peakWindows[0].hours === "6 PM-9 PM" && rec.confirmedAt === "2026-12-12T12:00:00.000Z"
      && after === before;
  })());
check("freshness: none before, fresh at confirm, stale past 45 days (the connected window)",
  (() => {
    const user = { creator: {} };
    if (dem.audienceDemographicsState350(user, Date.now()) !== "none") return false;
    user.creator.audienceDemographics = { confirmedAt: "2026-12-12T12:00:00.000Z" };
    const t0 = Date.parse("2026-12-12T12:00:00.000Z");
    return dem.audienceDemographicsState350(user, t0 + 44 * 86400000) === "fresh"
      && dem.audienceDemographicsState350(user, t0 + 46 * 86400000) === "stale";
  })());
check("projection: bands strongest first, headline band, stale flag, null without a record",
  (() => {
    const rec = { confirmedAt: "2026-12-12T12:00:00.000Z", ageBands: BANDS, gender: GENDER, peakWindows: WINDOWS };
    const p = dem.publicDemographics350(rec, Date.parse("2026-12-12T12:00:00.000Z"));
    return p && p.topAgeBand.band === "25-34" && p.topAgeBand.pct === 41.2
      && p.ageBands.length === 7 && p.ageBands[1].band === "18-24"
      && p.gender.women === 68 && p.peakWindows[0].days === "Tue-Thu" && p.stale === false
      && dem.publicDemographics350(rec, Date.parse("2026-12-12T12:00:00.000Z") + 46 * 86400000).stale === true
      && dem.publicDemographics350(null, Date.now()) === null
      && dem.publicDemographics350({ ageBands: BANDS }, Date.now()) === null;
  })());

// --- C: behavioral ----------------------------------------------
console.log("== C: behavioral (fixture store) ==");
function makeClient() {
  const jar = new Map();
  return async function api(method, p, body, extraHeaders) {
    const headers = Object.assign({ "Content-Type": "application/json" }, extraHeaders || {});
    const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cookie) headers.Cookie = cookie;
    const url = new URL(p, "http://localhost");
    const res = await handler({
      httpMethod: method, path: url.pathname, headers,
      queryStringParameters: Object.fromEntries(url.searchParams.entries()),
      body: body === undefined ? null : (typeof body === "string" ? body : JSON.stringify(body)), isBase64Encoded: false,
    });
    const sc = res.headers && (res.headers["Set-Cookie"] || res.headers["set-cookie"]);
    if (sc) for (const piece of String(sc).split(/,(?=[^;]+=)/)) { const m = piece.trim().match(/^([^=]+)=([^;]*)/); if (m) { if (m[2]) jar.set(m[1], m[2]); else jar.delete(m[1]); } }
    let data = null;
    try { data = JSON.parse(res.body); } catch (e) { data = res.body; }
    return { status: res.statusCode, data, headers: res.headers || {}, raw: res.body };
  };
}
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.includes("generativelanguage.googleapis.com")) {
    let sent = "";
    try { sent = JSON.parse(init.body).contents[0].parts[1].inlineData.data; } catch (e) { sent = ""; }
    const payload = sent === knownB64
      ? { ageBands: BANDS, gender: GENDER, peakWindows: WINDOWS }
      : { ageBands: {}, gender: null, peakWindows: [] };
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }] }) };
  }
  if (u.includes("ip-api.com")) {
    return { ok: true, status: 200, json: async () => ({ status: "success", city: "Virginia Beach", region: "VA", country: "United States", org: "Verizon Business", isp: "Verizon Business" }) };
  }
  return realFetch(url, init);
};

const mayaId = "creator-dem";
const otherId = "creator-dem-other";
const businessId = "business-dem";
await store.set(`user:${mayaId}`, {
  id: mayaId, role: "creator", name: "Maya Reyes", email: "maya@example.test", status: "approved",
  market: "Virginia Beach",
  creator: {
    handle: "mayabites757", localAudiencePct: 40, localAudienceSource: "Self-reported",
    audienceMarkets: [{ market: "Nashville", pct: 9, active: true }],
    followerCount: 12480, audienceStack: { instagram: 12480 },
  },
});
await store.set(`user:${otherId}`, {
  id: otherId, role: "creator", name: "Other Creator", email: "other@example.test", status: "approved",
  market: "Virginia Beach",
  creator: { handle: "othercreator", localAudiencePct: 55, localAudienceSource: "Self-reported" },
});
await store.set(`user:${businessId}`, {
  id: businessId, role: "business", name: "Bella Notte", email: "owner@example.test", status: "approved",
  business: { businessName: "Bella Notte" },
});
const adminId = "admin-dem";
await store.set(`user:${adminId}`, {
  id: adminId, role: "admin", name: "Admin", email: "admin@example.test", status: "approved",
});
const mayaClient = makeClient();
const MAYA = { Cookie: `signl_session=${await auth.createSession(mayaId)}` };
const otherClient = makeClient();
const OTHER = { Cookie: `signl_session=${await auth.createSession(otherId)}` };
const bizClient = makeClient();
const BIZ = { Cookie: `signl_session=${await auth.createSession(businessId)}` };
const adminClient = makeClient();
const ADMIN = { Cookie: `signl_session=${await auth.createSession(adminId)}` };

// Upload the known demographics screenshot.
const up = await mayaClient("POST", "/api/me/audience-demographics", { dataUrl: knownDataUrl }, MAYA);
check("demographics screenshot upload accepted", up.status === 201, String(up.status));
const shot = up.data && up.data.shot;
check("the read came back pending with the fixture's exact bands, gender, and window",
  !!shot && shot.status === "pending_confirm" && shot.read
  && shot.read.ageBands["25-34"] === 41.2 && shot.read.ageBands["65+"] === 1.6
  && shot.read.gender.women === 68 && shot.read.gender.men === 32
  && shot.read.peakWindows[0].days === "Tue-Thu" && shot.read.peakWindows[0].hours === "6 PM-9 PM",
  JSON.stringify(shot && shot.read));
check("the client payload carries the shot without its storage key",
  !!up.data.user && Array.isArray(up.data.user.creator.demographicShots)
  && up.data.user.creator.demographicShots.every((s) => !("storageRef" in s)),
  JSON.stringify(up.data.user && up.data.user.creator.demographicShots));
const gated = await store.get(`user:${mayaId}`);
check("THE GATE: before confirm, no demographics record exists and no share moved",
  !gated.creator.audienceDemographics
  && gated.creator.localAudiencePct === 40 && gated.creator.localAudienceSource === "Self-reported",
  JSON.stringify(gated.creator.audienceDemographics));
const cardBefore = await adminClient("GET", `/api/admin/creators/${mayaId}`, undefined, ADMIN);
check("THE GATE on the card: the business-facing projection is null before confirm",
  cardBefore.status === 200 && cardBefore.data && cardBefore.data.creator && cardBefore.data.creator.audienceDemographics === null,
  String(cardBefore.status) + " " + JSON.stringify(cardBefore.data && cardBefore.data.creator && cardBefore.data.creator.audienceDemographics));
const receipt = await store.get(`demshot:${mayaId}:${shot.id}`);
check("the receipt image is stored byte for byte",
  !!receipt && receipt.dataBase64 === knownB64 && receipt.contentType === "image/png");

// Confirm with one correction (25-34: 41.2 to 40.0).
const conf = await mayaClient("POST", "/api/me/audience-demographics/confirm", {
  shotId: shot.id,
  ageBands: { ...BANDS, "25-34": 40.0 },
  gender: GENDER,
  peakWindows: WINDOWS,
}, MAYA);
check("confirm accepted", conf.status === 200, String(conf.status));
const landed = await store.get(`user:${mayaId}`);
check("the corrected record landed: source screenshot, 25-34 at 40.0, gender and window intact",
  (() => {
    const rec = landed.creator.audienceDemographics;
    return rec && rec.source === "screenshot" && rec.platform === "instagram"
      && rec.ageBands["25-34"] === 40.0 && rec.ageBands["18-24"] === 22.6
      && rec.gender.women === 68 && rec.peakWindows[0].hours === "6 PM-9 PM"
      && rec.capturedAt === shot.at && !!rec.confirmedAt && rec.shotId === shot.id;
  })(),
  JSON.stringify(landed.creator.audienceDemographics));
check("nothing else moved: shares, markets, and the cities lane are exactly as seeded",
  landed.creator.localAudiencePct === 40 && landed.creator.localAudienceSource === "Self-reported"
  && !landed.creator.audienceScreenshot
  && landed.creator.audienceMarkets.length === 1 && landed.creator.audienceMarkets[0].pct === 9);
const cardAfter = await adminClient("GET", `/api/admin/creators/${mayaId}`, undefined, ADMIN);
check("the card projection carries the strip: headline band 25-34 at 40, no storage key anywhere",
  cardAfter.status === 200 && cardAfter.data && cardAfter.data.creator && cardAfter.data.creator.audienceDemographics
  && cardAfter.data.creator.audienceDemographics.topAgeBand.band === "25-34"
  && cardAfter.data.creator.audienceDemographics.topAgeBand.pct === 40
  && !String(cardAfter.raw).includes("storageRef") && !String(cardAfter.raw).includes("demshot:"),
  String(cardAfter.status) + " " + String(cardAfter.raw || "").slice(0, 200));
const conf2 = await mayaClient("POST", "/api/me/audience-demographics/confirm", { shotId: shot.id, ageBands: BANDS }, MAYA);
check("a second confirm of the same shot is refused", conf2.status === 409, String(conf2.status));

// The campaign report model carries the strip for the booked creator.
check("the campaign report model carries the demographics strip, null without a record",
  (() => {
    const post = { id: "post-dem", platform: "instagram", url: "https://www.instagram.com/reel/X/", snapshots: [] };
    const booking = { id: "booking-dem", market: "Virginia Beach", businessName: "Bella Notte" };
    const withRec = cr.reportModel326(post, booking, landed, { business: { businessName: "Bella Notte" } }, Date.now());
    const noRecUser = { name: "Other Creator", market: "Virginia Beach", creator: { handle: "othercreator", localAudiencePct: 55 } };
    const without = cr.reportModel326(post, booking, noRecUser, { business: { businessName: "Bella Notte" } }, Date.now());
    const html = cr.campaignReportHtml326(withRec, {});
    return withRec.demographics && withRec.demographics.topAgeBand.band === "25-34"
      && without.demographics === null
      && html.includes("Who follows Maya") && html.includes("From their Instagram audience")
      && html.includes("Ages 25-34") && html.includes("68% women");
  })());

// Refusals and foreign access.
const bizUp = await bizClient("POST", "/api/me/audience-demographics", { dataUrl: knownDataUrl }, BIZ);
check("a business cannot upload demographics screenshots", bizUp.status === 403, String(bizUp.status));
const garbage = await mayaClient("POST", "/api/me/audience-demographics", { dataUrl: "data:text/plain;base64,aGVsbG8gd29ybGQ=" }, MAYA);
check("a non-image upload is refused", garbage.status === 400, String(garbage.status));
const otherUp = await otherClient("POST", "/api/me/audience-demographics", { dataUrl: knownDataUrl }, OTHER);
check("another creator's upload is accepted onto HER OWN record only",
  otherUp.status === 201 && otherUp.data.shot.status === "pending_confirm", String(otherUp.status));
const foreignConf = await otherClient("POST", "/api/me/audience-demographics/confirm", { shotId: shot.id, ageBands: BANDS }, OTHER);
check("the other creator cannot confirm Maya's shot (it is not on her profile)",
  foreignConf.status === 404, String(foreignConf.status));
const otherRec = await store.get(`user:${otherId}`);
check("the other creator's own record never gained demographics (her shot is still just pending)",
  !otherRec.creator.audienceDemographics && otherRec.creator.localAudiencePct === 55);

// Blank fixture: unreadable, unconfirmable, nothing lands.
const upBlank = await mayaClient("POST", "/api/me/audience-demographics", { dataUrl: blankDataUrl }, MAYA);
check("blank screenshot uploads but reads as unreadable, nothing pending",
  upBlank.status === 201 && upBlank.data.shot.status === "unreadable" && upBlank.data.shot.read === null,
  JSON.stringify(upBlank.data && upBlank.data.shot));
const confBlank = await mayaClient("POST", "/api/me/audience-demographics/confirm", { shotId: upBlank.data.shot.id, ageBands: BANDS }, MAYA);
check("an unreadable shot can never be confirmed into numbers", confBlank.status === 400, String(confBlank.status));
const afterBlank = await store.get(`user:${mayaId}`);
check("the blank shot left the landed record exactly as it was",
  afterBlank.creator.audienceDemographics.ageBands["25-34"] === 40.0);

// No-key lane: stored as a receipt, no read, no numbers.
const savedKey = process.env.GEMINI_API_KEY;
delete process.env.GEMINI_API_KEY;
delete process.env.GOOGLE_API_KEY;
const upNc = await mayaClient("POST", "/api/me/audience-demographics", { dataUrl: knownDataUrl }, MAYA);
check("with no reader configured the shot is stored as a receipt, unread, no pending read",
  upNc.status === 201 && upNc.data.shot.status === "stored_unread" && upNc.data.shot.read === null,
  JSON.stringify(upNc.data && upNc.data.shot));
const ncReceipt = await store.get(`demshot:${mayaId}:${upNc.data.shot.id}`);
check("the unconfigured receipt bytes are still on file", !!ncReceipt && ncReceipt.dataBase64 === knownB64);
process.env.GEMINI_API_KEY = savedKey;

// The 3-shot cap: metadata trims to the latest 3 and the
// trimmed shots' receipt bytes are deleted, not orphaned.
const firstShotRef = `demshot:${mayaId}:${shot.id}`;
const capIds = [];
for (let i = 0; i < 3; i += 1) {
  const r = await mayaClient("POST", "/api/me/audience-demographics", { dataUrl: knownDataUrl }, MAYA);
  capIds.push(r.data.shot.id);
}
const capped = await store.get(`user:${mayaId}`);
check("shot metadata caps at the latest 3",
  capped.creator.demographicShots.length === 3
  && capped.creator.demographicShots.every((s) => capIds.includes(s.id)),
  JSON.stringify(capped.creator.demographicShots.map((s) => s.id)));
check("the trimmed shots' receipts are deleted; the kept shots' receipts remain",
  (await store.get(firstShotRef)) === null
  && (await store.get(`demshot:${mayaId}:${upNc.data.shot.id}`)) === null
  && !!(await store.get(`demshot:${mayaId}:${capIds[2]}`)));

console.log(`\nverify-build350-demographics: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
