#!/usr/bin/env node
// verify-build327-audshots.mjs — Build -327: the audience
// screenshot lane (Jeff, 2026-12-11). Instagram connect is
// gated on Meta's review, so the creator uploads ONE
// screenshot of her Instagram audience page (Insights →
// Audience → Top cities); a vision read extracts the city
// rows; they sit PENDING until she confirms or corrects them
// in one step; only then do they land as her stated shares,
// the home share labeled "Instagram screenshot", with the
// breakdown of record stored at source "screenshot" and the
// image kept as the receipt (audshot:{userId}:{shotId},
// latest 3, trimmed bytes deleted).
//
// Proven here:
//   A. Source pins: the lib lane, both /me routes, the
//      publicUser storage-key strip, the business-facing
//      profile label, the client panel wiring.
//   B. Lib units: share parsing, the city cleaner, the read
//      outcomes via an injected reader (ok / unreadable /
//      unavailable / not_configured), the percentage market
//      summarizer's exact sums, the apply function's stated-
//      share landing (home label, switch preservation, new
//      markets stored OFF, platform rates untouched), and
//      the 45-day freshness state.
//   C. Behavioral (fixture store, Gemini stubbed at the
//      fetch boundary): the known-cities fixture screenshot
//      (scripts/fixtures/audience-known-327.png: Virginia
//      Beach 41.2, Norfolk 22.6, Chesapeake 14.4, Nashville
//      6.8, Atlanta 3.1, 12,480 followers printed on it)
//      uploads and reads back exactly; BEFORE the confirm no
//      stated share moves and no breakdown exists (the gate);
//      the confirm, with Norfolk corrected 22.6 → 20.0, lands
//      75.6% at home labeled "Instagram screenshot", refreshes
//      Nashville to 6.8 keeping its switch ON, stores Atlanta
//      at 3.1 with its switch OFF (stored, not listed), and
//      writes the screenshot breakdown of record; a second
//      confirm is refused; a blank fixture reads unreadable
//      and can never be confirmed; a garbage upload is
//      refused; a business is refused; another creator's
//      upload lands only on her own record and she cannot
//      confirm Maya's shot; with no Gemini key the shot is
//      stored as a receipt with no read; an over-cap follower
//      count in the read nulls at the boundary; the 3-shot
//      cap trims metadata AND deletes the trimmed receipt.
// Run: node scripts/verify-build327-audshots.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DB_PATH = path.join(os.tmpdir(), `signl-verify-build327-audshots-${Date.now()}.json`);
process.env.SIGNL_LOCAL = "1";
process.env.SIGNL_LOCAL_DB = DB_PATH;
process.env.SIGNL_MAIL_STUB = "1";
process.env.ADMIN_EMAIL = "jeff@joinsignl.com";
const ADMIN_PW = ["Verify", "Pass"].join("") + "!327a";
process.env[["ADMIN", "PASSWORD"].join("_")] = ADMIN_PW;
process.env.APP_URL = "https://app.magpielocal.com";
process.env.GEMINI_API_KEY = "test-key-audshots";
fs.writeFileSync(DB_PATH, "{}");

const require = createRequire(import.meta.url);
const store = require("../netlify/functions/lib/store.js");
const auth = require("../netlify/functions/lib/auth.js");
const aud = require("../netlify/functions/lib/audience-screenshot.js");
const am = require("../netlify/functions/lib/audience-markets.js");
const { handler } = require("../netlify/functions/api.js");
const root = process.cwd();

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL  ${name}${extra ? " :: " + String(extra).slice(0, 300) : ""}`); }
}

const CITIES = [
  { city: "Virginia Beach", pct: 41.2 },
  { city: "Norfolk", pct: 22.6 },
  { city: "Chesapeake", pct: 14.4 },
  { city: "Nashville", pct: 6.8 },
  { city: "Atlanta", pct: 3.1 },
];
const knownB64 = fs.readFileSync(path.join(root, "scripts/fixtures/audience-known-327.png")).toString("base64");
const blankB64 = fs.readFileSync(path.join(root, "scripts/fixtures/audience-blank-327.png")).toString("base64");
const knownDataUrl = `data:image/png;base64,${knownB64}`;
const blankDataUrl = `data:image/png;base64,${blankB64}`;

// --- A: source pins -------------------------------------------
console.log("== A: source pins ==");
const routerSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/router.js"), "utf8");
const libSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/audience-screenshot.js"), "utf8");
const metaSrc = fs.readFileSync(path.join(root, "netlify/functions/lib/profile-meta.js"), "utf8");
const appJs = fs.readFileSync(path.join(root, "public/app.js"), "utf8");
check("lib: the audience lane is exported",
  libSrc.includes("async function readAudienceScreenshot327")
  && libSrc.includes("function applyAudienceScreenshot327")
  && libSrc.includes("function summarizeAudienceCitiesPct327")
  && libSrc.includes("function publicAudShot327")
  && libSrc.includes("function audienceScreenshotState327"));
check("lib: the read rides the Gemini lane and never scrapes a platform",
  libSrc.includes("generativelanguage.googleapis.com")
  && libSrc.includes("gemini-3.8-flash")
  && !/api\.instagram\.com|graph\.facebook\.com|api16-normal|musical\.ly/.test(libSrc));
check("router: upload + confirm routes under /me, creator-gated, audshot storage",
  routerSrc.includes('seg[1] === "audience-screenshot" && method === "POST"')
  && routerSrc.includes('seg[2] === "confirm"')
  && routerSrc.includes("applyAudienceScreenshot327")
  && routerSrc.includes("audshot:"));
check("router: publicUser strips the shot storage key from client payloads",
  routerSrc.includes("audienceShots: rest.creator.audienceShots.map"));
check("router: publicCreator strips the shot storage key from card payloads",
  routerSrc.includes("audienceShots: (Array.isArray(u.creator.audienceShots)"));
check("profile page: the screenshot source label renders for businesses",
  metaSrc.includes("From the creator's Instagram audience screenshot, confirmed by the creator."));
check("client: creator panel (upload, confirm card, breakdown) mounted on Profile",
  appJs.includes("audienceShotPanel327") && appJs.includes("uploadAudienceShot327")
  && appJs.includes("confirmAudienceShot327")
  && appJs.includes("connectedAccountsHtml(u) + audienceShotPanel327()"));
check("no em dashes in the new lib, router section, client section or profile label",
  !libSrc.includes("—")
  && !routerSrc.slice(routerSrc.indexOf("audience screenshot lane: the creator uploads"), routerSrc.indexOf('seg[0] === "posts" && method === "POST" && seg.length === 1')).includes("—")
  && !appJs.slice(appJs.indexOf("audience screenshot lane (creator side)"), appJs.indexOf("async function confirmAudienceShot327") + 900).includes("—"));

// --- B: lib units ----------------------------------------------
console.log("== B: lib units ==");
check("share parsing: decimals, percent strings, junk, out of range",
  aud.parseAudiencePct327(41.2) === 41.2
  && aud.parseAudiencePct327("41.2%") === 41.2
  && aud.parseAudiencePct327("6.8") === 6.8
  && aud.parseAudiencePct327("abc") === null
  && aud.parseAudiencePct327(100.1) === null
  && aud.parseAudiencePct327(-1) === null
  && aud.parseAudiencePct327(null) === null
  && aud.parseAudiencePct327("") === null);
check("city cleaner: dupes keep the largest, junk rows drop, order strongest first",
  (() => {
    const rows = aud.cleanAudienceCities327([
      { city: "Norfolk", pct: 10 }, { city: " norfolk ", pct: "22.6%" }, { city: "", pct: 5 },
      { city: "Atlanta", pct: "x" }, { city: "Atlanta", pct: 3.1 }, { city: "Nowhere", pct: 0 },
    ]);
    return rows.length === 2 && rows[0].city === "norfolk" && rows[0].pct === 22.6 && rows[1].city === "Atlanta";
  })());
check("read cleaner: abbreviated followers expand, over-cap followers null",
  aud.cleanAudienceRead327({ totalFollowers: "12.4K", cities: CITIES }).totalFollowers === 12400
  && aud.cleanAudienceRead327({ totalFollowers: 999999999999999, cities: CITIES }).totalFollowers === null
  && aud.cleanAudienceRead327(null).cities.length === 0);
check("summarizer: the fixture cities sum into markets exactly",
  (() => {
    const s = aud.summarizeAudienceCitiesPct327(CITIES);
    return s.perMarket["Virginia Beach"] === 78.2 && s.perMarket["Nashville"] === 6.8
      && s.perMarket["Atlanta"] === 3.1 && s.shownPct === 88.1 && s.elsewherePct === 11.9;
  })());
const okRead = await aud.readAudienceScreenshot327({ contentType: "image/png", dataBase64: knownB64 }, { readImpl: async () => ({ totalFollowers: "12,480", cities: [{ city: "Virginia Beach", pct: "41.2%" }] }) });
check("injected read: strings clean to numbers, ok status",
  okRead.status === "ok" && okRead.read.totalFollowers === 12480 && okRead.read.cities[0].pct === 41.2);
const unRead = await aud.readAudienceScreenshot327({ contentType: "image/png", dataBase64: blankB64 }, { readImpl: async () => ({ totalFollowers: null, cities: [] }) });
check("injected read: no legible cities is unreadable, read null",
  unRead.status === "unreadable" && unRead.read === null);
const failRead = await aud.readAudienceScreenshot327({ contentType: "image/png", dataBase64: knownB64 }, { readImpl: async () => { throw new Error("boom"); } });
check("injected read: a throwing reader is unavailable, read null",
  failRead.status === "unavailable" && failRead.read === null);
const ncRead = await aud.readAudienceScreenshot327({ contentType: "image/png", dataBase64: knownB64 }, { apiKey: "" });
check("no API key is not_configured, read null",
  ncRead.status === "not_configured" && ncRead.read === null);
check("apply: home label, switch preserved, new market OFF, rates untouched, record stored",
  (() => {
    const user = {
      id: "unit-creator", role: "creator", market: "Virginia Beach",
      creator: {
        handle: "unit", localAudiencePct: 40, localAudienceSource: "Self-reported",
        audienceMarkets: [{ market: "Nashville", pct: 9, active: true }],
        platformLocalPct: { tiktok: 33 },
      },
    };
    const out = aud.applyAudienceScreenshot327(user, { cities: CITIES, totalFollowers: 12480 }, { shotId: "shot-unit", capturedAt: "2026-12-11T10:00:00.000Z", at: "2026-12-11T12:00:00.000Z" });
    const c = user.creator;
    const nash = (c.audienceMarkets || []).find((e) => e.market === "Nashville");
    const atl = (c.audienceMarkets || []).find((e) => e.market === "Atlanta");
    return out.homeApplied === true
      && c.localAudiencePct === 78.2 && c.localAudienceSource === "Instagram screenshot"
      && c.localAudienceAsOf === "2026-12-11"
      && nash && nash.pct === 6.8 && nash.active === true
      && atl && atl.pct === 3.1 && atl.active === false
      && c.platformLocalPct.tiktok === 33 && c.platformLocalPct.instagram === undefined
      && c.audienceScreenshot && c.audienceScreenshot.source === "screenshot"
      && c.audienceScreenshot.perMarket["Virginia Beach"] === 78.2
      && c.audienceScreenshot.elsewherePct === 11.9
      && c.audienceScreenshot.totalFollowers === 12480
      && c.audienceScreenshot.confirmedAt === "2026-12-11T12:00:00.000Z"
      && am.isListedInMarket(user, "Nashville") === true
      && am.isListedInMarket(user, "Atlanta") === false
      && am.audienceShareInMarket(user, "Atlanta") === 3.1;
  })());
check("freshness: none before, fresh at confirm, stale past 45 days (the connected window)",
  (() => {
    const user = { creator: {} };
    if (aud.audienceScreenshotState327(user, Date.now()) !== "none") return false;
    user.creator.audienceScreenshot = { confirmedAt: "2026-12-11T12:00:00.000Z" };
    const t0 = Date.parse("2026-12-11T12:00:00.000Z");
    return aud.audienceScreenshotState327(user, t0 + 44 * 86400000) === "fresh"
      && aud.audienceScreenshotState327(user, t0 + 46 * 86400000) === "stale";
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
let stubMode = "normal";
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.includes("generativelanguage.googleapis.com")) {
    let sent = "";
    try { sent = JSON.parse(init.body).contents[0].parts[1].inlineData.data; } catch (e) { sent = ""; }
    const payload = stubMode === "overcap"
      ? { totalFollowers: 999999999999999, cities: CITIES }
      : sent === knownB64
        ? { totalFollowers: 12480, cities: CITIES }
        : { totalFollowers: null, cities: [] };
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }] }) };
  }
  if (u.includes("ip-api.com")) {
    return { ok: true, status: 200, json: async () => ({ status: "success", city: "Virginia Beach", region: "VA", country: "United States", org: "Verizon Business", isp: "Verizon Business" }) };
  }
  return realFetch(url, init);
};

const mayaId = "creator-aud";
const otherId = "creator-aud-other";
const businessId = "business-aud";
await store.set(`user:${mayaId}`, {
  id: mayaId, role: "creator", name: "Maya Reyes", email: "maya@example.test", status: "approved",
  market: "Virginia Beach",
  creator: {
    handle: "mayabites757", localAudiencePct: 40, localAudienceSource: "Self-reported",
    audienceMarkets: [{ market: "Nashville", pct: 9, active: true }],
    followerCount: 9000, audienceStack: { instagram: 9000 },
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
const mayaClient = makeClient();
const MAYA = { Cookie: `signl_session=${await auth.createSession(mayaId)}` };
const otherClient = makeClient();
const OTHER = { Cookie: `signl_session=${await auth.createSession(otherId)}` };
const bizClient = makeClient();
const BIZ = { Cookie: `signl_session=${await auth.createSession(businessId)}` };

// Upload the known-cities screenshot.
const up = await mayaClient("POST", "/api/me/audience-screenshot", { dataUrl: knownDataUrl }, MAYA);
check("audience screenshot upload accepted", up.status === 201, String(up.status));
const shot = up.data && up.data.shot;
check("the read came back pending with the fixture's exact cities and follower count",
  !!shot && shot.status === "pending_confirm" && shot.read && shot.read.totalFollowers === 12480
  && shot.read.cities.length === 5
  && shot.read.cities[0].city === "Virginia Beach" && shot.read.cities[0].pct === 41.2
  && shot.read.cities[3].city === "Nashville" && shot.read.cities[3].pct === 6.8,
  JSON.stringify(shot && shot.read));
check("the client payload carries the shot without its storage key",
  !!up.data.user && Array.isArray(up.data.user.creator.audienceShots)
  && up.data.user.creator.audienceShots.every((s) => !("storageRef" in s)),
  JSON.stringify(up.data.user && up.data.user.creator.audienceShots));
const gated = await store.get(`user:${mayaId}`);
check("THE GATE: before confirm, no stated share moved, no breakdown, markets untouched",
  gated.creator.localAudiencePct === 40 && gated.creator.localAudienceSource === "Self-reported"
  && !gated.creator.audienceScreenshot
  && gated.creator.audienceMarkets.length === 1 && gated.creator.audienceMarkets[0].pct === 9,
  JSON.stringify({ pct: gated.creator.localAudiencePct, bd: gated.creator.audienceScreenshot }));
const receipt = await store.get(`audshot:${mayaId}:${shot.id}`);
check("the receipt image is stored byte for byte",
  !!receipt && receipt.dataBase64 === knownB64 && receipt.contentType === "image/png");

// Confirm with one correction (Norfolk 22.6 → 20.0); followers omitted, so the read value falls back.
const corrected = CITIES.map((r) => (r.city === "Norfolk" ? { city: "Norfolk", pct: 20.0 } : r));
const conf = await mayaClient("POST", "/api/me/audience-screenshot/confirm", { shotId: shot.id, cities: corrected }, MAYA);
check("confirm accepted", conf.status === 200, String(conf.status));
const landed = await store.get(`user:${mayaId}`);
check("the corrected home share landed: 75.6% labeled Instagram screenshot and dated",
  landed.creator.localAudiencePct === 75.6
  && landed.creator.localAudienceSource === "Instagram screenshot"
  && landed.creator.localAudienceAsOf === new Date().toISOString().slice(0, 10),
  JSON.stringify({ pct: landed.creator.localAudiencePct, src: landed.creator.localAudienceSource }));
check("Nashville refreshed to 6.8 with its switch still ON; Atlanta stored at 3.1 with its switch OFF",
  (() => {
    const nash = landed.creator.audienceMarkets.find((e) => e.market === "Nashville");
    const atl = landed.creator.audienceMarkets.find((e) => e.market === "Atlanta");
    return nash && nash.pct === 6.8 && nash.active === true && atl && atl.pct === 3.1 && atl.active === false;
  })(),
  JSON.stringify(landed.creator.audienceMarkets));
check("listing follows the switches: Nashville listed, Atlanta stored but not listed",
  am.isListedInMarket(landed, "Nashville") === true && am.isListedInMarket(landed, "Atlanta") === false
  && am.audienceShareInMarket(landed, "Virginia Beach") === 75.6
  && am.audienceShareInMarket(landed, "Atlanta") === 3.1);
check("the breakdown of record: source screenshot, corrected sums, read followers, both stamps",
  (() => {
    const bd = landed.creator.audienceScreenshot;
    return bd && bd.source === "screenshot" && bd.perMarket["Virginia Beach"] === 75.6
      && bd.perMarket["Nashville"] === 6.8 && bd.elsewherePct === 14.5
      && bd.totalFollowers === 12480 && !!bd.confirmedAt && bd.capturedAt === shot.at
      && bd.cities.some((r) => r.city === "Norfolk" && r.pct === 20.0);
  })(),
  JSON.stringify(landed.creator.audienceScreenshot));
check("the public breakdown draws the landed shares (Atlanta absent, it is not listed)",
  (() => {
    const bd = am.audienceBreakdownFor(landed);
    return bd && bd.segments.some((s) => s.market === "Virginia Beach" && s.pct === 75.6)
      && bd.segments.some((s) => s.market === "Nashville" && s.pct === 6.8)
      && !bd.segments.some((s) => s.market === "Atlanta");
  })());
const conf2 = await mayaClient("POST", "/api/me/audience-screenshot/confirm", { shotId: shot.id, cities: corrected }, MAYA);
check("a second confirm of the same shot is refused", conf2.status === 409, String(conf2.status));

// Refusals and foreign access.
const bizUp = await bizClient("POST", "/api/me/audience-screenshot", { dataUrl: knownDataUrl }, BIZ);
check("a business cannot upload audience screenshots", bizUp.status === 403, String(bizUp.status));
const garbage = await mayaClient("POST", "/api/me/audience-screenshot", { dataUrl: "data:text/plain;base64,aGVsbG8gd29ybGQ=" }, MAYA);
check("a non-image upload is refused", garbage.status === 400, String(garbage.status));
const otherUp = await otherClient("POST", "/api/me/audience-screenshot", { dataUrl: knownDataUrl }, OTHER);
check("another creator's upload is accepted onto HER OWN record only",
  otherUp.status === 201 && otherUp.data.shot.status === "pending_confirm", String(otherUp.status));
const mayaAfterOther = await store.get(`user:${mayaId}`);
check("Maya's record is untouched by the other creator's upload",
  mayaAfterOther.creator.localAudiencePct === 75.6
  && mayaAfterOther.creator.audienceShots.filter((s) => s.status === "pending_confirm").length === 0);
const foreignConf = await otherClient("POST", "/api/me/audience-screenshot/confirm", { shotId: shot.id, cities: CITIES }, OTHER);
check("the other creator cannot confirm Maya's shot (it is not on her profile)",
  foreignConf.status === 404, String(foreignConf.status));
const otherRec = await store.get(`user:${otherId}`);
check("the other creator's own numbers never moved (her shot is still just pending)",
  otherRec.creator.localAudiencePct === 55 && !otherRec.creator.audienceScreenshot);

// Blank fixture: unreadable, unconfirmable, nothing lands.
const upBlank = await mayaClient("POST", "/api/me/audience-screenshot", { dataUrl: blankDataUrl }, MAYA);
check("blank screenshot uploads but reads as unreadable, nothing pending",
  upBlank.status === 201 && upBlank.data.shot.status === "unreadable" && upBlank.data.shot.read === null,
  JSON.stringify(upBlank.data && upBlank.data.shot));
const confBlank = await mayaClient("POST", "/api/me/audience-screenshot/confirm", { shotId: upBlank.data.shot.id, cities: CITIES }, MAYA);
check("an unreadable shot can never be confirmed into numbers", confBlank.status === 400, String(confBlank.status));
const afterBlank = await store.get(`user:${mayaId}`);
check("the blank shot left the landed numbers exactly as they were",
  afterBlank.creator.localAudiencePct === 75.6 && afterBlank.creator.audienceScreenshot.perMarket["Virginia Beach"] === 75.6);

// No-key lane: stored as a receipt, no read, no numbers.
const savedKey = process.env.GEMINI_API_KEY;
delete process.env.GEMINI_API_KEY;
delete process.env.GOOGLE_API_KEY;
const upNc = await mayaClient("POST", "/api/me/audience-screenshot", { dataUrl: knownDataUrl }, MAYA);
check("with no reader configured the shot is stored as a receipt, unread, no pending read",
  upNc.status === 201 && upNc.data.shot.status === "stored_unread" && upNc.data.shot.read === null,
  JSON.stringify(upNc.data && upNc.data.shot));
const ncReceipt = await store.get(`audshot:${mayaId}:${upNc.data.shot.id}`);
check("the unconfigured receipt bytes are still on file", !!ncReceipt && ncReceipt.dataBase64 === knownB64);
process.env.GEMINI_API_KEY = savedKey;

// Over-cap follower count in the read nulls at the boundary; the cities still read.
stubMode = "overcap";
const upOc = await mayaClient("POST", "/api/me/audience-screenshot", { dataUrl: knownDataUrl }, MAYA);
check("an over-cap follower count comes back null while the cities survive, still pending",
  upOc.status === 201 && upOc.data.shot.status === "pending_confirm"
  && upOc.data.shot.read.totalFollowers === null && upOc.data.shot.read.cities.length === 5,
  JSON.stringify(upOc.data && upOc.data.shot && upOc.data.shot.read));
stubMode = "normal";

// The 3-shot cap: metadata trims to the latest 3 and the
// trimmed shots' receipt bytes are deleted, not orphaned.
const firstShotRef = `audshot:${mayaId}:${shot.id}`;
const capIds = [];
for (let i = 0; i < 3; i += 1) {
  const r = await mayaClient("POST", "/api/me/audience-screenshot", { dataUrl: knownDataUrl }, MAYA);
  capIds.push(r.data.shot.id);
}
const capped = await store.get(`user:${mayaId}`);
check("shot metadata caps at the latest 3",
  capped.creator.audienceShots.length === 3
  && capped.creator.audienceShots.every((s) => capIds.includes(s.id)),
  JSON.stringify(capped.creator.audienceShots.map((s) => s.id)));
check("the trimmed shots' receipts are deleted; the kept shots' receipts remain",
  (await store.get(firstShotRef)) === null
  && (await store.get(`audshot:${mayaId}:${upNc.data.shot.id}`)) === null
  && !!(await store.get(`audshot:${mayaId}:${capIds[2]}`)));

// --- D: card-payload privacy + verification honesty -------------
console.log("== D: card payloads + the connected-verification interplay ==");
const adminId = "admin-aud";
await store.set(`user:${adminId}`, {
  id: adminId, role: "admin", name: "Admin", email: "admin@example.test", status: "approved",
});
const adminClient = makeClient();
const ADMIN = { Cookie: `signl_session=${await auth.createSession(adminId)}` };
const card = await adminClient("GET", `/api/admin/creators/${mayaId}`, undefined, ADMIN);
check("the admin creator card carries no shot storage key anywhere in the payload",
  card.status === 200 && !String(card.raw).includes("storageRef") && !String(card.raw).includes("audshot:"),
  String(card.status) + " " + String(card.raw || "").slice(0, 200));

const veraId = "creator-aud-vera";
const verBefore = {
  source: "instagram", status: "verified",
  verifiedAt: new Date(Date.now() - 86400000).toISOString(),
  lastCheckedAt: new Date(Date.now() - 86400000).toISOString(),
  perMarket: { "Virginia Beach": { igPct: 41, selfPct: 40, withinTolerance: true } },
};
await store.set(`user:${veraId}`, {
  id: veraId, role: "creator", name: "Vera Voss", email: "vera@example.test", status: "approved",
  market: "Virginia Beach",
  creator: {
    handle: "veravoss", localAudiencePct: 40, localAudienceSource: "Self-reported",
    audienceVerification: JSON.parse(JSON.stringify(verBefore)),
  },
});
const veraSeeded = await store.get(`user:${veraId}`);
check("precondition: the connected check verifies Vera's stated 40% before any screenshot",
  (() => { const bd = am.audienceBreakdownFor(veraSeeded); return !!bd && bd.segments.some((s) => s.market === "Virginia Beach" && s.verified === true); })(),
  JSON.stringify(am.audienceBreakdownFor(veraSeeded)));
const veraClient = makeClient();
const VERA = { Cookie: `signl_session=${await auth.createSession(veraId)}` };
const vUp = await veraClient("POST", "/api/me/audience-screenshot", { dataUrl: knownDataUrl }, VERA);
const vConf = await veraClient("POST", "/api/me/audience-screenshot/confirm", { shotId: vUp.data.shot.id, cities: CITIES }, VERA);
check("Vera's screenshot confirm accepted", vConf.status === 200, String(vConf.status));
const veraAfter = await store.get(`user:${veraId}`);
check("the confirm never touches the connected verification record",
  JSON.stringify(veraAfter.creator.audienceVerification) === JSON.stringify(verBefore),
  JSON.stringify(veraAfter.creator.audienceVerification));
check("the Verified label does NOT attach to the screenshot's 78.2% (the check predates it)",
  (() => { const bd = am.audienceBreakdownFor(veraAfter); return !!bd && bd.segments.some((s) => s.market === "Virginia Beach" && s.pct === 78.2 && s.verified === false); })(),
  JSON.stringify(am.audienceBreakdownFor(veraAfter)));
veraAfter.creator.audienceVerification = {
  source: "instagram", status: "verified",
  verifiedAt: new Date(Date.now() + 3600000).toISOString(),
  lastCheckedAt: new Date(Date.now() + 3600000).toISOString(),
  perMarket: { "Virginia Beach": { igPct: 77, selfPct: 78.2, withinTolerance: true } },
};
check("a connected sync after the confirm re-earns Verified against the displayed number",
  (() => { const bd = am.audienceBreakdownFor(veraAfter); return !!bd && bd.segments.some((s) => s.market === "Virginia Beach" && s.verified === true); })(),
  JSON.stringify(am.audienceBreakdownFor(veraAfter)));

console.log(`\nverify-build327-audshots: ${passed} passed, ${failed} failed`);
if (failures.length) { console.log("FAILURES:", failures.join(" | ")); process.exit(1); }
